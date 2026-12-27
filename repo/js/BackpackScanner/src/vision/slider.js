import { THUMB } from "../config.js";
import { luminance } from "./features.js";
import { readPixel } from "./grid.js";

function contrast(frame, x1, x2, y) {
    const left = readPixel(frame, x1, y), right = readPixel(frame, x2, y);
    return left && right ? luminance(...left) - luminance(...right) : null;
}

// 保留中心暗边的对比，重采样时额外检查外侧一像素以容纳边缘偏移。
export function analyzeThumb(frame, { tab, band = "top" } = {}) {
    const top = band === "top";
    const [y0, y1, minHit] = top ? (tab === "圣遗物" ? THUMB.artifact : THUMB.top) : THUMB.bottom;
    const tolerance = Math.max(0, Math.min(4, frame.colorTol || 0));
    frame.cacheRect?.({ x: THUMB.x - 1, y: y0, w: 4, h: y1 - y0 + 1 });
    let hit = 0, total = 0;
    for (let y = y0; y <= y1; y += 5) {
        const center = contrast(frame, THUMB.x, THUMB.x + 1, y);
        const outer = tolerance ? contrast(frame, THUMB.x - 1, THUMB.x + 2, y) : null;
        if (center === null && outer === null) continue;
        total++;
        if (Math.max(center ?? -Infinity, outer ?? -Infinity) >= THUMB.threshold - tolerance) hit++;
    }
    // 中间页的无把手证据不能证明列表完整。
    const enough = total >= Math.floor((y1 - y0) / 5) + 1;
    const hasThumb = hit >= minHit;
    const state = !enough ? "UNKNOWN" : top
        ? (hasThumb ? "TOP_HAS_THUMB" : "TOP_NO_THUMB") : (hasThumb ? "BOTTOM" : "NO_HANDLE");
    return { state, band, hit, total, minHit };
}
