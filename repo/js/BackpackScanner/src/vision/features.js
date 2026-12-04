// 盒均值与基准构建器保持相同的累加顺序，避免半整数舍入漂移。
export function luminance(b, g, r) {
    return 0.114 * b + 0.587 * g + 0.299 * r;
}

export function downGray30(bgr) {
    const gray = new Uint8Array(900);
    for (let y = 0; y < 30; y++) {
        for (let x = 0; x < 30; x++) {
            let sum = 0;
            for (let dy = 0; dy < 2; dy++) {
                for (let dx = 0; dx < 2; dx++) {
                    const i = ((y * 2 + dy) * 60 + x * 2 + dx) * 3;
                    sum += luminance(bgr[i], bgr[i + 1], bgr[i + 2]);
                }
            }
            gray[y * 30 + x] = Math.round(sum / 4);
        }
    }
    return gray;
}

export function downGray10From30(gray) {
    const coarse = new Uint8Array(100);
    for (let y = 0; y < 10; y++) {
        for (let x = 0; x < 10; x++) {
            let sum = 0;
            for (let dy = 0; dy < 3; dy++) {
                const i = (y * 3 + dy) * 30 + x * 3;
                sum += gray[i] + gray[i + 1] + gray[i + 2];
            }
            coarse[y * 10 + x] = Math.round(sum / 9);
        }
    }
    return coarse;
}

export function downBgr6(bgr) {
    const out = new Uint8Array(108);
    for (let y = 0; y < 6; y++) {
        for (let x = 0; x < 6; x++) {
            let b = 0, g = 0, r = 0;
            for (let dy = 0; dy < 10; dy++) {
                let i = ((y * 10 + dy) * 60 + x * 10) * 3;
                for (let dx = 0; dx < 10; dx++, i += 3) {
                    b += bgr[i]; g += bgr[i + 1]; r += bgr[i + 2];
                }
            }
            const i = (y * 6 + x) * 3;
            out[i] = (b / 100) | 0;
            out[i + 1] = (g / 100) | 0;
            out[i + 2] = (r / 100) | 0;
        }
    }
    return out;
}

// 常量向量归一化为零；点积既用于两级匹配，也用于全库体检。
export function normalizeVector(values) {
    const n = values.length;
    const mean = values.reduce((sum, v) => sum + v, 0) / n;
    let sq = 0;
    for (let i = 0; i < n; i++) sq += (values[i] - mean) ** 2;
    const scale = sq > 1e-9 ? 1 / Math.sqrt(sq) : 0;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = (values[i] - mean) * scale;
    return out;
}

export function dot(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
}

export function ncc(a, b) {
    return a.length === b.length ? dot(normalizeVector(a), normalizeVector(b)) : 0;
}

export function l1(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    return sum;
}

export function mae(a, b) {
    return a.length && a.length === b.length ? l1(a, b) / a.length : Infinity;
}

export function rgbToHsv(r, g, b) {
    const max = Math.max(r, g, b), delta = max - Math.min(r, g, b);
    let hue = 0;
    if (delta > 0) {
        if (max === r) hue = ((g - b) / delta) % 6;
        else if (max === g) hue = (b - r) / delta + 2;
        else hue = (r - g) / delta + 4;
        hue *= 60;
        if (hue < 0) hue += 360;
    }
    return { hue, sat: max ? delta / max : 0, value: max };
}

export function satMean(bgr) {
    let sum = 0;
    for (let i = 0; i < bgr.length; i += 3) {
        const max = Math.max(bgr[i], bgr[i + 1], bgr[i + 2]);
        if (max) sum += (max - Math.min(bgr[i], bgr[i + 1], bgr[i + 2])) / max;
    }
    return sum / (bgr.length / 3);
}

export function hueHistogram(bgr, w = 60, h = 60, { bins = 18, minSat = 0.4 } = {}) {
    if (!bgr || bgr.length !== w * h * 3) return null;
    const hist = new Array(bins).fill(0);
    let total = 0;
    for (let i = 0; i < bgr.length; i += 3) {
        const { hue, sat } = rgbToHsv(bgr[i + 2], bgr[i + 1], bgr[i]);
        if (sat <= minSat) continue;
        hist[Math.min(bins - 1, Math.floor(hue / 360 * bins))]++;
        total++;
    }
    return total >= 8 ? hist.map(v => v / total) : null;
}

// 允许重采样后的亮度减损，取样缺失过半时无法确认闪光。
export function probeSparkle(pixel, colL, y0, { relaxed = false, minR = 248, minG = 235 } = {}) {
    let total = 0, hits = 0;
    for (let dy = -77; dy <= -75; dy++) {
        for (let dx = 19; dx <= 21; dx++) {
            const p = pixel(colL + dx, y0 + dy);
            if (!p) continue;
            total++;
            if (p[2] === 255 || (relaxed && p[2] >= minR && p[1] >= minG)) hits++;
        }
    }
    return { available: total >= 5, hit: total >= 5 && hits >= 6, total, hits };
}
