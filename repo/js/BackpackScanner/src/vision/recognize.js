import { tabOf } from "../config.js";
import { findZones, rowOccupancy, cellRects } from "./grid.js";
import { matchJs } from "./matcher-js.js";
import { decideTwin, disambiguate, pickByHue } from "./disambiguate.js";
import { readCount } from "./digits.js";

function sparseMatch(hit, readCrop, catalog) {
    if (hit.score < 0.85) return { name: null, method: "non-target", uncertain: false };
    if (hit.margin !== null && hit.margin < 0.10) {
        const result = pickByHue(readCrop(), [hit.name, hit.secondName].map(n => catalog.byName.get(n)),
            { minSat: 0.2, minMargin: 0.18, relative: false });
        return { ...result, method: "hue-tiebreak" };
    }
    return { name: hit.name, method: "ncc", uncertain: false };
}

// 同一帧先枚举有效格，再统一跑批匹配。单格 JS 路径延续 M1。
export async function recognizeScreen(frame, options) {
    const { catalog, zones = findZones(frame), screenIndex = 0, digitMatcher, detailText, ocrCount,
        digitOptions, matcher = matchJs, batchMatcher, sampleBgr6, templateBgr6,
        isCancelled = () => false, onBackendError } = options;
    const tab = tabOf(options.tab);
    const spec = catalog.tabs[tab];
    if (!spec) throw Error("未知页签：" + tab);
    const cells = [], scores = [], occupancy = [], entries = [], positions = [];
    for (const [row, { y0 }] of zones.entries()) {
        const occ = rowOccupancy(frame, y0);
        occupancy.push(occ);
        for (const rect of cellRects(y0)) {
            const base = { screen: screenIndex, row, col: rect.col, y0, name: null, count: null, countOk: false, countAmbiguous: false };
            const { occupied } = occ[rect.col - 1];
            if (occupied === false) positions.push({ base, method: "empty" });
            else if (occupied === null) positions.push({ base, method: "read-error" });
            else {
                positions.push({ base, entryIndex: entries.length });
                entries.push({ ...rect, row, y0 });
            }
        }
    }

    const batch = batchMatcher && entries.length && !isCancelled() ? batchMatcher(frame, entries, spec) : null;
    if (batch && batch.length !== entries.length) throw Error("批量匹配返回格数不符");
    for (const { base, method, entryIndex } of positions) {
        if (isCancelled()) break;
        if (method) {
            cells.push({ ...base, method, uncertain: method === "read-error",
                ...(method === "read-error" ? { uncertainReason: "OCCUPANCY_READ_ERROR" } : {}) });
            continue;
        }
        const rect = entries[entryIndex], { y0 } = rect;
        let crop;
        const readCrop = () => {
            if (!crop) crop = frame.crop(rect.tpl);
            if (crop?.length !== 10800) throw Error("图标裁片读取失败");
            return crop;
        };
        const colors = sampleBgr6 && templateBgr6 ? {
            sampleBgr6: () => sampleBgr6(frame, rect.tpl),
            templateBgr6: name => templateBgr6(catalog.byName.get(name))
        } : null;
        try {
            const hit = batch ? batch[entryIndex] : matcher(readCrop(), spec.templates);
            if (spec.mode === "full") scores.push(hit?.score ?? 0);
            const result = !hit || hit.score < 0.60
                ? { name: null, method: spec.mode === "full" ? "no-match" : "non-target", uncertain: spec.mode === "full" }
                : spec.mode === "sparse" ? sparseMatch(hit, readCrop, catalog)
                    : disambiguate(hit, readCrop, frame, rect, y0, catalog, colors);
            const { fingerprint, ...scoresOnly } = hit || {};
            const cell = { ...base, ...scoresOnly, ...result, fingerprint };
            if (result.pendingDetail && detailText) {
                const raw = await detailText({ tab, frame, cell, region: result.pendingDetail.detail.region });
                Object.assign(cell, decideTwin(result.pendingDetail, raw));
                delete cell.pendingDetail;
            }
            if ((cell.name || cell.pendingDetail) && digitMatcher && !digitMatcher.batchRow && !isCancelled()) {
                Object.assign(cell, readCount(frame, rect.digit, digitMatcher, { ...digitOptions, ocr: ocrCount }));
            }
            cells.push(cell);
        } catch (e) {
            if (onBackendError) onBackendError(e);
            cells.push({ ...base, method: "cell-error", uncertain: true, uncertainReason: "CELL_ERROR", note: e.message || String(e) });
        }
    }
    // 原生后端按整行水平条带一次 MatchTemplate，减少 8× 跨桥调用且与逐格 TM_CCOEFF_NORMED 数学等价。
    if (digitMatcher?.batchRow && !isCancelled()) {
        const { threshold = 0.80, checkInk = true } = digitOptions ?? {};
        const byRow = new Map();
        for (const { entryIndex } of positions) {
            if (entryIndex === undefined) continue;
            const rect = entries[entryIndex];
            const cell = cells.find(c => c.row === rect.row && c.col === rect.col);
            if (!cell || !(cell.name || cell.pendingDetail)) continue;
            if (!byRow.has(rect.row)) byRow.set(rect.row, []);
            byRow.get(rect.row).push({ cell, digit: rect.digit });
        }
        for (const items of byRow.values()) {
            if (isCancelled()) break;
            if (items.length < 2) {
                const { cell, digit } = items[0];
                Object.assign(cell, readCount(frame, digit, digitMatcher, { ...digitOptions, ocr: ocrCount }));
                continue;
            }
            const x0 = Math.min(...items.map(i => i.digit.x));
            const x1 = Math.max(...items.map(i => i.digit.x + i.digit.w));
            const strip = { x: x0, y: items[0].digit.y, w: x1 - x0, h: items[0].digit.h };
            let rowHits = null;
            try { rowHits = digitMatcher.find(frame, strip, { threshold, inkRects: checkInk ? items.map(i => i.digit) : undefined }); }
            catch (e) { if (onBackendError) onBackendError(e); }
            for (const [i, { cell, digit }] of items.entries()) {
                if (isCancelled()) break;
                const matcher = rowHits
                    ? { find() {
                        const hits = rowHits.filter(h => h.x >= digit.x && h.x + h.w <= digit.x + digit.w);
                        if (rowHits.inkSpans) hits.inkSpans = [rowHits.inkSpans[i]];
                        return hits;
                    } }
                    : digitMatcher;
                Object.assign(cell, readCount(frame, digit, matcher, { ...digitOptions, ocr: ocrCount }));
            }
        }
    }
    const cancelled = isCancelled();
    const meanScore = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
    const plausible = zones.length > 0 && (spec.mode === "sparse" || meanScore !== null && meanScore >= 0.85);
    if (!plausible) for (const cell of cells) {
        if (cell.method !== "empty") { cell.uncertain = true; cell.uncertainReason = cell.uncertainReason || "SCREEN_IMPLAUSIBLE"; }
    }
    return { tab, screenIndex, zones, cells, occupancy, cancelled,
        screen: { plausible, meanScore, reason: plausible ? "" : "缺少有效网格或整屏得分偏低" } };
}
