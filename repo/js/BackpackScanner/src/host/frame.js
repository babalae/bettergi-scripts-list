import { BASE_WIDTH, BASE_HEIGHT } from "../config.js";

// 每个资源只有一个拥有者，按创建的逆序释放。
export function dispose(value) {
    if (typeof value?.Dispose === "function") value.Dispose();
    else if (typeof value?.dispose === "function") value.dispose();
}

export function scope() {
    const owned = [];
    return {
        own(value) { owned.push(value); return value; },
        dispose() {
            let failure;
            for (let i = owned.length - 1; i >= 0; i--) {
                try { dispose(owned[i]); } catch (e) { failure = failure || e; }
            }
            owned.length = 0;
            if (failure) throw failure;
        }
    };
}

export function matSize(mat) {
    return { width: Number(mat?.Cols ?? mat?.cols), height: Number(mat?.Rows ?? mat?.rows) };
}

export function subMat(mat, { x, y, w, h }) {
    return mat.SubMat(y, y + h, x, x + w);
}

// ToBytes 的 BMP 单实参形式已在基准宿主验证。每次只搬运实际请求的 ROI。
export function readBgr(mat) {
    const bytes = mat.ToBytes(".bmp");
    const length = bytes.Length ?? bytes.length;
    const int = (offset, n) => {
        let value = 0;
        for (let i = 0; i < n; i++) value |= bytes[offset + i] << (8 * i);
        return value;
    };
    const { width, height } = matSize(mat);
    const offset = int(10, 4), w = int(18, 4), h = int(22, 4);
    const channels = int(28, 2) / 8, stride = Math.ceil(w * channels / 4) * 4;
    const compression = int(30, 4);
    if (bytes[0] !== 66 || bytes[1] !== 77 || w !== width || Math.abs(h) !== height
        || (channels !== 3 && channels !== 4) || (compression !== 0 && !(channels === 4 && compression === 3))
        || offset < 54 || offset + stride * height > length) throw Error("Mat BMP 格式、尺寸或长度错误");
    const data = new Uint8Array(width * height * 3);
    if (channels === 3 && ArrayBuffer.isView(bytes)) {
        for (let y = 0; y < height; y++) {
            const src = offset + (h < 0 ? y : height - y - 1) * stride;
            data.set(bytes.subarray(src, src + width * 3), y * width * 3);
        }
    } else {
        for (let y = 0; y < height; y++) {
            const start = offset + (h < 0 ? y : height - y - 1) * stride;
            for (let x = 0; x < width; x++) {
                const src = start + x * channels, dst = (y * width + x) * 3;
                data[dst] = bytes[src]; data[dst + 1] = bytes[src + 1]; data[dst + 2] = bytes[src + 2];
            }
        }
    }
    return data;
}

export function readRect(mat, rect) {
    const area = subMat(mat, rect);
    try { return readBgr(area); }
    finally { dispose(area); }
}

function validateSize(width, height) {
    if (!(width >= BASE_WIDTH && height >= BASE_HEIGHT && Math.abs(width / height - 16 / 9) <= 0.015)) {
        throw Error("分辨率预检失败：" + width + "×" + height + "，需要至少 1920×1080 的 16:9 游戏窗口");
    }
}

// 一些宿主的 captureGameRegion 已返回派生帧，因此同时检查游戏的原始窗口尺寸。
export function capture1080p(api) {
    const w = api.genshin?.width ?? api.genshin?.Width, h = api.genshin?.height ?? api.genshin?.Height;
    if (typeof w === "number" && typeof h === "number") validateSize(w, h);
    let region = api.captureGameRegion();
    let resources;
    try {
        let srcMat = region.srcMat ?? region.SrcMat;
        const original = matSize(srcMat);
        validateSize(original.width, original.height);
        const scaled = original.width > BASE_WIDTH || original.height > BASE_HEIGHT || w > BASE_WIDTH || h > BASE_HEIGHT;
        if (original.width > BASE_WIDTH || original.height > BASE_HEIGHT) {
            if (typeof region.deriveTo1080P === "function") {
                // DeriveTo1080P 成功时已消费旧区域，region 只指向新所有者。
                region = region.deriveTo1080P();
                srcMat = region.srcMat ?? region.SrcMat;
            } else if (typeof region.DeriveTo1080P === "function") {
                region = region.DeriveTo1080P();
                srcMat = region.srcMat ?? region.SrcMat;
            }
        }
        const size = matSize(srcMat);
        if (size.width !== BASE_WIDTH || size.height !== BASE_HEIGHT) {
            const cv = api.OpenCvSharp?.OpenCvSharp ?? api.OpenCvSharp;
            const Mat = api.Mat ?? cv?.Mat, Region = api.ImageRegion;
            if (!Mat || !Region || !cv) throw Error("派生图不是 1920×1080：" + size.width + "×" + size.height);
            resources = scope();
            let logical = new Mat();
            try {
                cv.Cv2.Resize(resources.own(cv.InputArray.Create(srcMat)), resources.own(cv.OutputArray.Create(logical)),
                    new cv.Size(BASE_WIDTH, BASE_HEIGHT), 0, 0, cv.InterpolationFlags.Area);
                const next = new Region(logical, 0, 0);
                logical = null;
                dispose(region);
                region = next;
                srcMat = region.srcMat ?? region.SrcMat;
            } finally { resources.dispose(); dispose(logical); }
        }
        const cache = [];
        const crop = rect => {
            if (rect.x < 0 || rect.y < 0 || rect.w <= 0 || rect.h <= 0 ||
                rect.x + rect.w > BASE_WIDTH || rect.y + rect.h > BASE_HEIGHT) return null;
            return readRect(srcMat, rect);
        };
        const frame = {
            region, srcMat, crop, colorTol: scaled ? 4 : 0,
            cacheRect(rect) {
                if (cache.some(r => r.x === rect.x && r.y === rect.y && r.w === rect.w && r.h === rect.h)) return;
                try { cache.push({ ...rect, data: crop(rect) }); } catch { cache.push({ ...rect, data: null }); }
            },
            pixel(x, y) {
                const row = cache.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
                if (!row) return crop({ x, y, w: 1, h: 1 });
                if (!row.data) return null;
                const i = ((y - row.y) * row.w + x - row.x) * 3;
                return row.data.subarray(i, i + 3);
            },
            dispose() { if (region) { const owned = region; region = null; dispose(owned); } }
        };
        return frame;
    } catch (e) { dispose(region); throw e; }
}
