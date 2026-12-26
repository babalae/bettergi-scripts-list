import { CURRENCY, GRID } from "../config.js";
import { createPager } from "../nav/pager.js";
import { decideTwin } from "../vision/disambiguate.js";
import { recognizeScreen } from "../vision/recognize.js";
import { readCurrency } from "../vision/currency.js";
import { aggregateTab } from "./aggregator.js";

function message(e) { return e.message || String(e); }
const atTop = view => view.top === "TOP_HAS_THUMB" && view.bottom !== "BOTTOM"
    && Math.abs((view.zones[0]?.y0 ?? 0) - 245) <= 3;

// 使用已经停稳的帧完成整屏识别。原生失效时在同一帧降级，UI 还未被点击。
async function readPage(frame, adapter, vision, tab, index, zones) {
    const execute = async backend => {
        let nativeError;
        const onBackendError = backend.name === "opencv" ? (e => { nativeError = nativeError || e; }) : undefined;
        function guard(matcher) {
            return onBackendError ? { ...matcher, find(...args) {
                try { return matcher.find(...args); }
                catch (e) { onBackendError(e); throw e; }
            } } : matcher;
        }
        const ocr = (frame, rect) => adapter.ocr(frame, rect, 0.85);
        const screen = await recognizeScreen(frame, {
            ...backend, tab, zones, screenIndex: index, onBackendError, digitMatcher: guard(backend.digitMatcher),
            isCancelled: adapter.isCancelled, ocrCount: ocr
        });
        const currency = index === 0 && tab === CURRENCY.tab && !adapter.isCancelled()
            ? readCurrency(tab, frame, guard(backend.currencyMatcher), { ocr })
            : { items: [], problems: [] };
        if (nativeError) throw nativeError;
        return { screen, currency, backend: backend.name };
    };
    const backend = vision.active;
    try { return await execute(backend); }
    catch (e) {
        if (backend.name !== "opencv" || adapter.isCancelled()) throw e;
        return execute(vision.fallback(e));
    }
}

async function resolveDetails(adapter, bag, screen) {
    const pending = screen.cells.filter(c => c.pendingDetail);
    if (!pending.length || adapter.isCancelled()) return;
    const { sleep } = adapter;
    let lastCol;
    try {
        for (const cell of pending) {
            adapter.checkCancelled();
            const family = cell.pendingDetail;
            const [x, y, w, h] = family.detail.region;
            try {
                lastCol = cell.col;
                adapter.click(GRID.columns[cell.col - 1] + 61, cell.y0 - 55);
                await sleep(135);
                const raw = await adapter.withFrame(frame => adapter.ocr(frame, { x, y, w, h }, 0.50));
                Object.assign(cell, decideTwin(family, raw));
                if (!screen.screen.plausible) cell.uncertain = true;
            } catch (e) {
                if (adapter.isCancelled()) throw e;
                cell.uncertain = true;
                cell.note = "孪生详情读取失败：" + message(e);
            } finally { delete cell.pendingDetail; }
        }
    } finally {
        // 点完本页孪生项后点击滚轮空位取消焦点，防止翻页时高亮聚焦边框继承到后续页第 1 列。
        if (lastCol && !adapter.isCancelled()) await bag.moveSafe(lastCol, { click: true });
    }
}

function debugRecord(tab, index, shot, view, screen, backend) {
    return {
        page: tab, screen: index, shot, backend, zones: view.zones.length, y0: view.zones.map(z => z.y0),
        thumb: { top: view.top, bottom: view.bottom }, plausible: screen.screen.plausible, screenMean: screen.screen.meanScore,
        cellsIdent: screen.cells.map(c => ({ r: c.row, c: c.col, y0: c.y0, name: c.name, m: c.method, s: c.score,
            u: c.uncertain ? 1 : 0, q: c.count, qv: c.countVia, qa: c.countAmbiguous ? 1 : 0, qr: c.countReason,
            ocrRaw: c.ocrRaw, margin: c.margin, note: c.note }))
    };
}

export async function scanTab(adapter, bag, vision, tab, targets, options, debug) {
    const pager = createPager(adapter, tab);
    const screens = [], problems = [];
    const evidence = { continuous: true, startedAtTop: false };
    let currency = [], state, dragged = false, coverage;
    const aggregate = () => aggregateTab({ tab, catalog: vision.active.catalog, screens, currency, evidence, coverage, targets,
        requireTrustedCount: options.requireTrustedCount, buffer: options.buffer });
    function truncated(reason) {
        evidence.unconfirmedTruncation = true;
        problems.push(tab + "：" + reason);
        adapter.warn(tab + "：" + reason);
    }
    try {
        const { same } = await bag.switchTab(tab);
        if (tab === "食物") await bag.clearFoodFilter();
        state = await pager.waitSettled();
        if (!state) throw Error("首屏网格未达到稳态");
        // 尾部稀疏页签已有底部证据时直接扫描，否则先尝试拖底。
        const tail = tab === "武器" || tab === "圣遗物";
        dragged = tail && state.view.bottom === "BOTTOM";
        if (tail && !dragged) {
            let before = state.view;
            state.frame.dispose();
            state = null;
            for (let attempt = 0; attempt < 3 && !dragged; attempt++) {
                try { await bag.dragBottom(); }
                catch (e) {
                    if (adapter.isCancelled()) throw e;
                    adapter.warn(tab + " 拖底输入失败，改用滚轮：" + message(e));
                    break;
                }
                state = await pager.waitSettled({ before, acceptSame: true });
                if (state?.view.bottom === "BOTTOM") { dragged = true; break; }
                if (state) {
                    before = state.view;
                    if (attempt < 2) { state.frame.dispose(); state = null; }
                }
            }
        }
        // 复用背包时页签可能停在中段。真首屏直接扫描，其余可疑起点先尝试拖顶。
        let needRewind = tail ? !dragged : !atTop(state.view) && (options.bagReused || same || state.view.bottom === "BOTTOM");
        if (!tail && needRewind) {
            let before = state.view;
            for (let attempt = 0; attempt < 2; attempt++) {
                try { await bag.dragTop(); }
                catch (e) {
                    if (adapter.isCancelled()) throw e;
                    adapter.warn(tab + " 拖顶输入失败，改用滚轮：" + message(e));
                    break;
                }
                const previous = state;
                state = null;
                previous?.frame.dispose();
                state = await pager.waitSettled({ before, acceptSame: true });
                if (!state) continue;
                if (atTop(state.view)) { needRewind = false; break; }
                before = state.view;
            }
        }
        if (needRewind) {
            const previous = state;
            state = null;
            state = await pager.rewind(previous);
            if (!state) {
                truncated(tail ? "拖底后未能确认滚轮扫描起点" : "未能确认回到列表首屏");
                return { ...aggregate(), problems };
            }
        }
        evidence.startedAtTop = !dragged;
        evidence.top = state.view.top;

        for (let index = 0; index < options.maxScreens && state; index++) {
            adapter.checkCancelled();
            const current = state;
            state = null;
            const start = adapter.now();
            let result, shot;
            try {
                result = await readPage(current.frame, adapter, vision, tab, index, current.view.zones);
                if (debug) {
                    try { shot = debug.savePage(current.frame, tab, index); }
                    catch (e) { problems.push(message(e)); }
                }
            } finally {
                current.frame.dispose();
                adapter.stats.recognitionMs += adapter.now() - start;
            }
            // 归并前只对确有需要的格子读详情。整屏资源已释放。
            try { await resolveDetails(adapter, bag, result.screen); }
            finally {
                result.screen.overlapRows = current.overlapRows;
                screens.push(result.screen);
                adapter.stats.pages++;
            }
            if (index === 0) { currency = result.currency.items; problems.push(...result.currency.problems); }
            evidence.bottom = current.view.bottom;
            if (current.view.bottom === "BOTTOM") {
                evidence.endReached = true;
                // 锻造矿与狗粮在各自页签尾部，沿用基准的拖底采集范围。
                if (dragged) coverage = "complete";
            }
            if (debug) {
                try { debug.append(debugRecord(tab, index, shot, current.view, result.screen, result.backend)); }
                catch (e) { problems.push(message(e)); }
            }
            if (adapter.isCancelled() || evidence.endReached || index === 0 && evidence.top === "TOP_NO_THUMB"
                || targets?.length && aggregate().stop.stop) break;
            if (index + 1 === options.maxScreens) {
                truncated("达到最大屏数");
                break;
            }
            state = await pager.next(current.view);
            if (!state) {
                truncated("翻页重试后画面仍未确认推进或停稳");
                break;
            }
            if (!state.contiguous) { evidence.continuous = false; truncated("翻页后无法确认行覆盖连续"); }
        }
    } catch (e) {
        if (!adapter.isCancelled()) {
            if (screens.length) truncated(message(e));
            else {
                evidence.failed = true;
                problems.push(tab + "：" + message(e));
            }
        }
    } finally { state?.frame.dispose(); }
    evidence.cancelled = adapter.isCancelled();
    const result = aggregate();
    if (result.coverage === "partial" && !problems.length) problems.push(tab + "：扫描覆盖或识别证据不完整");
    return { ...result, problems };
}
