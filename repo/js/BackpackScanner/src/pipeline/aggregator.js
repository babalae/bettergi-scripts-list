import { CURRENCY, reportTab, tabOf } from "../config.js";
import { dedupeScreens, trustedCount, trustedName } from "./dedupe.js";
import { evaluateEarlyStop } from "./monotonic.js";

const COVERAGE = Object.freeze(["complete", "partial", "failed", "cancelled", "early_stopped"]);

function location(c) {
    return { screen: c.screen, row: c.row, col: c.col, y0: c.y0 };
}

function neighbors(cells, index) {
    let before = index - 1, after = index + 1;
    while (before >= 0 && !trustedName(cells[before])) before--;
    while (after < cells.length && !trustedName(cells[after])) after++;
    return { previous: cells[before]?.name ?? null, next: cells[after]?.name ?? null };
}

// 首屏 UNKNOWN 和末屏 NO_HANDLE 均缺少完结证据。
export function coverageFromEvidence({ top, bottom, startedAtTop, endReached, continuous, unconfirmedTruncation, cancelled, failed } = {}) {
    if (cancelled) return "cancelled";
    if (failed) return "failed";
    if (unconfirmedTruncation) return "partial";
    return top === "TOP_NO_THUMB" || (continuous && (startedAtTop || top === "TOP_HAS_THUMB") && (endReached || bottom === "BOTTOM"))
        ? "complete" : "partial";
}

export function aggregateTab({ tab, catalog, screens = [], currency = [], coverage, evidence = {}, targets,
    requireTrustedCount = true, buffer = 2 }) {
    tab = tabOf(tab);
    const spec = catalog.tabs[tab];
    if (!spec) throw Error("未知页签：" + tab);
    const orderOf = name => catalog.byName.get(name)?.order;
    const { cells, overlaps, warnings } = dedupeScreens(screens, { ordered: spec.ordered, orderOf });
    const hasFrames = screens.some(s => s.zones?.length > 0 || s.cells.length > 0);
    const contiguous = screens.every((s, i) => i === 0 || s.screenIndex === screens[i - 1].screenIndex + 1);
    const badScreen = screens.some(s => s.screen?.plausible === false);
    const scanCancelled = evidence.cancelled || screens.some(s => s.cancelled);
    const observed = new Map(), duplicates = [], unidentified = [], items = [];
    for (const [index, cell] of cells.entries()) {
        if (cell.method === "empty" || cell.method === "non-target") continue;
        if (!trustedName(cell)) unidentified.push({ ...location(cell), ...neighbors(cells, index),
            count: trustedCount(cell) ? cell.count : null, reason: cell.uncertainReason || cell.note || "名称识别不可信" });
        if (!cell.name) continue;
        if (!observed.has(cell.name)) observed.set(cell.name, []);
        observed.get(cell.name).push({ cell, index });
    }
    for (const [name, hits] of observed) {
        if (hits.length > 1) duplicates.push({ name, spots: hits.map(({ cell, index }) => ({
            ...location(cell), ...neighbors(cells, index), count: trustedCount(cell) ? cell.count : null
        })) });
    }
    let state = coverage ?? coverageFromEvidence(evidence);
    if (!COVERAGE.includes(state)) throw Error("无效页签覆盖状态：" + state);
    if (scanCancelled) state = "cancelled";
    else if (evidence.failed) state = "failed";
    const blocked = !hasFrames || !contiguous || badScreen || evidence.unconfirmedTruncation || warnings.length > 0
        || unidentified.length > 0 || duplicates.length > 0;
    if (state === "complete" && blocked) state = "partial";

    const targetCells = tab === CURRENCY.tab ? cells.concat(currency) : cells;
    const stop = evaluateEarlyStop(targetCells, targets ?? [], orderOf, {
        ordered: spec.ordered, startedAtTop: evidence.startedAtTop || evidence.top === "TOP_HAS_THUMB",
        continuous: evidence.continuous && contiguous, unconfirmedTruncation: blocked,
        requireTrustedCount, buffer
    });
    const canStop = stop.stop && !blocked && state !== "failed" && state !== "cancelled";
    if (state === "early_stopped" && !canStop) state = "partial";
    if (state === "partial" && canStop) state = "early_stopped";

    const candidates = new Set(spec.candidates);
    const currencyByName = new Map(tab === CURRENCY.tab ? currency.map(c => [c.name, c]) : []);
    function add(name, discovered, hit) {
        const ok = trustedName(hit) && trustedCount(hit);
        const absence = !discovered && (state === "complete" || state === "early_stopped" && stop.absent.has(name))
            && !CURRENCY.names.includes(name);
        items.push({ name, state: ok ? "found" : absence ? "absent" : "unknown", count: ok ? hit.count : absence ? 0 : null,
            ...(ok && Number.isFinite(hit.score) ? { confidence: hit.score } : {}),
            ...(discovered && !ok && hit?.countReason ? { reason: hit.countReason } : {}),
            observed: discovered, location: discovered && hit?.method !== "currency" && hit ? location(hit) : null });
    }
    for (const [name, hits] of observed) {
        if (candidates.has(name)) add(name, true, hits.length === 1 ? hits[0].cell : null);
    }
    if (tab === CURRENCY.tab) for (const name of CURRENCY.names) {
        const c = currencyByName.get(name);
        add(name, !!c?.countOk, c);
    }
    for (const name of candidates) if (!observed.has(name)) add(name, false, null);
    return { tab, page: reportTab(tab), mode: spec.mode, ordered: spec.ordered, coverage: state, items, duplicates,
        unidentified, warnings, overlaps, stop: { ...stop, stop: canStop } };
}
