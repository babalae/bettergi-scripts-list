import { dispose, matSize, readBgr, scope, subMat } from "./frame.js";
import { INK_BORDER, INK_LIMIT } from "../vision/digits.js";

// ClearScript 显式封装 Input/OutputArray，且全程零泛型 Mat.Get<T>、零 out 参数、零 host.type 依赖。
function cvScope(cv) {
    const memory = scope();
    return {
        ...memory,
        input: mat => memory.own(cv.InputArray.Create(mat)),
        output: mat => memory.own(cv.OutputArray.Create(mat)),
        inout: mat => memory.own(cv.InputOutputArray.Create(mat))
    };
}

const DIGITS = Object.freeze(Array.from({ length: 10 }, (_, i) => String(i)));

export function initOpenCvBackend(adapter, catalog) {
    const { cv, globals } = adapter;
    const Mat = globals.Mat ?? cv?.Mat;
    if (!cv?.Cv2 || !Mat || !cv.InputArray || !cv.OutputArray || !cv.InputOutputArray) {
        throw Error("宿主未提供完整的 OpenCvSharp 命名空间");
    }
    const { Cv2, MatType, ColorConversionCodes, NormTypes, InterpolationFlags } = cv;
    const session = scope(), matrices = new Map(), bgrRows = new Map();
    const size30 = new cv.Size(30, 30), size6 = new cv.Size(6, 6);

    function withCv(fn) {
        const local = cvScope(cv);
        try { return fn(local); }
        finally { local.dispose(); }
    }

    // 通过 1×1 SubMat + Cv2.Mean 读取任意 CV_32F / CV_32S / CV_32SC2 标量，彻底规避 ClearScript 泛型类型桥依赖。
    function scalarAt(mat, r, c, m) {
        const cell = m.own(mat.SubMat(r, r + 1, c, c + 1));
        return Cv2.Mean(m.input(cell), null);
    }
    function numAt(mat, r, c, m) { return scalarAt(mat, r, c, m).Val0; }
    function intAt(mat, r, c, m) { return Math.round(scalarAt(mat, r, c, m).Val0); }

    function toGray(src, dst, m) {
        const code = src.Channels() === 4 ? ColorConversionCodes.BGRA2GRAY : ColorConversionCodes.BGR2GRAY;
        Cv2.CvtColor(m.input(src), m.output(dst), code, 0);
    }
    function resize(src, dst, size, m) {
        Cv2.Resize(m.input(src), m.output(dst), size, 0, 0, InterpolationFlags.Area);
    }
    function normalize(source, dest) {
        withCv(m => {
            const mean = Cv2.Mean(m.input(source), null).Val0;
            const centered = m.own(new Mat());
            source.ConvertTo(m.output(centered), MatType.CV_32F, 1, -mean);
            Cv2.Normalize(m.input(centered), m.inout(dest), 1, 0, NormTypes.L2, -1, null);
        });
    }
    function scoresOf(q, t, m) {
        const empty = m.own(new Mat()), scores = m.own(new Mat()), idx = m.own(new Mat());
        Cv2.Gemm(m.input(q), m.input(t), 1, m.input(empty), 0, m.output(scores), cv.GemmFlags.B_T);
        // SortFlags.EveryRow 为 0，直接传 Descending 枚举以保留 CLR 类型。
        Cv2.SortIdx(m.input(scores), m.output(idx), cv.SortFlags.Descending);
        return { scores, idx };
    }
    function verifyAtlas(mat, meta) {
        const { width, height } = matSize(mat);
        if (width !== meta.width || height !== meta.height || mat.Channels() !== 3 || Number(mat.ElemSize1()) !== 1) {
            throw Error("图集格式或尺寸不符：" + meta.path);
        }
    }
    function grayTemplate(path) {
        return withCv(m => {
            const mat = m.own(adapter.readMat(path));
            const gray = session.own(new Mat());
            toGray(mat, gray, m);
            return gray;
        });
    }

    function makeDigits(templates) {
        return {
            find(frame, rect, { threshold, ids, inkRects }) {
                return withCv(m => {
                    const roi = m.own(subMat(frame.srcMat, rect));
                    const gray = m.own(new Mat());
                    toGray(roi, gray, m);
                    const inkSpans = inkRects && withCv(ink => {
                        // 整条带共用 y 范围。先去掉上下边框，再用原生列求和筛出至少两个暗像素的列。
                        if (rect.h <= 2 * INK_BORDER) return inkRects.map(() => null);
                        const inner = ink.own(gray.SubMat(INK_BORDER, rect.h - INK_BORDER, 0, rect.w));
                        const dark = ink.own(new Mat()), sums = ink.own(new Mat()), columns = ink.own(new Mat());
                        Cv2.Threshold(ink.input(inner), ink.output(dark), INK_LIMIT - 1, 1, cv.ThresholdTypes.BinaryInv);
                        Cv2.Reduce(ink.input(dark), ink.output(sums), cv.ReduceDimension.Row, cv.ReduceTypes.Sum, MatType.CV_32S);
                        sums.ConvertTo(ink.output(columns), MatType.CV_8U, 1, -1);
                        return inkRects.map(area => {
                            if (area.w <= 2 * INK_BORDER) return null;
                            const x = area.x + INK_BORDER;
                            const innerColumns = ink.own(columns.SubMat(0, 1, x - rect.x, area.x + area.w - INK_BORDER - rect.x));
                            const bounds = Cv2.BoundingRect(ink.input(innerColumns));
                            return bounds.Width ? { left: x + bounds.X, right: x + bounds.X + bounds.Width - 1 } : null;
                        });
                    });
                    const res = m.own(new Mat()), mask = m.own(new Mat()), bytes = m.own(new Mat()), nz = m.own(new Mat());
                    const hits = [];
                    for (const id of ids ?? Object.keys(templates)) {
                        const template = templates[id];
                        if (!template) continue;
                        const { width: w, height: h } = matSize(template);
                        if (w > rect.w || h > rect.h) continue;
                        // OpenCvSharp 的 Cv2 调用会在末尾 Fix() 释放 OutputArray，因此每轮必须新建单次 IO 包装器。
                        withCv(step => {
                            Cv2.MatchTemplate(step.input(gray), step.input(template), step.output(res),
                                cv.TemplateMatchModes.CCoeffNormed, null);
                            // Binary 阈值为严格大于，微减 1e-6 后在收集阶段按 >= threshold 过滤。
                            Cv2.Threshold(step.input(res), step.output(mask), Math.max(0, threshold - 1e-6), 1,
                                cv.ThresholdTypes.Binary);
                            // FindNonZero 只接收单通道掩码，显式转换为 CV_8U。
                            mask.ConvertTo(step.output(bytes), MatType.CV_8U, 1, 0);
                            Cv2.FindNonZero(step.input(bytes), step.output(nz));
                            const count = nz.Rows;
                            for (let i = 0; i < count; i++) {
                                const pt = scalarAt(nz, i, 0, step);
                                const px = Math.round(pt.Val0), py = Math.round(pt.Val1);
                                const score = numAt(res, py, px, step);
                                if (score >= threshold) {
                                    hits.push({ id, x: rect.x + px, y: rect.y + py, w, h, score });
                                }
                            }
                        });
                    }
                    if (inkSpans) hits.inkSpans = inkSpans;
                    return hits;
                });
            }
        };
    }

    try {
        const { grayAtlas, bgrAtlas } = catalog.meta;
        const gray = session.own(new Mat());
        withCv(m => {
            const bgr = m.own(adapter.readMat(grayAtlas.path));
            verifyAtlas(bgr, grayAtlas);
            Cv2.ExtractChannel(m.input(bgr), m.output(gray), 0);
        });
        const color = session.own(adapter.readMat(bgrAtlas.path));
        verifyAtlas(color, bgrAtlas);
        const itemDigits = {}, currencyDigits = {};
        for (const d of DIGITS) {
            itemDigits[d] = grayTemplate("digits/item/" + d + ".png");
            currencyDigits[d] = grayTemplate("digits/currency/" + d + ".png");
        }
        currencyDigits.plus = grayTemplate("digits/currency/primogem-plus.png");
        const digitMatcher = { ...makeDigits(itemDigits), batchRow: true }, currencyMatcher = makeDigits(currencyDigits);

        function matrixOf(spec) {
            if (matrices.has(spec)) return matrices.get(spec);
            const t = session.own(new Mat(spec.templates.length, 900, MatType.CV_32FC1));
            for (const [i, template] of spec.templates.entries()) {
                const row = gray.Row(template.atlasRow);
                try {
                    const dest = t.Row(i);
                    try { normalize(row, dest); }
                    finally { dispose(dest); }
                } finally { dispose(row); }
            }
            matrices.set(spec, t);
            return t;
        }

        function batchMatcher(frame, entries, spec) {
            if (!entries.length || !spec.templates.length) return entries.map(() => null);
            const t = matrixOf(spec);
            return withCv(m => {
                const q = m.own(new Mat(entries.length, 900, MatType.CV_32FC1));
                const mono = m.own(new Mat()), small = m.own(new Mat());
                for (const [i, entry] of entries.entries()) {
                    withCv(row => {
                        const roi = row.own(subMat(frame.srcMat, entry.tpl));
                        toGray(roi, mono, row);
                        resize(mono, small, size30, row);
                        normalize(row.own(small.Reshape(1, 1)), row.own(q.Row(i)));
                    });
                }
                const { scores, idx } = scoresOf(q, t, m);
                return entries.map((_, i) => {
                    const first = intAt(idx, i, 0, m);
                    const score = numAt(scores, i, first, m);
                    const second = spec.templates.length > 1 ? intAt(idx, i, 1, m) : null;
                    const secondScore = second === null ? null : numAt(scores, i, second, m);
                    if (!Number.isFinite(score) || !spec.templates[first]
                        || second !== null && (!Number.isFinite(secondScore) || !spec.templates[second])) {
                        throw Error("Gemm/SortIdx 返回非法索引或分数");
                    }
                    return { name: spec.templates[first].name, score, coarseScore: null, secondScore,
                        secondName: second === null ? null : spec.templates[second].name,
                        margin: secondScore === null ? null : score - secondScore };
                });
            });
        }

        function sampleBgr6(frame, rect) {
            return withCv(m => {
                let roi = m.own(subMat(frame.srcMat, rect));
                if (roi.Channels() === 4) {
                    const bgr = m.own(new Mat());
                    Cv2.CvtColor(m.input(roi), m.output(bgr), ColorConversionCodes.BGRA2BGR, 0);
                    roi = bgr;
                }
                const input = m.own(new Mat()), small = m.own(new Mat()), bytes = m.own(new Mat());
                roi.ConvertTo(m.output(input), MatType.CV_32F, 1, 0);
                resize(input, small, size6, m);
                // 10×10 均值的步幅为 0.01，减去略小于 0.5 后四舍五入等价于向下取整。
                small.ConvertTo(m.output(bytes), MatType.CV_8U, 1, -0.499);
                return readBgr(bytes);
            });
        }
        function templateBgr6(item) {
            if (item.bgrRow === null) return null;
            if (!bgrRows.has(item.bgrRow)) {
                const row = color.Row(item.bgrRow);
                try { bgrRows.set(item.bgrRow, readBgr(row)); }
                finally { dispose(row); }
            }
            return bgrRows.get(item.bgrRow);
        }

        // 进入 UI 前用真实资产检查绑定、维度、数值与有效命中。
        withCv(m => {
            const source = m.own(adapter.readMat("digits/item/0.png"));
            const { width: w, height: h } = matSize(source);
            const mono = m.own(new Mat()), small = m.own(new Mat()), sample = m.own(new Mat(2, 900, MatType.CV_32FC1));
            toGray(source, mono, m);
            resize(mono, small, size30, m);
            normalize(m.own(small.Reshape(1, 1)), m.own(sample.Row(0)));
            normalize(m.own(gray.Row(0)), m.own(sample.Row(1)));
            const { scores, idx } = scoresOf(sample, sample, m);
            if (gray.Channels() !== 1 || small.Rows !== 30 || small.Cols !== 30 || intAt(idx, 0, 0, m) !== 0
                || Math.abs(numAt(scores, 0, 0, m) - 1) > 0.002 || Math.abs(numAt(scores, 1, 1, m) - 1) > 0.002) {
                throw Error("OpenCvSharp 图标自相关自检失败");
            }
            // 传入多个数字模板，覆盖 OutputArray 跨轮次生命周期与无命中 FindNonZero 分支。
            const rect = { x: 0, y: 0, w, h };
            const hits = digitMatcher.find({ srcMat: source }, rect, { threshold: 0.9, ids: ["0", "1"], inkRects: [rect] });
            const zeroHits = hits.filter(h => h.id === "0");
            if (zeroHits.length !== 1 || zeroHits[0].x !== 0 || zeroHits[0].y !== 0 || Math.abs(zeroHits[0].score - 1) > 0.002
                || !hits.inkSpans[0]) {
                throw Error("OpenCvSharp 数字自相关自检失败");
            }
        });
        return { name: "opencv", catalog, batchMatcher, digitMatcher, currencyMatcher, sampleBgr6, templateBgr6,
            dispose: session.dispose };
    } catch (e) { session.dispose(); throw e; }
}
