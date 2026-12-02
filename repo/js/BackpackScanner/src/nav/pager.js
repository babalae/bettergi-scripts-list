import { GRID } from "../config.js";
import { luminance } from "../vision/features.js";
import { findZones, readPixel } from "../vision/grid.js";
import { analyzeThumb } from "../vision/slider.js";

export const TICKS_PER_ROW = 146 / 15;
export const pageTicks = page => Math.round((page + 1) * 4 * TICKS_PER_ROW) - Math.round(page * 4 * TICKS_PER_ROW);
const POLL = 35, LIMIT = 700;
const PITCH = 175;
const SAMPLE_COLS = Object.freeze([0, 2, 4, 6, 7]);
const FADE_PROBE_YS = Object.freeze([250, 425, 600, 775]);

function snapshot(frame, tab) {
    const zones = findZones(frame);
    const top = analyzeThumb(frame, { tab, band: "top" }).state;
    const bottom = analyzeThumb(frame, { tab, band: "bottom" }).state;
    const xs = SAMPLE_COLS.map(c => GRID.columns[c] + 61);
    const yMin = zones.length ? Math.min(250, Math.max(0, zones[0].y0 - 81)) : 250;
    const yMax = zones.length ? Math.max(775, zones[zones.length - 1].y0 - 37) : 775;
    for (const x of xs) frame.cacheRect?.({ x, y: yMin, w: 1, h: yMax - yMin + 1 });
    const rows = zones.map(({ y0 }) => xs.flatMap(x => [-80, -67, -54, -39].map(dy => {
        const pixel = readPixel(frame, x, y0 + dy);
        return pixel ? luminance(...pixel) : null;
    })));
    // 全屏 4 行固定高度探针，防止切页签逐行淡入尚未播完时仅凭前 2 行提前判稳。
    const ambient = FADE_PROBE_YS.flatMap(y => xs.map(x => {
        const pixel = readPixel(frame, x, y);
        return pixel ? luminance(...pixel) : null;
    }));
    const valid = rows.length > 0 && rows.every(row => row.every(v => v !== null))
        && ambient.every(v => v !== null)
        && !(top === "TOP_HAS_THUMB" && zones.length < 4);
    return { zones, top, bottom, rows, ambient, valid };
}

function rowMatches(a, b, tolerance) {
    if (!a || !b || a.length !== b.length) return false;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
        if (a[i] === null || b[i] === null) return false;
        const delta = Math.abs(a[i] - b[i]);
        if (delta > 4 * tolerance) return false;
        sum += delta;
    }
    return sum <= a.length * tolerance;
}

function sameView(a, b) {
    return a.valid && b.valid && a.zones.length === b.zones.length && a.top === b.top && a.bottom === b.bottom
        && rowMatches(a.ambient, b.ambient, 1.5)
        && a.zones.every((z, i) => Math.abs(z.y0 - b.zones[i].y0) <= 1 && rowMatches(a.rows[i], b.rows[i], 2));
}
function overlapOf(before, after) {
    for (let k = Math.min(before.rows.length, after.rows.length); k > 0; k--) {
        if (after.rows.slice(0, k).every((row, i) => rowMatches(before.rows[before.rows.length - k + i], row, 5))) return k;
    }
    return 0;
}

export function createPager(adapter, tab) {
    const { sleep, checkCancelled, stats } = adapter;
    let page = 0, slow = false, shortMoves = 0;

    async function burst(ticks, direction) {
        for (let i = 0; i < ticks; i++) {
            checkCancelled();
            adapter.verticalScroll(direction);
            stats.scrollTicks++;
            if (slow && (i + 1) % 9 === 0 && i + 1 < ticks) await sleep(15);
        }
        await sleep(POLL);
    }

    // 只向调用方移交最终的稳态帧。之前的轮询样本均在当前轮释放。
    async function waitSettled({ before, acceptSame = false, budget = LIMIT } = {}) {
        let previous;
        const start = adapter.now();
        const rounds = Math.ceil(budget / POLL);
        for (let i = 0; i < rounds && adapter.now() - start <= budget; i++) {
            checkCancelled();
            const frame = adapter.capture();
            stats.settleSamples++;
            let retained = false;
            try {
                const view = snapshot(frame, tab);
                const changed = !before || !sameView(before, view);
                if (view.valid && previous && sameView(previous, view) && (changed || acceptSame || view.bottom === "BOTTOM")) {
                    retained = true;
                    return { frame, view, changed };
                }
                previous = view;
            } finally { if (!retained) frame.dispose(); }
            if (i + 1 < rounds && adapter.now() - start + POLL <= budget) await sleep(POLL);
        }
        return null;
    }

    async function rewind(start) {
        let state = start;
        let shortPageStops = 0;
        try {
            // 滚轮兜底需要等画面停止变化，无把手短页须连续确认两次。
            for (let i = 0; i < 64; i++) {
                const before = state?.view;
                state?.frame.dispose();
                state = null;
                await burst(2 * pageTicks(0), 1);
                state = await waitSettled({ before, acceptSame: true });
                if (!state) return null;
                if (state.changed || state.view.bottom === "BOTTOM") {
                    shortPageStops = 0;
                    continue;
                }
                const { top, zones } = state.view;
                shortPageStops = top === "TOP_NO_THUMB" ? shortPageStops + 1 : 0;
                if (top === "TOP_HAS_THUMB" && Math.abs(zones[0]?.y0 - 245) <= 3 || shortPageStops >= 2) {
                    const result = state;
                    state = null;
                    return result;
                }
            }
            return null;
        } finally { state?.frame.dispose(); }
    }

    async function next(before) {
        for (let attempt = 0; attempt <= 2; attempt++) {
            if (slow) stats.slowTurns++;
            await burst(pageTicks(page), -1);
            stats.turns++;
            const settled = await waitSettled({ before, budget: LIMIT - POLL });
            if (!settled) continue;
            try {
                const overlapRows = overlapOf(before, settled.view);
                const beforeY = before.zones[0]?.y0, afterY = settled.view.zones[0]?.y0;
                const movedRows = settled.changed
                    ? before.zones.length - overlapRows + (beforeY !== undefined && afterY !== undefined ? (beforeY - afterY) / PITCH : 0) : 0;
                if (settled.changed) page++;
                if (settled.changed && settled.view.bottom !== "BOTTOM") {
                    shortMoves = movedRows < 2.95 ? shortMoves + 1 : 0;
                    if (!slow && shortMoves >= 2) {
                        slow = true;
                        adapter.info(tab + " 连续两次滚动不足 3 行，切换为每 9 tick 分批");
                    }
                }
                const contiguous = !settled.changed || overlapRows > 0 || before.zones.length >= 4;
                return { ...settled, overlapRows, contiguous, movedRows };
            } catch (e) { settled.frame.dispose(); throw e; }
        }
        return null;
    }
    return { waitSettled, rewind, next };
}
