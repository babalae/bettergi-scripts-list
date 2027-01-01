import { luminance, normalizeVector } from "./features.js";

// 普通物品白条的暗墨检测参数，原生和纯 JS 共用。
export const INK_BORDER = 2;
export const INK_LIMIT = 155;

function gray(data) {
    const result = new Float32Array(data.length / 3);
    for (let i = 0; i < result.length; i++) result[i] = luminance(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
    return result;
}

function readGray(frame, rect) {
    const data = frame.crop(rect);
    if (!data || data.length !== rect.w * rect.h * 3) throw Error("数字区域像素读取失败");
    return gray(data);
}

function sums(values, w, h) {
    const stride = w + 1;
    const sum = new Float64Array(stride * (h + 1)), square = new Float64Array(sum.length);
    for (let y = 0; y < h; y++) {
        let row = 0, rowSquare = 0;
        for (let x = 0; x < w; x++) {
            const value = values[y * w + x], i = (y + 1) * stride + x + 1;
            row += value;
            rowSquare += value * value;
            sum[i] = sum[i - stride] + row;
            square[i] = square[i - stride] + rowSquare;
        }
    }
    return { sum, square, stride };
}

function box(table, from, to, width) {
    return table[to + width] - table[from + width] - table[to] + table[from];
}

function inkSpan(values, strip, rect) {
    let left, right;
    for (let x = rect.x + INK_BORDER; x < rect.x + rect.w - INK_BORDER; x++) {
        let dark = 0;
        for (let y = rect.y + INK_BORDER; y < rect.y + rect.h - INK_BORDER; y++) {
            if (values[(y - strip.y) * strip.w + x - strip.x] < INK_LIMIT && ++dark === 2) {
                left ??= x;
                right = x;
                break;
            }
        }
    }
    return left === undefined ? null : { left, right };
}

// 灰度 TM_CCOEFF_NORMED。积分表给窗口方差，只需逐模板窗口做点积。
export function createTemplateMatcher(images) {
    const templates = Object.entries(images).map(([id, image]) => {
        const { width: w, height: h, data } = image;
        if (w <= 0 || h <= 0 || (data.length !== w * h && data.length !== w * h * 3)) {
            throw Error("数字模板尺寸不符：" + id);
        }
        const unit = normalizeVector(data.length === w * h ? data : gray(data));
        return { id, w, h, unit };
    });
    return {
        find(frame, rect, { threshold, ids, inkRects }) {
            const hits = [];
            const values = readGray(frame, rect);
            const { sum, square, stride } = sums(values, rect.w, rect.h);
            for (const { id, w, h, unit } of templates) {
                if (ids && !ids.includes(id)) continue;
                for (let y = 0; y <= rect.h - h; y++) {
                    for (let x = 0; x <= rect.w - w; x++) {
                        const from = y * stride + x, to = from + h * stride;
                        const s = box(sum, from, to, w);
                        const variance = box(square, from, to, w) - s * s / unit.length;
                        if (variance <= 1e-8) continue;
                        let numerator = 0;
                        for (let j = 0; j < h; j++) {
                            const a = (y + j) * rect.w + x, b = j * w;
                            for (let i = 0; i < w; i++) numerator += values[a + i] * unit[b + i];
                        }
                        const score = numerator / Math.sqrt(variance);
                        if (score >= threshold) hits.push({ id, x: rect.x + x, y: rect.y + y, w, h, score });
                    }
                }
            }
            if (inkRects) hits.inkSpans = inkRects.map(area => inkSpan(values, rect, area));
            return hits;
        }
    };
}

function overlaps(a, b) {
    return Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2
        && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
}

export function reduceDigits(hits, { maxDigits = 6, maxGapPx = 8, ambiguityMargin = 0.035 } = {}) {
    const kept = [];
    let ambiguous = false;
    const valid = hits.filter(h => /^[0-9]$/.test(String(h.id)) && Number.isFinite(h.score));
    for (const h of valid.sort((a, b) => b.score - a.score)) {
        const previous = kept.find(k => overlaps(h, k));
        if (!previous) kept.push(h);
        else if (String(previous.id) !== String(h.id) && previous.score - h.score <= ambiguityMargin) ambiguous = true;
    }
    kept.sort((a, b) => a.x - b.x);
    if (!kept.length || kept.length > maxDigits) return { value: null, ambiguous, reason: "数字候选数量无效" };
    for (let i = 1; i < kept.length; i++) {
        const a = kept[i - 1], b = kept[i];
        if (b.x - a.x - a.w > maxGapPx || Math.abs(a.y + a.h - b.y - b.h) > 5) {
            return { value: null, ambiguous: true, reason: "数字候选不连续" };
        }
    }
    const text = kept.map(h => h.id).join("");
    return { value: Number(text), text, ambiguous, hits: kept, reason: ambiguous ? "数字模板近似重叠" : "" };
}

export function parseOcrNumber(raw, maxDigits = 12) {
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,3}(?:[ \u00a0\u202f]+[0-9]{3})+)$/.test(text)) return null;
    const digits = text.replace(/[, \u00a0\u202f]/g, "");
    const value = Number(digits);
    return digits.length <= maxDigits && Number.isSafeInteger(value) ? value : null;
}

const digitIds = Object.freeze(Array.from({ length: 10 }, (_, i) => String(i)));

// find 返回候选数组，可附带按 inkRects 顺序排列的帧坐标暗墨跨度。
export function readCount(frame, rect, matcher, options = {}) {
    const { threshold = 0.80, ocr, maxDigits = 6, checkInk = true } = options;
    let result;
    try {
        const hits = matcher.find(frame, rect, { threshold, ids: digitIds, inkRects: checkInk ? [rect] : undefined });
        result = reduceDigits(hits.filter(h => h.score >= threshold), options);
        if (checkInk && result.value !== null && !result.ambiguous) {
            const left = result.hits[0].x;
            const right = Math.max(...result.hits.map(h => h.x + h.w - 1));
            if (Math.abs((left + right) / 2 - (rect.x + rect.w / 2)) > 8) {
                result.ambiguous = true;
                result.reason = "数字未居中疑似截断";
            } else {
                // 内置匹配器已经复用匹配灰度。外部仅返回候选的匹配器仍可读取帧像素。
                const ink = hits.inkSpans ? hits.inkSpans[0] : inkSpan(readGray(frame, rect), rect, rect);
                if (ink && (left - ink.left > 4 || ink.right - right > 4)) {
                    result.ambiguous = true;
                    result.reason = "存在未匹配数字笔画";
                }
            }
        }
    } catch (e) {
        result = { value: null, ambiguous: false, reason: e.message || String(e) };
    }
    if (result.value !== null && !result.ambiguous) {
        return { count: result.value, countOk: true, countAmbiguous: false, countVia: "digit-template", countText: result.text };
    }
    let value = null;
    try { if (ocr) value = parseOcrNumber(ocr(frame, rect), maxDigits); }
    catch (e) { result.reason += "；OCR 异常：" + (e.message || String(e)); }
    if (value !== null) return { count: value, countOk: true, countAmbiguous: false, countVia: "ocr", countText: String(value) };
    return { count: null, countOk: false, countAmbiguous: result.ambiguous, countReason: result.reason };
}
