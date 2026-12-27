import { downBgr6, hueHistogram, l1, mae, probeSparkle, rgbToHsv, satMean } from "./features.js";
import { readPixel } from "./grid.js";

function rank(entries, method, minMargin) {
    entries.sort((a, b) => a.distance - b.distance);
    const [best, second] = entries;
    const margin = second ? second.distance - best.distance : null;
    return { method, name: best?.name ?? null, distance: best?.distance ?? null, margin,
        uncertain: !second || margin < minMargin };
}

export function pickByMae6(variants, crop6, byName) {
    const candidates = variants.filter(name => byName.get(name)?.bgr?.length === 108);
    const entries = candidates.map(name => ({ name, distance: crop6 ? mae(crop6, byName.get(name).bgr) : Infinity }))
        .filter(c => Number.isFinite(c.distance));
    return rank(entries, "mae6", 1);
}

export function pickByHue(crop, candidates, { minSat = 0.4, minMargin = 0.25, relative = true } = {}) {
    const hist = hueHistogram(crop, 60, 60, { minSat });
    if (!hist) return { method: "hue", name: null, uncertain: true };
    const entries = candidates.filter(t => t?.hist).map(t => ({ name: t.name, distance: l1(hist, t.hist) }));
    const result = rank(entries, "hue", minMargin);
    if (relative && entries.length >= 2) {
        const [a, b] = entries;
        if (a.distance < 0.15 && b.distance > Math.max(1e-9, a.distance * 2)) result.uncertain = false;
    }
    return result;
}

// OCR 先查外族，再对标题用编辑距离，对描述用关键词。
function textDistance(a, b, similarity) {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => similarity ? 0 : i);
    for (let i = 1; i <= a.length; i++) {
        const next = [similarity ? 0 : i];
        for (let j = 1; j <= b.length; j++) {
            const equal = a[i - 1] === b[j - 1];
            next[j] = similarity
                ? (equal ? prev[j - 1] + 1 : Math.max(prev[j], next[j - 1]))
                : Math.min(prev[j] + 1, next[j - 1] + 1, prev[j - 1] + (equal ? 0 : 1));
        }
        prev = next;
    }
    return prev[b.length];
}
export const levenshtein = (a, b) => textDistance(a, b, false);
const norm = text => text.replace(/[\s「」『』·・.。,，:：;；!！?？'"()（）\[\]]/g, "");

export function decideTwin(family, raw) {
    const text = typeof raw === "string" ? raw.replace(/\s+/g, "") : "";
    const { detail, variants } = family;
    const out = { name: null, method: "detail", uncertain: true, ocrRaw: raw ?? "", rule: detail.mode };
    if (!text || !norm(text)) return { ...out, note: "详情 OCR 无有效文字" };
    const description = detail.mode === "contains" || detail.mode === "containsAny";
    const normalized = norm(text);
    const similar = variants.map(norm).some(n => textDistance(normalized, n, true) >= 0.25 * Math.min(normalized.length, n.length));
    if ((!description || /[·・]/.test(text)) && !similar) {
        return { ...out, method: "detail-foreign", note: "详情 OCR 与本族不符" };
    }
    if (!description) {
        const ranked = rank(variants.map(name => ({ name, distance: levenshtein(text, name) })), "detail", 2);
        if (!ranked.uncertain) return { ...out, name: ranked.name, uncertain: false, rule: "levenshtein" };
    }
    const keys = Array.isArray(detail.keyword) ? detail.keyword : [detail.keyword];
    let name = null;
    if (description) name = keys.some(k => k && text.includes(k)) ? detail.positive : detail.negative;
    if (detail.mode === "notEqual" && keys[0]) name = text === keys[0] ? detail.negative : detail.positive;
    return { ...out, name, uncertain: !name };
}

function threeVariant(f, colors, frame, rect, y0) {
    frame.cacheRect?.({ x: rect.colL + 19, y: y0 - 77, w: 3, h: 3 });
    const sparkle = probeSparkle((x, y) => readPixel(frame, x, y), rect.colL, y0, { relaxed: frame.colorTol > 0 });
    if (!sparkle.available) return { method: "sparkle-unavailable", name: null, uncertain: true, sparkle };
    if (sparkle.hit) return { method: "sparkle", name: f.variants[2], uncertain: false, sparkle };
    const small = colors.sampleBgr6();
    const names = f.variants.slice(0, 2);
    const result = rank(names.map(name => ({ name, distance: mae(small, colors.templateBgr6(name)) })), "variant-mae2", 2);
    if (result.distance > 18) return { ...result, uncertain: true, note: "双模板 MAE 超出容差" };
    if (result.uncertain) {
        const sat = satMean(small);
        const bySat = rank(names.map(name => ({ name, distance: Math.abs(sat - satMean(colors.templateBgr6(name))) })), "variant-sat", 0.02);
        if (!bySat.uncertain) return { ...bySat, sparkle };
    }
    return { ...result, sparkle };
}

function sampleHsv(frame, x, y) {
    const p = readPixel(frame, x, y);
    return p ? rgbToHsv(p[2], p[1], p[0]) : null;
}

function pickByPoint(f, frame, rect, y0) {
    const hs = sampleHsv(frame, rect.centerX, y0 + f.dy);
    if (!hs?.sat) return { method: f.kind, name: null, uncertain: true };
    const result = rank(f.colors.map(({ hue, sat }, i) => {
        const delta = Math.abs(hue - hs.hue);
        return { name: f.variants[i], distance: Math.min(delta, 360 - delta) + (sat === undefined ? 0 : 180 * Math.abs(hs.sat - sat)) };
    }), f.kind, 1e-9);
    return { ...result, uncertain: result.uncertain || result.distance > f.tolerance };
}

function pickStar(f, frame, rect, y0) {
    const hs = sampleHsv(frame, rect.colL + 8, y0 - 10);
    const index = hs?.sat >= 0.10
        ? [[245, 300], [190, 235], [125, 175]].findIndex(([min, max]) => hs.hue >= min && hs.hue < max)
        : -1;
    return { method: "star", name: f.variants[index] ?? null, uncertain: index < 0 };
}

// 孪生详情由调用方提供，可来自留档或宿主点击后的 OCR。
export function disambiguate(hit, crop, frame, rect, y0, catalog, colors) {
    const readCrop = typeof crop === "function" ? crop : () => crop;
    colors = colors ?? { sampleBgr6: () => downBgr6(readCrop()), templateBgr6: name => catalog.byName.get(name).bgr };
    const first = { name: hit.name, method: "argmax", uncertain: false };
    const f = catalog.families.get(hit.name);
    let result = first;
    if (f?.kind === "threeVariant") result = threeVariant(f, colors, frame, rect, y0);
    else if (f?.kind === "sameShape") {
        const templates = new Map(f.variants.map(name => [name, { bgr: colors.templateBgr6(name) }]));
        result = pickByMae6(f.variants, colors.sampleBgr6(), templates);
        if (result.uncertain) {
            const hue = pickByHue(readCrop(), f.variants.map(name => catalog.byName.get(name)));
            if (!hue.uncertain) result = hue;
        }
    } else if (f?.kind === "starTier") result = pickStar(f, frame, rect, y0);
    else if (f) result = pickByPoint(f, frame, rect, y0);

    const twin = catalog.twins.get(result.name);
    if (!result.uncertain && twin) {
        if (!catalog.twinClick.has(twin.base)) return { ...result, method: "detail-skip" };
        return { ...result, method: "detail", uncertain: true, pendingDetail: twin };
    }
    return result;
}
