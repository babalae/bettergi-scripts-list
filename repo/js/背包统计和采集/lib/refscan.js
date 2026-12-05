/* 由 tools/bundle_refscan.mjs 生成，勿手改 */
var RefScan = (function () {
var __defs = {};
var __cache = {};
function __req(name) {
    if (__cache[name]) return __cache[name];
    var def = __defs[name];
    if (!def) throw new Error("refscan module missing: " + name);
    var exportsObj = {};
    __cache[name] = exportsObj;
    var got = def(__req);
    for (var k in got) if (Object.prototype.hasOwnProperty.call(got, k)) exportsObj[k] = got[k];
    return exportsObj;
}
__defs["bag-open.js"] = function (__req) {
const { hostResolution } = __req("util.js");


const TABS = [
    "武器", "圣遗物", "养成道具", "食物", "材料",
    "小道具", "任务", "贵重道具", "摆设"
];

const PATHS = {
    dir: "assets/背包页签切换",
    bag: "assets/背包页签切换/backpack.png",
    tab1: "assets/背包页签切换/页签1/",
    tab2: "assets/背包页签切换/页签2/",
    expire: "assets/背包页签切换/过期.png"
};

const RECT = {
    bag: { x0: 45, y0: 20, x1: 107, y1: 76 },
    tabStrip1: { x0: 140, y0: 33, x1: 242, y1: 61 },
    tabStrip2: { x0: 550, y0: 10, x1: 1379, y1: 85 },
    expire: { x0: 789, y0: 735, x1: 832, y1: 778 }
};

const TIMING = {
    afterReturnMainMs: 500,
    afterKeyPressBMs: 500,
    bagPollMs: 100,
    bagPollMax: 15,
    bagOpenRounds: 2,
    afterBagConfirmedMs: 50,
    afterExpireClickMs: 300,

    tabDetectTimeoutMs: 1500,
    tabDetectPollMs: 100,

    afterClickMs: 50,
    afterFailedVerifySettleMs: 200,
    afterWalkStepMs: 50,

    tab2MatchMs: 100,
    verifyMs: 200,
    verifyPollMs: 50,
    switchAttempts: 2
};

const MATCH_MODE = {
    tab1: "CCorrNormed",
    tab2: null,
    bag: null,
    expire: null
};

const THRESH = {
    tab2: 0.8,
    bag: 0.90,
    tab1: 0.90,
    expire: 0.90
};

const RESULT = {
    OK: "页签切换成功",
    BAG_OPEN_FAILED: "背包打开失败",
    TAB_DETECT_FAILED: "页签识别失败",
    TAB_SWITCH_FAILED: "页签切换失败",
    BAD_PARAM: "参数非法",
    BAD_RESOLUTION: "分辨率不符",
    HOST_UNAVAILABLE: "宿主不可用"
};

const BASE_W = 1920;
const BASE_H = 1080;

function hostMissing() {
    const miss = [];
    if (typeof captureGameRegion !== "function") miss.push("captureGameRegion");
    if (typeof RecognitionObject === "undefined" || !RecognitionObject) miss.push("RecognitionObject");
    if (typeof file === "undefined" || !file) miss.push("file");
    if (typeof keyPress !== "function") miss.push("keyPress");
    if (typeof click !== "function") miss.push("click");
    if (typeof moveMouseTo !== "function") miss.push("moveMouseTo");
    if (typeof sleep !== "function") miss.push("sleep");
    return miss;
}

function num(obj, keys, def) {
    if (!obj) return def;
    for (let i = 0; i < keys.length; i++) {
        try {
            const v = obj[keys[i]];
            if (typeof v === "number" && isFinite(v)) return v;
        } catch (e) {  }
    }
    return def;
}

function dispose(obj) {
    if (!obj) return;
    try { if (typeof obj.dispose === "function") { obj.dispose(); return; } } catch (e) {  }
    try { if (typeof obj.Dispose === "function") obj.Dispose(); } catch (e) {  }
}

function validRegion(rg) {
    if (!rg) return false;
    let existed = true;
    try { if (typeof rg.isExist === "function") existed = !!rg.isExist(); } catch (e) { return false; }
    if (existed) {
        try { if (typeof rg.IsExist === "function") existed = !!rg.IsExist(); } catch (e) {  }
    }
    if (!existed) return false;
    return !(num(rg, ["x", "X"], 0) === 0 && num(rg, ["y", "Y"], 0) === 0);
}

function rectW(r) { return r.x1 - r.x0; }
function rectH(r) { return r.y1 - r.y0; }

function sleepMs(ms) {
    if (typeof sleep !== "function") return Promise.resolve();
    return sleep(ms);
}

function captureOnce() {
    return captureGameRegion();
}

function measure(frame) {
    const out = { w: 0, h: 0 };
    try {
        const m = frame && (frame.srcMat || frame.SrcMat);
        if (m) {
            out.w = num(m, ["cols", "Cols"], 0);
            out.h = num(m, ["rows", "Rows"], 0);
        }
    } catch (e) {  }
    if (!out.w || !out.h) {
        out.w = num(frame, ["width", "Width"], 0);
        out.h = num(frame, ["height", "Height"], 0);
    }
    return out;
}

const tmplCache = {};

function loadTemplate(path) {
    if (Object.prototype.hasOwnProperty.call(tmplCache, path)) return tmplCache[path];
    let mat = null;
    try {
        let exists = true;
        try { if (typeof file.isExists === "function") exists = !!file.isExists(path); } catch (e) {  }
        if (exists) {
            mat = file.readImageMatSync(path);
            if (mat) {
                try { if (typeof mat.empty === "function" && mat.empty()) mat = null; } catch (e) {  }
            }
        }
    } catch (e) {
        mat = null;
    }
    tmplCache[path] = mat;
    return mat;
}

function clearTemplateCache() {
    for (const k in tmplCache) delete tmplCache[k];
}

function listTabs() {
    return TABS.slice();
}

function tab1Path(name) { return PATHS.tab1 + name + ".png"; }
function tab2Path(name) { return PATHS.tab2 + name + ".png"; }

function setRoThreshold(ro, v) {
    if (!ro || typeof v !== "number" || !isFinite(v)) return ro;
    try { ro.threshold = v; } catch (e) {  }
    try { ro.Threshold = v; } catch (e) {  }
    return ro;
}

function setRoMatchMode(ro, mode) {
    if (!ro || !mode) return false;
    const keys = ["templateMatchMode", "TemplateMatchMode"];
    let done = false;
    for (let i = 0; i < keys.length; i++) {
        try {
            ro[keys[i]] = mode;
            const back = ro[keys[i]];
            if (back !== undefined && back !== null && back !== "") done = true;
        } catch (e) {  }
    }
    return done;
}

function initRo(ro) {
    try { if (typeof ro.initTemplate === "function") { ro.initTemplate(); return ro; } } catch (e) {  }
    try { if (typeof ro.InitTemplate === "function") { ro.InitTemplate(); return ro; } } catch (e) {  }
    return ro;
}

function makeRo(mat, rect, threshold, matchMode) {
    if (!mat) return null;
    let ro = null;
    try {
        ro = RecognitionObject.TemplateMatch(mat, rect.x0, rect.y0, rectW(rect), rectH(rect));
    } catch (e) {
        try { ro = RecognitionObject.templateMatch(mat, rect.x0, rect.y0, rectW(rect), rectH(rect)); } catch (e2) { ro = null; }
    }
    if (!ro) return null;
    if (matchMode) setRoMatchMode(ro, matchMode);
    setRoThreshold(ro, threshold);
    return initRo(ro);
}

function matchIn(frame, ro) {
    if (!frame || !ro) return null;
    try {
        const res = frame.find(ro);
        if (!validRegion(res)) return null;
        return {
            x: num(res, ["x", "X"], 0),
            y: num(res, ["y", "Y"], 0),
            w: num(res, ["width", "Width", "w"], 0),
            h: num(res, ["height", "Height", "h"], 0),
            score: num(res, ["matchScore", "MatchScore", "score", "Score"], null)
        };
    } catch (e) {
        return null;
    }
}

async function pollOne(mat, rect, threshold, budgetMs, pollMs, matchMode, maxAttempts) {
    const t0 = Date.now();
    let ro = null;
    let frame = null;
    let last = null;
    const cap = (typeof maxAttempts === "number" && maxAttempts > 0) ? maxAttempts : Infinity;
    let tries = 0;
    try {
        ro = makeRo(mat, rect, threshold, matchMode);
        if (!ro) return null;
        for (;;) {
            tries++;
            dispose(frame);
            frame = captureOnce();
            last = matchIn(frame, ro);
            if (last) return last;
            const used = Date.now() - t0;
            if (tries >= cap) break;
            if (used >= budgetMs) break;
            await sleepMs(Math.min(pollMs, budgetMs - used));
        }
        return null;
    } finally {
        dispose(ro);
        dispose(frame);
    }
}

function cyclicDistance(fromIdx, toIdx) {
    const n = TABS.length;
    const right = ((toIdx - fromIdx) % n + n) % n;
    const left = ((fromIdx - toIdx) % n + n) % n;
    return (right <= left) ? { steps: right, dir: "right" } : { steps: left, dir: "left" };
}

function tabIndex(name) {
    return TABS.indexOf(name);
}

function truthy(v, def) {
    if (v === undefined || v === null) return def;
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    if (typeof v === "string") {
        const s = v.trim().toLowerCase();
        if (s === "true" || s === "1" || s === "是" || s === "yes") return true;
        if (s === "false" || s === "0" || s === "否" || s === "no" || s === "") return false;
    }
    return def;
}

function pick(obj, keys) {
    if (!obj) return undefined;
    for (let i = 0; i < keys.length; i++) {
        try {
            if (obj[keys[i]] !== undefined && obj[keys[i]] !== null) return obj[keys[i]];
        } catch (e) {  }
    }
    return undefined;
}

function normalizeParams(params) {
    const p = (params && typeof params === "object") ? params : {};
    const openRaw = pick(p, ["openBag", "openbag", "open", "open_bag"]);
    const targetRaw = pick(p, ["targetTab", "targettab", "tab", "target", "target_tab"]);
    let targetTab = null;
    if (typeof targetRaw === "string" && targetRaw.trim() !== "") targetTab = targetRaw.trim();
    else if (typeof targetRaw === "number" && isFinite(targetRaw)) targetTab = String(targetRaw);
    return {
        openBag: truthy(openRaw, true),
        targetTab: targetTab
    };
}

function assetExists(path) {
    try {
        if (typeof file.isExists === "function") return !!file.isExists(path);
    } catch (e) {  }
    return true;
}

function checkAssets() {
    const missingTab1 = [];
    const missingTab2 = [];
    const bagOk = assetExists(PATHS.bag);
    for (let i = 0; i < TABS.length; i++) {
        if (!assetExists(tab1Path(TABS[i]))) missingTab1.push(TABS[i]);
        if (!assetExists(tab2Path(TABS[i]))) missingTab2.push(TABS[i]);
    }
    const expireOk = assetExists(PATHS.expire);
    return { bagOk: bagOk, expireOk: expireOk, missingTab1: missingTab1, missingTab2: missingTab2 };
}

async function openBag(params) {
    const t0 = Date.now();
    const p = normalizeParams(params);

    if (!p.openBag) {
        return { ok: true, skipped: true, attempts: 0, elapsedMs: 0 };
    }

    const bagMat = loadTemplate(PATHS.bag);
    if (!bagMat) {
        return { ok: false, skipped: false, attempts: 0, elapsedMs: Date.now() - t0 };
    }

    const rounds = TIMING.bagOpenRounds;
    for (let round = 1; round <= rounds; round++) {
        let returned = false;
        try {
            if (typeof genshin !== "undefined" && genshin && typeof genshin.returnMainUi === "function") {
                await genshin.returnMainUi();
                returned = true;
            }
        } catch (e) {  }
        if (returned) await sleepMs(TIMING.afterReturnMainMs);

        keyPress("B");
        await sleepMs(TIMING.afterKeyPressBMs);

        const expire = await clearExpirePopup();

        const hit = await pollOne(bagMat, RECT.bag, THRESH.bag, TIMING.bagPollMs * TIMING.bagPollMax,
            TIMING.bagPollMs, MATCH_MODE.bag, TIMING.bagPollMax);
        if (hit) {
            await sleepMs(TIMING.afterBagConfirmedMs);
            return {
                ok: true, skipped: false, attempts: round, hit: hit,
                expireFound: expire.found, expireClicked: expire.clicked,
                elapsedMs: Date.now() - t0
            };
        }
    }

    return { ok: false, skipped: false, attempts: rounds, elapsedMs: Date.now() - t0 };
}

function detectTabOnce(frame) {
    let best = null;
    let ro = null;
    try {
        for (let i = 0; i < TABS.length; i++) {
            const mat = loadTemplate(tab1Path(TABS[i]));
            if (!mat) continue;
            dispose(ro);
            ro = makeRo(mat, RECT.tabStrip1, THRESH.tab1, MATCH_MODE.tab1);
            const hit = matchIn(frame, ro);
            if (!hit) continue;
            if (hit.score !== null && hit.score < THRESH.tab1) continue;
            if (best === null || (hit.score !== null && best.hit.score !== null && hit.score > best.hit.score)) {
                best = { name: TABS[i], index: i, hit: hit };
            }
        }
    } finally {
        dispose(ro);
    }
    return best;
}

async function detectTab() {
    const t0 = Date.now();
    const budget = TIMING.tabDetectTimeoutMs;
    const maxRounds = Math.max(1, Math.round(TIMING.tabDetectTimeoutMs / TIMING.tabDetectPollMs));
    let frame = null;
    let round = 0;
    try {
        for (;;) {
            round++;
            dispose(frame);
            frame = captureOnce();
            const best = detectTabOnce(frame);
            if (best) {
                return { name: best.name, index: best.index, hit: best.hit, elapsedMs: Date.now() - t0 };
            }
            if (round >= maxRounds) break;
            const used = Date.now() - t0;
            if (used >= budget) break;
            await sleepMs(Math.min(TIMING.tabDetectPollMs, budget - used));
        }
    } finally {
        dispose(frame);
    }
    return null;
}

async function verifyTarget(targetTab, budgetMs) {
    if (!loadTemplate(tab1Path(targetTab))) return null;
    const cap = Math.max(1, Math.ceil(budgetMs / TIMING.verifyPollMs));
    const t0 = Date.now();
    let frame = null;
    let round = 0;
    try {
        for (;;) {
            round++;
            dispose(frame);
            frame = captureOnce();
            const best = detectTabOnce(frame);
            if (best && best.name === targetTab) return best.hit;
            const used = Date.now() - t0;
            if (round >= cap || used >= budgetMs) break;
            await sleepMs(Math.min(TIMING.verifyPollMs, budgetMs - used));
        }
    } finally {
        dispose(frame);
    }
    return null;
}

async function clearExpirePopup() {
    const mat = loadTemplate(PATHS.expire);
    if (!mat) return { found: false, clicked: false };
    let frame = null;
    let ro = null;
    try {
        frame = captureOnce();
        ro = makeRo(mat, RECT.expire, THRESH.expire, MATCH_MODE.expire);
        if (!ro) return { found: false, clicked: false };
        const hit = matchIn(frame, ro);
        if (!hit) return { found: false, clicked: false };
        const cx = Math.round(hit.x + hit.w / 2);
        const cy = Math.round(hit.y + hit.h / 2);
        try { moveMouseTo(cx, cy); } catch (e) {  }
        click(cx, cy);
        await sleepMs(TIMING.afterExpireClickMs);
        return { found: true, clicked: true, x: cx, y: cy, score: hit.score };
    } catch (e) {
        return { found: false, clicked: false };
    } finally {
        dispose(ro);
        dispose(frame);
    }
}

async function clickPath(targetTab) {
    const mat = loadTemplate(tab2Path(targetTab));
    if (!mat) return null;
    const hit = await pollOne(mat, RECT.tabStrip2, THRESH.tab2, TIMING.tab2MatchMs, TIMING.verifyPollMs,
        MATCH_MODE.tab2, 2);
    if (!hit) return null;

    const cx = Math.round(hit.x + hit.w / 2);
    const cy = Math.round(hit.y + hit.h / 2);
    try {
        moveMouseTo(cx, cy);
    } catch (e) {  }
    click(cx, cy);
    await sleepMs(TIMING.afterClickMs);
    return { x: cx, y: cy, score: hit.score };
}

async function walkPath(currentTab, targetTab) {
    const from = tabIndex(currentTab);
    const to = tabIndex(targetTab);
    if (from < 0 || to < 0) return null;
    const d = cyclicDistance(from, to);
    const key = (d.dir === "right") ? "E" : "Q";
    if (d.steps === 0) {
        return { steps: 0, dir: d.dir, key: key };
    }
    for (let i = 1; i <= d.steps; i++) {
        keyPress(key);
        if (i < d.steps) await sleepMs(TIMING.afterWalkStepMs);
    }
    await sleepMs(TIMING.afterWalkStepMs);
    return { steps: d.steps, dir: d.dir, key: key };
}

async function switchTab(params, currentTab) {
    const p = normalizeParams(params);
    const targetTab = p.targetTab;

    if (targetTab === null) {
        return {
            ok: true, switched: false, method: "none",
            attempts: 0, steps: null, direction: null,
            currentTab: (currentTab && currentTab.name) || null
        };
    }
    if (TABS.indexOf(targetTab) < 0) {
        return { ok: false, code: "BAD_PARAM", attempts: 0 };
    }

    let cur = currentTab || null;
    const maxAttempts = TIMING.switchAttempts;
    let prevClickMatched = false;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (attempt > 1) {
            cur = await detectTab();
            if (!cur) {
                return { ok: false, code: "TAB_DETECT_FAILED", attempts: attempt };
            }
        }
        if (!cur) {
            return { ok: false, code: "TAB_DETECT_FAILED", attempts: attempt };
        }

        if (cur.name === targetTab) {
            return {
                ok: true, switched: false, method: "already",
                attempts: attempt, steps: 0, direction: null,
                currentTab: cur.name
            };
        }

        const clicked = prevClickMatched ? null : await clickPath(targetTab);
        let steps = null;
        let direction = null;

        if (clicked) {
            const v = await verifyTarget(targetTab, TIMING.verifyMs);
            if (v) {
                return {
                    ok: true, switched: true, method: "click",
                    attempts: attempt, steps: 0, direction: null,
                    currentTab: targetTab
                };
            }
            prevClickMatched = true;
            if (attempt < maxAttempts) {
                await sleepMs(TIMING.afterFailedVerifySettleMs);
            }
            continue;
        }

        const walk = await walkPath(cur.name, targetTab);
        if (walk) {
            steps = walk.steps;
            direction = walk.dir;
        }

        const v2 = await verifyTarget(targetTab, TIMING.verifyMs);
        if (v2) {
            return {
                ok: true, switched: true, method: "walk",
                attempts: attempt, steps: steps, direction: direction,
                currentTab: targetTab
            };
        }
    }

    return { ok: false, code: "TAB_SWITCH_FAILED", attempts: maxAttempts, targetTab: targetTab };
}

function checkResolution() {
    const host = hostResolution();
    if (host) {
        return { ok: true, matched: (host.w === BASE_W && host.h === BASE_H),
                 w: host.w, h: host.h, src: host.src };
    }
    let frame = null;
    try {
        frame = captureOnce();
        const sz = measure(frame);
        if (sz.w && sz.h) {
            return { ok: true, matched: (sz.w === BASE_W && sz.h === BASE_H),
                     w: sz.w, h: sz.h, src: "mat" };
        }
        return { ok: false, matched: false, w: sz.w, h: sz.h, src: "mat" };
    } finally {
        dispose(frame);
    }
}

function warnResolution() {
    try {
        if (typeof log === "undefined" || !log) return;
        const text = "当前运行分辨率不为 " + BASE_W + "×" + BASE_H + "，无法正常识别，结果不可靠！";
        if (typeof log.Error === "function") log.Error(text);
        else if (typeof log.error === "function") log.error(text);
    } catch (e) { }
}

async function openBagAndSwitchTab(params) {
    const p = normalizeParams(params);

    if (p.targetTab !== null && TABS.indexOf(p.targetTab) < 0) {
        return RESULT.BAD_PARAM;
    }

    if (hostMissing().length) {
        return RESULT.HOST_UNAVAILABLE;
    }

    const res = checkResolution();
    if (!res.ok) {
        return RESULT.BAD_RESOLUTION;
    }
    if (!res.matched) {
        warnResolution();
    }

    const assets = checkAssets();
    if (!assets.bagOk) {
        return RESULT.BAG_OPEN_FAILED;
    }

    const bag = await openBag(p);
    if (!bag.ok) {
        return RESULT.BAG_OPEN_FAILED;
    }

    const cur = await detectTab();
    if (!cur) {
        return RESULT.TAB_DETECT_FAILED;
    }

    const sw = await switchTab(p, cur);
    if (!sw.ok) {
        if (sw.code === "BAD_PARAM") return RESULT.BAD_PARAM;
        if (sw.code === "TAB_DETECT_FAILED") return RESULT.TAB_DETECT_FAILED;
        return RESULT.TAB_SWITCH_FAILED;
    }

    return RESULT.OK;
}

const __default = {
    openBagAndSwitchTab: openBagAndSwitchTab,
    clearExpirePopup: clearExpirePopup,
    openBag: openBag,
    detectTab: detectTab,
    switchTab: switchTab,
    cyclicDistance: cyclicDistance,
    normalizeParams: normalizeParams,
    checkAssets: checkAssets,
    listTabs: listTabs,
    clearTemplateCache: clearTemplateCache,
    TABS: TABS
};

return { TABS: TABS, RESULT: RESULT, clearTemplateCache: clearTemplateCache, listTabs: listTabs, cyclicDistance: cyclicDistance, tabIndex: tabIndex, normalizeParams: normalizeParams, checkAssets: checkAssets, openBag: openBag, detectTab: detectTab, switchTab: switchTab, openBagAndSwitchTab: openBagAndSwitchTab, default: __default };
};
__defs["cells.js"] = function (__req) {
const { CELLS, RESOLUTION, BATCH1 } = __req("config.js");
const { px, sleepMs, isCancelled, readMatBgrRect, DIAG } = __req("util.js");



 function scalerFor(sz) {
    const sx = sz.cols / RESOLUTION.baseW;
    const sy = sz.rows / RESOLUTION.baseH;
    return function (r) {
        return {
            x: Math.trunc(r.x * sx), y: Math.trunc(r.y * sy),
            w: Math.trunc(r.w * sx), h: Math.trunc(r.h * sy)
        };
    };
}

function findZones(mat, sz) {
    const zones = [];
    if (!mat) return zones;
    const toPx = scalerFor(sz);
    const p = toPx({ x: CELLS.probeX, y: 0, w: 1, h: 1 });
    const x = p.x;
    if (x < 0 || x >= sz.cols) {
        return zones;
    }
    const t = CELLS.strictColor;
    const k = sz.rows / RESOLUTION.baseH;
    const yA = Math.max(0, Math.round(CELLS.scanY0 * k));
    const yB = Math.min(sz.rows - 1, Math.round(CELLS.scanY1 * k));
    if (yB < yA) {
        return zones;
    }
    let aboveStrict = false;
    if (yA > 0) {
        const chUp = px(mat, yA - 1, x);
        aboveStrict = !!chUp && chUp[0] === t[0] && chUp[1] === t[1] && chUp[2] === t[2];
    }
    const colProbe = columnProbeRows(mat, yA, yB, x, k, aboveStrict, t);
    if (colProbe) return colProbe;
    let inRun = false, startBase = 0, lastBase = 0;
    let clippedAtStart = false;
    for (let yy = yA; yy <= yB; yy += 1) {
        const ch = px(mat, yy, x);
        const hit = !!ch && ch[0] === t[0] && ch[1] === t[1] && ch[2] === t[2];
        if (hit) {
            if (!inRun) {
                inRun = true;
                startBase = Math.round(yy / k);
                clippedAtStart = (yy === yA) && aboveStrict;
            }
            lastBase = Math.round(yy / k);
        } else if (inRun) {
            inRun = false;
            pushZone(zones, startBase, lastBase, clippedAtStart);
            clippedAtStart = false;
        }
    }
    if (inRun) pushZone(zones, startBase, lastBase, clippedAtStart);
    return zones;
}

const _COL_STATS = { fast: 0, slow: 0, why: "" };

function columnProbeStats() {
    return { fast: _COL_STATS.fast, slow: _COL_STATS.slow, why: _COL_STATS.why };
}

function columnProbeStatsReset() {
    _COL_STATS.fast = 0; _COL_STATS.slow = 0; _COL_STATS.why = "";
}

function columnProbeRows(mat, yA, yB, x, k, aboveStrict, t) {
    try {
        if (!BATCH1 || BATCH1.USE_COLUMN_PROBE !== true) { if (DIAG.on) _COL_STATS.slow++; _COL_STATS.why = "开关关闭"; return null; }
        const base = (yA > 0) ? (yA - 1) : yA;
        const nRows = yB - base + 1;
        if (nRows <= 0) { _COL_STATS.slow++; _COL_STATS.why = "行数<=0"; return null; }
        const rd = readMatBgrRect(mat, x, base, 1, nRows);
        if (!rd || !rd.ok || !rd.bgr) {
            _COL_STATS.slow++;
            _COL_STATS.why = "readMatBgrRect 失败：" + ((rd && rd.reason) ? rd.reason : "返回 null");
            return null;
        }
        if (rd.w !== 1 || rd.h !== nRows) {
            _COL_STATS.slow++;
            _COL_STATS.why = "尺寸不符：读到 " + rd.w + "x" + rd.h + "，期望 1x" + nRows;
            return null;
        }
        if (rd.bgr.length < nRows * 3) {
            _COL_STATS.slow++;
            _COL_STATS.why = "数据不足：" + rd.bgr.length + " < " + (nRows * 3);
            return null;
        }
        const zones = [];
        const bgr = rd.bgr;
        let inRun = false, startBase = 0, lastBase = 0, clippedAtStart = false;
        for (let yy = yA; yy <= yB; yy += 1) {
            const o = (yy - base) * 3;
            const hit = bgr[o] === t[0] && bgr[o + 1] === t[1] && bgr[o + 2] === t[2];
            if (hit) {
                if (!inRun) {
                    inRun = true;
                    startBase = Math.round(yy / k);
                    clippedAtStart = (yy === yA) && aboveStrict;
                }
                lastBase = Math.round(yy / k);
            } else if (inRun) {
                inRun = false;
                pushZone(zones, startBase, lastBase, clippedAtStart);
                clippedAtStart = false;
            }
        }
        if (inRun) pushZone(zones, startBase, lastBase, clippedAtStart);
        if (DIAG.on) _COL_STATS.fast++;      
        return zones;
    } catch (e) {
        _COL_STATS.slow++;
        _COL_STATS.why = "异常：" + ((e && e.message) ? e.message : String(e));
        return null;   
    }
}

function pushZone(zones, startBase, lastBase, clippedAtStart) {
    const len = lastBase - startBase + 1;
    if (len < CELLS.minZoneLen) return;
    if (clippedAtStart) {
        return;
    }
    zones.push({ y0: startBase, y1: lastBase, len: len });
}

async function findZonesSettled(sampleFn, opts) {
    const o = opts || {};
    const timeoutMs = (typeof o.timeoutMs === "number") ? o.timeoutMs : CELLS.settle.timeoutMs;
    const pollMs = (typeof o.pollMs === "number" && o.pollMs > 0) ? o.pollMs : CELLS.settle.pollMs;
    const minZones = (typeof o.minZones === "number" && o.minZones >= 1) ? o.minZones : 1;
    const t0 = Date.now();
    let tries = 0;
    let best = [];
    const mk = function (zones, settled, timedOut, cancelled) {
        return {
            zones: zones, tries: tries, elapsedMs: Date.now() - t0,
            settled: settled, timedOut: timedOut, cancelled: cancelled,
            bestZones: best.length
        };
    };
    for (;;) {
        if (isCancelled()) return mk([], false, false, true);
        tries++;
        const got = sampleFn();
        const zones = (got && Array.isArray(got.zones)) ? got.zones : [];
        if (zones.length > best.length) best = zones;
        if (zones.length >= minZones) return mk(zones, true, false, false);
        const used = Date.now() - t0;
        if (used >= timeoutMs) {
            return mk(best, false, true, false);
        }
        await sleepMs(Math.min(pollMs, timeoutMs - used));
    }
}

function rowOccupancy(mat, sz, y0) {
    const C = CELLS;
    const toPx = scalerFor(sz);
    const t = C.strictColor;
    const off = C.occupyXOffset;
    const py = toPx({ x: 0, y: y0, w: 1, h: 1 }).y;
    const out = [];
    for (let i = 0; i < C.columns.length; i++) {
        const p = toPx({ x: C.columns[i].l + off, y: 0, w: 1, h: 1 });
        const ch = px(mat, py, p.x);
        const occupied = !!ch && ch[0] === t[0] && ch[1] === t[1] && ch[2] === t[2];
        out.push({ col: i + 1, occupied: occupied, bgr: ch ? [ch[0], ch[1], ch[2]] : null });
    }
    return out;
}

function sampleProbeColumn(mat, sz, stride) {
    const st = (typeof stride === "number" && stride > 0) ? stride : 4;
    const t = CELLS.strictColor;
    const p = scalerFor(sz)({ x: CELLS.probeX, y: 0, w: 1, h: 1 });
    const x = p.x;
    if (x < 0 || x >= sz.cols) return null;
    const k = sz.rows / RESOLUTION.baseH;
    const yA = Math.max(0, Math.round(CELLS.scanY0 * k));
    const yB = Math.min(sz.rows - 1, Math.round(CELLS.scanY1 * k));
    const out = [];
    for (let y = yA; y <= yB; y += st) {
        const ch = px(mat, y, x);
        if (ch && ch[0] === t[0] && ch[1] === t[1] && ch[2] === t[2]) {
            out.push(t[0], t[1], t[2]);
        } else {
            out.push(0, 0, 0);
        }
    }
    return out;
}

function probeColumnSame(a, b) {
    if (!a || !b || a.length !== b.length || a.length === 0) return null;
    for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) return false; }
    return true;
}

return { findZones: findZones, columnProbeStats: columnProbeStats, columnProbeStatsReset: columnProbeStatsReset, findZonesSettled: findZonesSettled, rowOccupancy: rowOccupancy, sampleProbeColumn: sampleProbeColumn, probeColumnSame: probeColumnSame };
};
__defs["config.js"] = function (__req) {

const GRID = {
    cols: 8,
    rows: 4,
    cellOrigin: { x: 179.0, y: 196.5 },
    cellPitch: { x: 146.4, y: 175.0 }
};

const PAGER = {
    ticksPerRow: 9.72,
    tickIntervalMs: 10,
    tickBatchForSleep: 5,
    correctionInterval: 15,
    correctionAtPage: 1,
    maxTicksPerTurn: 200,
    minSettleMs: 100,
    preScrollHoverMs: 10,
    hoverX: 1135,
    hoverAltX: 254,
    hoverRow: 2,
    turnRetryCount: 1
};

const THUMB = {
    xBright: 1291,
    xDark: 1292,
    thr: 8,
    step: 5,
    top: { y0: 124, y1: 184, minHit: 4 },
    topArtifact: { y0: 181, y1: 211, minHit: 4 },
    bottom: { y0: 912, y1: 937, minHit: 5 },
    artifactTab: "圣遗物",
    hover: {
        x: 1288,
        y0: 918,
        y1: 937,
        step: 5,
        color: [216, 229, 236]
    }
};

const CELLS = {
    probeX: 125,
    scanY0: 231,
    scanY1: 950,
    strictColor: [220, 229, 233],
    minZoneLen: 20,
    occupyXOffset: 9,
    columns: [
        { l: 117, r: 239 },
        { l: 264, r: 386 },
        { l: 410, r: 532 },
        { l: 557, r: 679 },
        { l: 703, r: 825 },
        { l: 849, r: 971 },
        { l: 996, r: 1118 },
        { l: 1142, r: 1264 }
    ],
    digitInset: 25,
    digitTopRel: 3,
    digitBotRel: 23,
    tplInset: 31,
    tplBottomUp: 25,
    tplSize: 60,
    tplPad: 0,
    settle: {
        timeoutMs: 1000,
        pollMs: 100,
        minZones: 4
    },
    bottomSettleMs: 500
};

const DIGIT = {
    dir: "assets/背包扫描/物品数字",
    rounds: 3,
    maxThreshold: 0.95,
    minThreshold: 0.80,
    ocrThreshold: 0.85,
    maxDigits: 6,
    nmsOverlapPx: 2
};

const TWIN = {
    enabled: true,
    clickSettleMs: 150,
    ocrThreshold: 0.5
};

const RECORD = {
    root: "record"
};

const SPECIAL = {
    featurePath: "assets/背包扫描/名单/特殊物品特征.json",
    tplSize: 60,
    featSize: 30,
    minScore: 0.85,
    tieMargin: 0.10,
    tieHueL1: 0.18,
    drag: {
        x: 1288,
        startY: 930,
        steps: [
            { dy: 5 },
            { dy: 5 },
            { dy: 5 },
            { dy: 5 },
            { dy: 5 }
        ],
        hoverDelayMs: 10,
        pressDelayMs: 20,
        stepGapMs: 10,
        settleMs: 1,
        verifyRetry: 5,
        preCheckDelayMs: 101
    },
    currency: {
        enabled: true,
        digitDir: "assets/背包扫描/摩拉数字",
        plusTpl: "assets/背包扫描/原石+.png",
        plusThreshold: 0.85,
        searchRect: { x: 183, y: 1007, w: 299, h: 25 },
        regions: [
            { name: "原石", dx0: -160, dx1: -30, y: 1007, h: 26 },
            { name: "摩拉", dx0: 115, dx1: 285, y: 1007, h: 26 }
        ],
        threshold: 0.92,
        maxGapPx: 6
    }
};

const RESOLUTION = {
    baseW: 1920,
    baseH: 1080
};

const FILTER = {
    enabled: true,
    tab: "食物",
    px: [
        { y: 1023, x: 177 },
        { y: 1028, x: 177 }
    ],
    color: [85, 66, 59],
    clearBtn: { x: 177, y: 1023, times: 3, gapMs: 50 },
    blankClick: { x: 500, y: 1020, times: 2, gapMs: 50 }
};

const HOST_CROP = {
    enabled: true,
    bgrN: 6
};

const BATCH1 = {
    USE_BULK_CROP: true,
    USE_COLUMN_PROBE: true
};

const FAMILY_TRUST = {
    HUE_REL_FLOOR: 0.15,
    HUE_REL_RATIO: 2.0,

    DEGRADED_HIGH_SCORE: 0.99,

    enabled: true
};

const RISK_FLAG = {
    M1_MARGIN_BELOW: 1.0,     
    M2_MIN_DIST_ABOVE: 12,    
    enabled: true             
};

const STAR_BG = {
    dx: 8,
    dy: -10,
    minSat: 0.10,
    hueBands: [
        { lv: 4, min: 245, max: 300 },  
        { lv: 3, min: 190, max: 235 },  
        { lv: 2, min: 125, max: 175 },  
        { lv: 1, min: 15,  max: 75 }    
    ],
    methodName: "star-bg-hue"
};

const MAE_REGION = {
    mode: "down",
    size: 6,
    offsetY: null,    
    offsetX: null,
    familyRegion: null
};

const GARBAGE_MAE_FLOOR = 18;

return { GRID: GRID, PAGER: PAGER, THUMB: THUMB, CELLS: CELLS, DIGIT: DIGIT, TWIN: TWIN, RECORD: RECORD, SPECIAL: SPECIAL, RESOLUTION: RESOLUTION, FILTER: FILTER, HOST_CROP: HOST_CROP, BATCH1: BATCH1, FAMILY_TRUST: FAMILY_TRUST, RISK_FLAG: RISK_FLAG, STAR_BG: STAR_BG, MAE_REGION: MAE_REGION, GARBAGE_MAE_FLOOR: GARBAGE_MAE_FLOOR };
};
__defs["cursor.js"] = function (__req) {

const SCREEN_MIN_MEAN_SCORE = 0.85;

function screenIsPlausible(scores, opts) {
    const o = opts || {};
    const thr = (typeof o.minMean === "number") ? o.minMean : SCREEN_MIN_MEAN_SCORE;
    const arr = Array.isArray(scores) ? scores.filter(function (v) { return typeof v === "number"; }) : [];
    if (!arr.length) return { plausible: false, meanScore: null, reason: "没有有效得分" };
    let s = 0;
    for (const v of arr) s += v;
    const mean = s / arr.length;
    return {
        plausible: mean >= thr,
        meanScore: Math.round(mean * 10000) / 10000,
        reason: (mean >= thr) ? "" : ("整屏平均得分 " + mean.toFixed(3) + " < " + thr + " —— 疑似非本页签内容屏")
    };
}

return { screenIsPlausible: screenIsPlausible };
};
__defs["digits.js"] = function (__req) {
const { DIGIT } = __req("config.js");
const { loadMat, makeTemplateRo, makeOcrRo, findAll, disposeRo } = __req("util.js");



let digitMats = null;

let loadStatus = null;

function loadDigitTemplates() {
    if (digitMats) return loadStatus;
    digitMats = new Array(10).fill(null);
    const missing = [];
    for (let d = 0; d <= 9; d++) {
        const p = DIGIT.dir + "/" + d + ".png";
        const m = loadMat(p);
        if (!m) { missing.push(d); continue; }
        digitMats[d] = m;
    }
    loadStatus = { ok: missing.length === 0, missing: missing, count: 10 - missing.length };
    return loadStatus;
}

 function overlaps(a, b, maxOverlap) {
    const xOverlap = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const yOverlap = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return xOverlap > maxOverlap && yOverlap > maxOverlap;
}

 function reduceCandidates(all, opts) {
    const o = opts || {};
    const maxDigits = (typeof o.maxDigits === "number") ? o.maxDigits : DIGIT.maxDigits;
    const overlapPx = (typeof o.nmsOverlapPx === "number") ? o.nmsOverlapPx : DIGIT.nmsOverlapPx;
    const out = { value: null, adopted: [], ambiguous: false, reason: "", digits: "" };
    if (!all || !all.length) { out.reason = "无候选"; return out; }
    const adopted = [], rejected = [];
    for (let c = 0; c < all.length; c++) {
        const cand = all[c];
        let dup = false;
        for (let a = 0; a < adopted.length; a++) {
            if (overlaps(cand, adopted[a], overlapPx)) { dup = true; break; }
        }
        if (dup) rejected.push(cand); else adopted.push(cand);
    }
    for (let r = 0; r < rejected.length && !out.ambiguous; r++) {
        for (let a2 = 0; a2 < adopted.length; a2++) {
            if (overlaps(rejected[r], adopted[a2], overlapPx) &&
                rejected[r].digit !== adopted[a2].digit) {
                out.ambiguous = true;
                break;
            }
        }
    }
    if (adopted.length === 0) { out.reason = "全部被去重"; return out; }
    adopted.sort(function (p, q) { return p.x - q.x; });
    if (adopted.length > maxDigits) {
        out.reason = "切出 " + adopted.length + " 个字符，超过 " + maxDigits + " 位上限";
        return out;
    }
    let value = 0;
    const ds = [];
    for (let j = 0; j < adopted.length; j++) {
        value = value * 10 + adopted[j].digit;
        ds.push(String(adopted[j].digit));
    }
    out.value = value;
    out.digits = ds.join("");
    out.adopted = adopted.map(function (it) { return { d: it.digit, x: it.x, thr: it.thr }; });
    return out;
}

 function matchDigits(frame, roi, opts) {
    const o = opts || {};
    loadDigitTemplates();
    const out = {
        value: null, adopted: [], candidates: 0, ambiguous: false,
        reason: "", thresholds: []
    };
    if (!frame || !roi) { out.reason = "传参为空"; return out; }
    if (!(roi.w >= 6) || !(roi.h >= 8)) { out.reason = "roi 过小（" + roi.w + "×" + roi.h + "）"; return out; }
    if (!(roi.x >= 0) || !(roi.y >= 0)) { out.reason = "roi 坐标非法（" + roi.x + "," + roi.y + "）"; return out; }
    const rounds = Math.max(1, o.rounds || DIGIT.rounds);
    const maxT = (typeof o.maxThreshold === "number") ? o.maxThreshold : DIGIT.maxThreshold;
    const minT = (typeof o.minThreshold === "number") ? o.minThreshold : DIGIT.minThreshold;
    const thrs = [];
    for (let k = 0; k < rounds; k++) {
        thrs.push(maxT - (maxT - minT) * k / Math.max(rounds - 1, 1));
    }
    for (let k = 0; k < thrs.length; k++) out.thresholds.push(Math.round(thrs[k] * 1000) / 1000);
    const lowest = thrs[thrs.length - 1];
    const ros = [];
    for (let d = 0; d <= 9; d++) {
        if (!digitMats[d]) continue;
        const ro = makeTemplateRo(digitMats[d], roi.x, roi.y, roi.w, roi.h, lowest);
        if (ro) ros.push({ digit: d, ro: ro });
    }
    if (ros.length === 0) { out.reason = "没有可用数字模板"; return out; }
    const all = [];
    const perDigit = [];
    try {
        for (let i = 0; i < ros.length; i++) {
            const hits = findAll(frame, ros[i].ro);
            const row = [];
            for (let h = 0; h < hits.length; h++) {
                row.push({
                    digit: ros[i].digit,
                    x: hits[h].x, y: hits[h].y, w: hits[h].w, h: hits[h].h,
                    score: hits[h].score
                });
            }
            perDigit.push(row);
        }
    } finally {
        for (let i = 0; i < ros.length; i++) disposeRo(ros[i].ro);
    }
    for (let k = 0; k < thrs.length; k++) {
        const thr = thrs[k];
        for (let i = 0; i < perDigit.length; i++) {
            const row = perDigit[i];
            for (let h = 0; h < row.length; h++) {
                if (!(row[h].score >= thr)) continue;
                all.push({
                    digit: row[h].digit,
                    x: row[h].x, y: row[h].y, w: row[h].w, h: row[h].h,
                    score: row[h].score,
                    thr: Math.round(thr * 1000) / 1000
                });
            }
        }
    }
    out.candidates = all.length;
    const red = reduceCandidates(all, o);
    out.ambiguous = red.ambiguous;
    out.value = red.value;
    out.adopted = red.adopted;
    out.reason = red.reason;
    return out;
}

 function ocrValue(frame, roi, opts) {
    const o = opts || {};
    const res = { value: null, text: "", raw: [], region: null };
    if (!frame || !roi) return res;
    const thr = (typeof o.ocrThreshold === "number") ? o.ocrThreshold : DIGIT.ocrThreshold;
    const tries = [
        { x: roi.x, y: roi.y, w: roi.w, h: roi.h },
        { x: roi.x + 3, y: roi.y, w: Math.max(10, roi.w - 6), h: roi.h }
    ];
    for (let t = 0; t < tries.length; t++) {
        const r = tries[t];
        const ro = makeOcrRo(r.x, r.y, r.w, r.h, thr);
        if (!ro) continue;
        let hits = [];
        try {
            hits = findAll(frame, ro);
        } catch {
            hits = [];
        } finally {
            disposeRo(ro);
        }
        const counter = {};
        let best = "", bestN = 0;
        for (let i = 0; i < hits.length; i++) {
            const txt = String(hits[i].text === undefined || hits[i].text === null ? "" : hits[i].text).trim();
            if (!txt) continue;
            res.raw.push(txt);
            counter[txt] = (counter[txt] || 0) + 1;
            if (counter[txt] > bestN) { bestN = counter[txt]; best = txt; }
        }
        const digits = best.replace(/[^0-9]/g, "");
        if (digits.length > 0) {
            const v = parseInt(digits, 10);
            if (isFinite(v)) {
                res.value = v;
                res.text = best;
                res.region = r;
                return res;
            }
        }
    }
    return res;
}

function readCount(frame, roi, opts) {
    const o = opts || {};
    let tpl = null;
    try {
        tpl = matchDigits(frame, roi, o);
    } catch (e) {
        tpl = {
            value: null, reason: "异常：" + ((e && e.message) ? e.message : e),
            candidates: 0, ambiguous: false, adopted: [], thresholds: []
        };
    }
    if (tpl.value !== null && !tpl.ambiguous) {
        return {
            value: tpl.value, via: "digit-template", template: tpl, ocr: null,
            ambiguous: false, candidates: tpl.candidates, note: ""
        };
    }
    let ocr = null;
    try {
        ocr = ocrValue(frame, roi, o);
    } catch (e) {
        ocr = { value: null, text: "", raw: [], error: (e && e.message) ? e.message : String(e) };
    }
    if (ocr && ocr.value !== null) {
        return {
            value: ocr.value, via: "ocr", template: tpl, ocr: ocr,
            ambiguous: false, candidates: tpl.candidates,
            note: (tpl.value !== null)
                ? ("模板歧义 → OCR 复核出 " + ocr.value)
                : ("模板无候选 → OCR 出 " + ocr.value)
        };
    }
    if (tpl.value !== null) {
        return {
            value: tpl.value, via: "digit-template(歧义)", template: tpl, ocr: ocr,
            ambiguous: true, candidates: tpl.candidates,
            note: "多候选歧义且 OCR 未复核成功（" + tpl.reason + "）"
        };
    }
    return {
        value: null, via: null, template: tpl, ocr: ocr,
        ambiguous: false, candidates: tpl.candidates,
        note: "模板与 OCR 均未识别（" + (tpl.reason || "?") + "）"
    };
}

return { loadDigitTemplates: loadDigitTemplates, readCount: readCount };
};
__defs["features.js"] = function (__req) {

function satMean(bgr) {
    if (!bgr || bgr.length < 3) return null;
    let s = 0, n = 0;
    for (let i = 0; i < bgr.length; i += 3) {
        const B = bgr[i], G = bgr[i + 1], R = bgr[i + 2];
        const mx = B > G ? (B > R ? B : R) : (G > R ? G : R);
        const mn = B < G ? (B < R ? B : R) : (G < R ? G : R);
        s += mx ? (mx - mn) / mx : 0;
        n++;
    }
    return n ? s / n : null;
}

function ncc(a, b) {
    const n = a.length;
    if (n !== b.length || n === 0) return 0;
    let ma = 0, mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n; mb /= n;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) {
        const x = a[i] - ma, y = b[i] - mb;
        num += x * y; da += x * x; db += y * y;
    }
    if (da <= 1e-9 || db <= 1e-9) return 0;
    return num / Math.sqrt(da * db);
}

function mae(a, b) {
    const n = a.length;
    if (n !== b.length || n === 0) return 255;
    let s = 0;
    for (let i = 0; i < n; i++) { const d = a[i] - b[i]; s += d < 0 ? -d : d; }
    return s / n;
}

function desatBgr(bgr, k) {
    const kk = (typeof k === "number" && k >= 0 && k <= 1) ? k : 0.50;
    const n = bgr.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i += 3) {
        const b = bgr[i], g = bgr[i + 1], r = bgr[i + 2];
        const L = 0.114 * b + 0.587 * g + 0.299 * r;
        out[i] = (1 - kk) * b + kk * L;
        out[i + 1] = (1 - kk) * g + kk * L;
        out[i + 2] = (1 - kk) * r + kk * L;
    }
    return out;
}

function toFloatBgr(bgr) {
    const n = bgr.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = bgr[i];
    return out;
}

 const HUE_BINS = 18;
 const HUE_MIN_SAT = 0.40;

 const HUE_MIN_VALID = 8;

function hueHistogram(bgr, w, h, opts) {
    const o = opts || {};
    const bins = (typeof o.bins === "number" && o.bins > 0) ? o.bins : HUE_BINS;
    const minSat = (typeof o.minSat === "number") ? o.minSat : HUE_MIN_SAT;
    const minValid = (typeof o.minValid === "number") ? o.minValid : HUE_MIN_VALID;
    const bad = function (reason, total) {
        return { ok: false, hist: null, total: (typeof total === "number" ? total : 0), reason: reason };
    };
    if (!bgr || bgr.length !== w * h * 3) return bad("bgr 长度 " + (bgr ? bgr.length : 0) + " ≠ " + w + "*" + h + "*3");
    const hist = new Array(bins).fill(0);
    let total = 0;
    const n = w * h;
    for (let p = 0, i = 0; p < n; p++, i += 3) {
        const b = bgr[i], g = bgr[i + 1], r = bgr[i + 2];
        const mx = (r > g) ? (r > b ? r : b) : (g > b ? g : b);
        const mn = (r < g) ? (r < b ? r : b) : (g < b ? g : b);
        const d = mx - mn;
        if (mx === 0) continue;
        const s = d / mx;
        if (s <= minSat) continue;
        let hue;
        if (mx === r) hue = ((g - b) / d) % 6;
        else if (mx === g) hue = (b - r) / d + 2;
        else hue = (r - g) / d + 4;
        hue *= 60;
        if (hue < 0) hue += 360;
        let bin = Math.floor(hue / 360 * bins);
        if (bin < 0) bin = 0;
        if (bin >= bins) bin = bins - 1;
        hist[bin]++;
        total++;
    }
    if (total < minValid) return bad("饱和像素过少（" + total + " < " + minValid + "）", total);
    const norm = new Array(bins);
    for (let i = 0; i < bins; i++) norm[i] = hist[i] / total;
    return { ok: true, hist: norm, total: total, reason: "" };
}

function l1(a, b) {
    if (!a || !b || a.length !== b.length) return 2;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s;
}

 const STAR_STEP = 19.2;

function starLevel(count) {
    if (typeof count !== "number") return null;
    return Math.round((count - 1) / STAR_STEP);
}
 const SPARKLE_MIN_HITS = 6;

 const SPARK_DX0 = 19, SPARK_DX1 = 21;

 const SPARK_DY0 = -77, SPARK_DY1 = -75;

function probeSparkle(bgr, w, h, colL, y0) {
    if (!bgr) return { hit: false, rSum: 0, count: 0, reason: "无数据" };
    let count = 0;
    const pts = [];
    for (let dy = SPARK_DY0; dy <= SPARK_DY1; dy++) {
        const y = y0 + dy;
        if (y < 0 || y >= h) return { hit: false, rSum: 0, count: 0, reason: "y 越界：" + y };
        for (let dx = SPARK_DX0; dx <= SPARK_DX1; dx++) {
            const x = colL + dx;
            if (x < 0 || x >= w) return { hit: false, rSum: 0, count: 0, reason: "x 越界：" + x };
            const r = bgr[(y * w + x) * 3 + 2];
            pts.push(r);
            if (r === 255) count++;
        }
    }
    return { hit: count >= SPARKLE_MIN_HITS, rSum: pts.reduce(function (a, v) { return a + v; }, 0), count: count, reason: "" };
}

function downBgr(bgr, src, dst) {
    if (!bgr || src === dst) {
        const n = bgr.length;
        const o = new Float32Array(n);
        for (let i = 0; i < n; i++) o[i] = bgr[i];
        return o;
    }
    const step = src / dst;
    const out = new Float32Array(dst * dst * 3);
    for (let by = 0; by < dst; by++) {
        const y0 = Math.floor(by * step);
        const y1 = Math.max(y0 + 1, Math.floor((by + 1) * step));
        for (let bx = 0; bx < dst; bx++) {
            const x0 = Math.floor(bx * step);
            const x1 = Math.max(x0 + 1, Math.floor((bx + 1) * step));
            for (let ch = 0; ch < 3; ch++) {
                let s = 0, c = 0;
                for (let y = y0; y < y1; y++) {
                    const base = (y * src + x0) * 3 + ch;
                    for (let x = x0; x < x1; x++) s += bgr[base + (x - x0) * 3];
                    c += (x1 - x0);
                }
                out[(by * dst + bx) * 3 + ch] = c ? s / c : 0;
            }
        }
    }
    return out;
}

return { satMean: satMean, ncc: ncc, mae: mae, desatBgr: desatBgr, toFloatBgr: toFloatBgr, HUE_BINS: HUE_BINS, HUE_MIN_SAT: HUE_MIN_SAT, hueHistogram: hueHistogram, l1: l1, starLevel: starLevel, SPARKLE_MIN_HITS: SPARKLE_MIN_HITS, probeSparkle: probeSparkle, downBgr: downBgr };
};
__defs["geom.js"] = function (__req) {
const { RESOLUTION } = __req("config.js");


function makeScaler(gameW, gameH) {
    const sx = gameW / RESOLUTION.baseW;
    const sy = gameH / RESOLUTION.baseH;
    return {
        scaleX: sx,
        scaleY: sy,
        gameW,
        gameH,
        x: (bx) => bx * sx,
        y: (by) => by * sy,
        xi: (bx) => Math.trunc(bx * sx),
        yi: (by) => Math.trunc(by * sy),
        rect: (r) => ({
            x: Math.trunc(r.x * sx),
            y: Math.trunc(r.y * sy),
            w: Math.trunc(r.w * sx),
            h: Math.trunc(r.h * sy)
        }),
        invX: (px) => (sx ? px / sx : px),
        invY: (py) => (sy ? py / sy : py),
        factorX: () => sx,
        factorY: () => sy,
        isBase: () => sx === 1 && sy === 1
    };
}

function identityScaler() {
    return makeScaler(RESOLUTION.baseW, RESOLUTION.baseH);
}

function clampRect(r, w, h) {
    const x0 = Math.max(0, Math.min(Math.floor(r.x), w));
    const y0 = Math.max(0, Math.min(Math.floor(r.y), h));
    const x1 = Math.max(0, Math.min(Math.ceil(r.x + r.w), w));
    const y1 = Math.max(0, Math.min(Math.ceil(r.y + r.h), h));
    if (x1 <= x0 || y1 <= y0) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

return { makeScaler: makeScaler, identityScaler: identityScaler, clampRect: clampRect };
};
__defs["goodout.js"] = function (__req) {

function cellScoreText(c) {
    return (typeof c.score === "number") ? ("一级得分 " + c.score) : "无一级得分";
}

function isWeakCell(c) {
    return !!(c && c.weak === true);
}

function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

function formatLocalTime(d) {
    const dt = d || new Date();
    return dt.getFullYear() + "-" + pad2(dt.getMonth() + 1) + "-" + pad2(dt.getDate()) +
        " " + pad2(dt.getHours()) + ":" + pad2(dt.getMinutes()) + ":" + pad2(dt.getSeconds());
}

function rowKey(rows, sc, rw) {
    const arr = rows.get(sc + "|" + rw);
    if (!arr || arr.length < 2) return null;
    const seq = arr.slice().sort(function (a, b) { return a.col - b.col; });
    return seq.map(function (c) { return c.col + ":" + c.name; }).join("\u0001");
}

function findOverlapRows(list) {
    const rows = new Map();
    let maxScreen = -1;
    for (const c of list) {
        if (!c || !c.name || typeof c.screen !== "number" || typeof c.row !== "number") continue;
        if (c.screen > maxScreen) maxScreen = c.screen;
        const k = c.screen + "|" + c.row;
        if (!rows.has(k)) rows.set(k, []);
        rows.get(k).push(c);
    }
    const drop = new Set();
    if (maxScreen < 1) return drop;
    for (let sc = 1; sc <= maxScreen; sc++) {
        const usedPrev = new Set();
        for (let rw = 0; rw < 4; rw++) {
            const cur = rowKey(rows, sc, rw);
            if (cur === null) continue;
            for (let rwPrev = 0; rwPrev < 4; rwPrev++) {
                if (usedPrev.has(rwPrev)) continue;
                const prev = rowKey(rows, sc - 1, rwPrev);
                if (prev === null || prev !== cur) continue;
                usedPrev.add(rwPrev);
                for (const c of rows.get(sc + "|" + rw)) {
                    drop.add(c.screen + "|" + c.row + "|" + c.col);
                }
                break;
            }
        }
    }
    return drop;
}

function scanNeighbors(list, idx) {
    const prev = (idx > 0 && list[idx - 1] && list[idx - 1].name) ? list[idx - 1].name : null;
    const next = (idx + 1 < list.length && list[idx + 1] && list[idx + 1].name) ? list[idx + 1].name : null;
    return { prev: prev, next: next };
}

function namedNeighbors(list, idx) {
    let prev = null;
    for (let i = idx - 1; i >= 0; i--) {
        if (list[i] && list[i].name) { prev = list[i].name; break; }
    }
    let next = null;
    for (let i = idx + 1; i < list.length; i++) {
        if (list[i] && list[i].name) { next = list[i].name; break; }
    }
    return { prev: prev, next: next };
}

function reasonCodeOf(c) {
    if (!c) return "NO_CANDIDATE";
    if (c.uncertainReason) return c.uncertainReason;
    if (c.garbage) return "GARBAGE_CELL";
    if (c.decidedBy === "family" || c.stage2) return "FAMILY_UNDECIDED";
    return "NO_CANDIDATE";
}

function summarizeCells(cells) {
    const unknown = [];
    const plain = Array.isArray(cells) ? cells : [];
    const drop = findOverlapRows(plain);
    const list = [];
    for (const c of plain) {
        if (!c) { list.push(c); continue; }
        if (drop.has(c.screen + "|" + c.row + "|" + c.col)) continue;
        list.push(c);
    }
    const byName = new Map();
    const occ = new Map();
    let seq = 0;
    let weak = 0;
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c || c.method === "empty") continue;

        if (c.uncertain === true) {
            const nbU = namedNeighbors(list, i);
            unknown.push({
                screen: c.screen, row: c.row, col: c.col, y0: c.y0,
                prevName: nbU.prev, nextName: nbU.next,
                weakType: "不确定",
                weakName: c.name || "",
                weakScore: (typeof c.score === "number") ? c.score : null,
                count: (typeof c.count === "number" && c.count > 0) ? c.count : null,
                reasonCode: reasonCodeOf(c),
                coarseScore: (typeof c.coarseScore === "number") ? c.coarseScore : null,
                margin: (typeof c.margin === "number") ? c.margin : null,
                decidedBy: c.decidedBy || null,
                familyId: c.familyId || null,
                note: c.note || ("不确定（" + reasonCodeOf(c) + "）")
            });
            continue;
        }

        if (isWeakCell(c)) {
            weak++;
            const nb = namedNeighbors(list, i);
            unknown.push({ screen: c.screen, row: c.row, col: c.col, y0: c.y0,
                prevName: nb.prev, nextName: nb.next,
                weakType: "弱匹配", weakName: c.weakName || c.name || "", weakScore: c.score,
                count: (typeof c.count === "number" && c.count > 0) ? c.count : null,
                note: "弱匹配（" + cellScoreText(c) + "），原判 " + (c.weakName || c.name) + " 不采信" });
            continue;
        }
        if (!c.name) {
            const nb = namedNeighbors(list, i);
            unknown.push({ screen: c.screen, row: c.row, col: c.col, y0: c.y0,
                prevName: nb.prev, nextName: nb.next,
                weakType: "无候选", weakName: "", weakScore: null,
                count: (typeof c.count === "number" && c.count > 0) ? c.count : null,
                note: "一级无候选" });
            continue;
        }
        const cnt = (typeof c.count === "number" && c.count > 0) ? c.count : null;
        if (!occ.has(c.name)) occ.set(c.name, []);
        occ.get(c.name).push({ index: i, count: cnt });
        const cur = byName.get(c.name) || {
            "材料": c.name,
            "数量": cnt,
            "本次识别到": true,
            "首次序号": seq++
        };
        if (cur["数量"] === null && cnt !== null) cur["数量"] = cnt;
        byName.set(c.name, cur);
    }
    const out = [];
    for (const v of byName.values()) out.push(v);
    out.sort(function (a, b) { return a["首次序号"] - b["首次序号"]; });
    return { items: out, unknown: unknown, occ: occ, list: list, weak: weak };
}

function buildOutput(ctx) {
    const o = ctx || {};
    const pages = Array.isArray(o.pages) ? o.pages : [];
    const 分类 = {};
    const 未识别 = [];
    const 摘要 = [];
    const 异常重复 = [];
    for (const p of pages) {
        const s = summarizeCells(p.items);
        分类[p.page] = s.items;
        if (Array.isArray(p.currency) && p.currency.length) {
            let seq = s.items.length;
            for (const c of p.currency) {
                s.items.push({
                    "材料": c.name,
                    "数量": (c.value === null || c.value === undefined) ? null : c.value,
                    "本次识别到": true,
                    "首次序号": Number.MAX_SAFE_INTEGER - 1000 + (seq++)
                });
            }
        }
        for (const [nm, hits] of s.occ) {
            if (hits.length < 2) continue;
            const spots = [];
            for (const h of hits) {
                const nb = scanNeighbors(s.list, h.index);
                spots.push({
                    "页签": p.page,
                    "数量": h.count,
                    "位于": (nb.prev ? "「" + nb.prev + "」后" : "最前") +
                            (nb.next ? "，「" + nb.next + "」前" : "，最后")
                });
            }
            异常重复.push({ "物品": nm, "出现次数": hits.length, "位置": spots });
        }
        if (!p.sparse && Array.isArray(p.candidates) && p.candidates.length) {
            const got = new Set(s.items.map(function (it) { return it["材料"]; }));
            const seenZ = new Set();
            for (const name of p.candidates) {
                if (typeof name !== "string" || !name) continue;
                if (got.has(name) || seenZ.has(name)) continue;
                seenZ.add(name);
                s.items.push({
                    "材料": name,
                    "数量": 0,
                    "本次识别到": false,
                    "首次序号": Number.MAX_SAFE_INTEGER
                });
            }
        }
        let 扫到 = 0;
        let 条目数 = 0;
        for (const it of s.items) {
            条目数++;
            if (it["本次识别到"]) 扫到++;
        }
        const totalN = (typeof p.targetTotal === "number" && p.targetTotal > 0)
            ? p.targetTotal
            : 条目数;
        摘要.push({
            page: p.page, count: 扫到, total: totalN
        });
        if (!p.sparse) {
            for (const u of s.unknown) {
                const weakOne = !!(u && u.weakType === "弱匹配");
                未识别.push({
                    "分类": p.page,
                    "屏": (u && typeof u.screen === "number") ? u.screen : null,
                    "行": u ? u.row : null,
                    "列": u ? u.col : null,
                    "y0": u ? u.y0 : null,
                    "前一物品": (u && u.prevName) ? u.prevName : null,
                    "后一物品": (u && u.nextName) ? u.nextName : null,
                    "数量": (u && typeof u.count === "number") ? u.count : null,
                    "类型": (u && u.reasonCode) ? "不确定" : (weakOne ? "弱匹配" : "无候选"),
                    "原判": weakOne ? (u.weakName || "") : "",
                    "得分": weakOne ? u.weakScore : null,
                    "原因码": (u && u.reasonCode) ? u.reasonCode : null,
                    "一级得分": (u && typeof u.coarseScore === "number") ? u.coarseScore : null,
                    "裕度": (u && typeof u.margin === "number") ? u.margin : null,
                    "判定层": (u && u.decidedBy) ? u.decidedBy : null,
                    "族": (u && u.familyId) ? u.familyId : null,
                    "备注": u ? (u.note || "一级无候选") : "空记录"
                });
            }
        }
    }
    return {
        扫描时间: o.startedAt || formatLocalTime(new Date()),
        耗时秒: Math.round((o.elapsedMs || 0) / 100) / 10,
        摘要: 摘要,
        异常重复: 异常重复,
        异常未识别: 未识别,
        分类: 分类,
        未识别: 未识别,
        问题: (o.problems && o.problems.length) ? o.problems : []
    };
}

function buildApiOutput(out) {
    const src = (out && out.分类 && typeof out.分类 === "object") ? out.分类 : {};
    const 分类 = {};
    const 识别 = {};
    for (const page of Object.keys(src)) {
        const arr = Array.isArray(src[page]) ? src[page] : [];
        const list = [];
        const gotNames = [];
        for (const it of arr) {
            const name = (it && typeof it["材料"] === "string") ? it["材料"] : "";
            if (!name) continue;
            const n = (typeof it["数量"] === "number" && isFinite(it["数量"])) ? it["数量"] : 0;
            list.push(name + " " + n);
            if (it["本次识别到"] === true) gotNames.push(name);
        }
        分类[page] = list;
        识别[page] = gotNames;
    }
    return { 分类: 分类, 识别: 识别 };
}

function buildTextReport(out, watched) {
    const L = [];
    L.push("背包扫描结果");
    L.push("==============");
    L.push("时间：" + out.扫描时间 + "   耗时：" + out.耗时秒 + "s");
    L.push("");
    const wl = watchedLines(watched);
    if (wl.length) {
        L.push("关注材料：");
        for (const x of wl) L.push(x);
        L.push("");
    }
    pushAnomalies(L, out);
    L.push("统计：");
    for (const s of (out.摘要 || [])) {
        L.push("  " + s.page + "  " + s.count + " 种");
    }
    L.push("");
    if (out.问题 && out.问题.length) {
        L.push("【问题】" + out.问题.length + " 条");
        for (const x of out.问题.slice(0, 30)) L.push("  · " + x);
        L.push("");
    }
    for (const page of Object.keys(out.分类)) {
        const arr = out.分类[page];
        const sum = (out.摘要 || []).filter(function (x) { return x.page === page; })[0];
        const gotN = sum ? sum.count : arr.length;
        const totN = (sum && sum.total !== undefined) ? sum.total : arr.length;
        L.push("【" + page + "】" + gotN + "/" + totN + " 种");
        for (const it of arr) {
            L.push("  " + it["材料"] + " ×" + (it["数量"] === null ? "?" : it["数量"]));
        }
        L.push("");
    }

    return L.join("\n");
}

function spotText(u) {
    const prev = u["前一物品"];
    const next = u["后一物品"];
    const pos = (prev ? "「" + prev + "」后" : "最前") +
        (next ? "，「" + next + "」前" : "，最后");
    const n = u["数量"];
    return u["分类"] + "：" + pos + " ×" + ((typeof n === "number") ? n : "?");
}

function anomalyLines(out) {
    const L = [];
    if (out.异常未识别 && out.异常未识别.length) {
        L.push("这些格子物品未能成功识别，可能是模板库尚未包含它们，请更新脚本或等待作者更新：");
        L.push("  「未识别」");
        for (const u of out.异常未识别) L.push("      " + spotText(u));
        L.push("");
    }
    if (out.异常重复 && out.异常重复.length) {
        L.push("【异常重复】" + out.异常重复.length + " 组，同一物品在背包内出现多次，可能存在脚本未收录物品导致误识别，请更新脚本或等待作者更新：");
        for (const d of out.异常重复) {
            L.push("  " + d["物品"] + " ×" + d["出现次数"]);
            for (const sp of d["位置"]) {
                const n0 = (typeof sp["数量"] === "number") ? (" ×" + sp["数量"]) : "";
                L.push("      " + sp["页签"] + "：" + sp["位于"] + n0);
            }
        }
        L.push("");
    }
    return L;
}

function pushAnomalies(L, out) {
    const add = anomalyLines(out);
    if (!add.length) return;
    for (const x of add) L.push(x);
}

function watchedLines(watched) {
    const L = [];
    if (!Array.isArray(watched)) return L;
    for (const w of watched) {
        const name = (w && typeof w.name === "string") ? w.name : "";
        if (!name) continue;
        let qty;
        if (w.found === false) qty = "未扫到";
        else qty = ((typeof w.count === "number" && isFinite(w.count)) ? String(w.count) : "?");
        L.push("  " + name + " ×" + qty);
    }
    return L;
}

const HISTORY_MAX = 30;
const HISTORY_HEAD = /^===== 第 (\d+) 次 · (.*) · 耗时 ([\d.]+)s =====$/;

function buildHistoryEntry(out) {
    return { time: out.扫描时间, cost: out.耗时秒, body: buildTextReport(out) };
}

function mergeHistory(oldText, entry) {
    const entries = [];
    const lines = String(oldText || "").split("\n");
    let cur = null;
    for (const ln of lines) {
        const m = ln.match(HISTORY_HEAD);
        if (m) {
            if (cur) entries.push(cur);
            cur = { time: m[2], cost: m[3], body: [] };
        } else if (cur) {
            cur.body.push(ln);
        }
    }
    if (cur) entries.push(cur);
    const all = [entry];
    for (let i = 0; i < entries.length && all.length < HISTORY_MAX; i++) all.push(entries[i]);
    const parts = [];
    const total = all.length;
    for (let i = 0; i < total; i++) {
        const e = all[i];
        const bodyText = Array.isArray(e.body) ? e.body.join("\n").replace(/\n+$/, "") : String(e.body);
        const head = "===== 第 " + (total - i) + " 次 · " + e.time + " · 耗时 " + e.cost + "s =====";
        parts.push(head + "\n" + bodyText);
    }
    return parts.join("\n\n") + "\n";
}

return { formatLocalTime: formatLocalTime, summarizeCells: summarizeCells, buildOutput: buildOutput, buildApiOutput: buildApiOutput, buildTextReport: buildTextReport, buildHistoryEntry: buildHistoryEntry, mergeHistory: mergeHistory };
};
__defs["identify.js"] = function (__req) {
const { ncc, mae, desatBgr, toFloatBgr, satMean, downBgr, hueHistogram, l1, probeSparkle } = __req("features.js");
const { FAMILY_TRUST, RISK_FLAG, GARBAGE_MAE_FLOOR } = __req("config.js");



 const DESAT_K = 0.50;

 const DESAT_UNCERTAIN_MARGIN = 2.0;

 const DEGRADED_NCC_MARGIN = 0.01;

 const MAE3_UNCERTAIN_MARGIN = 2.0;

const MS_SIZE = 60;

 const MS_OFFSETS = [[0, 0]];

 const MS_OFFSET_COUNT = MS_OFFSETS.length;

 const SAT_MARGIN_MIN = 0.02;

 const HUE_UNCERTAIN_MARGIN = 0.25;

function pickThreeVariant(cropBgr, w, h, colL, y0, tplSet, opts) {
    const o = opts || {};
    const res = {
        name: null, method: null, uncertain: false,
        riskFlag: null,   
        sparkle: null, dDesat: null, dDirect: null, margin: null,
        dB: null, note: ""
    };
    const sp = o.sparkleOverride
        ? o.sparkleOverride
        : probeSparkle(cropBgr === null ? null : o.fullBgr, o.fullW, o.fullH, colL, y0);
    res.sparkle = sp;
    if (sp && sp.hit) {
        res.name = tplSet.deli ? tplSet.deli.name : null;
        res.method = "sparkle";
        if (!res.name) { res.uncertain = true; res.note = "亮星命中但族内没有「美味」模板"; }
        return res;
    }
    if (sp && sp.reason) {
        res.uncertain = true;
        res.note = "亮星探针不可用：" + sp.reason;
        return res;
    }
    const r2 = function (v) { return Math.round(v * 100) / 100; };
    const cand3 = [];
    const shifted = (typeof o.shiftFn === "function") ? o.shiftFn : null;
    const rg = o.region || null;
    function cropToRegion(bgr, w, h, reg) {
        if (!reg || !(reg.size > 0)) return bgr;
        const n = reg.size;
        if (reg.down) {
            if (n >= w) return bgr;
            const out = new Uint8Array(n * n * 3);
            const k = w / n;
            for (let y = 0; y < n; y++) {
                const ys = Math.floor(y * k);
                const ye = Math.min(h, Math.ceil((y + 1) * k));
                for (let x = 0; x < n; x++) {
                    const xs = Math.floor(x * k);
                    const xe = Math.min(w, Math.ceil((x + 1) * k));
                    let r = 0, g = 0, b = 0, c = 0;
                    for (let yy = ys; yy < ye; yy++) {
                        let i = (yy * w + xs) * 3;
                        for (let xx = xs; xx < xe; xx++) {
                            b += bgr[i]; g += bgr[i + 1]; r += bgr[i + 2];
                            i += 3; c++;
                        }
                    }
                    if (!c) continue;
                    const o = (y * n + x) * 3;
                    out[o] = (b / c) | 0; out[o + 1] = (g / c) | 0; out[o + 2] = (r / c) | 0;
                }
            }
            return out;
        }
        const ox = reg.x, oy = reg.y;
        if (ox < 0 || oy < 0 || ox + n > w || oy + n > h) return bgr;
        if (n === w && n === h) return bgr;
        const out = new Uint8Array(n * n * 3);
        for (let y = 0; y < n; y++) {
            const src = ((oy + y) * w + ox) * 3;
            const dst = y * n * 3;
            for (let i = 0; i < n * 3; i++) out[dst + i] = bgr[src + i];
        }
        return out;
    }
    if (shifted) {
        const keys = ["odd", "normal"];
        const slots = [];
        for (const k of keys) {
            const t = tplSet[k];
            if (!t || !t.bgr) continue;
        const tplSide = Math.round(Math.sqrt(t.bgr.length / 3));
        if (rg && rg.down && tplSide === rg.size) {
            slots.push({ k: k, name: t.name, F: toFloatBgr(t.bgr) });
        } else if (!rg || rg.down === undefined) {
            slots.push({ k: k, name: t.name, F: toFloatBgr(t.bgr) });
        }
        }
        if (slots.length === 2) {
            const offs = MS_OFFSETS;
            const regSize = (rg && rg.size > 0) ? rg.size : MS_SIZE;
            const want = regSize * regSize * 3;
            let bestSet = null;
            for (let oi = 0; oi < offs.length; oi++) {
                const oc = shifted(offs[oi][0], offs[oi][1]);
                if (!oc || oc.length !== want) continue;
                const of = toFloatBgr(oc);
                const cur = [];
                let minD = Infinity;
                for (let si = 0; si < slots.length; si++) {
                    const d = mae(of, slots[si].F);
                    cur.push({ k: slots[si].k, name: slots[si].name, d: d });
                    if (d < minD) minD = d;
                }
                if (!bestSet || minD < bestSet.minD) {
                    bestSet = { minD: minD, cells: cur, ox: offs[oi][0], oy: offs[oi][1] };
                }
            }
            if (bestSet) {
                for (const c of bestSet.cells) cand3.push(c);
                o.__maeShift = bestSet.ox + "," + bestSet.oy;
            }
        }
    }
    if (!cand3.length) {
        const cropF0 = toFloatBgr(cropBgr);
        for (const k of ["odd", "normal"]) {
            const t = tplSet[k];
            if (t && t.bgr && t.bgr.length === cropBgr.length) {
                cand3.push({ k: k, name: t.name, d: mae(cropF0, toFloatBgr(t.bgr)) });
            }
        }
    }
    if (cand3.length === 2) {
        const sorted3 = cand3.slice().sort(function (a, b) { return a.d - b.d; });
        const margin3 = sorted3[1].d - sorted3[0].d;
        const byK = {};
        for (const c of cand3) byK[c.k] = r2(c.d);
        res.ok = true;
        res.method = "variant-mae2";
        res.name = sorted3[0].name;
        res.dOdd = byK.odd;
        res.dNormal = byK.normal;
        res.margin = r2(margin3);
        res.note = "双模板直比（美味已由亮星判定）：奇怪 " + byK.odd + " / 普通 " + byK.normal +
            "，领先 " + r2(margin3);

        if (RISK_FLAG && RISK_FLAG.enabled) {
            const _minDV = Math.min(byK.odd, byK.normal);
            if (margin3 < RISK_FLAG.M1_MARGIN_BELOW && _minDV > RISK_FLAG.M2_MIN_DIST_ABOVE) {
                res.riskFlag = "both-far";
                res.riskMinD = r2(_minDV);
                res.note += "｜⚠ riskFlag=both-far（margin " + r2(margin3) + " < " +
                    RISK_FLAG.M1_MARGIN_BELOW + " 且 min " + r2(_minDV) + " > " +
                    RISK_FLAG.M2_MIN_DIST_ABOVE + "：双模板都不像，相对差可能是噪声排序）";
            }
        }
        const thr3 = (typeof o.mae3Margin === "number") ? o.mae3Margin : MAE3_UNCERTAIN_MARGIN;
        const allD = [byK.odd, byK.normal];
        const minD = Math.min.apply(null, allD);
        if (minD > GARBAGE_MAE_FLOOR) {
            res.uncertain = true;
            res.garbage = true;
            res.note += "（★废格★ 双模板 MAE 全 > " + GARBAGE_MAE_FLOOR +
                "（最小 " + r2(minD) + "），这格不像族内任何变体，需人工核对）";
            return res;
        }
        if (margin3 < thr3) {
            const sat = satMean(cropBgr);
            const satOdd = satMean(tplSet.odd.bgr);
            const satNor = satMean(tplSet.normal.bgr);
            if (sat !== null && satOdd !== null && satNor !== null) {
                const dOdd = Math.abs(sat - satOdd);
                const dNor = Math.abs(sat - satNor);
                const satMargin = Math.abs(dOdd - dNor);
                const r3 = function (v) { return Math.round(v * 1000) / 1000; };
                res.satCrop = r3(sat);
                res.satOdd = r3(satOdd);
                res.satNormal = r3(satNor);
                res.satMargin = r3(satMargin);
                if (satMargin >= SAT_MARGIN_MIN) {
                    const pickOdd = dOdd < dNor;
                    const picked = pickOdd ? tplSet.odd : tplSet.normal;
                    res.name = picked ? picked.name : null;
                    res.method = "variant-sat";
                    res.uncertain = !res.name;
                    res.note += " ⇒ MAE 打平，改判饱和度：裁片 " + res.satCrop +
                        " / 奇怪 " + res.satOdd + " / 普通 " + res.satNormal +
                        "（到奇怪 " + r3(dOdd) + "，到普通 " + r3(dNor) + "，分离 " + res.satMargin +
                        " ≥ " + SAT_MARGIN_MIN + "）⇒ " + (pickOdd ? "奇怪" : "普通");
                    if (!res.name) res.note += "；族内缺对应变体模板";
                    return res;
                }
                res.note += "（裕度 " + r2(margin3) + " < " + thr3 + "；饱和度也分不开 " +
                    res.satMargin + " < " + SAT_MARGIN_MIN + "，不硬猜）";
                res.uncertain = true;
                return res;
            }
            res.uncertain = true;
            res.note += "（裕度 " + r2(margin3) + " < " + thr3 + "，不硬猜）";
        }
        return res;
    }
    const nor = tplSet.normal, odd = tplSet.odd;
    if (!nor || !nor.bgr) {
        res.uncertain = true;
        res.note = "族内缺「普通」模板，无法做去饱和判定";
        return res;
    }
    const cb = cropBgr.length;
    const cbN = Math.round(Math.sqrt(cb / 3));
    const cropF = toFloatBgr(cropBgr);
    const norRaw = nor.bgr;
    const desRaw = desatBgr(nor.bgr, (typeof o.k === "number") ? o.k : DESAT_K);
    const tplN = Math.round(Math.sqrt(norRaw.length / 3));
    const tplOk = (tplN > 0 && tplN * tplN * 3 === norRaw.length);
    const norF = (norRaw.length === cb) ? (tplSet.__norF || toFloatBgr(norRaw))
        : (tplOk && cbN % tplN === 0 ? downBgr(norRaw, tplN, tplN) : null);
    const desF = (norRaw.length === cb) ? (tplSet.__desF || toFloatBgr(desRaw))
        : (tplOk && cbN % tplN === 0 ? downBgr(desRaw, tplN, tplN) : null);
    if (!norF || !desF) {
        res.uncertain = true;
        res.note = "模板 bgr 尺寸 " + norRaw.length + " 与裁片 " + cb + " 不可整除对齐 ⇒ 不硬猜";
        return res;
    }
    const dDesat = mae(cropF, desF);
    const dDirect = mae(cropF, norF);
    res.dDesat = Math.round(dDesat * 100) / 100;
    res.dDirect = Math.round(dDirect * 100) / 100;
    res.margin = Math.round(Math.abs(dDirect - dDesat) * 100) / 100;
    if (o.compareB) {
        const cropDes = desatBgr(cropBgr, (typeof o.k === "number") ? o.k : DESAT_K);
        res.dB = Math.round(Math.abs(mae(cropDes, norF) - dDirect) * 100) / 100;
    }
    const isOdd = dDesat < dDirect;
    const picked = isOdd ? odd : nor;
    res.name = picked ? picked.name : null;
    res.method = "desat";
    const thr = (typeof o.uncertainMargin === "number") ? o.uncertainMargin : DESAT_UNCERTAIN_MARGIN;
    if (res.margin < thr) {
        res.uncertain = true;
        res.note = "裕度 " + res.margin + " < " + thr + "，不硬猜";
    }
    if (!res.name) { res.uncertain = true; res.note = res.note || "族内缺对应变体模板"; }
    return res;
}

function pickByHue(cropBgr, w, h, famHists, opts) {
    const o = opts || {};
    const res = { name: null, method: "hue", uncertain: false, bestL1: null, margin: null, ok: false, note: "" };
    const hh = hueHistogram(cropBgr, w, h, o);
    if (!hh.ok) {
        const fb = o.fallback;
        if (fb && fb.cropGray && Array.isArray(fb.famGray) && fb.famGray.length >= 2) {
            const grayCrop = fb.cropGray;
            const scored = [];
            for (const t of fb.famGray) {
                if (!t || !t.gray || t.gray.length !== grayCrop.length) continue;
                scored.push({ name: t.name, s: ncc(grayCrop, t.gray) });
            }
            if (scored.length >= 2) {
                scored.sort(function (a, b) { return b.s - a.s; });
                const marginG = scored[0].s - scored[1].s;
                res.ok = true;
                res.name = scored[0].name;
                res.method = "hue-degraded-gray";
                res.bestL1 = null;
                res.margin = Math.round(marginG * 10000) / 10000;
                res.note = "色相退化（" + hh.reason + "）→ 族内灰度 NCC 取 " +
                    scored[0].name + "（" + scored[0].s.toFixed(4) + "，领先 " +
                    marginG.toFixed(4) + "）";
                const thrG = (typeof o.degradedMargin === "number") ? o.degradedMargin : DEGRADED_NCC_MARGIN;
                if (marginG < thrG) {
                    res.uncertain = true;
                    res.note += "；裕度 " + marginG.toFixed(4) + " < " + thrG + "，不硬猜";
                }
                return res;
            }
        }
        res.note = "色相退化：" + hh.reason + "（族内灰度特征不可用 ⇒ 退回全库）";
        res.uncertain = true;
        return res;
    }
    const scored = [];
    for (const t of famHists) {
        if (!t || !Array.isArray(t.hist)) continue;
        scored.push({ name: t.name, d: l1(hh.hist, t.hist) });
    }
    if (!scored.length) { res.note = "族内没有可用色相特征"; res.uncertain = true; return res; }
    scored.sort(function (a, b) { return a.d - b.d; });
    res.ok = true;
    res.name = scored[0].name;
    res.bestL1 = Math.round(scored[0].d * 1000) / 1000;
    res.margin = (scored.length > 1) ? Math.round((scored[1].d - scored[0].d) * 1000) / 1000 : null;
    const thr = (typeof o.uncertainMargin === "number") ? o.uncertainMargin : HUE_UNCERTAIN_MARGIN;
    if (res.margin !== null && res.margin < thr) {
        const secondD = (scored.length > 1) ? scored[1].d : null;
        const bestD = scored[0].d;
        const ft = FAMILY_TRUST || {};
        const relFloor = (typeof ft.HUE_REL_FLOOR === "number") ? ft.HUE_REL_FLOOR : 0.15;
        const relRatio = (typeof ft.HUE_REL_RATIO === "number") ? ft.HUE_REL_RATIO : 2.0;
        const trustOn = (ft.enabled !== false);
        const ratioOk = (secondD !== null) && (bestD <= 1e-9 || (secondD / bestD) > relRatio);
        const smallEnough = bestD < relFloor;
        const confident = trustOn && secondD !== null && smallEnough && ratioOk;
        if (!confident) {
            res.uncertain = true;
            res.note = "色相裕度 " + res.margin + " < " + thr + "（" +
                scored[0].name + " " + res.bestL1 +
                " / " + scored[1].name + " " + Math.round(scored[1].d * 1000) / 1000 + "）";
        } else {
            const r4 = function (v) { return Math.round(v * 10000) / 10000; };
            res.highConfidence = true;
            res.relRatio = r4(secondD / bestD);
            res.bestL1Raw = r4(bestD);
            res.note = "色相裕度 " + res.margin + " < " + thr + "，但相对裕度达标：" +
                scored[0].name + " " + r4(bestD) + "（< " + relFloor + "）领先 " +
                scored[1].name + " " + r4(secondD) + " 达 " + res.relRatio + "×（> " + relRatio + "）⇒ 采信";
        }
    }
    return res;
}

function decideTwin(fam, ocrText) {
    const res = { name: null, method: "detail", ocrRaw: (ocrText === undefined || ocrText === null) ? "" : String(ocrText), rule: "", uncertain: false, note: "" };
    if (!fam || !fam.detail) { res.uncertain = true; res.note = "族缺详情规则"; return res; }
    const dt = fam.detail;
    const txt = res.ocrRaw.replace(/\s+/g, "");
    res.rule = dt.mode;
    if (dt.mode === "contains") {
        const hit = dt.keyword && txt.indexOf(dt.keyword) >= 0;
        res.name = hit ? dt.positive : dt.negative;
        if (!txt) {
            res.uncertain = true;
            res.note = "OCR 空结果 —— 按反向落到「" + dt.negative + "」，需人工复核";
        }
        return res;
    }
    if (dt.mode === "containsAny") {
        const kws = Array.isArray(dt.keyword) ? dt.keyword : (dt.keyword ? [dt.keyword] : []);
        let hitKw = null;
        for (const k of kws) {
            if (k && txt.indexOf(String(k)) >= 0) { hitKw = String(k); break; }
        }
        res.name = hitKw ? dt.positive : dt.negative;
        if (!txt) {
            res.uncertain = true;
            res.note = "OCR 空结果 —— 按反向落到「" + dt.negative + "」，需人工复核";
        } else {
            res.note = "详情 OCR「" + txt + "」" + (hitKw ? "含「" + hitKw + "」" : "不含关键词") +
                " ⇒ " + res.name;
        }
        return res;
    }
    if (dt.mode === "notEqual") {
        const equal = dt.keyword && txt === dt.keyword;
        res.name = equal ? dt.negative : dt.positive;
        if (!txt) {
            res.uncertain = true;
            res.note = "OCR 空结果 ⇒ 反向判据落到「" + dt.positive + "」（已知缺陷，v5 §7.2）";
        }
        return res;
    }
    res.uncertain = true;
    res.note = "未知详情判据：" + dt.mode;
    return res;
}

function pickByMae6(variants, crop, byName, maeRegion) {
    if (!variants || !crop || !byName) return null;
    const M = maeRegion || {};
    const n = (M.mode === "down" && M.size > 0) ? M.size : 6;
    const want = n * n * 3;
    if (crop.length !== want) return null;   

    const cands = [];
    for (let i = 0; i < variants.length; i++) {
        const e = byName.get(variants[i]);
        if (e && e.bgr) cands.push({ name: variants[i], bgr: e.bgr });
    }
    if (cands.length < 2) return null;

    const q = toFloatBgr(crop);
    let best = null, bestD = Infinity, secondD = Infinity;
    for (let i = 0; i < cands.length; i++) {
        const t = cands[i];
        const raw = bgrDecoded(t.bgr);
        if (!raw) return null;
        const srcN = Math.round(Math.sqrt(raw.length / 3));
        const tb = (srcN > 0 && srcN * srcN * 3 === raw.length) ? downSampleBgr(raw, srcN, n) : null;
        if (!tb || tb.length !== want) return null;
        const d = mae(q, toFloatBgr(tb));
        if (d < bestD) { secondD = bestD; bestD = d; best = t.name; }
        else if (d < secondD) { secondD = d; }
    }
    if (!best) return null;

    const r2 = function (v) { return Math.round(v * 100) / 100; };
    const margin = (secondD === Infinity) ? null : (secondD - bestD);
    return {
        method: "mae6",
        name: best,
        uncertain: false,
        dBest: r2(bestD),
        dSecond: (secondD === Infinity) ? null : r2(secondD),
        margin: (margin === null) ? null : r2(margin),
        note: "同形族 6×6 MAE 裁决（替代色相）：最近 " + r2(bestD) +
            (margin === null ? "" : "，领先 " + r2(margin))
    };
}

function bgrOf(v) {
    if (!v) return null;
    if (typeof v === "string") return b64ToBytes(v);
    if (v instanceof Uint8Array) return v;
    if (v && typeof v.length === "number") return v;
    return null;
}

const _B64_LUT = (function () {
    const s = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const m = new Int16Array(128).fill(-1);
    for (let i = 0; i < s.length; i++) m[s.charCodeAt(i)] = i;
    return m;
})();

function b64ToBytes(str) {
    const n = str.length;
    if (n === 0) return null;
    let pad = 0;
    if (str.charCodeAt(n - 1) === 61) pad++;
    if (n > 1 && str.charCodeAt(n - 2) === 61) pad++;
    const outLen = ((n >> 2) * 3) - pad;
    if (outLen <= 0) return null;
    const out = new Uint8Array(outLen);
    let o = 0;
    for (let i = 0; i < n; i += 4) {
        const c0 = _B64_LUT[str.charCodeAt(i)] | 0;
        const c1 = _B64_LUT[str.charCodeAt(i + 1)] | 0;
        const c2 = (i + 2 < n) ? (_B64_LUT[str.charCodeAt(i + 2)] | 0) : -1;
        const c3 = (i + 3 < n) ? (_B64_LUT[str.charCodeAt(i + 3)] | 0) : -1;
        if (c0 < 0 || c1 < 0) break;
        out[o++] = ((c0 << 2) | (c1 >> 4)) & 0xFF;
        if (c2 >= 0 && o < outLen) out[o++] = ((c1 << 4) | (c2 >> 2)) & 0xFF;
        if (c3 >= 0 && o < outLen) out[o++] = ((c2 << 6) | c3) & 0xFF;
    }
    return (o === outLen) ? out : null;
}

const _BGR_CACHE = new Map();

function bgrDecoded(v) {
    if (!v) return null;
    if (typeof v !== "string") return bgrOf(v);
    const hit = _BGR_CACHE.get(v);
    if (hit) return hit;
    const b = b64ToBytes(v);
    if (b) _BGR_CACHE.set(v, b);
    return b;
}

function downSampleBgr(bgr, srcN, n) {
    if (!bgr || bgr.length !== srcN * srcN * 3) return null;
    if (n === srcN) return bgr;
    if (srcN % n !== 0) return null;         
    const out = new Uint8Array(n * n * 3);
    const k = srcN / n;
    for (let y = 0; y < n; y++) {
        const ys = y * k, ye = ys + k;
        for (let x = 0; x < n; x++) {
            const xs = x * k, xe = xs + k;
            let b = 0, g = 0, r = 0, c = 0;
            for (let yy = ys; yy < ye; yy++) {
                let i = (yy * srcN + xs) * 3;
                for (let xx = xs; xx < xe; xx++) {
                    b += bgr[i]; g += bgr[i + 1]; r += bgr[i + 2];
                    i += 3; c++;
                }
            }
            const o = (y * n + x) * 3;
            out[o] = (b / c) | 0;
            out[o + 1] = (g / c) | 0;
            out[o + 2] = (r / c) | 0;
        }
    }
    return out;
}

return { MS_OFFSET_COUNT: MS_OFFSET_COUNT, pickThreeVariant: pickThreeVariant, pickByHue: pickByHue, decideTwin: decideTwin, pickByMae6: pickByMae6 };
};
__defs["out.js"] = function (__req) {
const { RECORD } = __req("config.js");
const { ensureDir, writeText, saveFrame } = __req("util.js");



let account = "";

function sanitizeAccount(raw) {
    let a = String(raw === undefined || raw === null ? "" : raw).trim();
    a = a.replace(/[\\/:*?"<>|\x00-\x1f]/g, "").replace(/^\.+|\.+$/g, "").trim();
    if (a === "." || a === "..") a = "";
    if (a.length > 40) a = a.slice(0, 40);
    return a;
}

function setAccount(name) {
    account = sanitizeAccount(name);
    return account;
}

function recordRoot() {
    return account ? (RECORD.root + "/" + account) : RECORD.root;
}

function resultFile() { return recordRoot() + "/扫描结果.txt"; }
function historyFile() { return recordRoot() + "/扫描结果历史记录.txt"; }

function makeRunDir() {
    const root = recordRoot();
    ensureDir(root);
    return root;
}

function pad2(n) {
    return (n < 10 ? "0" : "") + n;
}

function stampCompact() {
    const d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + "_" +
        pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
}

function makeDebugDir() {
    const dir = recordRoot() + "/scan-" + stampCompact();
    ensureDir(dir);
    ensureDir(dir + "/pages");
    return dir;
}

function makeJsonlWriter(path) {
    let count = 0;
    let buf = "";
    return {
        write(obj) {
            buf += JSON.stringify(obj) + "\n";
            count++;
            return writeText(path, buf, false);
        },
        flush() { return writeText(path, buf, false); },
        get count() { return count; }
    };
}

function savePageShot(frame, dir, pageName, index, suffix) {
    const tag = String(index).padStart(3, "0") + (suffix ? String(suffix) : "");
    const name = String(pageName) + "_p" + tag + ".png";
    const path = dir + "/pages/" + name;
    return saveFrame(frame, path) ? path : null;
}

return { sanitizeAccount: sanitizeAccount, setAccount: setAccount, recordRoot: recordRoot, resultFile: resultFile, historyFile: historyFile, makeRunDir: makeRunDir, stampCompact: stampCompact, makeDebugDir: makeDebugDir, makeJsonlWriter: makeJsonlWriter, savePageShot: savePageShot };
};
__defs["pager.js"] = function (__req) {
const { GRID, PAGER, CELLS } = __req("config.js");
const { disposeRegion, isCancelled, srcMatOf, matSize, capture, initPixelReader, pixelReady } = __req("util.js");
const { thumbState } = __req("slider.js");
const { sampleProbeColumn, probeColumnSame } = __req("cells.js");





function captureProbeOnce() {
    let frame = null;
    try {
        frame = capture();
        const mat = srcMatOf(frame);
        const sz = matSize(mat);
        if (!sz.rows || !sz.cols) return { ok: false, error: "无法读取图像尺寸" };
        if (!pixelReady()) {
            const pr = initPixelReader(mat);
            if (!pr.ok) return { ok: false, error: "取色 API 不可用：" + pr.report.join(" ") };
        }
        const samples = sampleProbeColumn(mat, sz, 4);
        if (!samples) return { ok: false, error: "探针列越界" };
        return { ok: true, samples: samples };
    } catch (e) {
        return { ok: false, error: (e && e.message) ? e.message : String(e) };
    } finally {
        disposeRegion(frame);
    }
}

async function prepareScrollTarget(opts) {
    const o = opts || {};
    let hx = PAGER.hoverX;
    const col = o.col;
    if (typeof PAGER.hoverAltX === "number" && typeof col === "number") {
        const last = CELLS.columns.length;
        if (col <= 2) hx = PAGER.hoverX;
        else if (col >= last - 1) hx = PAGER.hoverAltX;
    }
    const cx = Math.round(hx);
    const cy = Math.round(GRID.cellOrigin.y + PAGER.hoverRow * GRID.cellPitch.y);
    if (typeof moveMouseTo === "function") {
        try { moveMouseTo(cx, cy); } catch { }
    }
    await sleep(PAGER.preScrollHoverMs);
    return { x: cx, y: cy };
}

 function ticksForRows(rowCount, completedPages) {
    const base = PAGER.ticksPerRow * rowCount;
    let ticks = Math.round(base);
    const at = PAGER.correctionAtPage > 0 ? PAGER.correctionAtPage : PAGER.correctionInterval;
    if (rowCount === GRID.rows && PAGER.correctionInterval > 0 &&
        (completedPages + 1) % PAGER.correctionInterval === at % PAGER.correctionInterval) {
        ticks -= 1;
    }
    ticks = Math.max(1, ticks);
    return Math.min(ticks, PAGER.maxTicksPerTurn);
}

 const SCROLL_DOWN = -1;

 async function sendTicks(ticks, dir) {
    if (typeof verticalScroll !== "function") {
        throw new Error("宿主 verticalScroll 不可用");
    }
    const d = (dir === undefined || dir === null) ? SCROLL_DOWN : dir;
    for (let i = 0; i < ticks; i++) {
        if (isCancelled()) return false;
        verticalScroll(d);
        if ((i + 1) % PAGER.tickBatchForSleep === 0) await sleep(PAGER.tickIntervalMs);
    }
    await sleep(PAGER.minSettleMs);
    return true;
}

async function scrollRowsVerified(requestedRows, completedPages, opts) {
    const o = opts || {};
    if (!(requestedRows >= 1) || requestedRows > GRID.rows) {
        return { outcome: "unconfirmed", error: "无效的翻页行数：" + requestedRows };
    }
    const retryMax = (typeof o.retryCount === "number") ? o.retryCount : PAGER.turnRetryCount;
    const itemsSeen = (typeof o.itemsSeen === "number") ? o.itemsSeen : 0;
    for (let attempt = 0; attempt <= retryMax; attempt++) {
        await prepareScrollTarget();
        const preThumb = await thumbState({ band: "bottom" });
        if (preThumb.atBottom) {
            return {
                outcome: "endOfList", requestedRows: requestedRows, advancedRows: 0,
                endAuthoritative: true, itemsSeen: itemsSeen, via: "把手 BOTTOM"
            };
        }
        const beforeProbe = await captureProbeOnce();
        if (!beforeProbe.ok) {
            return { outcome: "unconfirmed", requestedRows: requestedRows,
                advancedRows: 0, retried: attempt > 0,
                error: "翻页前探针采样失败：" + (beforeProbe.error || "未知") };
        }
        const ticks = ticksForRows(requestedRows, completedPages);
        const sent = await sendTicks(ticks);
        if (!sent) return { outcome: "cancelled", requestedRows: requestedRows };
        const afterProbe = await captureProbeOnce();
        if (!afterProbe.ok) {
            return { outcome: "unconfirmed", requestedRows: requestedRows,
                advancedRows: 0, retried: attempt > 0,
                error: "翻页后探针采样失败：" + (afterProbe.error || "未知") };
        }
        const same = probeColumnSame(beforeProbe.samples, afterProbe.samples);
        const moved = (same === null) ? null : !same;

        if (moved === null) {
            return {
                outcome: "unconfirmed", requestedRows: requestedRows,
                advancedRows: 0, retried: attempt > 0,
                error: "无法判定位移（探针采样形状不一致）"
            };
        }
        if (moved) {
            return {
                outcome: "advanced",
                requestedRows: requestedRows,
                advancedRows: requestedRows,
                retried: attempt > 0
            };
        }
    }
    const finalThumb = await thumbState({ band: "bottom" });
    if (finalThumb.atBottom) {
        return {
            outcome: "endOfList",
            requestedRows: requestedRows,
            advancedRows: 0,
            retried: retryMax > 0,
            endAuthoritative: true,
            itemsSeen: itemsSeen,
            via: "把手 BOTTOM"
        };
    }
    const reason = (finalThumb.state === "UNKNOWN")
        ? "把手读数不可用（" + (finalThumb.evidence.reason || "未知") + "）且无位移"
        : "把手未达底部（" + finalThumb.evidence.hit + "/" + finalThumb.evidence.total +
          " 命中，需 " + finalThumb.evidence.minHit + "）却无位移 ⇒ 疑似输入丢失/卡死";
    return {
        outcome: "unconfirmed",
        requestedRows: requestedRows,
        advancedRows: 0,
        retried: retryMax > 0,
        endAuthoritative: false,
        itemsSeen: itemsSeen,
        via: "把手 " + finalThumb.state,
        error: reason
    };
}

return { prepareScrollTarget: prepareScrollTarget, scrollRowsVerified: scrollRowsVerified };
};
__defs["recognize.js"] = function (__req) {
const { CELLS, FAMILY_TRUST, HOST_CROP, STAR_BG } = __req("config.js");
const { hostCropMulti, bgrToGray: bgrToGrayHost } = __req("util.js");
const { familyOf } = __req("roster.js");
const { screenIsPlausible } = __req("cursor.js");
const { pickThreeVariant, pickByHue, pickByMae6 } = __req("identify.js");
const { MAE_REGION } = __req("config.js");
const { MS_OFFSET_COUNT } = __req("identify.js");
const { ncc, SPARKLE_MIN_HITS } = __req("features.js");
  




 const TIER1_MIN_SCORE = 0.60;





 const TIER1_COARSE = 10;

 const TIER1_TOPK = 8;

 function downsampleGray(gray, gs, n) {
    const out = new Uint8Array(n * n);
    const step = gs / n;
    for (let by = 0; by < n; by++) {
        for (let bx = 0; bx < n; bx++) {
            let s = 0;
            for (let y = by * step; y < (by + 1) * step; y++) {
                const base = y * gs;
                for (let x = bx * step; x < (bx + 1) * step; x++) s += gray[base + x];
            }
            out[by * n + bx] = Math.round(s / (step * step));
        }
    }
    return out;
}

 function subCrop(src, w, h, x, y, cw, ch) {
    const out = new Uint8Array(cw * ch * 3);
    for (let yy = 0; yy < ch; yy++) {
        const sy = y + yy;
        if (sy < 0 || sy >= h) continue;
        const srow = (sy * w + x) * 3;
        const avail = Math.max(0, Math.min(cw, w - x));
        if (avail > 0) out.set(src.subarray(srow, srow + avail * 3), yy * cw * 3);
    }
    return out;
}

 function cropFrom(img, w, h, x, y, cw, ch) {
    const out = new Uint8Array(cw * ch * 3);
    for (let yy = 0; yy < ch; yy++) {
        const sy = y + yy;
        if (sy < 0 || sy >= h) continue;
        const src = (sy * w + x) * 3;
        const avail = Math.max(0, Math.min(cw, w - x));
        if (avail > 0) out.set(img.subarray(src, src + avail * 3), yy * cw * 3);
    }
    return out;
}

 function quantifyDown(bgr, w, h, n) {
    const out = new Uint8Array(n * n);
    const cw = w / n, ch = h / n;
    for (let by = 0; by < n; by++) {
        const y0 = Math.floor(by * ch), y1 = Math.max(y0 + 1, Math.floor((by + 1) * ch));
        for (let bx = 0; bx < n; bx++) {
            const x0 = Math.floor(bx * cw), x1 = Math.max(x0 + 1, Math.floor((bx + 1) * cw));
            let s = 0, c = 0;
            for (let y = y0; y < y1; y++) {
                const base = y * w;
                for (let x = x0; x < x1; x++) {
                    const i = (base + x) * 3;
                    s += 0.114 * bgr[i] + 0.587 * bgr[i + 1] + 0.299 * bgr[i + 2];
                    c++;
                }
            }
            out[by * n + bx] = c ? Math.max(0, Math.min(255, Math.round(s / c))) : 0;
        }
    }
    return out;
}

function cellRects(y0) {
    const C = CELLS;
    const out = [];
    for (let i = 0; i < C.columns.length; i++) {
        const col = C.columns[i];
        const dL = col.l + C.digitInset, dR = col.r - C.digitInset;
        const tL = col.l + C.tplInset;
        const tB = y0 - C.tplBottomUp;
        out.push({
            col: i + 1, colL: col.l, colR: col.r,
            digit: { x: dL, y: y0 + C.digitTopRel, w: dR - dL + 1, h: C.digitBotRel - C.digitTopRel },
            tpl: { x: tL, y: tB - C.tplSize + 1, w: C.tplSize, h: C.tplSize }
        });
    }
    return out;
}

function recognizeScreen(img, w, h, zones, ctx) {
    const o = ctx || {};
    const isVariantDecoy = (typeof o.isVariantDecoy === "function") ? o.isVariantDecoy : null;
    const templates = o.templates || [];
    const rosterIndex = o.rosterIndex || null;
    const srcMatOfFrame = o.srcMat || null;
    const getCrop = (typeof o.getCrop === "function")
        ? o.getCrop
        : function (x, y, cw, ch) { return cropFrom(img, w, h, x, y, cw, ch); };
    const getPixel = (typeof o.getPixel === "function")
        ? o.getPixel
        : function (x, y) {
            if (!img || x < 0 || y < 0 || x >= w || y >= h) return null;
            const i = (y * w + x) * 3;
            return [img[i], img[i + 1], img[i + 2]];
        };
    const out = {
        ok: true, cells: [],
        screen: { plausible: true, meanScore: null, reason: "" }
    };
    if (typeof o.candTotal === "number") out.candTotal = o.candTotal;
    const byName = new Map();
    for (const t of templates) byName.set(t.name, t);
    const screenScores = [];
    const zoneList = Array.isArray(zones) ? zones : [];
    for (let zi = 0; zi < zoneList.length; zi++) {
        const zr = zoneList[zi];
        const y0 = (zr && typeof zr === "object") ? zr.y0 : zr;
        if (typeof y0 !== "number" || !isFinite(y0)) {
            continue;
        }
        const rects = cellRects(y0);
        const isLastZone = (zi === zoneList.length - 1);
        const occ = (isLastZone && typeof o.getOccupancy === "function")
            ? o.getOccupancy(y0)
            : null;
        for (const R of rects) {
            try {
            if (occ && occ[R.col - 1] && occ[R.col - 1].occupied === false) {
                out.cells.push({
                    screen: (typeof o.screenIndex === "number") ? o.screenIndex : null,
                    row: zi, col: R.col, y0: y0,
                    name: null, method: "empty", score: null,
                    uncertain: false, uncertainReason: null, note: "空位（该列无名牌带）", second: null, stage2: null,
                    count: null, countOk: false, countText: "", countScore: null,
                    countReason: "", countVia: "", countAmbiguous: false
                });
                continue;
            }
            const PAD = (typeof CELLS.tplPad === "number" && CELLS.tplPad > 0) ? CELLS.tplPad : 0;
            const padX = R.tpl.x - PAD, padY = R.tpl.y - PAD;
            const padW = R.tpl.w + 2 * PAD, padH = R.tpl.h + 2 * PAD;
            const FS = templates[0] && templates[0].featSize ? templates[0].featSize : 60;
            const FS_C = TIER1_COARSE;
            const TOPK = TIER1_TOPK;

            const hostOn = !!(HOST_CROP && HOST_CROP.enabled) && !!srcMatOfFrame;
            let crop = null, cropGray = null, cropC = null;
            let hostGot = null;
            if (hostOn) {
                const nb = (typeof HOST_CROP.bgrN === "number" && HOST_CROP.bgrN > 0) ? HOST_CROP.bgrN : 6;
                const bx = R.tpl.x - MS_PAD, by = R.tpl.y - MS_PAD;
                if (bx >= 0 && by >= 0 && bx + R.tpl.w <= w && by + R.tpl.h <= h) {
                    const sizes = [];
                    const push = function (v) { if (v > 0 && sizes.indexOf(v) < 0) sizes.push(v); };
                    push(FS); push(FS_C); push(nb);
                    const bgrPack = hostCropMulti(srcMatOfFrame, bx, by, R.tpl.w, R.tpl.h, sizes, false);
                    if (bgrPack) {
                        const g30 = bgrPack[FS];
                        const g10 = bgrPack[FS_C];
                        const bgrN = bgrPack[nb];
                        if (g30 && g30.length === FS * FS * 3
                            && g10 && g10.length === FS_C * FS_C * 3
                            && bgrN && bgrN.length === nb * nb * 3) {
                            cropGray = bgrToGrayHost(g30, FS);
                            cropC = bgrToGrayHost(g10, FS_C);
                            crop = bgrN;
                            hostGot = true;
                        } else {
                            hostGot = null;
                        }
                    }
                }
            }

            let cellBig = null;
            let cropBig = null;
            if (!hostGot) {
                if (PAD > 0) {
                    cropBig = getCrop(padX, padY, padW, padH);
                } else {
                    const bx = R.tpl.x - MS_PAD, by = R.tpl.y - MS_PAD;
                    if (bx >= 0 && by >= 0 && bx + MS_BIG <= w && by + MS_BIG <= h) {
                        cellBig = getCrop(bx, by, MS_BIG, MS_BIG);
                    }
                    cropBig = cellBig
                        ? (MS_PAD === 0 && MS_BIG === R.tpl.w
                            ? cellBig
                            : subCrop(cellBig, MS_BIG, MS_BIG, MS_PAD, MS_PAD, R.tpl.w, R.tpl.h))
                        : getCrop(padX, padY, padW, padH);
                }
                if (!cropBig) {
                    continue;
                }
                crop = (PAD > 0) ? subCrop(cropBig, padW, padH, PAD, PAD, R.tpl.w, R.tpl.h) : cropBig;
                cropGray = quantifyDown(crop, R.tpl.w, R.tpl.h, FS);
            }
            if (!templates.__coarseReady) {
                for (const t2 of templates) {
                    if (!t2 || t2.grayC || !t2.gray) continue;
                    const gs = Math.round(Math.sqrt(t2.gray.length));
                    if (gs >= FS_C && gs % FS_C === 0) {
                        t2.grayC = downsampleGray(t2.gray, gs, FS_C);
                    }
                }
                templates.__coarseReady = true;
            }
            const cropUse = crop;
            const cropGrayUse = cropGray;
            let hit = null;
            const coarseScores = [];
            for (let ti = 0; ti < templates.length; ti++) {
                const tpl = templates[ti];
                if (!tpl || !tpl.grayC) continue;
                if (isVariantDecoy && isVariantDecoy(tpl.name)) continue;   
                coarseScores.push({ i: ti, s: ncc(cropC, tpl.grayC) });
            }
            coarseScores.sort(function (a, b) { return b.s - a.s; });
            const topIdx = coarseScores.slice(0, TOPK);

            let best = null;
            let best2 = null;
            for (const e of topIdx) {
                const tpl = templates[e.i];
                if (!tpl || !tpl.gray) continue;
                const s = ncc(cropGrayUse, tpl.gray);
                if (!best || s > best.score) {
                    best2 = best;
                    best = { name: tpl.name, score: s, index: e.i };
                } else if (!best2 || s > best2.score) {
                    best2 = { name: tpl.name, score: s, index: e.i };
                }
            }
            hit = best;

            const coarseTop1 = topIdx.length > 0 ? topIdx[0].s : null;
            const coarseTop2 = topIdx.length > 1 ? topIdx[1].s : null;
            const coarseMargin = (coarseTop1 !== null && coarseTop2 !== null)
                ? Math.round((coarseTop1 - coarseTop2) * 10000) / 10000 : null;

            const cropAligned = cropUse;
            screenScores.push(hit ? hit.score : 0);
            const name1 = hit ? hit.name : null;
            const cell = {
                screen: (typeof o.screenIndex === "number") ? o.screenIndex : null,
                row: zi, col: R.col, y0: y0,
                name: name1, method: "argmax", score: hit ? Math.round(hit.score * 10000) / 10000 : null,
                coarseScore: (coarseTop1 === null) ? null : Math.round(coarseTop1 * 10000) / 10000,
                secondScore: (coarseTop2 === null) ? null : Math.round(coarseTop2 * 10000) / 10000,
                secondName: (topIdx.length > 1 && templates[topIdx[1].i]) ? templates[topIdx[1].i].name : null,
                margin: coarseMargin,
                decidedBy: null,
                riskFlag: null,   
                uncertain: false, uncertainReason: null, note: "", second: null, stage2: null,
                count: null, countOk: false, countText: "", countScore: null,
                countReason: "", countVia: "", countAmbiguous: false
            };
            if (!name1) {
                cell.uncertain = true;
                cell.uncertainReason = "NO_CANDIDATE";
                cell.note = "一级无候选";
                out.cells.push(cell);
                continue;
            }
            if (cell.score !== null && cell.score < TIER1_MIN_SCORE) {
                cell.uncertain = true;
                cell.uncertainReason = "NO_CANDIDATE";
                cell.note = "一级得分 " + cell.score + " < " + TIER1_MIN_SCORE;
                cell.weak = true;
                cell.weakName = name1;
                cell.name = null;
                out.cells.push(cell);
                continue;
            }
            const fam = rosterIndex ? familyOf(rosterIndex, name1) : { kind: null, fam: null };
            if (!fam.kind) {
                cell.decidedBy = "coarse";
            }
            if (fam.kind) {
                const r2 = secondStage(fam, cropAligned, R, y0, img, w, h, byName, o, getCrop, getPixel, cellBig, hit, srcMatOfFrame, null, MS_OFFSET_COUNT);
                cell.stage2 = r2;
cell.decidedBy = "family";
cell.decidedBy2 = (r2 && r2.decidedBy) ? r2.decidedBy : ((r2 && r2.method) ? ("secondStage:" + r2.method) : null);
                if (r2 && r2.riskFlag) cell.riskFlag = r2.riskFlag;
                if (r2 && r2.name) {
                    cell.name = r2.name;
                    cell.method = r2.method;
                    if (r2.garbage) {
                        cell.garbage = true;
                        cell.uncertain = true;
                        cell.uncertainReason = "GARBAGE_CELL";   
                    } else if (r2.uncertain) {
                        cell.uncertain = true;
                        const _nt = String(r2.note || "");
                        cell.uncertainReason = /缺|不可用|退化|失败|拿不到|全零/.test(_nt)
                            ? "DEGRADED_NO_EVIDENCE" : "FAMILY_UNDECIDED";
                    }
                    if (r2.note) cell.note = r2.note;
                } else if (r2 && r2.uncertain) {
                    cell.uncertain = true;
                    const _nt2 = String(r2.note || "");
                    cell.uncertainReason = /缺|不可用|退化|失败|拿不到|全零/.test(_nt2)
                        ? "DEGRADED_NO_EVIDENCE" : "FAMILY_UNDECIDED";
                    cell.note = r2.note || "二级判不出";
                }
            }
            out.cells.push(cell);
            } catch (_cellErr) {
                out.cellErrors = out.cellErrors || [];
                out.cellErrors.push({ row: zi, col: R.col, y0: y0,
                    msg: (_cellErr && _cellErr.message) ? _cellErr.message : String(_cellErr),
                    stack: (_cellErr && _cellErr.stack) ? String(_cellErr.stack).split("\n").slice(0, 4).join(" | ") : "" });
                out.cells.push({
                    screen: (typeof o.screenIndex === "number") ? o.screenIndex : null,
                    row: zi, col: R.col, y0: y0,
                    name: null, method: "cell-error", score: null,
                    uncertain: true, uncertainReason: "CELL_ERROR",
                    note: "单格异常：" + ((_cellErr && _cellErr.message) ? _cellErr.message : String(_cellErr)),
                    second: null, stage2: null,
                    count: null, countOk: false, countText: "", countScore: null,
                    countReason: "", countVia: "", countAmbiguous: false
                });
            }
        }
    }
    const pl = screenIsPlausible(screenScores);
    out.screen = pl;
    if (!pl.plausible) {
        for (const c of out.cells) {
            c.uncertain = true;
            c.note = (c.note ? c.note + "；" : "") + pl.reason;
        }
    }
    return out;
}

const MS_SIZE = 60;

function assertMaeConfig() {
    const M = MAE_REGION || {};
    const KNOWN = ["full", "down", "center", "family"];
    const mode = M.mode;
    if (mode !== undefined && mode !== null && KNOWN.indexOf(mode) < 0) {
        throw new Error("[启动断言] MAE_REGION.mode=\"" + mode + "\" 不是已知值，可选：" + KNOWN.join(" / "));
    }
    if (mode === "down") {
        const n = (M.size > 0) ? M.size : 8;
        if (MS_SIZE % n !== 0) {
            throw new Error(
                "[启动断言] MAE_REGION.size=" + n + " 不能整除 " + MS_SIZE + "。" +
                "宿主 Cv2.Resize(n, Area) 与 JS downAvg 只有在整除时才逐点等价；" +
                "非整除会让 OpenCV 走加权分配，与 downAvg 的 floor/ceil 块边界对不齐。" +
                "可选值：" + Array.from({ length: 12 }, function (_, i) { return i + 1; })
                    .filter(function (v) { return MS_SIZE % v === 0 && v > 1; }).join(" / "));
        }
    }
    if (mode === "center" || mode === "family") {
        const size = (M.size > 0) ? M.size : 30;
        if (size > MS_SIZE) {
            throw new Error("[启动断言] MAE_REGION.size=" + size + " 大于 " + MS_SIZE + "，无法裁剪。");
        }
        const x = (M.offsetX === null || M.offsetX === undefined) ? Math.floor((MS_SIZE - size) / 2) : M.offsetX;
        const y = (M.offsetY === null || M.offsetY === undefined) ? 5 : M.offsetY;
        if (x < 0 || y < 0 || x + size > MS_SIZE || y + size > MS_SIZE) {
            throw new Error(
                "[启动断言] MAE_REGION 区域 size=" + size + " 在 (" + x + "," + y + ") " +
                "超出 " + MS_SIZE + "×" + MS_SIZE + "。请修 config.js 的 MAE_REGION.offsetX/offsetY/size。");
        }
    }
    if (!(MS_OFFSET_COUNT > 0)) {
        throw new Error("[启动断言] identify.js 的 MS_OFFSETS 为空 ⇒ pickThreeVariant 候选恒为空。");
    }
    return true;
}
assertMaeConfig();
const MS_PAD = 0;
const MS_BIG = MS_SIZE + 2 * MS_PAD;

function regionOf(reg) {
    if (!reg || !(reg.size > 0)) return null;
    const size = reg.size;
    const ox = (reg.x === null || reg.x === undefined) ? Math.floor((MS_SIZE - size) / 2) : reg.x;
    const oy = (reg.y === null || reg.y === undefined) ? Math.floor((MS_SIZE - size) / 2) : reg.y;
    if (ox < 0 || oy < 0 || ox + size > MS_SIZE || oy + size > MS_SIZE) {
        throw new Error(
            "[MAE_REGION 配置越界] 区域 size=" + size + " 在 (" + ox + "," + oy + ") " +
            "超出 " + MS_SIZE + "×" + MS_SIZE + " 边界。请检查 config.js 的 " +
            "MAE_REGION.offsetX / offsetY / size（mode = " + String(reg.mode || "center") + "）。");
    }
    return { size: size, x: ox, y: oy };
}

function downAvg(raw, rawW, x0, y0, n) {
    const out = new Uint8Array(n * n * 3);
    const k = MS_SIZE / n;
    for (let y = 0; y < n; y++) {
        const ys = y0 + Math.floor(y * k);
        const ye = Math.min(y0 + MS_SIZE, y0 + Math.ceil((y + 1) * k));
        for (let x = 0; x < n; x++) {
            const xs = x0 + Math.floor(x * k);
            const xe = Math.min(x0 + MS_SIZE, x0 + Math.ceil((x + 1) * k));
            let r = 0, g = 0, b = 0, c = 0;
            for (let yy = ys; yy < ye; yy++) {
                let i = (yy * rawW + xs) * 3;
                for (let xx = xs; xx < xe; xx++) {
                    b += raw[i]; g += raw[i + 1]; r += raw[i + 2];
                    i += 3;
                    c++;
                }
            }
            if (!c) continue;
            const o = (y * n + x) * 3;
            out[o] = (b / c) | 0; out[o + 1] = (g / c) | 0; out[o + 2] = (r / c) | 0;
        }
    }
    return out;
}

function makeShiftFn(big, reg) {
    const isDown = !!(reg && reg.down && reg.size > 0);
    const n = isDown ? reg.size : 0;
    if (isDown && big && big.side === n && big.raw && big.raw.length === n * n * 3) {
        return function (ox, oy) {
            if (ox !== 0 || oy !== 0) return null;   
            return big.raw;
        };
    }
    const rg = isDown ? null : regionOf(reg);
    const size = rg ? rg.size : MS_SIZE;
    const rx = rg ? rg.x : 0;
    const ry = rg ? rg.y : 0;
    return function (ox, oy) {
        const x0 = MS_PAD + ox, y0b = MS_PAD + oy;
        if (x0 < 0 || y0b < 0 || x0 + MS_SIZE > MS_BIG || y0b + MS_SIZE > MS_BIG) return null;
        if (isDown) return downAvg(big.raw, MS_BIG, x0, y0b, n);
        const out = new Uint8Array(size * size * 3);
        for (let y = 0; y < size; y++) {
            const src = ((y0b + ry + y) * MS_BIG + x0 + rx) * 3;
            const dst = y * size * 3;
            const rowBytes = size * 3;
            for (let i = 0; i < rowBytes; i++) out[dst + i] = big.raw[src + i];
        }
        return out;
    };
}

function secondStage(fam, crop, R, y0, img, w, h, byName, o, getCrop, getPixel, cellBig, hit, srcMat, hostSmall, shiftOffsetCount) {
    const kind = fam.kind;
    const f = fam.fam;
    if (kind === "threeVariant") {
        const t = {};
        for (const v of f.variants) {
            const e = byName.get(v);
            if (e) {
                const slot = (v === f.variants[0]) ? "odd" : ((v === f.variants[1]) ? "normal" : "deli");
                t[slot] = { name: v, bgr: e.bgr };
            }
        }
        if (!t.normal || !t.normal.bgr) {
            return { method: "desat", name: null, uncertain: true,
                note: "族内「普通」模板未保留像素（特征文件未重新生成？）" };
        }
        const spark = (function () {
            const pts = [];
            for (let dy = -77; dy <= -75; dy++) {
                for (let dx = 19; dx <= 21; dx++) {
                    const pxv = getPixel(R.colL + dx, y0 + dy);
                    pts.push(pxv ? pxv[2] : -1);
                }
            }
            const cnt = pts.filter(function (v) { return v === 255; }).length;
            return { hit: cnt >= SPARKLE_MIN_HITS, count: cnt, rSum: 0, reason: "" };
        })();
        const needBig = (shiftOffsetCount > 1);
        const bigCrop = cellBig ? { raw: cellBig, w: MS_BIG, h: MS_BIG } : (!needBig ? null : (function () {
            const sx = R.tpl.x - MS_PAD;
            const sy = R.tpl.y - MS_PAD;
            if (sx < 0 || sy < 0 || sx + MS_BIG > w || sy + MS_BIG > h) return null;
            const raw = getCrop(sx, sy, MS_BIG, MS_BIG);
            if (!raw) return null;
            return { raw: raw, w: MS_BIG, h: MS_BIG };
        })());
        const cropSide = (crop && crop.length % 3 === 0) ? Math.round(Math.sqrt(crop.length / 3)) : 0;
        const cropIsTight = cropSide > 0 && cropSide * cropSide * 3 === crop.length;
        const maeReg = (function () {
            const M = MAE_REGION || {};
            if (M.mode === "down") {
                const n = M.size > 0 ? M.size : 8;
                return { down: true, size: n };
            }
            if (M.mode !== "center" && M.mode !== "family") return null;
            const size = M.size > 0 ? M.size : 30;
            let x = (M.offsetX === null || M.offsetX === undefined)
                ? Math.floor((MS_SIZE - size) / 2) : M.offsetX;
            let y = (M.offsetY === null || M.offsetY === undefined) ? 5 : M.offsetY;
            if (M.mode === "family" && M.familyRegion && f.base && M.familyRegion[f.base]) {
                const fr = M.familyRegion[f.base];
                if (Array.isArray(fr) && fr.length >= 2) { x = fr[0]; y = fr[1]; }
            }
            return { size: size, x: x, y: y };
        })();
        const modeAllowsSmall = !!(maeReg && maeReg.down === true);
        const smallShift = (!needBig && cropIsTight && modeAllowsSmall)
            ? { raw: crop, side: cropSide } : null;
        const smallBlockedByMode = (!needBig && cropIsTight && !modeAllowsSmall);
        const r3 = pickThreeVariant(crop, R.tpl.w, R.tpl.h, R.colL, y0, t, {
            fullBgr: img, fullW: w, fullH: h,
            sparkleOverride: spark,
            compareB: !!o.compareDesatB,
            region: maeReg,
            shiftFn: bigCrop
                ? makeShiftFn(bigCrop, maeReg)
                : (smallShift ? makeShiftFn(smallShift, maeReg) : null)
        });
        if (smallBlockedByMode && r3 && typeof r3 === "object") {
            const modeName = (MAE_REGION && MAE_REGION.mode) ? String(MAE_REGION.mode) : "unknown";
            const Q = String.fromCharCode(34);
            r3.note = (r3.note ? r3.note + "；" : "") +
                "[配置警告] MAE_REGION.mode = " + modeName + " 不支持小图直通" +
                "（需为 down）⇒ 本格已禁用宿主小图通道，走 60×60 回退路径";
            r3.smallBlockedByMode = modeName;
        }
        const nt = fam.nestedTwin;
        if (nt && r3 && r3.name && f.variants[2] === r3.name) {
            const clickSet = o.twinClick;
            const userHasTwin = (clickSet === null || clickSet === undefined)
                ? true
                : (typeof clickSet.has === "function" && clickSet.has(nt.base));
            if (!userHasTwin) {
                r3.method = "detail-skip";
                r3.note = (r3.note ? r3.note + "；" : "") +
                    "配置未勾选该同图料理 ⇒ 不做孪生点击，直接判「" + r3.name + "」";
                return r3;
            }
            return { method: "detail", name: r3.name, uncertain: false,
                needsClick: true, regionReady: !!(nt.detail && nt.detail.regionReady),
                family: nt.base, detail: nt.detail,
                variants: (nt.variants || []).slice(),
                provisional: r3.name,
                note: "判定为美味版 ⇒ 需点开详情区分「" + nt.variants[0] + "」与「" + nt.variants[1] + "」" };
        }
        return r3;
    }

    if (kind === "sameShape") {
        const famHists = [];
        const famGray = [];
        for (const v of f.variants) {
            const e = byName.get(v);
            if (e && e.hist) famHists.push({ name: v, hist: e.hist });
            if (e && e.gray) famGray.push({ name: v, gray: e.gray });
        }
        const maeRes = pickByMae6(f.variants, crop, byName, MAE_REGION);
        if (maeRes) {
            return maeRes;                    
        }

        if (famHists.length < 2) {
            const ftA = FAMILY_TRUST || {};
            const highThr = (typeof ftA.DEGRADED_HIGH_SCORE === "number") ? ftA.DEGRADED_HIGH_SCORE : 0.99;
            const trustOnA = (ftA.enabled !== false);
            const argScore = (hit && typeof hit.score === "number") ? hit.score : null;
            const inFam = !!(hit && Array.isArray(f.variants) && f.variants.indexOf(hit.name) >= 0);
            if (trustOnA && argScore !== null && argScore > highThr && inFam) {
                return {
                    method: "hue",
                    name: hit.name,
                    uncertain: false,
                    highConfidence: true,
                    degradedFamily: f.variants.slice(),
                    note: "族内色相特征不足 2 个（退化），但一级得分 " +
                        (Math.round(argScore * 10000) / 10000) + " > " + highThr +
                        " 且识别名属本族成员 ⇒ 采信"
                };
            }
            return { method: "hue", name: null, uncertain: true,
                note: "族内可用色相特征不足 2 个（退化），退回一级" };
        }
        let small = crop;
        let smallW = R.tpl.w;
        let smallH = R.tpl.h;
        const hueNeed = (MS_SIZE * MS_SIZE * 3);
        if (HOST_CROP && HOST_CROP.enabled && srcMat && (!crop || crop.length !== hueNeed)) {
            const bx3 = R.tpl.x - MS_PAD, by3 = R.tpl.y - MS_PAD;
            if (bx3 >= 0 && by3 >= 0 && bx3 + R.tpl.w <= w && by3 + R.tpl.h <= h) {
                const pk3 = hostCropMulti(srcMat, bx3, by3, R.tpl.w, R.tpl.h, [MS_SIZE], false);
                if (pk3 && pk3[MS_SIZE] && pk3[MS_SIZE].length === hueNeed) {
                    small = pk3[MS_SIZE];
                    smallW = MS_SIZE;
                    smallH = MS_SIZE;
                }
            }
        }
        const hueReady = !!(small && small.length === smallW * smallH * 3 && smallW === MS_SIZE);
        const FS2 = (famGray[0] && famGray[0].gray) ? Math.round(Math.sqrt(famGray[0].gray.length)) : 0;
        let fallback = null;
        if (FS2 >= 4 && famGray.length >= 2) {
            let cropFeat = null;
            if (HOST_CROP && HOST_CROP.enabled && srcMat && FS2 > 0) {
                const bx2 = R.tpl.x - MS_PAD, by2 = R.tpl.y - MS_PAD;
                if (bx2 >= 0 && by2 >= 0 && bx2 + R.tpl.w <= w && by2 + R.tpl.h <= h) {
                    const pk = hostCropMulti(srcMat, bx2, by2, R.tpl.w, R.tpl.h, [FS2], true);
                    if (pk && pk[FS2] && pk[FS2].length === FS2 * FS2) cropFeat = pk[FS2];
                }
            }
            if (!cropFeat) {
                const side = Math.round(Math.sqrt(crop.length / 3));
                cropFeat = (side > 0 && side * side * 3 === crop.length)
                    ? quantifyDown(crop, side, side, FS2) : null;
            }
            if (cropFeat) fallback = { cropGray: cropFeat, famGray: famGray };
        }
        const hueRes = pickByHue(small, smallW, smallH, famHists, { fallback: fallback });
        if (hueRes && !hueReady) {
            hueRes.hueDegradedReason = hueRes.hueDegradedReason || "crop 非 60×60 彩色（宿主通道未取到全分辨率）";
        } else if (hueRes) {
            hueRes.hueOk = true;
        }
        return hueRes;
    }

    if (kind === "potionColor") {
        const dy = (typeof f.dy === "number") ? f.dy : -55;
        const maxDist = (typeof f.maxDist === "number") ? f.maxDist : 30;
        const cx = Math.round((R.colL + R.colR) / 2);
        const py = y0 + dy;
        const res = {
            method: "potionColor", name: null, uncertain: false,
            note: "", hue: null, sat: null, px: null, margin: null
        };
        const pv = getPixel(cx, py);
        if (!pv) {
            res.uncertain = true;
            res.note = "单点取色失败 (x=" + cx + ", y=" + py + ")";
            return res;
        }
        res.px = [pv[0], pv[1], pv[2]];
        const B = pv[0], G = pv[1], Rr = pv[2];
        const mx = Math.max(Rr, G, B), mn = Math.min(Rr, G, B), d = mx - mn;
        if (mx === 0 || d === 0) {
            res.uncertain = true;
            res.note = "单点无彩色（BGR " + B + "," + G + "," + Rr + "）⇒ 判不出颜色";
            return res;
        }
        let hue;
        if (mx === Rr) hue = ((G - B) / d) % 6;
        else if (mx === G) hue = (B - Rr) / d + 2;
        else hue = (Rr - G) / d + 4;
        hue *= 60;
        if (hue < 0) hue += 360;
        res.hue = Math.round(hue * 10) / 10;
        const sat = (mx - mn) / mx;
        res.sat = Math.round(sat * 1000) / 1000;
        const r3 = function (v) { return Math.round(v * 10) / 10; };
        const scored = [];
        for (const v of f.variants) {
            let dh = Math.abs(hue - v.hue);
            if (dh > 180) dh = 360 - dh;
            const dsat = Math.abs(sat - v.sat) * 180;
            scored.push({ name: v.name, dh: dh, ds: dsat, dist: dh + dsat });
        }
        scored.sort(function (a, b) { return a.dist - b.dist; });
        const best = scored[0], second = scored[1];
        res.margin = second ? r3(second.dist - best.dist) : null;
        if (best.dist > maxDist) {
            res.uncertain = true;
            res.note = "单点色距 " + r3(best.dist) + " > " + maxDist +
                "（色相 " + res.hue + "° 饱和 " + res.sat + "）⇒ 不硬猜";
            return res;
        }
        res.name = best.name;
        res.note = "单点色：色相 " + res.hue + "° / 饱和 " + res.sat +
            " ⇒ " + best.name + "（距 " + r3(best.dist) +
            (res.margin !== null ? "，领先 " + res.margin : "") + "）";
        return res;
    }
    if (kind === "pointColor") {
        const dy = (typeof f.dy === "number") ? f.dy : -70;
        const tol = (typeof f.tol === "number") ? f.tol : 20;
        const cx = Math.round((R.colL + R.colR) / 2);
        const py = y0 + dy;
        const res = {
            method: "pointColor", name: null, uncertain: false,
            note: "", hue: null, px: null, margin: null
        };
        const pv = getPixel(cx, py);
        if (!pv) {
            res.uncertain = true;
            res.note = "单点取色失败 (x=" + cx + ", y=" + py + ")";
            return res;
        }
        res.px = [pv[0], pv[1], pv[2]];
        const B = pv[0], G = pv[1], Rr = pv[2];
        const mx = Math.max(Rr, G, B), mn = Math.min(Rr, G, B), d = mx - mn;
        if (mx === 0 || d === 0) {
            res.uncertain = true;
            res.note = "单点无彩色（BGR " + B + "," + G + "," + Rr + "）⇒ 判不出颜色";
            return res;
        }
        let hue;
        if (mx === Rr) hue = ((G - B) / d) % 6;
        else if (mx === G) hue = (B - Rr) / d + 2;
        else hue = (Rr - G) / d + 4;
        hue *= 60;
        if (hue < 0) hue += 360;
        res.hue = Math.round(hue * 10) / 10;

        const scored = [];
        for (const v of f.variants) {
            let dx = Math.abs(hue - v.hue);
            if (dx > 180) dx = 360 - dx;
            scored.push({ name: v.name, d: dx });
        }
        scored.sort(function (a, b) { return a.d - b.d; });
        const best = scored[0];
        res.margin = (scored.length > 1) ? Math.round((scored[1].d - best.d) * 10) / 10 : null;
        res.bestDist = Math.round(best.d * 10) / 10;

        if (best.d > tol) {
            res.uncertain = true;
            res.note = "色相 " + res.hue + "° 距最近色「" + best.name + "」" +
                res.bestDist + "° > 容差 " + tol + "° ⇒ 判不出";
            return res;
        }
        res.name = best.name;
        res.note = "单点色相 " + res.hue + "° ⇒ " + best.name +
            "（距 " + res.bestDist + "°，容差 " + tol + "°）";
        return res;
    }
    if (kind === "starTier") {
        const res = {
            name: null, method: "star",
            decidedBy: (STAR_BG && STAR_BG.methodName) || "star-bg-hue",
            level: null, count: -1, bgPx: null, bgWhy: "",
            uncertain: false, note: ""
        };
        let hue = null, sat = null;
        let pos = -1;
        try {
            const bx = R.colL + ((typeof STAR_BG.dx === "number") ? STAR_BG.dx : 8);
            const by = y0 + ((typeof STAR_BG.dy === "number") ? STAR_BG.dy : -10);
            const p = getPixel(bx, by);
            if (!p || p.length < 3) {
                res.bgWhy = "取不到底色像素（越界或通道不可用）";
            } else {
                const b = p[0], g = p[1], r = p[2];
                res.bgPx = [r, g, b];
                const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
                sat = (mx === 0) ? 0 : d / mx;
                if (sat < STAR_BG.minSat) {
                    res.bgWhy = "底色未取到稀有度色（饱和度 " + (Math.round(sat * 1000) / 1000) + " < " + STAR_BG.minSat + "）";
                } else {
                    let h = 0;
                    if (mx === r) h = ((g - b) / d) % 6;
                    else if (mx === g) h = (b - r) / d + 2;
                    else h = (r - g) / d + 4;
                    h *= 60;
                    if (h < 0) h += 360;
                    hue = Math.round(h * 10) / 10;
                    const band = (STAR_BG.hueBands || []).find(function (bd) { return hue >= bd.min && hue < bd.max; });
                    if (!band) {
                        res.bgWhy = "底色色相 " + hue + "° 不在任何档位区间";
                    } else if (band.lv === 1) {
                        res.bgWhy = "底色命中金档 " + hue + "°，但名单无金档变体";
                    } else {
                        res.level = band.lv;
                        pos = (band.lv === 4) ? 0 : (band.lv === 3) ? 1 : 2;
                    }
                }
            }
        } catch (e2) {
            res.bgWhy = "底色判定异常：" + ((e2 && e2.message) ? e2.message : e2);
        }
        if (pos >= 0) {
            if (!f || !Array.isArray(f.variants) || f.variants.length !== 3) {
                res.uncertain = true;
                res.note = "底色档位 " + res.level + "★ 但名单变体数 ≠ 3，无法定位变体";
                return res;
            }
            res.name = f.variants[pos];
            res.note = "底色 RGB " + res.bgPx.join(",") +
                "（hue " + hue + "°，sat " + (Math.round(sat * 1000) / 1000) + "）⇒ " + res.level + "★";
        } else {
            res.uncertain = true;
            res.note = "底色未取到稀有度色" +
                (res.bgWhy ? "（" + res.bgWhy + "）" : "") +
                (res.bgPx ? "；RGB " + res.bgPx.join(",") : "") +
                " ⇒ 按不确定处理（无 starLevel 兜底）";
        }
        return res;
    }
    if (kind === "twin") {
        const ready = !!(f.detail && f.detail.regionReady);
        const clickSet = o.twinClick;
        const userHasTwin = (clickSet === null || clickSet === undefined)
            ? true
            : (typeof clickSet.has === "function" && clickSet.has(f.base));
        const normalName = (f.variants && f.variants.length) ? f.variants[0] : null;
        if (!userHasTwin) {
            return { method: "detail-skip", name: normalName, uncertain: !normalName,
                needsClick: false, regionReady: ready, family: f.base,
                detail: f.detail, variants: (f.variants || []).slice(),
                note: "配置未勾选该同图料理 ⇒ 不做孪生点击，直接判「" + normalName + "」" };
        }
        return { method: "detail", name: null, uncertain: true,
            needsClick: ready, regionReady: ready, family: f.base,
            detail: f.detail, variants: (f.variants || []).slice(),
            note: ready
                ? "孪生族需点开详情 OCR（在 scan 层执行）"
                : "孪生族「" + f.base + "」的详情区域缺失或为全零（孪生族的详情区域本应都已填好，请检查 assets/背包扫描/名单/变体族.json 的「详情.区域」）—— 本格不点击、不判变体" };
    }
    return { method: "?", name: null, uncertain: true, note: "未知二级类型：" + kind };
}

return { cellRects: cellRects, recognizeScreen: recognizeScreen };
};
__defs["roster-filter.js"] = function (__req) {

function pickLists(spec) {
    const s = spec || {};
    return {
        singles: Array.isArray(s["单件"]) ? s["单件"].slice() : [],
        families: Array.isArray(s["三变体族"]) ? s["三变体族"].slice() : [],
        twinVariants: Array.isArray(s["孪生变体"]) ? s["孪生变体"].slice() : []
    };
}

const FOOD_TAB = "食物";

function applyOwnedFilter(templates, roster, owned, spec, tabName) {
    const list = Array.isArray(templates) ? templates : [];
    const rs = roster || {};
    const own = Array.isArray(owned) ? owned : [];
    const L = pickLists(spec);
    const out = {
        templates: list.slice(),
        removed: [],
        families: [],
        twinClick: null,
        problems: []
    };
    if (!own.length) return out;
    const threeOf = new Map();
    for (const f of (rs.food && rs.food.threeVariant) || []) threeOf.set(f.base, f);
    const twinOf = new Map();
    for (const f of (rs.food && rs.food.twin) || []) twinOf.set(f.base, f);
    {
        const ownedSet0 = new Set(own);
        const retired0 = (spec && Array.isArray(spec["孪生变体"])) ? spec["孪生变体"] : [];
        const retiredSet0 = new Set(retired0);
        const click = new Set();
        for (const f of (rs.food && rs.food.twin) || []) {
            const isRetired = f.variants.some(function (v) { return retiredSet0.has(v); });
            if (!isRetired) { click.add(f.base); continue; }
            const hit = f.variants.some(function (v) { return ownedSet0.has(v) && v !== f.base; });
            if (hit) click.add(f.base);
        }
        out.twinClick = click;
    }
    const ownedSet2 = new Set(own);
    for (const base of L.families) {
        const fam = threeOf.get(base);
        if (!fam) { out.problems.push("绝版清单里的族「" + base + "」不在变体族名单中"); continue; }
        const has = ownedSet2.has(base);
        out.families.push({ base: base, kept: has });
        if (!has) {
            for (const v of fam.variants) out.removed.push(v);
        }
    }
    for (const name of L.singles) {
        let inThree = false;
        for (const f of threeOf.values()) if (f.variants.indexOf(name) >= 0) inThree = true;
        if (inThree) continue;
        if (!ownedSet2.has(name)) out.removed.push(name);
    }
    const rm = new Set(out.removed);
    const kept = [];
    for (const t of list) {
        if (t && typeof t.name === "string" && rm.has(t.name)) continue;
        kept.push(t);
    }
    out.templates = kept;
    if (tabName === FOOD_TAB) {
        const allNames = new Set();
        for (const t of list) if (t && typeof t.name === "string") allNames.add(t.name);
        for (const base of L.families) {
            const fam = threeOf.get(base);
            if (!fam) continue;
            if (ownedSet2.has(base) && !fam.variants.every(function (v) { return allNames.has(v); })) {
                out.problems.push("族「" + base + "」的变体在本页签模板库里不全");
            }
        }
    }
    return out;
}

function twinClickSet(roster, owned, retiredSpec) {
    const rs = roster || {};
    const own = Array.isArray(owned) ? owned : [];
    const ownedSet = new Set(own);
    const retired = (retiredSpec && Array.isArray(retiredSpec["孪生变体"])) ? retiredSpec["孪生变体"] : [];
    const retiredSet = new Set(retired);
    const set = new Set();
    for (const f of (rs.food && rs.food.twin) || []) {
        const isRetired = f.variants.some(function (v) { return retiredSet.has(v); });
        if (!isRetired) { set.add(f.base); continue; }
        const hit = f.variants.some(function (v) { return ownedSet.has(v) && v !== f.base; });
        if (hit) set.add(f.base);
    }
    return set;
}

function parseOwnedSetting(settingValue, spec) {
    const L = pickLists(spec);
    const valid = new Set();
    for (const n of L.singles) valid.add(n);
    for (const n of L.families) valid.add(n);
    for (const n of L.twinVariants) valid.add(n);
    const arr = Array.isArray(settingValue) ? settingValue : [];
    const owned = [];
    const problems = [];
    for (const raw of arr) {
        const n = String(raw === undefined || raw === null ? "" : raw).trim();
        if (!n) continue;
        if (!valid.has(n)) { problems.push("设置里有清单外的名字，已忽略：" + n); continue; }
        if (owned.indexOf(n) < 0) owned.push(n);
    }
    return { owned: owned, problems: problems };
}

return { applyOwnedFilter: applyOwnedFilter, twinClickSet: twinClickSet, parseOwnedSetting: parseOwnedSetting };
};
__defs["roster.js"] = function (__req) {


const ROSTER_PATH = "assets/背包扫描/名单/变体族.json";

const EXPECT = {
    threeVariant: 3,
    twin: 2,
    starTier: 3
};

function parseRoster(text) {
    const out = {
        ok: false, problems: [],
        food: { threeVariant: [], twin: [] },
        material: { sameShape: [] },
        charTalent: { starTier: [] },
        gemTalent: { pointColor: [] },
        foodPoint: { potionColor: [] },
        stats: {}
    };
    let j = null;
    try { j = JSON.parse(text); } catch (e) {
        out.problems.push("JSON 解析失败：" + ((e && e.message) ? e.message : e));
        return out;
    }
    if (!j || typeof j !== "object") { out.problems.push("名单不是对象"); return out; }
    const addProblem = function (m) { out.problems.push(m); };

    const a = (j["食物"] && Array.isArray(j["食物"]["三变体"])) ? j["食物"]["三变体"] : [];
    if (!a.length) addProblem("食物.三变体 缺失或为空");
    for (const fam of a) {
        if (!fam || typeof fam["族"] !== "string" || !Array.isArray(fam["变体"])) {
            addProblem("食物.三变体 有格式不对的族：" + JSON.stringify(fam).slice(0, 60));
            continue;
        }
        if (fam["变体"].length !== EXPECT.threeVariant) {
            addProblem("三变体族「" + fam["族"] + "」成员数 " + fam["变体"].length + " ≠ " + EXPECT.threeVariant + "（拒绝启用）");
            continue;
        }
        const [w, n, d] = fam["变体"];
        if (w !== "奇怪的" + n || d !== "美味的" + n || n !== fam["族"]) {
            addProblem("三变体族「" + fam["族"] + "」不满足 [奇怪的X, X, 美味的X] 模式（拒绝启用）");
            continue;
        }
        out.food.threeVariant.push({ base: fam["族"], variants: [w, n, d] });
    }

    const b = (j["食物"] && Array.isArray(j["食物"]["孪生"])) ? j["食物"]["孪生"] : [];
    let twinRegionPending = 0;
    for (const fam of b) {
        if (!fam || !Array.isArray(fam["变体"]) || fam["变体"].length !== EXPECT.twin) {
            addProblem("孪生族「" + (fam && fam["族"]) + "」成员数 ≠ " + EXPECT.twin + "（**拒绝启用**：省点击会静默给错名字）");
            continue;
        }
        const dt = fam["详情"] || {};
        const rg = dt["区域"];
        const regionUnset = (rg === null || rg === undefined) ||
            (Array.isArray(rg) && rg.length === 0) ||
            (Array.isArray(rg) && rg.length === 4 && rg.every(function (v) { return v === 0 || v === null; }));
        const regionOk = Array.isArray(rg) && rg.length === 4 &&
            rg.every(function (v) { return typeof v === "number" && isFinite(v); }) &&
            rg[2] > 0 && rg[3] > 0;
        if (!regionOk && !regionUnset) {
            addProblem("孪生族「" + fam["族"] + "」详情区域不合法（长度≠4 或宽高≤0，拒绝启用）");
            continue;
        }
        out.food.twin.push({
            base: fam["族"],
            variants: fam["变体"].slice(),
            detail: regionOk ? {
                x: rg[0], y: rg[1], w: rg[2], h: rg[3],
                mode: dt["判据"], keyword: dt["关键词"],
                positive: dt["正例"], negative: dt["反例"],
                regionReady: true
            } : {
                x: null, y: null, w: null, h: null,
                mode: dt["判据"], keyword: dt["关键词"],
                positive: dt["正例"], negative: dt["反例"],
                regionReady: false
            }
        });
        if (!regionOk) twinRegionPending++;
    }

    const c = (j["材料"] && Array.isArray(j["材料"]["同形不同色"])) ? j["材料"]["同形不同色"] : [];
    for (const fam of c) {
        if (!fam || !Array.isArray(fam["族"]) || fam["族"].length < 2) {
            addProblem("材料族格式不对或成员 < 2：" + JSON.stringify(fam).slice(0, 60));
            continue;
        }
        out.material.sameShape.push({ variants: fam["族"].slice() });
    }

    const d = (j["养成道具"] && Array.isArray(j["养成道具"]["星级三档"])) ? j["养成道具"]["星级三档"] : [];
    for (const fam of d) {
        if (!fam || !Array.isArray(fam["变体"]) || fam["变体"].length !== EXPECT.starTier) {
            addProblem("星级三档族「" + (fam && fam["族"]) + "」成员数 ≠ " + EXPECT.starTier + "（拒绝启用）");
            continue;
        }
        out.charTalent.starTier.push({ base: fam["族"], variants: fam["变体"].slice() });
    }

    const pc = (j["养成道具"] && j["养成道具"]["单点色"]) ? j["养成道具"]["单点色"] : null;
    if (pc && Array.isArray(pc["族"])) {
        const samp = pc["采样"] || {};
        const dy = (typeof samp["dy"] === "number") ? samp["dy"] : -70;
        const tol = (typeof pc["色相容差"] === "number") ? pc["色相容差"] : 20;
        for (const fam of pc["族"]) {
            if (!fam || !Array.isArray(fam["变体"]) || fam["变体"].length < 2) {
                addProblem("单点色族「" + (fam && fam["族"]) + "」格式不对或成员 < 2（拒绝启用）");
                continue;
            }
            const hues = fam["色相"] || {};
            const variants = [];
            for (const v of fam["变体"]) {
                if (typeof v !== "string") continue;
                const hv = hues[v];
                if (typeof hv !== "number" || !isFinite(hv)) {
                    addProblem("单点色族「" + fam["族"] + "」的「" + v + "」缺色相参考值（拒绝启用）");
                    variants.length = 0;
                    break;
                }
                variants.push({ name: v, hue: hv });
            }
            if (!variants.length) continue;
            out.gemTalent.pointColor.push({
                base: fam["族"], variants: variants, dy: dy, tol: tol
            });
        }
    }

    const fpc = (j["食物"] && j["食物"]["单点色"]) ? j["食物"]["单点色"] : null;
    if (fpc && Array.isArray(fpc["族"])) {
        const samp = fpc["采样"] || {};
        const dy = (typeof samp["dy"] === "number") ? samp["dy"] : -55;
        const maxDist = (typeof fpc["最大距离"] === "number") ? fpc["最大距离"] : 30;
        for (const fam of fpc["族"]) {
            if (!fam || !Array.isArray(fam["变体"]) || fam["变体"].length < 2) {
                addProblem("食物单点色族「" + (fam && fam["族"]) + "」格式不对或成员 < 2（拒绝启用）");
                continue;
            }
            const refs = fam["参考"] || {};
            const variants = [];
            for (const v of fam["变体"]) {
                if (typeof v !== "string") continue;
                const rf = refs[v];
                if (!rf || typeof rf["色相"] !== "number" || typeof rf["饱和"] !== "number") {
                    addProblem("食物单点色族「" + fam["族"] + "」的「" + v + "」缺 色相/饱和 参考值（拒绝启用）");
                    variants.length = 0;
                    break;
                }
                variants.push({ name: v, hue: rf["色相"], sat: rf["饱和"] });
            }
            if (!variants.length) continue;
            out.foodPoint.potionColor.push({
                base: fam["族"], variants: variants, dy: dy, maxDist: maxDist
            });
        }
    }

    out.stats = {
        threeVariant: out.food.threeVariant.length,
        twin: out.food.twin.length,
        sameShape: out.material.sameShape.length,
        starTier: out.charTalent.starTier.length,
        pointColor: out.gemTalent.pointColor.length,
        potionColor: out.foodPoint.potionColor.length,
        twinRegionPending: twinRegionPending
    };
    out.ok = (out.problems.length === 0);
    return out;
}

function buildIndex(roster) {
    const idx = {
        threeVariantOf: new Map(),
        twinOf: new Map(),
        sameShapeOf: new Map(),
        starTierOf: new Map(),
        twinNestedIn: new Map(),
        twinAttachedTo: new Map()
    };
    if (!roster || !roster.ok) return idx;
    for (const fam of roster.food.threeVariant) {
        for (const v of fam.variants) idx.threeVariantOf.set(v, fam);
    }
    for (const fam of roster.food.twin) {
        for (const v of fam.variants) idx.twinOf.set(v, fam);
    }
    for (const fam of roster.food.twin) {
        const baseName = fam.variants[0];
        const tv = idx.threeVariantOf.get(baseName);
        if (!tv || tv.variants[2] !== baseName) continue;
        for (const v of fam.variants) {
            idx.twinOf.delete(v);
            if (v === baseName) continue;
            idx.twinNestedIn.set(v, { kind: "threeVariant", fam: tv });
        }
        idx.twinAttachedTo.set(tv.base, fam);
    }
    for (const fam of roster.material.sameShape) {
        for (const v of fam.variants) idx.sameShapeOf.set(v, fam);
    }
    for (const fam of roster.charTalent.starTier) {
        for (const v of fam.variants) idx.starTierOf.set(v, fam);
    }
    idx.pointColorOf = new Map();
    for (const fam of (roster.gemTalent ? roster.gemTalent.pointColor : [])) {
        for (const v of fam.variants) idx.pointColorOf.set(v.name, fam);
    }
    idx.potionColorOf = new Map();
    for (const fam of (roster.foodPoint ? roster.foodPoint.potionColor : [])) {
        for (const v of fam.variants) idx.potionColorOf.set(v.name, fam);
    }
    return idx;
}

function familyOf(idx, name) {
    if (!idx || typeof name !== "string") return { kind: null, fam: null };
    if (idx.twinNestedIn && idx.twinNestedIn.has(name)) {
        const e = idx.twinNestedIn.get(name);
        return { kind: e.kind, fam: e.fam, nestedTwin: idx.twinAttachedTo.get(e.fam.base) || null };
    }
    if (idx.twinOf.has(name)) return { kind: "twin", fam: idx.twinOf.get(name) };
    if (idx.threeVariantOf.has(name)) {
        const tv = idx.threeVariantOf.get(name);
        const attached = idx.twinAttachedTo ? idx.twinAttachedTo.get(tv.base) : null;
        return { kind: "threeVariant", fam: tv, nestedTwin: attached || null };
    }
    if (idx.potionColorOf && idx.potionColorOf.has(name)) {
        return { kind: "potionColor", fam: idx.potionColorOf.get(name) };
    }
    if (idx.pointColorOf && idx.pointColorOf.has(name)) {
        return { kind: "pointColor", fam: idx.pointColorOf.get(name) };
    }
    if (idx.sameShapeOf.has(name)) return { kind: "sameShape", fam: idx.sameShapeOf.get(name) };
    if (idx.starTierOf.has(name)) return { kind: "starTier", fam: idx.starTierOf.get(name) };
    return { kind: null, fam: null };
}

return { ROSTER_PATH: ROSTER_PATH, parseRoster: parseRoster, buildIndex: buildIndex, familyOf: familyOf };
};
__defs["scan.js"] = function (__req) {
const { GRID, PAGER, CELLS, TWIN, SPECIAL, FILTER } = __req("config.js");
const { capture, srcMatOf, matSize, disposeRegion, checkResolution, initPixelReader, pixelReady, isCancelled, writeText, settingBool, settingList, settingText, readText, readMatBgr, px, cropBase, ocrText, bulkStatsSnapshot, toBytesStatsSnapshot, hostCropStats, hostCropReset, DIAG } = __req("util.js");
const { openBagAndSwitchTab, listTabs, RESULT } = __req("bag-open.js");
const { scrollRowsVerified, prepareScrollTarget } = __req("pager.js");
const { thumbState } = __req("slider.js");
const { findZones, findZonesSettled, rowOccupancy } = __req("cells.js");
const { parseRoster, buildIndex, ROSTER_PATH } = __req("roster.js");
const { applyOwnedFilter, twinClickSet, parseOwnedSetting } = __req("roster-filter.js");
const { parseFeatures, FEATURE_PATH } = __req("templates.js");
const { recognizeScreen } = __req("recognize.js");
const { loadDigitTemplates, readCount } = __req("digits.js");
const { decideTwin } = __req("identify.js");
const { cellRects } = __req("recognize.js");
const { buildOutput, buildApiOutput, buildTextReport, buildHistoryEntry, mergeHistory, formatLocalTime } = __req("goodout.js");
const { makeRunDir, makeDebugDir, makeJsonlWriter, savePageShot, resultFile, historyFile, setAccount } = __req("out.js");
const { isSpecialTab, specialTabOf, listSpecialAliases, loadSpecialFeatures, buildSpecialScan, dragToBottom, readCurrency, SPECIAL_TABS } = __req("special.js");









const RETIRED_PATH = "assets/背包扫描/名单/绝版料理.json";









async function waitForCellsSettled(opts) {
    const res = await findZonesSettled(sampleZonesOnce, opts || {});
    return res;
}

function sampleZonesOnce() {
    let frame = null;
    try {
        frame = capture();
        const mat = srcMatOf(frame);
        const sz = matSize(mat);
        if (!pixelReady()) initPixelReader(mat);
        const zones = findZones(mat, sz);
        return { zones: zones, sz: sz };
    } finally {
        disposeRegion(frame);
    }
}

const SCAN_PAGES = ["养成道具", "食物", "材料"];
const VALID_PAGES = SCAN_PAGES.concat(listSpecialAliases(), SPECIAL_TABS);

function logError(text) {
    try {
        if (typeof log !== "undefined" && log && typeof log.Error === "function") log.Error(text);
    } catch (e) { }
}

function snapshotIdent(ctx) {
    if (!ctx || !ctx.ok) return null;
    const f = ctx.stats ? ctx.stats.filter : null;
    if (!f) return null;
    return {
        ownedCount: f.ownedCount,
        removedCount: f.removedCount,
        twinClickCount: f.twinClickCount
    };
}

function emitDiagnostics(title, list, apiMode, problems) {
    const arr = Array.isArray(list) ? list : [];
    for (const x of arr) {
        const line = title + "：" + x;
        if (apiMode) logError(line);
        else problems.push(line);
    }
}

function allRetiredNames() {
    const out = [];
    try {
        const text = readText(RETIRED_PATH);
        if (!text) return out;
        const spec = JSON.parse(text);
        for (const k of ["单件", "三变体族", "孪生变体"]) {
            const arr = spec[k];
            if (!Array.isArray(arr)) continue;
            for (const n of arr) {
                if (typeof n === "string" && n && out.indexOf(n) < 0) out.push(n);
            }
        }
    } catch (e) { }
    return out;
}

function initIdentify(pages, ownedList) {
    const owned = Array.isArray(ownedList) ? ownedList : [];
    const out = { ok: false, roster: null, index: null, byTab: {}, stats: {}, problems: [],
        filter: null, twinClick: null };
    const text = readText(ROSTER_PATH);
    if (!text) { out.problems.push("名单读取失败：" + ROSTER_PATH); return out; }
    const rs = parseRoster(text);
    if (!rs.ok) {
        for (const p of rs.problems) out.problems.push("名单：" + p);
        return out;
    }
    out.roster = rs;
    out.index = buildIndex(rs);
    const featText = readText(FEATURE_PATH);
    if (!featText) {
        out.problems.push("特征文件读取失败：" + FEATURE_PATH + "（请先跑 node tools/生成模板特征.js）");
        return out;
    }
    const feats = parseFeatures(featText, { featSize: 30, hueBins: 18 });
    if (!feats.ok) {
        for (const p of feats.problems.slice(0, 5)) out.problems.push("特征：" + p);
        return out;
    }
    for (const tab of pages) {
        const arr = feats.byTab[tab];
        if (!arr || !arr.length) {
            out.problems.push("特征里没有页签 " + tab);
            continue;
        }
        out.byTab[tab] = arr;
        out.stats[tab] = {
            templates: arr.length,
            keptBgr: arr.filter(function (e) { return !!e.bgr; }).length,
            featSize: feats.meta.featSize
        };
    }
    if (Object.keys(out.byTab).length !== pages.length) {
        out.problems.push("有页签的模板特征没加载成功（" + pages.join("、") + "）");
        return out;
    }
    const decoySet = (function () {
        const set = new Set();
        const tv = (rs.food && rs.food.threeVariant) ? rs.food.threeVariant : [];
        for (const fam of tv) {
            const v = fam.variants;
            if (!Array.isArray(v) || v.length < 3) continue;
            set.add(v[0]);
            set.add(v[2]);
        }
        return set;
    })();
    out.isVariantDecoy = function (n) { return decoySet.has(n); };
    out.filter = { removed: [], families: [], problems: [], specLoaded: false };
    let retiredSpec = null;
    try {
        const specText = readText(RETIRED_PATH);
        if (specText) { retiredSpec = JSON.parse(specText); out.filter.specLoaded = true; }
        else out.filter.problems.push("绝版料理清单读取失败（" + RETIRED_PATH + "）—— 将不剔除任何物品");
    } catch (e) {
        out.filter.problems.push("绝版料理清单解析失败：" + ((e && e.message) ? e.message : e) + " —— 将不剔除任何物品");
    }
    if (retiredSpec) {
        const ps = parseOwnedSetting(owned, retiredSpec);
        for (const p of ps.problems) out.filter.problems.push(p);
        for (const tab of pages) {
            const f = applyOwnedFilter(out.byTab[tab], rs, ps.owned, retiredSpec, tab);
            out.byTab[tab] = f.templates;
            for (const n of f.removed) out.filter.removed.push(tab + "/" + n);
            for (const fam of f.families) out.filter.families.push(fam);
            for (const p of f.problems) out.filter.problems.push(tab + "：" + p);
        }
        out.twinClick = twinClickSet(rs, ps.owned, retiredSpec);
    } else {
        out.twinClick = null;
    }
    const seenFam = new Set();
    out.filter.families = out.filter.families.filter(function (f) {
        if (seenFam.has(f.kind + "|" + f.base)) return false;
        seenFam.add(f.kind + "|" + f.base); return true;
    });
    out.stats.filter = {
        ownedCount: owned.length,
        removedCount: out.filter.removed.length,
        twinClickCount: out.twinClick === null ? -1 : out.twinClick.size
    };
    out.featureMeta = { total: feats.meta.total, withBgr: feats.meta.withBgr, sizeMB: Math.round(featText.length / 1048576 * 100) / 100 };
    const ds = loadDigitTemplates();
    if (!ds || !ds.ok) {
        out.problems.push("数字模板缺失（" + (ds ? ds.missing.join(",") : "?") +
            "）—— 数量识别不可靠");
        return out;
    }
    out.digitStatus = ds;
    out.ok = (out.problems.length === 0);
    return out;
}

function preflightResolution() {
    let frame = null;
    try {
        frame = capture();
        const chk = checkResolution(frame);
        if (!chk.ok) return { ok: false, msg: chk.msg || "无法读取画面尺寸" };
        if (!chk.matched) logError(chk.msg);
        const mat = srcMatOf(frame);
        if (!mat) return { ok: false, msg: "无 SrcMat" };
        if (!pixelReady()) {
            const pr = initPixelReader(mat);
            if (!pr.ok) return { ok: false, msg: "取色 API 全部不可用：" + pr.report.join(" ") };
        }
        return { ok: true, w: chk.w, h: chk.h, matched: chk.matched };
    } catch (e) {
        return { ok: false, msg: "预检异常：" + (e && e.message ? e.message : e) };
    } finally {
        disposeRegion(frame);
    }
}

function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = [];
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
        let cur = [i];
        for (let j = 1; j <= n; j++) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = cur;
    }
    return prev[n];
}

function pickNearestVariant(text, variants) {
    const res = { name: null, rule: "levenshtein", uncertain: false, note: "" };
    const txt = String(text === undefined || text === null ? "" : text).replace(/\s+/g, "");
    if (!txt) { res.uncertain = true; res.note = "OCR 空结果，无法判定孪生"; return res; }
    const scored = variants.map(function (v) { return { v: v, d: levenshtein(txt, v) }; });
    scored.sort(function (x, y) { return x.d - y.d; });
    const best = scored[0], second = scored[1];
    if (!best) { res.uncertain = true; res.note = "族内无变体"; return res; }
    if (second && second.d - best.d <= 1) {
        res.uncertain = true;
        res.note = "孪生判定打平（" + best.v + "=" + best.d + " / " + second.v + "=" + second.d + "），不硬猜";
        return res;
    }
    res.name = best.v;
    res.note = "详情 OCR「" + txt + "」最近 ⇒ " + best.v + "（距离 " + best.d + "）";
    return res;
}

const FOREIGN_LCS_RATIO = 0.25;

function lcsLen(a, b) {
    const m = a.length, n = b.length;
    if (!m || !n) return 0;
    let prev = new Array(n + 1).fill(0);
    for (let i = 1; i <= m; i++) {
        const cur = new Array(n + 1).fill(0);
        for (let j = 1; j <= n; j++) {
            cur[j] = (a[i - 1] === b[j - 1])
                ? prev[j - 1] + 1
                : Math.max(prev[j], cur[j - 1]);
        }
        prev = cur;
    }
    return prev[n];
}

function normText(t) {
    return String(t === undefined || t === null ? "" : t)
        .replace(/\s+/g, "")
        .replace(/[「」『』·・.。,，:：;；!！?？'"()（）\[\]]/g, "");
}

function ratioTo(txt, name) {
    const a = normText(txt), b = normText(name);
    if (!a || !b) return 0;
    return lcsLen(a, b) / Math.max(1, Math.min(a.length, b.length));
}

function ocrOkButForeign(text, second, detail) {
    const txt = normText(text);
    if (!txt) return false;
    if (!second) return false;
    const names = [];
    if (Array.isArray(second.variants)) {
        for (const v of second.variants) if (v) names.push(v);
    }
    if (second.provisional) names.push(second.provisional);
    if (second.family) names.push(second.family);
    if (!names.length) return false;

    const isDescribe = !!(detail && (detail.mode === "contains" || detail.mode === "containsAny"));

    if (!isDescribe) {
        let best = 0;
        for (const nm of names) { const r = ratioTo(txt, nm); if (r > best) best = r; }
        return best < FOREIGN_LCS_RATIO;
    }

    if (!/[·・]/.test(String(text))) return false;
    const pos = detail && detail.positive ? [detail.positive] : [];
    const neg = detail && detail.negative ? [detail.negative] : [];
    let best = 0;
    for (const nm of pos.concat(neg)) { const r = ratioTo(txt, nm); if (r > best) best = r; }
    return best < FOREIGN_LCS_RATIO;
}

async function resolveTwins(cells, stats) {
    if (!TWIN.enabled) return;
    const pending = cells.filter(function (c) {
        return c.stage2 && c.stage2.needsClick && !c.stage2.regionReady;
    });
    if (pending.length) {
        stats.twinRegionPending = (stats.twinRegionPending || 0) + pending.length;
        stats.notes.push(pending.length + " 格孪生待判定，但名单里这些孪生族的详情区域缺失或为全零" +
            "（孪生族的详情区域本应都已填好，请检查 assets/背包扫描/名单/变体族.json 的「详情.区域」）⇒ 已跳过点击");
    }
    const todo = cells.filter(function (c) {
        return c.stage2 && c.stage2.needsClick && c.stage2.regionReady;
    });
    if (!todo.length) return;
    let lastClickCol = null;
    for (const c of todo) {
        if (isCancelled()) { stats.notes.push("孪生点击被取消"); break; }
        const colDef = CELLS.columns[c.col - 1];
        const cx = Math.round((colDef.l + colDef.r) / 2);
        const cy = Math.round(c.y0 - CELLS.tplBottomUp - CELLS.tplSize / 2);
        let frame = null;
        try {
            click(cx, cy);
            lastClickCol = c.col;
            await sleep(TWIN.clickSettleMs);
            frame = capture();
            const dt = c.stage2.detail;
            const ocr = ocrText(frame, { x: dt.x, y: dt.y, w: dt.w, h: dt.h }, TWIN.ocrThreshold);
            c.stage2.ocrRaw = ocr.text;
            const vars = (c.stage2.variants && c.stage2.variants.length >= 2) ? c.stage2.variants : null;
            let r2 = null;
            if (ocrOkButForeign(ocr.text, c.stage2, dt)) {
                c.name = null;
                c.method = "detail-foreign";
                c.uncertain = true;
                c.note = "详情 OCR「" + ocr.text + "」与本族「" +
                    ((c.stage2.family || "?") ) + "」的任何变体名都不相似 ⇒ " +
                    "判定不采信（这一格很可能不是本族物品）";
                stats.notes.push("r" + c.row + "c" + c.col +
                    " 详情 OCR 与族内改名都不像，已按未识别处理：" + ocr.text);
                stats.twinRejected = (stats.twinRejected || 0) + 1;
                continue;
            }
            const isDescribeRule = dt && (dt.mode === "contains" || dt.mode === "containsAny");
            if (isDescribeRule) {
                r2 = decideTwin({ detail: dt }, ocr.text);
            } else if (vars) {
                r2 = pickNearestVariant(ocr.text, vars);
                if (!r2.name && dt && dt.mode) {
                    const fb = decideTwin({ detail: dt }, ocr.text);
                    fb.note = "编辑距离打平，退回关键词规则；" + (fb.note || "");
                    r2 = fb;
                }
            } else if (dt && dt.mode) {
                r2 = decideTwin({ detail: dt }, ocr.text);
            } else {
                r2 = { name: null, uncertain: true, note: "族既无变体列表也无判据", rule: "" };
            }
            c.stage2.rule = r2.rule || "";
            const provisional = (typeof c.stage2.provisional === "string") ? c.stage2.provisional : null;
            if (r2.name) {
                c.name = r2.name;
                c.method = "detail";
                c.uncertain = !!r2.uncertain;
                c.note = r2.note || ("详情 OCR ⇒ " + r2.name);
            } else if (provisional) {
                c.name = provisional;
                c.method = "detail";
                c.uncertain = true;
                c.note = (r2.note || ("孪生详情 OCR 判不出（原文：" + (ocr.text || "空") + "）")) +
                    "；已确认属美味版这一档，暂按「" + provisional + "」输出";
            } else {
                c.uncertain = true;
                c.note = r2.note || "孪生详情 OCR 判不出（原文：" + (ocr.text || "空") + "）";
            }
            stats.twinClicked = (stats.twinClicked || 0) + 1;
        } catch (e) {
            c.uncertain = true;
            c.note = "孪生点击/OCR 异常：" + ((e && e.message) ? e.message : e);
            stats.notes.push("孪生格 r" + c.row + "c" + c.col + " 点击异常：" + c.note);
        } finally {
            disposeRegion(frame);
        }
    }
    try {
        const hp = await prepareScrollTarget({ col: lastClickCol });
        stats.hoverUsed = { x: hp.x, y: hp.y, fromCol: lastClickCol };
        try { click(hp.x, hp.y); } catch (e2) {
            stats.notes.push("孪生判定后悬停点左键失败：" + ((e2 && e2.message) ? e2.message : e2));
        }
    } catch {                             }
}

function readBulkDiag() {
    const def = { fast: 0, slow: 0, shape: "", form: "", tried: [], fail: null };
    try {
        const b = (typeof bulkStatsSnapshot === "function") ? bulkStatsSnapshot() : null;
        const t = (typeof toBytesStatsSnapshot === "function") ? toBytesStatsSnapshot() : null;
        const out = {
            fast: (b && typeof b.fast === "number") ? b.fast : 0,
            slow: (b && typeof b.slow === "number") ? b.slow : 0,
            shape: (b && typeof b.shape === "string") ? b.shape : "",
            form: (t && typeof t.form === "string") ? t.form : "",
            tried: (t && Array.isArray(t.tried)) ? t.tried.slice() : [],
            fail: (t && t.fail) ? String(t.fail) : null
        };
        if (b && b.shapeHits && typeof b.shapeHits === "object") out.shapeHits = Object.assign({}, b.shapeHits);
        return out;
    } catch (e) {
        def.err = (e && e.message) ? String(e.message).slice(0, 120) : "readBulkDiag 异常";
        return def;
    }
}

function bulkDelta(cur, prev) {
    if (!cur) return null;
    const p = prev || { fast: 0, slow: 0 };
    const dF = (cur.fast || 0) - (p.fast || 0);
    const dS = (cur.slow || 0) - (p.slow || 0);
    return {
        fast: dF > 0 ? dF : 0,
        slow: dS > 0 ? dS : 0,
        shape: cur.shape || "",
        form: cur.form || "",
        tried: cur.tried || [],
        fail: cur.fail || null,
        cum: { fast: cur.fast || 0, slow: cur.slow || 0 }
    };
}

function writeDebugScreen(jsonl, pageName, screenIdx, shot, ident, zones, reshoot, tms, thumb, screenNotes, bulkDiag, cropMs, cropN, pxMs, pxN) {
    const rec = {
        page: pageName,
        screen: screenIdx,
        zones: (zones && zones.length) ? zones.length : 0,
        cells: (ident && ident.cells) ? ident.cells.length : 0,
        shot: shot
    };
    if (reshoot) rec.reshoot = true;
    if (thumb) rec.thumb = thumb;
    if (tms) {
        rec.tms = tms;
        rec.cropMs = cropMs; rec.cropN = cropN;
        rec.pxMs = pxMs; rec.pxN = pxN;
    }
    rec.bulk = bulkDiag || { fast: 0, slow: 0, shape: "", form: "", tried: [], fail: null };
    if (Array.isArray(screenNotes) && screenNotes.length) rec.notes = screenNotes;
    if (!ident) rec.identNull = true;
    if (ident && Array.isArray(ident.cellErrors) && ident.cellErrors.length) {
        rec.cellErrors = ident.cellErrors;
    }
    if (ident && ident.screen) {
        rec.plausible = !!ident.screen.plausible;
        rec.screenMean = ident.screen.meanScore;
        rec.screenReason = ident.screen.reason || "";
    }
    if (typeof ident === "object" && ident && typeof ident.candTotal === "number") {
        rec.candTotal = ident.candTotal;
    }
    if (ident && ident.cells) {
        rec.cellsIdent = ident.cells.map(function (c) {
            const o = {
                r: c.row, c: c.col, y0: c.y0,
                name: c.name, m: c.method, s: c.score,
                u: c.uncertain ? 1 : 0,
                n: c.note || "",
                q: c.count, qv: c.countVia || "", qa: c.countAmbiguous ? 1 : 0,
                qr: c.countReason || ""
            };
            if (c.weak) { o.weak = 1; o.weakName = c.weakName || ""; }
            if (typeof c.margin === "number")      o.margin = c.margin;
            if (typeof c.coarseScore === "number") o.cs = c.coarseScore;
            if (typeof c.secondScore === "number") o.ss = c.secondScore;
            if (c.secondName)                      o.sn = c.secondName;
            if (c.decidedBy)                       o.dby = c.decidedBy;
            if (c.decidedBy2)                      o.by2 = c.decidedBy2;
            if (c.uncertainReason)                 o.ur = c.uncertainReason;
            if (c.garbage)                         o.garbage = 1;
            if (c.riskFlag)                        o.rflag = c.riskFlag;
            const sec = c.stage2;
            if (sec) {
                if (sec.dOdd !== undefined) {
                    o.dOdd = sec.dOdd; o.dNormal = sec.dNormal; o.dDeli = sec.dDeli;
                }
                if (sec.rule) o.rule = sec.rule;
                if (sec.ocrRaw !== undefined) o.ocrRaw = sec.ocrRaw;
                if (sec.garbage) o.garbage = 1;
            }
            return o;
        });
    }
    jsonl.write(rec);
}

async function readFilterPoints(mat) {
    let hit = 0;
    for (let i = 0; i < FILTER.px.length; i++) {
        const p = FILTER.px[i];
        const c = px(mat, p.y, p.x);
        if (c && c[0] === FILTER.color[0] && c[1] === FILTER.color[1] && c[2] === FILTER.color[2]) hit++;
    }
    return { hit: hit, total: FILTER.px.length, on: hit === FILTER.px.length };
}

async function ensureFilterOff(pageName, stats) {
    const out = { checked: false, on: false, hit: 0, total: 0 };
    if (!FILTER.enabled || pageName !== FILTER.tab) return out;
    let frame = null;
    let mat = null;
    try {
        frame = capture();
        mat = srcMatOf(frame);
        if (mat && !pixelReady()) initPixelReader(mat);
    } catch (e) {
        stats.notes.push("筛选检测截图失败：" + ((e && e.message) ? e.message : e));
        return out;
    }
    try {
        if (!mat) return out;
        const r = await readFilterPoints(mat);
        out.checked = true;
        out.on = r.on;
        out.hit = r.hit;
        out.total = r.total;
    } finally {
        disposeRegion(frame);
    }
    stats.filterState = { on: out.on, hit: out.hit, total: out.total };
    if (!out.on) return out;
    stats.notes.push("检测到食物页筛选开启（" + out.hit + "/" + out.total + "）⇒ 取消筛选");
    for (let i = 0; i < FILTER.clearBtn.times; i++) {
        try { click(FILTER.clearBtn.x, FILTER.clearBtn.y); } catch (e) { break; }
        await sleep(FILTER.clearBtn.gapMs);
    }
    for (let i = 0; i < FILTER.blankClick.times; i++) {
        try { click(FILTER.blankClick.x, FILTER.blankClick.y); } catch (e) { break; }
        await sleep(FILTER.blankClick.gapMs);
    }
    return out;
}

async function scanPage(pageName, identCtx, opts) {
    const t0 = Date.now();
    const candTotalOfPage = mergeTwinCandidates(
        ((identCtx && identCtx.byTab && identCtx.byTab[pageName]) || []).map(function (t) { return t.name; }),
        (pageName === "食物") ? twinExtraNames(identCtx) : null).length;
    const stats = {
        page: pageName,
        screens: 0,
        turns: 0,
        rowsAdvanced: 0,
        endOfList: 0,
        unconfirmed: 0,
        cancelled: 0,
        fullPage: false,
        falseEnd: 0,
        eqOk: false,
        elapsedMs: 0,
        notes: []
    };
    const dbgDir = (opts && opts.debugDir) || null;
    const dbgJsonl = (opts && opts.dbgJsonl) || null;
    const reuseBag = !!(opts && opts.reuseBag === true);
    if (opts && opts.skipNav === true) {
        stats.bagReused = reuseBag;
        stats.navSkipped = true;
    } else {
        const navText = await openBagAndSwitchTab({
            openBag: !reuseBag,
            targetTab: pageName
        });
        const navOk = (navText === RESULT.OK);
        if (!navOk) {
            stats.notes.push("未能进入页签：" + navText);
            stats.elapsedMs = Date.now() - t0;
            return stats;
        }
        stats.bagReused = reuseBag;
    }
    await ensureFilterOff(pageName, stats);
    try {
        const hp0 = await prepareScrollTarget();
        stats.hoverPoint = { x: hp0.x, y: hp0.y };
    } catch (e) {
        stats.notes.push("导航后归位失败：" + ((e && e.message) ? e.message : e));
    }
    const settle = await waitForCellsSettled({ minZones: GRID.rows });
    if (settle.timedOut) {
        stats.notes.push("等加载取色超时（" + settle.elapsedMs + "ms / " + settle.tries +
            " 次）仍未见有效严色带 —— 可能是空页签，也可能是加载更慢，后续如报无格子请先看这条");
    }
    const maxScreens = opts.maxScreens || 60;
    let completedPages = 0;
    const perScreenRows = GRID.rows;
    let cellsSeen = 0;
    const partial = (opts && opts.partial) ? opts.partial : null;
    const pageItems = [];
    let bulkPrev = dbgJsonl ? { fast: readBulkDiag().fast, slow: readBulkDiag().slow } : { fast: 0, slow: 0 };

    for (let s = 0; s < maxScreens; s++) {
        if (isCancelled()) { stats.cancelled++; stats.notes.push("用户取消于第 " + s + " 屏"); break; }

        let frame = null;
        let ident = null;
        let zonesI = null;
        let szI = null;
        let pageItemsStart = -1;
        let dbgShot = null;
        const notesBase = stats.notes.length;
        const tms = dbgJsonl ? { capture: 0, zones: 0, recognize: 0, crop: 0, cropN: 0, pixel: 0, pixelN: 0, count: 0, total: 0 } : null;
        const tStart = tms ? Date.now() : 0;
        let tMark = tStart;
        let cropMs = 0, cropN = 0, pxMs = 0, pxN = 0;
        const mark = tms ? function (k) { const n = Date.now(); tms[k] = n - tMark; tMark = n; } : function () { };

        try {
            frame = capture();
            mark("capture");
        } catch (e) {
            stats.notes.push("第 " + s + " 屏截图失败：" + ((e && e.message) ? e.message : e));
            break;
        }

        let reachedBottom = false;
        let fullPage = false;
        const knownTop = (opts && s === 0 && typeof opts.knownTopHasThumb === "boolean")
            ? opts.knownTopHasThumb : null;
        try {
            if (knownTop !== null) {
                fullPage = !knownTop;
                stats.thumbProbe = {
                    band: "top", hit: null, total: null, minHit: null,
                    state: knownTop ? "TOP_HAS_THUMB(from dragToBottom)" : "TOP_NO_THUMB(from dragToBottom)",
                    reused: true
                };
            } else {
                const sl = (s === 0)
                    ? await thumbState({ band: "top", tab: pageName })
                    : await thumbState({ band: "bottom", tab: pageName });
                if (s === 0) {
                    fullPage = !(sl && sl.hasThumb);
                } else {
                    reachedBottom = !!(sl && sl.atBottom);
                }
                stats.thumbProbe = {
                    band: (s === 0) ? "top" : "bottom",
                    hit: sl ? sl.evidence.hit : null,
                    total: sl ? sl.evidence.total : null,
                    minHit: sl ? sl.evidence.minHit : null,
                    state: sl ? sl.state : "?"
                };
            }
        } catch (e) {
            stats.notes.push("第 " + s + " 屏把手读数失败（按未到底处理）：" +
                ((e && e.message) ? e.message : e));
        }
        if (reachedBottom && !(opts && opts.alreadyAtBottom === true)) {
            await sleep(CELLS.bottomSettleMs);
            let frame2 = null;
            try {
                frame2 = capture();
                if (frame2) {
                    disposeRegion(frame);
                    frame = frame2;
                    frame2 = null;
                    stats.bottomReshoot = true;
                }
            } catch (e) {
                stats.notes.push("到底屏重截失败（沿用原帧）：" + ((e && e.message) ? e.message : e));
            } finally {
                disposeRegion(frame2);
            }
        }
        try {
            const mat = srcMatOf(frame);
            const sz = matSize(mat);
            if (!sz.rows || !sz.cols) throw new Error("无法读取图像尺寸");
            szI = sz;
            zonesI = findZones(mat, szI);
            mark("zones");
            cellsSeen += zonesI.length * GRID.cols;
        } catch (e) {
            stats.notes.push("第 " + s + " 屏找格子失败：" + ((e && e.message) ? e.message : e));
            disposeRegion(frame);
            break;
        }
        try {
            const m = srcMatOf(frame);
            const szn = matSize(m);
            if (opts && typeof opts.recognize === "function") {
                ident = await opts.recognize({
                    frame: frame, mat: m, sz: szn, zones: zonesI,
                    screenIndex: s, readCount: readCount, cellRects: cellRects
                });
            } else if (identCtx && identCtx.byTab[pageName]) {
                const getCrop = function (x, y, cw, chh) {
                    const tc = tms ? Date.now() : 0;
                    let cr = null;
                    try {
                        cr = cropBase(frame, { x: x, y: y, w: cw, h: chh });
                        if (!cr) return null;
                        const cm = srcMatOf(cr);
                        const rd = readMatBgr(cm);
                        return rd.ok ? rd.bgr : null;
                    } catch { return null; }
                    finally { if (cr) disposeRegion(cr); if (tms) { cropMs += Date.now() - tc; cropN++; } }
                };
                const getPixel = function (x, y) {
                    const tp = tms ? Date.now() : 0;
                    const v = px(m, y, x);
                    if (tms) { pxMs += Date.now() - tp; pxN++; }
                    return v;
                };
                const getOccupancy = function (y0o) { return rowOccupancy(m, szn, y0o); };
                ident = recognizeScreen(null, szn.cols, szn.rows, zonesI, {
                    tab: pageName,
                    templates: identCtx.byTab[pageName],
                    candTotal: candTotalOfPage,
                    rosterIndex: identCtx.index,
                    screenIndex: s,
                    twinClick: identCtx.twinClick,
                    isVariantDecoy: identCtx.isVariantDecoy,
                    getCrop: getCrop,
                    getPixel: getPixel,
                    getOccupancy: getOccupancy,
                    srcMat: m
                });
            }
            if (ident) {
                const _tCount = tms ? Date.now() : 0;
                for (let ci = 0; ci < ident.cells.length; ci++) {
                    const c = ident.cells[ci];
                    const rc = cellRects(c.y0)[c.col - 1];
                    if (!rc) { c.countReason = "取不到数字区矩形"; continue; }
                    try {
                        const cnt = readCount(frame, rc.digit, (identCtx && identCtx.digitOpts) || {});
                        c.count = (cnt.value === null || cnt.value === undefined) ? null : cnt.value;
                        c.countOk = (c.count !== null) && !cnt.ambiguous;
                        c.countVia = cnt.via || "";
                        c.countAmbiguous = !!cnt.ambiguous;
                        c.countText = (cnt.template && cnt.template.adopted)
                            ? cnt.template.adopted.map(function (a) { return a.d; }).join("") : "";
                        c.countScore = null;
                        c.countReason = cnt.note || "";
                    } catch (e) {
                        c.count = null; c.countOk = false;
                        c.countReason = "数量识别异常：" + ((e && e.message) ? e.message : e);
                    }
                }
                if (tms) tms.count = Date.now() - _tCount;
            }
        } catch (e) {
            stats.notes.push("第 " + s + " 屏识别异常：" + ((e && e.message) ? e.message : e));
        }
        mark("recognize");
        if (tms) {
            tms.crop = cropMs; tms.cropN = cropN;
            tms.pixel = pxMs; tms.pixelN = pxN;
            tms.total = Date.now() - tStart;
            const hs = hostCropStats();
            tms.hcMs = hs.ms; tms.hcCalls = hs.calls;
            tms.hcFast = hs.fast; tms.hcSlow = hs.slow;
            tms.hcForm = hs.form; tms.hcFail = hs.fail;
            hostCropReset();
        }
        if (dbgJsonl) dbgShot = savePageShot(frame, dbgDir, pageName, s);
        disposeRegion(frame);
        frame = null;
        if (ident && TWIN.enabled) await resolveTwins(ident.cells, stats);
        if (ident) {
            pageItemsStart = pageItems.length;
            pageItems.push.apply(pageItems, ident.cells);
            if (partial) { partial.items = pageItems; partial.screens = stats.screens; }
            if (ident.screen && !ident.screen.plausible) {
                stats.notes.push("第 " + s + " 屏判为异常屏：" + ident.screen.reason);
            }
        }
        if (dbgJsonl) {
            const bNow = readBulkDiag();
            const bDelta = bulkDelta(bNow, bulkPrev);
            bulkPrev = { fast: bNow.fast, slow: bNow.slow };
            writeDebugScreen(dbgJsonl, pageName, s, dbgShot, ident, zonesI, reachedBottom, tms, stats.thumbProbe, stats.notes.slice(notesBase), bDelta, cropMs, cropN, pxMs, pxN);
        }
        stats.screens++;
        if (opts && typeof opts.stopWhen === "function" && opts.stopWhen(pageItems)) {
            stats.earlyStop = true;
            stats.notes.push((opts.stopReason || "目标物品已全部找到") +
                " ⇒ 第 " + s + " 屏后停止本页签");
            break;
        }
        if (fullPage) {
            stats.endOfList++;
            stats.fullPage = true;
            if (stats.thumbProbe) {
                stats.thumbProbe.fullPage = true;
                stats.thumbProbe.fullPageNote = "顶部区未见把手 ⇒ 物品不满一页，无需翻页";
            }
            break;
        }
        if (reachedBottom) {
            stats.endOfList++;
            if (s === 0) {
                stats.falseEnd++;
                stats.notes.push("第 0 屏即判定到底 —— 若该页签应为空则正常，否则需人工复核");
            }
            break;
        }
        const scrollRes = await scrollRowsVerified(perScreenRows, completedPages, {
            retryCount: PAGER.turnRetryCount,
            itemsSeen: cellsSeen
        });
        stats.turns++;
        if (scrollRes.outcome === "advanced") {
            stats.rowsAdvanced += scrollRes.advancedRows;
            completedPages++;
            continue;
        }
        if (scrollRes.outcome === "endOfList") {
            stats.endOfList++;
            break;
        }
        if (scrollRes.outcome === "cancelled") {
            stats.cancelled++;
            stats.notes.push("翻页被取消于第 " + s + " 屏后");
            break;
        }
        stats.unconfirmed++;
        stats.notes.push("第 " + s + " 屏后位移无法判定：" + (scrollRes.error || "未知") +
            " —— 已停止本页签以免漏扫");
        break;
    }

    try {
        const _rf = [];
        for (const c of pageItems) {
            if (c && c.riskFlag) _rf.push(c);
        }
        stats.riskFlagCount = _rf.length;
        if (_rf.length) {
            stats.notes.push("⚠ 风险观测旗 " + _rf.length + " 格（" + pageName +
                "）：双模板都不像且领先<阈值，当前判定可能随图像质量翻转，建议人工抽查 —— " +
                _rf.slice(0, 8).map(function (c) {
                    return "r" + c.row + "c" + c.col + " " + (c.name || "?");
                }).join("、") + (_rf.length > 8 ? " 等" : ""));
        }
    } catch (e) {
        stats.notes.push("风险旗统计异常：" + ((e && e.message) ? e.message : e));
    }

    const expected = (stats.turns - stats.endOfList - stats.unconfirmed - stats.cancelled) * perScreenRows;
    stats.eqOk = (expected === stats.rowsAdvanced);
    stats.expectedRows = expected;
    stats.elapsedMs = Date.now() - t0;
    stats.items = pageItems;
    return stats;
}

const BENIGN_NOTES = [
    /^已到列表底部$/,
    /⇒ 第 \d+ 屏后停止本页签$/,
    /^滚轮兜底已翻到列表底部/,
    /^第 \d+ 次尝试成功$/,
    /第 \d+ 屏即判定到底/,
    /顶部区未见把手/,
    /物品不满一页/,
    /本页签无需翻页/,
    /检测到食物页筛选开启/
];

function isBenignNote(note) {
    const n = String(note || "");
    for (const re of BENIGN_NOTES) if (re.test(n)) return true;
    return false;
}

const SPECIAL_NAMES = {
    "武器": ["精锻用魔矿", "精锻用良矿", "精锻用杂矿"],
    "圣遗物": ["祝圣精华", "祝圣油膏"],
    "贵重道具": ["无主的星辉", "无主的星尘", "纠缠之缘", "相遇之缘"]
};

async function runSpecialPage(alias, o) {
    const t0 = Date.now();
    const tab = specialTabOf(alias);
    const stats = {
        page: alias, tab: tab,
        screens: 0, rowsAdvanced: 0, endOfList: 0,
        cells: 0, hits: 0, items: [], currency: [],
        notes: [], earlyStop: false, dragged: false, dragFallback: false,
        elapsedMs: 0
    };
    if (!tab) {
        stats.notes.push("不是特殊页签：" + alias);
        stats.elapsedMs = Date.now() - t0;
        return stats;
    }
    const built = buildSpecialScan(tab, SPECIAL_NAMES[tab] || []);
    if (!built.ok) {
        for (const x of built.problems) stats.notes.push(x);
        stats.elapsedMs = Date.now() - t0;
        return stats;
    }

    const navText = await openBagAndSwitchTab({
        openBag: !o.reuseBag,
        targetTab: tab
    });
    if (navText !== RESULT.OK) {
        stats.notes.push("未能进入页签：" + navText);
        stats.elapsedMs = Date.now() - t0;
        return stats;
    }

    const isStatic = (tab === "武器" || tab === "圣遗物");
    let alreadyAtBottom = false;
    if (isStatic) {
        const dr = await dragToBottom(tab);
        stats.dragTraces = dr.traces || [];
        stats.dragNeed = dr.needDrag;
        if (dr.needDrag === false) {
            stats.dragged = false;
            stats.noDragNeeded = true;
            stats.notes.push("顶部区未见把手 ⇒ 物品不满一页，无需拖拽");
        } else if (dr.ok) {
            stats.dragged = true;
            alreadyAtBottom = true;
        } else {
            stats.dragFallback = true;
            stats.notes.push("拖拽到底失败（" + dr.reason + "）⇒ 退回滚轮翻页兜底");
        }
    }

    let st = null;
    try {
        st = await scanPage(tab, null, {
            maxScreens: o.maxScreens,
            debugDir: o.debugDir,
            dbgJsonl: o.dbgJsonl,
            reuseBag: o.reuseBag,
            partial: o.partial,
            recognize: built.recognize,
            stopWhen: built.stopWhen,
            skipNav: true,
            alreadyAtBottom: alreadyAtBottom,
            knownTopHasThumb: (stats.dragNeed === true) ? true
                : ((stats.dragNeed === false) ? false : null)
        });
    } catch (e) {
        stats.notes.push("扫描异常：" + ((e && e.message) ? e.message : e));
        stats.elapsedMs = Date.now() - t0;
        return stats;
    }

    for (const k of ["screens", "rowsAdvanced", "endOfList", "elapsedMs"]) {
        if (typeof st[k] === "number") stats[k] = st[k];
    }
    stats.earlyStop = !!st.earlyStop;
    stats.items = st.items || [];
    stats.hits = stats.items.length;
    for (const n of (st.notes || [])) stats.notes.push(n);

    if (tab === "贵重道具" && SPECIAL.currency && SPECIAL.currency.enabled) {
        let fr = null;
        try {
            fr = capture();
            const cur = readCurrency(fr);
            stats.currency = cur.items;
            for (const x of cur.problems) stats.notes.push(x);
        } catch (e) {
            stats.notes.push("原石/摩拉读取异常：" + ((e && e.message) ? e.message : e));
        } finally {
            disposeRegion(fr);
        }
    }
    stats.elapsedMs = Date.now() - t0;
    return stats;
}

async function run(opts) {
    const apiMode = (opts !== undefined && opts !== null);
    const o0 = apiMode ? opts : {};
    const outputOn = (apiMode && typeof o0.output === "boolean") ? o0.output : true;
    const acct = apiMode
        ? ((typeof o0.account === "string") ? o0.account : "")
        : settingText("account", "");
    setAccount(acct);
    var cancelUtil = __req("util.js");
    if (apiMode && o0.ignoreCancel === true && cancelUtil && typeof cancelUtil.setForceIgnoreCancel === "function") {
        cancelUtil.setForceIgnoreCancel(true);
    }
    try {
        return await runCore(opts, apiMode, outputOn);
    } catch (e) {
        const msg = (e && e.message) ? e.message : String(e);
        if (outputOn) {
            try {
                makeRunDir();
                const out = {
                    扫描时间: formatLocalTime(new Date()),
                    耗时秒: 0,
                    摘要: [],
                    异常重复: [],
                    异常未识别: [],
                    分类: {},
                    未识别: [],
                    问题: ["扫描异常终止：" + msg]
                };
                writeTextSafe(resultFile(), buildTextReport(out));
                writeTextSafe(historyFile(), mergeHistory(readTextSafe(historyFile()), buildHistoryEntry(out)));
            } catch { }
        }
        throw e;
    } finally {
        try {
            if (cancelUtil && typeof cancelUtil.setForceIgnoreCancel === "function") cancelUtil.setForceIgnoreCancel(false);
        } catch (eReset) { }
    }
}

async function runCore(opts, apiMode, outputOn) {
    const o = opts || {};
    if (apiMode && o.pages !== undefined) {
        if (!Array.isArray(o.pages)) {
            throw new Error("pages 必须是数组，合法值：" + VALID_PAGES.join("、"));
        }
        if (!o.pages.length) throw new Error("pages 不能是空数组");
        const bad = o.pages.filter(function (p) { return typeof p !== "string" || VALID_PAGES.indexOf(p) < 0; });
        if (bad.length) {
            throw new Error("pages 含非法值：" + bad.join("、") + "，合法值：" + VALID_PAGES.join("、"));
        }
        const seenTab = new Map();
        for (const p of o.pages) {
            const t = isSpecialTab(p) ? specialTabOf(p) : p;
            if (seenTab.has(t)) {
                throw new Error("pages 含重复页签：「" + seenTab.get(t) + "」与「" + p + "」指向同一个页签「" + t + "」");
            }
            seenTab.set(t, p);
        }
    }
    const pre = preflightResolution();
    if (!pre.ok) throw new Error("分辨率/画面预检失败：" + pre.msg);
    const runDir = outputOn ? makeRunDir() : null;
    const allPages = listTabs().filter(function (n) { return SCAN_PAGES.indexOf(n) >= 0; });
    const specialAliases = listSpecialAliases();
    const selectable = allPages.concat(specialAliases);
    let pages;
    if (apiMode) {
        pages = Array.isArray(o.pages) ? o.pages.slice() : allPages;
    } else {
        const fromSettings = settingList("pages", null);
        pages = fromSettings ? fromSettings.filter(function (p) { return selectable.indexOf(p) >= 0; }) : allPages;
        if (!pages.length) pages = allPages;
    }

    const allStats = [];
    const problems = [];
    const normalPages = pages.filter(function (p) { return !isSpecialTab(p); });
    const specialPages = pages.filter(function (p) { return isSpecialTab(p); });
    if (specialPages.length) {
        const sf = loadSpecialFeatures();
        if (!sf.ok) {
            for (const x of sf.problems) problems.push(x);
        }
    }
    const maxScreens = (typeof o.maxScreens === "number" && o.maxScreens > 0)
        ? o.maxScreens
        : 60;
    const debugOn = (typeof o.debug === "boolean") ? o.debug : (apiMode ? false : settingBool("debug", false));
    const debugDir = debugOn ? makeDebugDir() : null;
    const dbgJsonl = debugDir ? makeJsonlWriter(debugDir + "/records.json") : null;
    DIAG.on = !!dbgJsonl;
    let identCtx = null;
    let identInfo = null;
    try {
        const ownedList = apiMode
            ? allRetiredNames()
            : (settingList("ownedFoods", null, { distinguishEmpty: true }) || []);
        if (normalPages.length) {
            identCtx = initIdentify(normalPages, ownedList);
            identInfo = snapshotIdent(identCtx);
            if (!identCtx.ok) {
                const probs = identCtx.problems.slice();
                const flt = (identCtx.filter && identCtx.filter.problems) ? identCtx.filter.problems.slice() : [];
                for (const x of flt) probs.push(x);
                emitDiagnostics("识别层初始化失败", probs, apiMode, problems);
                identCtx = null;
            } else if (identCtx.filter && identCtx.filter.problems && identCtx.filter.problems.length) {
                emitDiagnostics("绝版清单处理异常", identCtx.filter.problems.slice(), apiMode, problems);
            }
        } else {
            identCtx = null;
        }
    } catch (e) {
        identCtx = null;
        identInfo = null;
        emitDiagnostics("识别层初始化异常", [((e && e.message) ? e.message : String(e))], apiMode, problems);
    }
    let partial0 = null;
    let firstPageDone = false;
    const pageAttempts = (typeof o.pageAttempts === "number" && o.pageAttempts > 0)
        ? o.pageAttempts : 2;
    for (const p of pages) {
        if (isCancelled()) {
            const msg = "用户取消，页签「" + p + "」及之后未扫描";
            problems.push(msg);
            if (apiMode) logError(msg);
            break;
        }
        let pageStat = null;
        let lastErr = "";
        for (let attempt = 1; attempt <= pageAttempts; attempt++) {
            const reuseBag = (attempt === 1) ? firstPageDone : false;
            try {
                partial0 = { page: p, items: [], screens: 0, t0: Date.now() };
                const isSp = isSpecialTab(p);
                pageStat = isSp
                    ? await runSpecialPage(p, {
                        maxScreens: maxScreens, reuseBag: reuseBag,
                        debugDir: debugDir, dbgJsonl: dbgJsonl, partial: partial0
                    })
                    : await scanPage(p, identCtx, {
                        maxScreens: maxScreens,
                        debugDir: debugDir,
                        dbgJsonl: dbgJsonl,
                        reuseBag: reuseBag,
                        partial: partial0
                    });
                firstPageDone = true;
                if (attempt > 1) problems.push("页签「" + p + "」第 " + attempt + " 次尝试成功");
                break;
            } catch (e) {
                lastErr = (e && e.message) ? e.message : String(e);
                pageStat = null;
                firstPageDone = false;
                if (attempt < pageAttempts) {
                    problems.push("页签「" + p + "」第 " + attempt + " 次异常（" + lastErr + "）⇒ 本页重开背包重试");
                }
            }
        }
        if (pageStat) {
            allStats.push(pageStat);
            firstPageDone = true;
        } else {
            const partial = (partial0 && partial0.page === p) ? partial0 : null;
            allStats.push({
                page: p, screens: partial ? partial.screens : 0,
                turns: 0, rowsAdvanced: 0, eqOk: false,
                notes: ["异常：" + lastErr],
                elapsedMs: (partial && partial.t0) ? (Date.now() - partial.t0) : 0,
                endOfList: 0, unconfirmed: 0, falseEnd: 0,
                items: partial ? (partial.items || []) : []
            });
            const giveUp = "页签「" + p + "」连续 " + pageAttempts + " 次异常，已放弃：" + lastErr;
            problems.push(giveUp);
            if (apiMode) logError(giveUp);
            firstPageDone = false;
        }
    }
    for (const st of allStats) {
        for (const n of (st.notes || [])) {
            if (isBenignNote(n)) continue;
            const line = st.page + "：" + n;
            problems.push(line);
            if (apiMode) logError(line);
        }
    }
    const _twinExtra = twinExtraNames(identCtx);

    let watchText = "";
    try {
        watchText = settingText("watchMaterials", "");
    } catch (e) {
        problems.push("关注材料读取异常：" + ((e && e.message) ? e.message : e));
    }

    let scanOut = null;
    {
        scanOut = buildOutput({
            pages: allStats.map(function (s) {
                const sp = isSpecialTab(s.page);
                return {
                    page: s.page, items: s.items || [],
                    screens: s.screens, rowsAdvanced: s.rowsAdvanced || 0,
                    endOfList: s.endOfList || 0,
                    special: sp,
                    sparse: sp,
                    targetTotal: sp
                        ? (((SPECIAL_NAMES[specialTabOf(s.page)] || []).length) +
                           ((s.page === "抽卡资源&摩拉" && SPECIAL.currency && SPECIAL.currency.enabled)
                                ? SPECIAL.currency.regions.length : 0))
                        : undefined,
                    cells: s.cells,
                    hits: s.hits,
                    currency: s.currency || [],
                    candidates: sp ? [] : mergeTwinCandidates(
                        ((identCtx && identCtx.byTab[s.page]) || []).map(function (t) { return t.name; }),
                        (s.page === "食物") ? _twinExtra : null)
                };
            }),
            elapsedMs: allStats.reduce(function (a, s) { return a + (s.elapsedMs || 0); }, 0),
            resolution: pre.w + "x" + pre.h,
            startedAt: formatLocalTime(new Date()),
            problems: problems
        });
        const watchList = parseWatchList(watchText);
        const watched = watchList.length ? collectWatched(scanOut, watchList) : [];
        if (outputOn) {
            if (!writeTextSafe(resultFile(), buildTextReport(scanOut, watched))) {
                problems.push("扫描结果落盘失败：" + resultFile() + "（宿主文件白名单可能不含该扩展名）");
            }
            const oldHistory = readTextSafe(historyFile());
            if (!writeTextSafe(historyFile(), mergeHistory(oldHistory, buildHistoryEntry(scanOut)))) {
                problems.push("历史记录落盘失败：" + historyFile());
            }
        }
        const statsText = logSummary(scanOut);
        if (outputOn) logResultPath(resultFile());
        if (!apiMode) {
            try {
                const nr = notifyScanResult(scanOut, statsText, watchText);
                if (nr.sent) {
                    if (typeof log !== "undefined" && log && typeof log.Info === "function") {
                        log.Info("已发送扫描结果通知" + (nr.count ? "（含关注材料 " + nr.count + " 项）" : ""));
                    }
                } else if (nr.reason) {
                    problems.push("扫描结果通知未发送：" + nr.reason);
                    if (typeof log !== "undefined" && log && typeof log.Warn === "function") {
                        log.Warn("扫描结果通知未发送：" + nr.reason);
                    }
                }
            } catch (e) {
                problems.push("扫描结果通知异常：" + ((e && e.message) ? e.message : e));
            }
        }
    }
    const output = apiMode ? buildApiOutput(scanOut) : scanOut;
    return { runDir: runDir, output: output, outputWritten: outputOn, ident: identInfo };
}

function twinExtraNames(identCtx) {
    const m = {};
    const rs = identCtx && identCtx.roster;
    const click = identCtx && identCtx.twinClick;
    if (!rs || !rs.ok || !click || !click.size) return m;
    for (const fam of ((rs.food && rs.food.twin) || [])) {
        if (!click.has(fam.base)) continue;
        for (const v of fam.variants) m[v] = true;
    }
    return m;
}

function mergeTwinCandidates(baseNames, extra) {
    const out = baseNames.slice();
    if (!extra) return out;
    const seen = new Set(out);
    for (const n of Object.keys(extra)) {
        if (seen.has(n)) continue;
        seen.add(n);
        out.push(n);
    }
    return out;
}

function logSummary(out) {
    try {
        const text = buildStatsText(out);
        if (!text) return null;
        if (typeof log === "undefined" || !log) return text;
        if (typeof log.Info === "function") log.Info(text);
        else if (typeof log.info === "function") log.info(text);
        return text;
    } catch (e) { return null; }
}

function buildStatsText(out) {
    const lines = [];
    for (const s of (out.摘要 || [])) {
        const tot = (s.total === undefined) ? s.count : s.total;
        lines.push(s.page + " " + s.count + "/" + tot + " 种");
    }
    if (!lines.length) return null;
    return "统计：" + lines.join("；");
}

function logResultPath(p) {
    try {
        if (typeof log === "undefined" || !log) return;
        const text = "扫描结果路径：" + p;
        if (typeof log.Info === "function") log.Info(text);
        else if (typeof log.info === "function") log.info(text);
    } catch (e) { }
}

const NOTIFY_MAX_CHARS = 480;

function parseWatchList(text) {
    const out = [];
    const seen = new Set();
    const raw = String(text === undefined || text === null ? "" : text);
    const parts = raw.split(/[，,、;；\n\r]+/);
    for (const p of parts) {
        const n = p.trim();
        if (!n) continue;
        if (seen.has(n)) continue;
        seen.add(n);
        out.push(n);
    }
    return out;
}

function collectWatched(out, watchList) {
    const res = [];
    if (!watchList || !watchList.length) return res;
    const qty = new Map();
    for (const page of Object.keys(out.分类 || {})) {
        for (const it of (out.分类[page] || [])) {
            const nm = it["材料"];
            if (typeof nm !== "string") continue;
            if (qty.has(nm)) continue;
            qty.set(nm, (typeof it["数量"] === "number") ? it["数量"] : null);
        }
    }
    for (const name of watchList) {
        res.push({
            name: name,
            count: qty.has(name) ? qty.get(name) : null,
            found: qty.has(name)
        });
    }
    return res;
}

function buildNotifyMessage(statsText, watched) {
    if (!statsText) return null;
    const lines = [statsText];
    let used = statsText.length;
    if (watched && watched.length) {
        lines.push("扫描到关注物品数量如下：");
        used += lines[1].length + 1;
        const rest = [];
        for (const w of watched) {
            let line;
            if (!w.found) line = w.name + "×未扫到";
            else if (w.count === null) line = w.name + "×?";
            else line = w.name + "×" + w.count;
            if (used + line.length + 1 > NOTIFY_MAX_CHARS) { rest.push(line); continue; }
            lines.push(line);
            used += line.length + 1;
        }
        if (rest.length) lines.push("（还有 " + rest.length + " 项未显示）");
    }
    return lines.join("\n");
}

function notifyScanResult(out, statsText, watchText) {
    const list = parseWatchList(watchText);
    const watched = list.length ? collectWatched(out, list) : [];
    const msg = buildNotifyMessage(statsText, watched);
    if (!msg) return { sent: false, reason: "无统计行可发" };
    try {
        if (typeof notification !== "undefined" && notification &&
            typeof notification.send === "function") {
            notification.send(msg);
            return { sent: true, message: msg, count: watched.length };
        }
        return { sent: false, reason: "宿主未提供 notification.send（manifest 需 allow_js_notification）" };
    } catch (e) {
        return { sent: false, reason: "发送失败：" + ((e && e.message) ? e.message : e) };
    }
}

function writeTextSafe(path, content) {
    return writeText(path, content, false);
}

function readTextSafe(path) {
    try { return readText(path); } catch { return null; }
}

return { initIdentify: initIdentify, ocrOkButForeign: ocrOkButForeign, scanPage: scanPage, run: run, parseWatchList: parseWatchList, collectWatched: collectWatched, buildNotifyMessage: buildNotifyMessage, notifyScanResult: notifyScanResult };
};
__defs["slider.js"] = function (__req) {
const { THUMB } = __req("config.js");
const { capture, srcMatOf, matSize, disposeRegion, px, pixelReady, initPixelReader } = __req("util.js");



const L = (c) => 0.299 * c[2] + 0.587 * c[1] + 0.114 * c[0];

function pickBand(tab) {
    return (tab === THUMB.artifactTab) ? THUMB.topArtifact : THUMB.top;
}

function scanBand(mat, sz, band) {
    const vals = [];
    for (let y = band.y0; y <= band.y1; y += THUMB.step) {
        const a = px(mat, y, THUMB.xBright);
        const b = px(mat, y, THUMB.xDark);
        if (!a || !b) continue;
        vals.push(Math.round((L(a) - L(b)) * 10) / 10);
    }
    let hit = 0;
    for (let i = 0; i < vals.length; i++) if (vals[i] >= THUMB.thr) hit++;
    return { hit: hit, total: vals.length, vals: vals };
}

function bandResult(band, s) {
    const has = s.total > 0 && s.hit >= band.minHit;
    return {
        has: has, hit: s.hit, total: s.total, vals: s.vals,
        y0: band.y0, y1: band.y1, minHit: band.minHit
    };
}

async function thumbHoverState(opts) {
    const o = opts || {};
    const H = THUMB.hover;
    const out = {
        ok: false, kind: "hover", hit: 0, total: 0,
        hasThumb: false, vals: [], reason: ""
    };
    const ys = [];
    for (let y = H.y0; y <= H.y1; y += H.step) ys.push(y);
    out.total = ys.length;
    if (!ys.length) { out.reason = "悬停取样区间为空"; return out; }
    if (!pixelReady()) { out.reason = "取色不可用"; return out; }
    let frame = null;
    try {
        frame = capture();
        const mat = srcMatOf(frame);
        if (!mat) { out.reason = "无图像"; return out; }
        const sz = matSize(mat);
        if (!sz.rows || !sz.cols) { out.reason = "无法读取图像尺寸"; return out; }
        if (!pixelReady()) {
            const pr = initPixelReader(mat);
            if (!pr.ok) { out.reason = "取色 API 不可用：" + pr.report.join(" "); return out; }
        }
        let hit = 0;
        for (let i = 0; i < ys.length; i++) {
            const v = px(mat, ys[i], H.x);
            if (!v) { out.vals.push(null); continue; }
            out.vals.push([v[0], v[1], v[2]]);
            if (v[0] === H.color[0] && v[1] === H.color[1] && v[2] === H.color[2]) hit++;
        }
        out.hit = hit;
        out.ok = true;
        out.hasThumb = (hit === ys.length);
        out.reason = out.hasThumb ? "底部区命中悬停把手" : ("底部区未见悬停把手（" + hit + "/" + ys.length + "）");
        return out;
    } catch (e) {
        out.reason = "截图/读数异常：" + ((e && e.message) ? e.message : e);
        return out;
    } finally {
        disposeRegion(frame);
    }
}

async function thumbState(opts) {
    const o = opts || {};
    const which = (o.band === "top") ? "top" : "bottom";
    const tab = (typeof o.tab === "string") ? o.tab : "";
    const out = {
        ok: false, band: which, state: "UNKNOWN",
        hasThumb: false, atBottom: false, evidence: {}
    };

    if (!pixelReady()) out.evidence.reason = "取色不可用";

    let frame = null;
    try {
        frame = capture();
        const mat = srcMatOf(frame);
        if (!mat) { out.evidence.reason = "无图像"; return out; }
        const sz = matSize(mat);
        if (!sz.rows || !sz.cols) { out.evidence.reason = "无法读取图像尺寸"; return out; }
        if (!pixelReady()) {
            const pr = initPixelReader(mat);
            if (!pr.ok) { out.evidence.reason = "取色 API 不可用：" + pr.report.join(" "); return out; }
        }

        if (which === "top") {
            const band = pickBand(tab);
            const s = scanBand(mat, sz, band);
            const r = bandResult(band, s);
            out.ok = true;
            out.hasThumb = r.has;
            out.state = r.has ? "TOP_HAS_THUMB" : "TOP_NO_THUMB";
            out.evidence = {
                seg: { y0: band.y0, y1: band.y1 },
                hit: r.hit, total: r.total, minHit: r.minHit,
                vals: r.vals, tab: tab
            };
            return out;
        }

        const band = THUMB.bottom;
        const s = scanBand(mat, sz, band);
        const r = bandResult(band, s);
        out.ok = true;
        out.hasThumb = r.has;
        out.atBottom = r.has;
        out.state = r.has ? "BOTTOM" : "NO_HANDLE";
        out.evidence = {
            seg: { y0: band.y0, y1: band.y1 },
            hit: r.hit, total: r.total, minHit: r.minHit,
            vals: r.vals,
            reason: r.has ? "底部区命中把手" : "底部区未见把手"
        };
        return out;
    } catch (e) {
        out.evidence.reason = "截图/读数异常：" + ((e && e.message) ? e.message : e);
        out.state = "UNKNOWN";
        return out;
    } finally {
        disposeRegion(frame);
    }
}

return { thumbHoverState: thumbHoverState, thumbState: thumbState };
};
__defs["special.js"] = function (__req) {
const { SPECIAL } = __req("config.js");
const { parseFeatures } = __req("templates.js");
const { srcMatOf, disposeRegion, readText, readMatBgr, cropBase, loadMat, makeTemplateRo, hostGrayArea30, findAll, setRoThreshold, disposeRo } = __req("util.js");
const { rowOccupancy } = __req("cells.js");
const { cellRects } = __req("recognize.js");
const { ncc } = __req("features.js");
const { readCount } = __req("digits.js");
const { thumbState, thumbHoverState } = __req("slider.js");









const SPECIAL_TABS = ["武器", "圣遗物", "贵重道具"];

const TAB_ALIAS = {
    "锻造矿": "武器",
    "狗粮经验": "圣遗物",
    "抽卡资源&摩拉": "贵重道具"
};

function specialTabOf(name) {
    if (SPECIAL_TABS.indexOf(name) >= 0) return name;
    return Object.prototype.hasOwnProperty.call(TAB_ALIAS, name) ? TAB_ALIAS[name] : null;
}

function isSpecialTab(name) { return specialTabOf(name) !== null; }

function listSpecialAliases() { return Object.keys(TAB_ALIAS); }

let featCache = null;

function loadSpecialFeatures() {
    if (featCache) return featCache;
    const out = { ok: false, byTab: {}, meta: null, problems: [] };
    const text = readText(SPECIAL.featurePath);
    if (!text) {
        out.problems.push("特殊物品特征读取失败：" + SPECIAL.featurePath);
        featCache = out;
        return out;
    }
    const f = parseFeatures(text, { featSize: SPECIAL.featSize });
    if (!f.ok) {
        for (const p of f.problems.slice(0, 5)) out.problems.push("特殊物品特征：" + p);
        featCache = out;
        return out;
    }
    for (const tab of SPECIAL_TABS) {
        const arr = f.byTab[tab];
        if (!arr || !arr.length) { out.problems.push("特殊物品特征里没有页签 " + tab); continue; }
        out.byTab[tab] = arr;
    }
    out.meta = f.meta;
    out.ok = (out.problems.length === 0);
    featCache = out;
    return out;
}

function quantDown(bgr, w, h, n) {
    const out = new Uint8Array(n * n);
    const cw = w / n, ch = h / n;
    for (let by = 0; by < n; by++) {
        const y0 = Math.floor(by * ch), y1 = Math.max(y0 + 1, Math.floor((by + 1) * ch));
        for (let bx = 0; bx < n; bx++) {
            const x0 = Math.floor(bx * cw), x1 = Math.max(x0 + 1, Math.floor((bx + 1) * cw));
            let s = 0, c = 0;
            for (let y = y0; y < y1; y++) {
                const base = y * w;
                for (let x = x0; x < x1; x++) {
                    const i = (base + x) * 3;
                    s += 0.114 * bgr[i] + 0.587 * bgr[i + 1] + 0.299 * bgr[i + 2];
                    c++;
                }
            }
            out[by * n + bx] = c ? Math.max(0, Math.min(255, Math.round(s / c))) : 0;
        }
    }
    return out;
}

function hueHist(bgr, w, h) {
    const bins = 18;
    const hist = new Array(bins).fill(0);
    let total = 0;
    for (let p = 0, i = 0; p < w * h; p++, i += 3) {
        const b = bgr[i], g = bgr[i + 1], r = bgr[i + 2];
        const mx = (r > g) ? (r > b ? r : b) : (g > b ? g : b);
        const mn = (r < g) ? (r < b ? r : b) : (g < b ? g : b);
        const d = mx - mn;
        if (mx === 0) continue;
        if ((d / mx) <= 0.20) continue;
        let hue;
        if (mx === r) hue = ((g - b) / d) % 6;
        else if (mx === g) hue = (b - r) / d + 2;
        else hue = (r - g) / d + 4;
        hue *= 60;
        if (hue < 0) hue += 360;
        let bin = Math.floor(hue / 360 * bins);
        if (bin < 0) bin = 0;
        if (bin >= bins) bin = bins - 1;
        hist[bin]++;
        total++;
    }
    if (!total) return null;
    for (let i = 0; i < bins; i++) hist[i] /= total;
    return hist;
}

function l1(a, b) {
    if (!a || !b) return 2;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s;
}

function r3(v) { return Math.round(v * 1000) / 1000; }

function matchCell(cropBgr, w, h, tpls, opts) {
    const o = opts || {};
    const out = { name: null, score: null, margin: null, method: "", note: "" };
    if (!cropBgr || !tpls || !tpls.length) { out.note = "无模板"; return out; }

    const g = o.isGray ? cropBgr : quantDown(cropBgr, w, h, SPECIAL.featSize);
    const scored = [];
    for (const t of tpls) {
        if (!t || !t.gray || t.gray.length !== g.length) continue;
        scored.push({ name: t.name, s: ncc(g, t.gray), hist: t.hist });
    }
    if (!scored.length) { out.note = "模板长度不符"; return out; }
    scored.sort(function (a, b) { return b.s - a.s; });
    const best = scored[0];
    out.score = Math.round(best.s * 10000) / 10000;
    out.margin = (scored.length > 1) ? Math.round((best.s - scored[1].s) * 10000) / 10000 : null;
    if (best.s < SPECIAL.minScore) {
        out.method = "below-threshold";
        out.note = "最高分 " + out.score + " < " + SPECIAL.minScore + " ⇒ 非目标物品";
        return out;
    }
    if (scored.length > 1 && (best.s - scored[1].s) < SPECIAL.tieMargin) {
        const second = scored[1];
        let bgrForHue = cropBgr;
        if (o.isGray) {
            if (typeof o.getBgr === "function") {
                try { bgrForHue = o.getBgr(); } catch (e) { bgrForHue = null; }
            } else {
                bgrForHue = null;
            }
        }
        const hc = bgrForHue ? hueHist(bgrForHue, w, h) : null;
        if (hc && best.hist && second.hist) {
            const d1 = l1(hc, best.hist);
            const d2 = l1(hc, second.hist);
            if (Math.abs(d2 - d1) >= SPECIAL.tieHueL1) {
                const pick = (d1 < d2) ? best : second;
                out.name = pick.name;
                out.method = "hue-tiebreak";
                out.note = "NCC 打平（" + r3(best.s) + " / " + r3(second.s) + "）⇒ 色相判 " +
                    pick.name + "（L1 " + r3(d1) + " vs " + r3(d2) + "）";
                return out;
            }
            out.method = "tie-uncertain";
            out.note = "NCC 打平且色相也分不开（" + r3(best.s) + "/" + r3(second.s) +
                "，L1 差 " + r3(Math.abs(d2 - d1)) + " < " + SPECIAL.tieHueL1 + "）⇒ 不硬猜";
            return out;
        }
        out.method = "tie-no-hue";
        out.note = "NCC 打平（" + r3(best.s) + "/" + r3(second.s) + "）且无可用色相特征 ⇒ 不硬猜";
        return out;
    }
    out.name = best.name;
    out.method = "ncc";
    out.note = "NCC " + out.score + (out.margin === null ? "" : "（领先 " + out.margin + "）");
    return out;
}

function delayMs(ms) {
    if (!(ms > 0)) return;
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {  }
}

async function pressAndDrag() {
    const D = SPECIAL.drag;
    if (typeof moveMouseTo !== "function" || typeof leftButtonDown !== "function" ||
        typeof leftButtonUp !== "function") {
        return { ok: false, reason: "宿主缺少 moveMouseTo/leftButtonDown/leftButtonUp" };
    }

    const steps = Array.isArray(D.steps) ? D.steps : [{ dy: 10 }, { dy: 10 }];
    let y = D.startY;
    try {
        moveMouseTo(D.x, y);
        if (D.hoverDelayMs > 0) await sleep(D.hoverDelayMs);
        leftButtonDown();
        if (D.pressDelayMs > 0) await sleep(D.pressDelayMs);
        try {
            for (let i = 0; i < steps.length; i++) {
                const dy = (steps[i] && typeof steps[i].dy === "number") ? steps[i].dy : 10;
                y += dy;
                moveMouseTo(D.x, y);
                if (i < steps.length - 1) delayMs(D.stepGapMs);
            }
        } finally {
            leftButtonUp();
        }
        delayMs(D.settleMs);
        return { ok: true, reason: "", fromY: D.startY, toY: y, steps: steps.length };
    } catch (e) {
        return { ok: false, reason: (e && e.message) ? e.message : String(e) };
    }
}

async function dragToBottom(tab) {
    const D = SPECIAL.drag;
    const traces = [];
    if (D.preCheckDelayMs > 0) await sleep(D.preCheckDelayMs);
    const first = await thumbState({ band: "top", tab: tab });
    if (first.state === "UNKNOWN") {
        return { ok: false, needDrag: null, reason: "顶部区把手读数不可用（" +
            ((first.evidence && first.evidence.reason) || "未知") + "）", attempted: 0, traces: traces };
    }
    traces.push({
        phase: "pre", state: first.state, hasThumb: first.hasThumb,
        hit: first.evidence.hit, total: first.evidence.total, minHit: first.evidence.minHit
    });
    if (!first.hasThumb) {
        return { ok: true, needDrag: false, attempted: 0, atBottom: false, via: first.state, traces: traces };
    }
    let lastHover = null;
    for (let attempt = 0; attempt <= D.verifyRetry; attempt++) {
        const pr = await pressAndDrag();
        if (!pr.ok) {
            return { ok: false, needDrag: true, reason: "拖拽输入失败：" + pr.reason,
                attempted: attempt + 1, traces: traces };
        }
        const hv = await thumbHoverState();
        lastHover = hv;
        traces.push({
            phase: "drag", attempt: attempt + 1, hit: hv.hit, total: hv.total,
            hasThumb: hv.hasThumb, reason: hv.reason
        });
        if (hv.hasThumb) {
            return { ok: true, needDrag: true, attempted: attempt + 1, atBottom: true,
                via: "hover", traces: traces };
        }
    }
    return {
        ok: false, needDrag: true, attempted: D.verifyRetry + 1,
        reason: "连续 " + (D.verifyRetry + 1) + " 次拖拽后底部区仍无悬停把手（" +
            (lastHover ? lastHover.hit + "/" + lastHover.total : "?") +
            " 命中，需 " + (lastHover ? lastHover.total : "?") + "）⇒ 疑似单次拖拽幅度不足",
        via: "hover", traces: traces
    };
}

let currencyMats = null;

function loadCurrencyDigits() {
    if (currencyMats) return currencyMats;
    const arr = [];
    const miss = [];
    for (let d = 0; d <= 9; d++) {
        const m = loadMat(SPECIAL.currency.digitDir + "/" + d + ".png");
        if (!m) { miss.push(d); continue; }
        arr.push({ digit: d, mat: m });
    }
    currencyMats = { ok: miss.length === 0, mats: arr, missing: miss };
    return currencyMats;
}

let plusMat = null;

function loadPlusTemplate() {
    if (plusMat !== null) return plusMat;
    plusMat = loadMat(SPECIAL.currency.plusTpl) || false;
    return plusMat;
}

function findPlusAnchor(frame) {
    const out = { ok: false, x: 0, y: 0, score: null, reason: "" };
    const C = SPECIAL.currency;
    const tpl = loadPlusTemplate();
    if (!tpl) { out.reason = "原石加号模板缺失：" + C.plusTpl; return out; }
    const R = C.searchRect;
    const thr = (typeof C.plusThreshold === "number") ? C.plusThreshold : 0.85;
    let ro = null;
    try {
        ro = makeTemplateRo(tpl, R.x, R.y, R.w, R.h, thr);
        if (!ro) { out.reason = "无法构造加号识别对象"; return out; }
        setRoThreshold(ro, thr);
        const hits = findAll(frame, ro);
        if (!hits.length) { out.reason = "搜索区内未见原石加号（阈值 " + thr + "）"; return out; }
        let best = null;
        for (const h of hits) {
            if (h.score !== null && h.score < thr) continue;
            if (!best || (h.score !== null && (best.score === null || h.score > best.score))) best = h;
        }
        if (!best) { out.reason = "加号候选均低于阈值 " + thr; return out; }
        out.ok = true;
        out.x = best.x;
        out.y = best.y;
        out.score = best.score;
        return out;
    } catch (e) {
        out.reason = "加号匹配异常：" + ((e && e.message) ? e.message : e);
        return out;
    } finally {
        if (ro) disposeRo(ro);
    }
}

function decodeDigits(frame, rect, digitMats, opts) {
    const o = opts || {};
    const thr = (typeof o.threshold === "number") ? o.threshold : SPECIAL.currency.threshold;
    const maxGap = (typeof o.maxGapPx === "number") ? o.maxGapPx : SPECIAL.currency.maxGapPx;
    const out = { ok: false, value: null, text: "", digits: [], reason: "" };
    if (!frame || !rect) { out.reason = "传参为空"; return out; }
    if (!digitMats || !digitMats.length) { out.reason = "无数字模板"; return out; }
    const cands = [];
    for (const m of digitMats) {
        if (!m || !m.mat) continue;
        let ro = null;
        try {
            ro = makeTemplateRo(m.mat, rect.x, rect.y, rect.w, rect.h, thr);
            if (!ro) continue;
            setRoThreshold(ro, thr);
            const hits = findAll(frame, ro);
            for (const h of hits) {
                if (h.score !== null && h.score < thr) continue;
                cands.push({ d: m.digit, x: h.x, y: h.y, w: h.w, h: h.h, s: h.score });
            }
        } finally {
            if (ro) disposeRo(ro);
        }
    }
    if (!cands.length) { out.reason = "阈值 " + thr + " 下无数字候选"; return out; }
    cands.sort(function (a, b) { return b.s - a.s; });
    const kept = [];
    for (const c of cands) {
        let dup = false;
        for (const k of kept) {
            if (Math.abs(c.x - k.x) < Math.min(c.w, k.w) * 0.5 && Math.abs(c.y - k.y) < 6) { dup = true; break; }
        }
        if (!dup) kept.push(c);
        if (kept.length > 12) break;
    }
    kept.sort(function (a, b) { return a.x - b.x; });
    out.digits = kept.map(function (k) { return k.d; });
    for (let i = 1; i < kept.length; i++) {
        const g = kept[i].x - (kept[i - 1].x + kept[i - 1].w);
        if (g > maxGap) {
            out.reason = "第 " + i + " 位后出现 " + g + "px 断口（> " + maxGap + "）⇒ 不拼接";
            return out;
        }
    }
    let text = "";
    for (const k of kept) text += String(k.d);
    const v = parseInt(text, 10);
    out.text = text;
    out.value = isFinite(v) ? v : null;
    out.ok = out.value !== null;
    if (!out.ok) out.reason = "拼接结果无法转数字：" + text;
    return out;
}

function readCurrency(frame) {
    const res = { items: [], problems: [], anchor: null };
    if (!SPECIAL.currency.enabled) return res;
    const dm = loadCurrencyDigits();
    if (!dm.ok) {
        res.problems.push("摩拉数字模板缺失：" + dm.missing.join(",") + " ⇒ 原石/摩拉不读取");
        return res;
    }
    const anchor = findPlusAnchor(frame);
    res.anchor = { ok: anchor.ok, x: anchor.x, y: anchor.y, score: anchor.score, reason: anchor.reason };
    if (!anchor.ok) {
        res.problems.push("原石/摩拉定位失败：" + anchor.reason);
        return res;
    }
    const Lx = anchor.x;
    for (const rg of SPECIAL.currency.regions) {
        const x0 = Lx + rg.dx0;
        const x1 = Lx + rg.dx1;
        const rect = { x: x0, y: rg.y, w: x1 - x0 + 1, h: rg.h };
        const r = decodeDigits(frame, rect, dm.mats, {});
        if (r.ok) res.items.push({ name: rg.name, value: r.value, text: r.text, rect: rect });
        else {
            res.problems.push(rg.name + " 读取失败：" + r.reason +
                "（区域 x=" + x0 + "~" + x1 + "）" +
                (r.digits && r.digits.length ? "（已识别 " + r.digits.join("") + "）" : ""));
        }
    }
    return res;
}

function makeRecognize(tab, tpls, stopCtx) {
    return async function recognize(io) {
        const frame = io.frame;
        const mat = io.mat;
        const sz = io.sz;
        const zones = Array.isArray(io.zones) ? io.zones : [];
        const out = { ok: true, cells: [], screen: { plausible: true, meanScore: null, reason: "" } };
        const occRows = zones.map(function (z) {
            const yy = (z && typeof z === "object") ? z.y0 : z;
            if (typeof yy !== "number" || !isFinite(yy)) return null;
            const occ = rowOccupancy(mat, sz, yy);
            let n = 0;
            for (let i = 0; i < occ.length; i++) if (occ[i].occupied) n++;
            return { y0: yy, occ: occ, occupied: n };
        });
        const tailOnly = (tab === "武器" || tab === "圣遗物");
        let wantRows = null;
        if (tailOnly) {
            const used = [];
            for (let i = 0; i < occRows.length; i++) {
                if (occRows[i] && occRows[i].occupied > 0) used.push(i);
            }
            wantRows = new Set(used.slice(Math.max(0, used.length - 2)));
        }
        for (let zi = 0; zi < zones.length; zi++) {
            if (wantRows && !wantRows.has(zi)) continue;
            const y0 = zones[zi].y0;
            if (typeof y0 !== "number" || !isFinite(y0)) continue;
            const rects = io.cellRects(y0);
            const occ = occRows[zi] ? occRows[zi].occ : null;
            for (const R of rects) {
                if (occ && occ[R.col - 1] && occ[R.col - 1].occupied === false) {
                    out.cells.push({
                        screen: io.screenIndex, row: zi, col: R.col, y0: y0,
                        name: null, method: "empty", score: null,
                        count: null, countOk: false, countText: "", countReason: ""
                    });
                    continue;
                }
                let crop = null;
                try {
                    crop = cropBase(frame, { x: R.tpl.x, y: R.tpl.y, w: R.tpl.w, h: R.tpl.h });
                    if (!crop) continue;
                    const _cropMat = srcMatOf(crop);
                    let m = null;
                    let g30 = null;
                    try {
                        g30 = hostGrayArea30(_cropMat, R.tpl.w, R.tpl.h, SPECIAL.featSize);
                    } catch (_e) { g30 = null; }
                    if (g30 && g30.length === SPECIAL.featSize * SPECIAL.featSize) {
                        m = matchCell(g30, R.tpl.w, R.tpl.h, tpls, {
                            isGray: true,
                            getBgr: function () {
                                const rd2 = readMatBgr(_cropMat);
                                return rd2 && rd2.ok ? rd2.bgr : null;
                            }
                        });
                    } else {
                        const rd = readMatBgr(_cropMat);
                        if (!rd.ok) continue;
                        m = matchCell(rd.bgr, R.tpl.w, R.tpl.h, tpls);
                    }
                    if (!m || !m.name) continue;
                    const cnt = io.readCount(frame, R.digit, {});
                    const cell = {
                        screen: io.screenIndex, row: zi, col: R.col, y0: y0,
                        name: m.name,
                        count: (cnt.value === null || cnt.value === undefined) ? null : cnt.value,
                        countOk: (cnt.value !== null) && !cnt.ambiguous,
                        countText: "", countReason: cnt.note || "",
                        score: m.score, margin: m.margin, method: m.method, note: m.note
                    };
                    out.cells.push(cell);
                    if (stopCtx) stopCtx.add(m.name);
                } catch (e) {
                } finally {
                    if (crop) disposeRegion(crop);
                }
            }
        }
        return out;
    };
}

function makeStopChecker(names) {
    const want = new Set(names);
    return function (pageItems) {
        if (!want.size) return false;
        const have = new Set();
        for (const c of (pageItems || [])) {
            if (c && c.name && want.has(c.name)) have.add(c.name);
            if (have.size === want.size) return true;
        }
        return have.size === want.size;
    };
}

function buildSpecialScan(tab, names) {
    const feats = loadSpecialFeatures();
    if (!feats.ok) return { ok: false, problems: feats.problems, recognize: null, stopWhen: null };
    const tpls = feats.byTab[tab] || [];
    const stopCtx = new Set();
    return {
        ok: true,
        problems: [],
        tab: tab,
        names: names,
        templates: tpls,
        recognize: makeRecognize(tab, tpls, stopCtx),
        stopWhen: names && names.length ? makeStopChecker(names) : null
    };
}

return { SPECIAL_TABS: SPECIAL_TABS, TAB_ALIAS: TAB_ALIAS, specialTabOf: specialTabOf, isSpecialTab: isSpecialTab, listSpecialAliases: listSpecialAliases, loadSpecialFeatures: loadSpecialFeatures, matchCell: matchCell, dragToBottom: dragToBottom, findPlusAnchor: findPlusAnchor, decodeDigits: decodeDigits, readCurrency: readCurrency, makeStopChecker: makeStopChecker, buildSpecialScan: buildSpecialScan };
};
__defs["target-scan.js"] = function (__req) {
const { readText, settingList } = __req("util.js");
const { parseFeatures } = __req("templates.js");
const { scanPage, initIdentify } = __req("scan.js");
const { isSpecialTab, loadSpecialFeatures, buildSpecialScan } = __req("special.js");





let nameIndexCache = null;

function buildNameIndex() {
    if (nameIndexCache) return nameIndexCache;
    const out = { map: new Map(), problems: [] };

    const mainText = readText("assets/背包扫描/名单/模板特征.json");
    if (!mainText) {
        out.problems.push("模板特征读取失败：assets/背包扫描/名单/模板特征.json");
    } else {
        const f = parseFeatures(mainText, { featSize: 30 });
        if (!f.ok) {
            for (const p of f.problems.slice(0, 3)) out.problems.push("模板特征：" + p);
        } else {
            for (const tab of Object.keys(f.byTab)) {
                for (const t of f.byTab[tab]) {
                    if (!out.map.has(t.name)) out.map.set(t.name, tab);
                }
            }
        }
    }

    const sf = loadSpecialFeatures();
    if (!sf.ok) {
        for (const p of sf.problems) out.problems.push(p);
    } else {
        for (const tab of Object.keys(sf.byTab)) {
            for (const t of sf.byTab[tab]) {
                if (!out.map.has(t.name)) out.map.set(t.name, tab);
            }
        }
    }

    nameIndexCache = out;
    return out;
}

function resolveItemTab(name) {
    const idx = buildNameIndex();
    return idx.map.has(name) ? idx.map.get(name) : null;
}

function normalizeItems(list) {
    const out = { items: [], problems: [] };
    if (!Array.isArray(list)) { out.problems.push("items 必须是数组"); return out; }
    const seen = new Set();
    for (const raw of list) {
        const n = String(raw === undefined || raw === null ? "" : raw).trim();
        if (!n) continue;
        if (seen.has(n)) continue;
        seen.add(n);
        out.items.push(n);
    }
    if (!out.items.length) out.problems.push("items 为空");
    return out;
}

function makeStopChecker(doneNames) {
    return function (pageItems) {
        if (!Array.isArray(pageItems)) return false;
        if (!doneNames.size) return false;
        const have = new Set();
        for (const c of pageItems) {
            if (c && c.name && doneNames.has(c.name)) have.add(c.name);
            if (have.size === doneNames.size) return true;
        }
        return have.size === doneNames.size;
    };
}

async function runTargetScan(opts) {
    const o = opts || {};
    const t0 = Date.now();
    const res = {
        ok: false,
        items: [],
        problems: [],
        elapsedMs: 0
    };

    const norm = normalizeItems(o.items);
    for (const p of norm.problems) res.problems.push(p);
    if (!norm.items.length) { res.elapsedMs = Date.now() - t0; return res; }

    const wanted = norm.items;
    const byTab = new Map();
    for (const name of wanted) {
        const tab = resolveItemTab(name);
        if (!tab) {
            res.problems.push("名单里没有这个物品（可能拼错，或不在已收录模板中）：" + name);
            continue;
        }
        if (!byTab.has(tab)) byTab.set(tab, []);
        byTab.get(tab).push(name);
    }
    if (!byTab.size) { res.elapsedMs = Date.now() - t0; return res; }

    const normales = [];
    const specials = [];
    for (const [tab, names] of byTab) {
        if (isSpecialTab(tab)) specials.push({ tab: tab, names: names });
        else normales.push({ tab: tab, names: names });
    }

    let identCtx = null;
    if (normales.length) {
        try {
            const ownedList = settingList("ownedFoods", null, { distinguishEmpty: true }) || [];
            identCtx = initIdentify(normales.map(function (x) { return x.tab; }), ownedList);
            if (!identCtx.ok) {
                for (const p of identCtx.problems.slice(0, 5)) {
                    res.problems.push("识别层初始化失败：" + p);
                }
                identCtx = null;
            }
        } catch (e) {
            res.problems.push("识别层初始化异常：" + ((e && e.message) ? e.message : e));
            identCtx = null;
        }
    }

    const found = new Map();
    let reuseBag = false;

    function recordHit(map, c) {
        const cur = map.get(c.name);
        if (cur) {
            cur.hits++;
            return;
        }
        map.set(c.name, {
            screen: c.screen, row: c.row, col: c.col,
            count: (typeof c.count === "number" && c.count > 0) ? c.count : null,
            hits: 1
        });
    }

    for (const grp of normales) {
        if (!identCtx) {
            res.problems.push("页签「" + grp.tab + "」跳过：识别层不可用");
            continue;
        }
        const doneNames = new Set(grp.names);
        try {
            const st = await scanPage(grp.tab, identCtx, {
                maxScreens: 60,
                debugDir: null,
                dbgJsonl: null,
                reuseBag: reuseBag,
                partial: null,
                stopWhen: makeStopChecker(doneNames)
            });
            reuseBag = true;
            for (const c of (st.items || [])) {
                if (!c || !c.name) continue;
                if (!doneNames.has(c.name)) continue;
                recordHit(found, c);
            }
        } catch (e) {
            res.problems.push("页签「" + grp.tab + "」扫描异常：" + ((e && e.message) ? e.message : e));
        }
    }

    for (const grp of specials) {
        const doneNames = new Set(grp.names);
        try {
            const built = buildSpecialScan(grp.tab, grp.names);
            if (!built.ok) {
                for (const x of built.problems) res.problems.push(grp.tab + "：" + x);
                continue;
            }
            const st = await scanPage(grp.tab, null, {
                maxScreens: 60,
                reuseBag: reuseBag,
                recognize: built.recognize,
                stopWhen: built.stopWhen,
                skipNav: false
            });
            reuseBag = true;
            for (const c of (st.items || [])) {
                if (!c || !c.name) continue;
                if (!doneNames.has(c.name)) continue;
                recordHit(found, c);
            }
            for (const n of (st.notes || [])) {
                if (/失败|异常|缺失|不可用|不是特殊页签/.test(n)) res.problems.push(grp.tab + "：" + n);
            }
        } catch (e) {
            res.problems.push("页签「" + grp.tab + "」扫描异常：" + ((e && e.message) ? e.message : e));
        }
    }

    for (const name of wanted) {
        const tab = resolveItemTab(name);
        if (!tab) continue;
        const hit = found.get(name);
        const dup = !!(hit && hit.hits >= 2);
        res.items.push({
            "名称": name,
            "数量": (hit && !dup) ? hit.count : 0,
            "已找到": !!hit && !dup,
            "分类": tab
        });
        if (dup) res.problems.push("物品「" + name + "」在背包内出现 " + hit.hits + " 次（疑似误识别），按未找到处理");
    }
    res.ok = res.problems.length === 0;
    res.elapsedMs = Date.now() - t0;
    return res;
}

return { resolveItemTab: resolveItemTab, runTargetScan: runTargetScan };
};
__defs["templates.js"] = function (__req) {
const { HOST_CROP, MAE_REGION } = __req("config.js");



const FEATURE_PATH = "assets/背包扫描/名单/模板特征.json";

function b64ToU8(b64) {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const map = new Map();
    for (let i = 0; i < A.length; i++) map.set(A.charAt(i), i);
    let clean = String(b64).replace(/[^A-Za-z0-9+/]/g, "");
    const out = new Uint8Array(Math.floor(clean.length * 3 / 4));
    let o = 0, acc = 0, bits = 0;
    for (let i = 0; i < clean.length; i++) {
        const v = map.get(clean.charAt(i));
        if (v === undefined) continue;
        acc = (acc << 6) | v;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out[o++] = (acc >> bits) & 0xFF;
        }
    }
    return out.subarray(0, o);
}

function assertBgrSizeConsistent(meta, hasBgr) {
    if (!hasBgr) {
        return { ok: true, skipped: true, reason: "该特征文件不含 bgr 数据，无需校验" };
    }
    const bgrN = (HOST_CROP && typeof HOST_CROP.bgrN === "number") ? HOST_CROP.bgrN : null;
    const maeSize = (MAE_REGION && typeof MAE_REGION.size === "number") ? MAE_REGION.size : null;
    const fileSize = (meta && typeof meta.bgrSize === "number") ? meta.bgrSize : null;
    const got = { HOST_CROP_bgrN: bgrN, MAE_REGION_size: maeSize, meta_bgrSize: fileSize };
    const vals = [bgrN, maeSize, fileSize];
    const missing = vals.some(function (v) { return v === null; });
    if (missing) {
        throw new Error("[启动断言] bgr 尺寸缺失，无法确认一致性：" + JSON.stringify(got) +
            "。请检查 config.js 的 HOST_CROP.bgrN / MAE_REGION.size 与特征文件 meta.bgrSize。");
    }
    if (!(bgrN === maeSize && maeSize === fileSize)) {
        throw new Error("[启动断言] bgr 尺寸不一致：" + JSON.stringify(got) +
            "。三者必须相等，否则族内 MAE 恒失败（crop 与模板尺寸对不上）" +
            " 或 bgr 全量 null（跨版本混配）。" +
            " 修法：改 config.js 的 HOST_CROP.bgrN 与 MAE_REGION.size，并重新生成特征文件。");
    }
    if (bgrN <= 0 || bgrN * bgrN * 3 > 60 * 60 * 3) {
        throw new Error("[启动断言] bgrN=" + bgrN + " 非法（必须 >0 且不超过源尺寸 60）。");
    }
    return { ok: true, bgrN: bgrN };
}

function parseFeatures(text, expect) {
    const out = { ok: false, byTab: {}, meta: null, problems: [] };
    let j = null;
    try { j = JSON.parse(text); } catch (e) {
        out.problems.push("特征 JSON 解析失败：" + ((e && e.message) ? e.message : e));
        return out;
    }
    if (!j || !j.meta || !j.tabs) { out.problems.push("特征文件结构不对（缺 meta/tabs）"); return out; }
    out.meta = j.meta;
    let hasBgrData = false;
    try {
        const tabNames = Object.keys(j.tabs);
        outer:
        for (let ti = 0; ti < tabNames.length; ti++) {
            const arr = j.tabs[tabNames[ti]];
            if (!Array.isArray(arr)) continue;
            for (let ri = 0; ri < arr.length; ri++) {
                if (arr[ri] && arr[ri].bgr) { hasBgrData = true; break outer; }
            }
        }
    } catch (e) { hasBgrData = false; }
    try {
        const ar = assertBgrSizeConsistent(j.meta, hasBgrData);
        out.bgrChecked = !ar.skipped;
    } catch (e) {
        out.problems.push((e && e.message) ? e.message : String(e));
        return out;   
    }
    const exp = expect || {};
    if (exp.featSize && j.meta.featSize !== exp.featSize) {
        out.problems.push("特征 featSize=" + j.meta.featSize + " 与期望 " + exp.featSize + " 不符（须重新生成）");
        return out;
    }
    if (exp.hueBins && j.meta.hueBins !== exp.hueBins) {
        out.problems.push("特征 hueBins=" + j.meta.hueBins + " 与期望 " + exp.hueBins + " 不符");
        return out;
    }
    const FS = j.meta.featSize;
    for (const tab of Object.keys(j.tabs)) {
        const arr = [];
        for (const r of j.tabs[tab]) {
            const gray = b64ToU8(r.gray);
            if (gray.length !== FS * FS) {
                out.problems.push(tab + "/" + r.name + " gray 长度 " + gray.length + " ≠ " + (FS * FS));
                continue;
            }
            let bgr = null;
            if (r.bgr) {
                bgr = b64ToU8(r.bgr);
                const bs = (j.meta && typeof j.meta.bgrSize === "number" && j.meta.bgrSize > 0) ? j.meta.bgrSize : 6;
                const expect = bs * bs * 3;
                if (bgr.length !== expect) {
                    out.problems.push(tab + "/" + r.name + " bgr 长度 " + bgr.length + " ≠ " + expect);
                    bgr = null;
                }
            }
            arr.push({
                name: r.name, no: r.no,
                gray: gray, hist: r.hist || null, bgr: bgr,
                bgrSize: (j.meta && typeof j.meta.bgrSize === "number") ? j.meta.bgrSize : 6,
                featSize: FS
            });
        }
        arr.sort(function (a, b) { return a.no - b.no; });
        out.byTab[tab] = arr;
    }
    out.ok = (out.problems.length === 0);
    return out;
}

return { FEATURE_PATH: FEATURE_PATH, assertBgrSizeConsistent: assertBgrSizeConsistent, parseFeatures: parseFeatures };
};
__defs["util.js"] = function (__req) {
const { makeScaler, identityScaler, clampRect } = __req("geom.js");
const { RESOLUTION, BATCH1 } = __req("config.js");



 function hasHost() {
    return typeof captureGameRegion === "function";
}

function hostFile() {
    return (typeof file !== "undefined" && file) ? file : null;
}

 function toArray(res) {
    if (!res) return [];
    if (Object.prototype.toString.call(res) === "[object Array]") return res;
    let n = 0;
    try { if (typeof res.length === "number") n = res.length; } catch {            }
    if (!n) { try { if (typeof res.Length === "number") n = res.Length; } catch {          } }
    if (!n) { try { if (typeof res.Count === "number") n = res.Count; } catch {          } }
    if (!n) { try { if (typeof res.count === "number") n = res.count; } catch {          } }
    const out = [];
    for (let i = 0; i < n; i++) {
        try { out.push(res[i]); } catch { break; }
    }
    return out;
}

 function pickNum(obj, keys, def) {
    if (!obj) return def;
    for (let i = 0; i < keys.length; i++) {
        try {
            const v = obj[keys[i]];
            if (typeof v === "number" && isFinite(v)) return v;
        } catch {             }
    }
    return def;
}

 function pickStr(obj, keys, def) {
    if (!obj) return def;
    for (let i = 0; i < keys.length; i++) {
        try {
            const v = obj[keys[i]];
            if (typeof v === "string") return v;
        } catch {             }
    }
    return def;
}

 function rgx(rg) { return pickNum(rg, ["x", "X"], 0); }

 function rgy(rg) { return pickNum(rg, ["y", "Y"], 0); }

 function rgw(rg) { return pickNum(rg, ["width", "Width", "w"], 0); }

 function rgh(rg) { return pickNum(rg, ["height", "Height", "h"], 0); }

 function rgScore(rg) {
    return pickNum(rg, ["matchScore", "MatchScore", "score", "Score"], null);
}

function srcMatOf(region) {
    if (!region) return null;
    try { if (region.srcMat) return region.srcMat; } catch {            }
    try { if (region.SrcMat) return region.SrcMat; } catch {            }
    return null;
}

function matSize(mat) {
    let rows = 0, cols = 0;
    try { rows = (typeof mat.rows === "number") ? mat.rows : mat.Rows; } catch {            }
    try { cols = (typeof mat.cols === "number") ? mat.cols : mat.Cols; } catch {            }
    return { rows: rows || 0, cols: cols || 0 };
}

function disposeRegion(rg) {
    if (!rg) return;
    try { if (typeof rg.dispose === "function") { rg.dispose(); return; } } catch {          }
    try { if (typeof rg.Dispose === "function") rg.Dispose(); } catch {                }
}

function disposeRo(ro) {
    if (!ro) return;
    try { if (typeof ro.dispose === "function") { ro.dispose(); return; } } catch {          }
    try { if (typeof ro.Dispose === "function") ro.Dispose(); } catch {          }
}

function capture() {
    if (!hasHost()) throw new Error("宿主不可用：captureGameRegion 不存在（是否在离线环境？）");
    return captureGameRegion();
}

function hostResolution() {
    try {
        if (typeof genshin !== "undefined" && genshin &&
            typeof genshin.Width === "number" && typeof genshin.Height === "number") {
            const w = genshin.Width, h = genshin.Height;
            if (w > 0 && h > 0) return { w: w, h: h, src: "genshin" };
        }
    } catch (e) { }
    return null;
}

function checkResolution(frame) {
    const out = { w: 0, h: 0, ok: false, matched: false, msg: "", src: "" };
    const host = hostResolution();
    if (host) {
        out.w = host.w;
        out.h = host.h;
        out.src = host.src;
    } else {
        const mat = srcMatOf(frame);
        if (mat) {
            const sz = matSize(mat);
            out.w = sz.cols;
            out.h = sz.rows;
            out.src = "mat";
        }
    }
    if (out.w && out.h) {
        out.ok = true;
        out.matched = (out.w === RESOLUTION.baseW && out.h === RESOLUTION.baseH);
        if (!out.matched) {
            out.msg = "当前运行分辨率不为 " + RESOLUTION.baseW + "×" + RESOLUTION.baseH +
                "，无法正常识别，结果不可靠！";
        }
    } else {
        out.msg = "无法读取画面尺寸";
    }
    return out;
}

 function deriveCrop(frame, x, y, w, h) {
    try { return frame.deriveCrop(x, y, w, h); } catch {
        try { return frame.DeriveCrop(x, y, w, h); } catch { return null; }
    }
}

function cropBase(frame, baseRect) {
    const mat = srcMatOf(frame);
    const sz = matSize(mat);
    const sc = (sz.cols && sz.rows) ? makeScaler(sz.cols, sz.rows) : identityScaler();
    const r = sc.rect(baseRect);
    const cl = clampRect(r, sz.cols, sz.rows);
    if (!cl) return null;
    return deriveCrop(frame, cl.x, cl.y, cl.w, cl.h);
}

 function channelsOf(pxVal) {
    if (pxVal === null || pxVal === undefined) return null;
    if (typeof pxVal === "number") return [pxVal, pxVal, pxVal];
    const names = ["Item0", "Item1", "Item2"];
    const out = [];
    for (let i = 0; i < 3; i++) {
        let v;
        try { v = pxVal[names[i]]; } catch { v = undefined; }
        if (typeof v !== "number") { try { v = pxVal[i]; } catch { v = undefined; } }
        if (typeof v !== "number") {
            try { if (typeof pxVal.get_Item === "function") v = pxVal.get_Item(i); } catch {            }
        }
        if (typeof v !== "number" || !isFinite(v)) return null;
        out.push(v);
    }
    return out;
}

let activeReader = null;

 function cvNamespace() {
    try { if (typeof OpenCvSharp !== "undefined" && OpenCvSharp) return OpenCvSharp; } catch {           }
    return null;
}

 function vec3bType() {
    const ns = cvNamespace();
    if (!ns) return null;
    try { if (ns.OpenCvSharp && ns.OpenCvSharp.Vec3b) return ns.OpenCvSharp.Vec3b; } catch {          }
    try { if (ns.Vec3b) return ns.Vec3b; } catch {         }
    return null;
}

function initPixelReader(probeMat) {
    const v3 = vec3bType();
    const readers = [];
    if (v3) readers.push({ name: "Mat.Get(Vec3b,y,x)", fn: (m, y, x) => m.Get(v3, y, x) });
    readers.push({ name: "Mat.At(y,x)", fn: (m, y, x) => m.At(y, x) });
    readers.push({ name: "Mat.Get(y,x)", fn: (m, y, x) => m.Get(y, x) });
    readers.push({ name: "Mat.at(y,x)", fn: (m, y, x) => m.at(y, x) });
    activeReader = null;
    const sz = matSize(probeMat);
    if (!sz.rows || !sz.cols) return { ok: false, api: "", report: ["探针图像为空"] };
    const probes = [[0, 0], [sz.rows - 1, 0], [0, sz.cols - 1], [sz.rows - 1, sz.cols - 1]];
    const report = [];
    for (const rd of readers) {
        let okCount = 0;
        for (const [py, px] of probes) {
            try {
                const ch = channelsOf(rd.fn(probeMat, py, px));
                if (ch && ch.length === 3) okCount++;
            } catch {              }
        }
        const works = okCount === probes.length;
        report.push(rd.name + "=" + (works ? "ok" : "x"));
        if (works && !activeReader) activeReader = rd;
    }
    return { ok: !!activeReader, api: activeReader ? activeReader.name : "", report };
}

function pixelReady() { return !!activeReader; }

function px(mat, y, x) {
    if (!mat || !activeReader) return null;
    const sz = matSize(mat);
    if (sz.rows && sz.cols) {
        let cy = y, cx = x;
        if (!(cy >= 0)) cy = 0; else if (cy > sz.rows - 1) cy = sz.rows - 1;
        if (!(cx >= 0)) cx = 0; else if (cx > sz.cols - 1) cx = sz.cols - 1;
        if (cy !== y || cx !== x) {
        }
        y = cy; x = cx;
    }
    try {
        const ch = channelsOf(activeReader.fn(mat, y, x));
        if (!ch) return null;
        return ch;
    } catch {
        return null;
    }
}

const BMP_HEADER_MIN = 54;

function parseBmpHeader(bytes) {
    if (!bytes || bytes.length < BMP_HEADER_MIN) return null;
    if (bytes[0] !== 0x42 || bytes[1] !== 0x4D) return null;
    const rd32 = function (off) {
        return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
    };
    const rd16 = function (off) { return bytes[off] | (bytes[off + 1] << 8); };
    const dataOffset = rd32(10);
    const dibSize = rd32(14);
    const width = rd32(18) | 0;
    const rawH = rd32(22) | 0;
    const height = Math.abs(rawH);
    const bpp = rd16(28);
    if (dibSize < 40 || width <= 0 || height <= 0 || bpp !== 24) return null;
    const stride = ((width * 3 + 3) >> 2) << 2;
    return {
        dataOffset: dataOffset, width: width, height: height,
        topDown: rawH < 0, stride: stride, bpp: bpp
    };
}

const DIAG = { on: false };

const _BULK_STATS = { fast: 0, slow: 0, shape: "", shapeHits: {} };

function bulkStatsSnapshot() {
    return {
        fast: _BULK_STATS.fast,
        slow: _BULK_STATS.slow,
        shape: _BULK_STATS.shape || "",
        shapeHits: Object.assign({}, _BULK_STATS.shapeHits)
    };
}

function detectShape(raw) {
    try {
        if (!raw) return "null";
        if (typeof raw === "string") return "string";
        if (typeof ArrayBuffer !== "undefined" && raw instanceof ArrayBuffer) return "arraybuffer";
        if (typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView && ArrayBuffer.isView(raw)) {
            try {
                if (raw.constructor && raw.constructor.name) return "typedarray:" + raw.constructor.name;
            } catch (e2) { }
            return "typedarray";
        }
        if (typeof raw.Length === "number") return "dotnet-array";
        if (typeof raw.length === "number") {
            return (raw.buffer && typeof raw.buffer === "object") ? "arraylike+buffer" : "arraylike";
        }
        if (raw.buffer && typeof raw.buffer === "object") {
            const bl = raw.buffer.byteLength;
            return (typeof bl === "number") ? "buffer-prop" : "buffer-prop?";
        }
        return "unknown";
    } catch (e) {
        return "detect-error";
    }
}

function noteShape(raw) {
    try {
        const s = detectShape(raw);
        _BULK_STATS.shape = s;
        _BULK_STATS.shapeHits[s] = (_BULK_STATS.shapeHits[s] || 0) + 1;
    } catch (e) { }
}

function bulkFromHost(raw, n) {
    if (!raw || !(n > 0)) return null;
    if (DIAG.on) noteShape(raw);
    try {
        if (typeof ArrayBuffer !== "undefined" && raw instanceof ArrayBuffer) {
            return new Uint8Array(raw, 0, Math.min(n, raw.byteLength));
        }
        if (typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView &&
            ArrayBuffer.isView(raw) && raw.buffer) {
            return new Uint8Array(raw.buffer, raw.byteOffset || 0, Math.min(n, raw.byteLength || n));
        }
        if (raw.buffer && typeof raw.buffer === "object" && typeof raw.buffer.byteLength === "number") {
            return new Uint8Array(raw.buffer, 0, Math.min(n, raw.buffer.byteLength));
        }
    } catch (e) {  }
    return null;
}

const _TOBYTES_FORM = { form: null, tried: [], fail: null };

function toBytesStatsSnapshot() {
    return { form: _TOBYTES_FORM.form, tried: _TOBYTES_FORM.tried.slice(), fail: _TOBYTES_FORM.fail };
}

function callToBytes(mat) {
    if (_TOBYTES_FORM.form) {
        try {
            if (_TOBYTES_FORM.form === "ext+emptyArr") return mat.ToBytes(".bmp", []);
            if (_TOBYTES_FORM.form === "ext+emptyI32") return mat.ToBytes(".bmp", new Int32Array(0));
            if (_TOBYTES_FORM.form === "ext+zeroArr") return mat.ToBytes(".bmp", [0]);
            return mat.ToBytes(".bmp");
        } catch (e) { _TOBYTES_FORM.form = null; }
    }
    const cands = [
        { k: "ext+emptyArr", fn: function (m) { return m.ToBytes(".bmp", []); } },
        { k: "ext+emptyI32", fn: function (m) { return m.ToBytes(".bmp", new Int32Array(0)); } },
        { k: "ext+zeroArr", fn: function (m) { return m.ToBytes(".bmp", [0]); } },
        { k: "ext-only", fn: function (m) { return m.ToBytes(".bmp"); } }
    ];
    const tried = [];
    for (const c of cands) {
        try {
            const r = c.fn(mat);
            const n = r ? ((typeof r.Length === "number") ? r.Length
                : ((typeof r.length === "number") ? r.length : 0)) : 0;
            tried.push(c.k + "=" + (n > 0 ? "ok(" + n + "B)" : "empty"));
            if (n > 0) {
                _TOBYTES_FORM.form = c.k;
                _TOBYTES_FORM.tried = tried;
                _TOBYTES_FORM.fail = null;
                return r;
            }
        } catch (e) {
            tried.push(c.k + "=throw(" + ((e && e.message) ? e.message.slice(0, 40) : "?") + ")");
        }
    }
    _TOBYTES_FORM.tried = tried;
    _TOBYTES_FORM.fail = "全部形式失败：" + tried.join(" | ");
    return null;
}

function encodeBmpBytes(mat) {
    if (!mat || typeof mat.ToBytes !== "function") {
        _TOBYTES_FORM.fail = "Mat 没有 ToBytes 方法";
        return null;
    }
    try {
        const raw = callToBytes(mat);
        if (!raw) return null;
        const n = (typeof raw.Length === "number") ? raw.Length
            : ((typeof raw.length === "number") ? raw.length : 0);
        if (!n) return null;
        const bulk = tryBulkClone(raw, n);
        if (bulk) {
            return bulk;
        }
        if (DIAG.on && !_BULK_STATS.shape) noteShape(raw);
        _BULK_STATS.slow++;
        const out = new Uint8Array(n);
        for (let i = 0; i < n; i++) out[i] = raw[i] & 0xFF;
        return out;
    } catch (e) {
        _TOBYTES_FORM.fail = "encodeBmpBytes 异常：" + ((e && e.message) ? e.message : e);
        return null;
    }
}

function tryBulkClone(raw, n) {
    if (BATCH1 && BATCH1.USE_BULK_CROP === false) return null;
    const v = bulkFromHost(raw, n);
    if (v) { if (DIAG.on) _BULK_STATS.fast++; return v; }
    return null;
}

function readMatBgrRect(mat, x, y, w, h) {
    const bad = function (reason) { return { ok: false, w: 0, h: 0, bgr: null, reason: reason }; };
    if (!mat) return bad("传参为空");
    if (!(w > 0) || !(h > 0)) return bad("宽高非法 " + w + "x" + h);
    const sz = matSize(mat);
    if (!sz.rows || !sz.cols) return bad("无法读取 Mat 尺寸");
    if (x < 0 || y < 0 || x + w > sz.cols || y + h > sz.rows) {
        return bad("子矩形越界 (" + x + "," + y + "," + w + "x" + h + ") 超出 " + sz.cols + "x" + sz.rows);
    }
    let sub = null;
    try {
        if (typeof mat.SubMat === "function") {
            sub = mat.SubMat(y, y + h, x, x + w);
        } else if (typeof mat.submat === "function") {
            sub = mat.submat(y, y + h, x, x + w);
        } else if (w === 1 && typeof mat.Col === "function") {
            const colM = mat.Col(x);
            try {
                sub = (typeof colM.SubMat === "function") ? colM.SubMat(y, y + h, 0, 1) : null;
            } finally { if (sub !== colM) { try { colM.Dispose(); } catch (e) { } } }
        }
        if (!sub) return bad("宿主缺少 SubMat/Col");
        return readMatBgr(sub);
    } catch (e) {
        return bad("子矩形读取异常：" + ((e && e.message) ? e.message : e));
    } finally {
        if (sub) { try { sub.Dispose(); } catch (e) { } }
    }
}

function readMatBgr(mat) {
    const bad = function (reason) { return { ok: false, w: 0, h: 0, bgr: null, via: "", reason: reason }; };
    if (!mat) return bad("传参为空");
    const sz = matSize(mat);
    if (!sz.rows || !sz.cols) return bad("无法读取 Mat 尺寸");
    const bytes = encodeBmpBytes(mat);
    if (!bytes) {
        const why = _TOBYTES_FORM.fail || "未知原因";
        return bad("ToBytes 不可用（" + why + "）");
    }
    const hd = parseBmpHeader(bytes);
    if (!hd) return bad("BMP 头解析失败（魔数/DIB/位深不符）");
    if (hd.width !== sz.cols || hd.height !== sz.rows) {
        return bad("BMP 尺寸 " + hd.width + "x" + hd.height + " 与 Mat " + sz.cols + "x" + sz.rows + " 不符");
    }
    const need = hd.dataOffset + hd.stride * hd.height;
    if (bytes.length < need) return bad("BMP 数据不足：有 " + bytes.length + "，需 " + need);
    const w = hd.width, h = hd.height;
    const bgr = new Uint8Array(w * h * 3);
    const rowBytes = w * 3;
    if (hd.topDown) {
        for (let y = 0; y < h; y++) {
            const src = hd.dataOffset + y * hd.stride;
            bgr.set(bytes.subarray(src, src + rowBytes), y * rowBytes);
        }
    } else {
        for (let y = 0; y < h; y++) {
            const src = hd.dataOffset + (h - 1 - y) * hd.stride;
            bgr.set(bytes.subarray(src, src + rowBytes), y * rowBytes);
        }
    }
    return {
        ok: true, w: w, h: h, bgr: bgr, via: "ToBytes(.bmp)",
        reason: "", topDown: !!hd.topDown, stride: hd.stride, dataOffset: hd.dataOffset
    };
}

function loadMat(path) {
    const f = hostFile();
    if (!f) { return null; }
    try { if (typeof f.isExists === "function" && !f.isExists(path)) { return null; } } catch {            }
    try {
        const m = f.readImageMatSync(path);
        if (!m) return null;
        try { if (typeof m.empty === "function" && m.empty()) return null; } catch {               }
        return m;
    } catch {
        return null;
    }
}

function setRoThreshold(ro, v) {
    if (!ro || typeof v !== "number" || !isFinite(v)) return ro;
    try { ro.threshold = v; } catch {          }
    try { ro.Threshold = v; } catch {            }
    try { if (typeof ro.initTemplate === "function") ro.initTemplate(); } catch {          }
    try { if (typeof ro.InitTemplate === "function") ro.InitTemplate(); } catch {            }
    return ro;
}

function makeTemplateRo(mat, x, y, w, h, threshold) {
    if (!mat) return null;
    if (typeof RecognitionObject === "undefined") return null;
    let ro = null;
    try { ro = RecognitionObject.TemplateMatch(mat, x, y, w, h); } catch {
        try { ro = RecognitionObject.templateMatch(mat, x, y, w, h); } catch { ro = null; }
    }
    if (!ro) return null;
    return setRoThreshold(ro, threshold);
}

function findAll(frame, ro) {
    const out = [];
    if (!frame || !ro) return out;
    let raw = null;
    try {
        if (typeof frame.findMulti === "function") raw = frame.findMulti(ro);
        else if (typeof frame.FindMulti === "function") raw = frame.FindMulti(ro);
        else { return out; }
    } catch {
        return out;
    }
    const arr = toArray(raw);
    for (let i = 0; i < arr.length; i++) {
        const rg = arr[i];
        if (!rg) continue;
        out.push({
            x: rgx(rg), y: rgy(rg), w: rgw(rg), h: rgh(rg),
            score: rgScore(rg),
            text: pickStr(rg, ["text", "Text"], "")
        });
    }
    return out;
}

function makeOcrRo(x, y, w, h, threshold) {
    if (typeof RecognitionObject === "undefined" || !RecognitionObject) return null;
    let ro = null;
    try { ro = RecognitionObject.Ocr(x, y, w, h); } catch {
        try { ro = RecognitionObject.ocr(x, y, w, h); } catch { return null; }
    }
    if (!ro) return null;
    return setRoThreshold(ro, (typeof threshold === "number") ? threshold : 0.5);
}

function ocrText(frame, rect, threshold) {
    const bad = function (msg) { return { ok: false, text: "", hits: 0, error: msg }; };
    if (!frame || !rect) return bad("传参为空");
    if (typeof frame.findMulti !== "function" && typeof frame.FindMulti !== "function") {
        return bad("该对象没有 findMulti");
    }
    const ro = makeOcrRo(rect.x, rect.y, rect.w, rect.h, threshold);
    if (!ro) return bad("RecognitionObject.Ocr 不可用");
    let hits = [];
    let err = null;
    try {
        let raw = null;
        if (typeof frame.findMulti === "function") raw = frame.findMulti(ro);
        else if (typeof frame.FindMulti === "function") raw = frame.FindMulti(ro);
        hits = toArray(raw);
    } catch (e) {
        err = (e && e.message) ? e.message : String(e);
    } finally {
        disposeRo(ro);
    }
    if (err) return bad(err);
    let s = "";
    for (let i = 0; i < hits.length; i++) {
        const t = pickStr(hits[i], ["text", "Text"], "");
        if (t) s += String(t);
    }
    const text = s.replace(/\s+/g, "");
    return { ok: text.length > 0, text: text, hits: hits.length, error: null };
}

function writeText(path, content, append) {
    const f = hostFile();
    if (!f) return false;
    try { if (f.writeTextSync(path, content, !!append)) return true; } catch {          }
    try { if (f.WriteTextSync(path, content, !!append)) return true; } catch {          }
    return false;
}

function saveFrame(frame, path) {
    const mat = srcMatOf(frame);
    const f = hostFile();
    if (!f || !mat) return false;
    try { return !!f.writeImageSync(path, mat); } catch {
        try { return !!f.WriteImageSync(path, mat); } catch { return false; }
    }
}

function readText(path) {
    const f = hostFile();
    if (!f) return null;
    try { if (typeof f.isExists === "function" && !f.isExists(path)) return null; } catch {            }
    try { return f.readTextSync(path); } catch { return null; }
}

function ensureDir(path) {
    const f = hostFile();
    if (!f) return false;
    try { return !!f.createDirectory(path); } catch { return false; }
}

let token = null;

let tokenProbed = false;
let forceScanIgnoreCancel = false;

 function getCancelToken() {
    if (tokenProbed) return token;
    tokenProbed = true;
    try {
        if (typeof dispatcher !== "undefined" && dispatcher &&
            typeof dispatcher.getLinkedCancellationToken === "function") {
            token = dispatcher.getLinkedCancellationToken();
        }
    } catch {
        token = null;
    }
    return token;
}

function isCancelled() {
    if (forceScanIgnoreCancel) return false;
    const t = getCancelToken();
    if (!t) return false;
    try {
        if (typeof t.isCancellationRequested === "boolean") return t.isCancellationRequested;
        if (typeof t.IsCancellationRequested === "boolean") return t.IsCancellationRequested;
    } catch {            }
    return false;
}

function setForceIgnoreCancel(v) {
    forceScanIgnoreCancel = !!v;
}

function sleepMs(ms) {
    return sleep(ms);
}

 function hasSettings() {
    try { return typeof settings !== "undefined" && !!settings; } catch { return false; }
}

 function settingRaw(key) {
    if (!hasSettings()) return undefined;
    try { return settings[key]; } catch { return undefined; }
}

function settingBool(key, def) {
    const v = settingRaw(key);
    if (v === undefined || v === null) return def;
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    if (typeof v === "string") {
        const s = v.trim().toLowerCase();
        if (s === "true" || s === "1") return true;
        if (s === "false" || s === "0" || s === "") return false;
    }
    return def;
}

function settingText(key, def) {
    const v = settingRaw(key);
    if (v === undefined || v === null) return (typeof def === "string") ? def : "";
    if (typeof v === "string") return v.trim();
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    return (typeof def === "string") ? def : "";
}

function settingList(key, def, opt) {
    const o = opt || {};
    const v = settingRaw(key);
    if (v === undefined || v === null) return def;
    const out = toArray(v);
    const strs = out.filter(function (x) { return typeof x === "string" && x.length; });
    if (!strs.length) {
        return o.distinguishEmpty ? [] : def;
    }
    return strs;
}

const _HOST_CROP = {
    form: null,
    fail: null,
    bytes: {}
};

function hostCropStats() {
    const b = {};
    for (const k in _HOST_CROP.bytes) b[k] = _HOST_CROP.bytes[k];
    return { form: _HOST_CROP.form, fail: _HOST_CROP.fail, fast: _HOST_CROP.fast, slow: _HOST_CROP.slow, ms: _HOST_CROP.ms, calls: _HOST_CROP.calls, bytes: b };
}

function hostCropReset() {
    _HOST_CROP.fast = 0; _HOST_CROP.slow = 0; _HOST_CROP.bytes = {}; _HOST_CROP.ms = 0; _HOST_CROP.calls = 0;
}

function cvRoot() {
    try {
        if (typeof OpenCvSharp === "undefined" || !OpenCvSharp) return null;
        const inner = OpenCvSharp.OpenCvSharp;
        if (inner && (inner.Cv2 || inner.Mat || inner.Size)) return inner;
        return OpenCvSharp;
    } catch (e) { return null; }
}

function interpArea(ns) {
    try {
        const f = ns.InterpolationFlags;
        if (!f) return null;
        const v = (f.Area !== undefined) ? f.Area : f.INTER_AREA;
        return (v === undefined || v === null) ? null : v;
    } catch (e) { return null; }
}

function lenOf(b) {
    try { if (typeof b.Length === "number") return b.Length; } catch (e) { }
    try { if (typeof b.length === "number") return b.length; } catch (e) { }
    return 0;
}

function toBmpBytes(m) {
    const t = encodeBmpBytes(m);
    if (!t) { _HOST_CROP.fail = "BMP 取字节失败：" + (_TOBYTES_FORM.fail || "未知"); return null; }
    if (DIAG.on) _HOST_CROP.form = "encodeBmpBytes";
    return t;
}

function bmpToTightBgr(bytes, n) {
    const hd = parseBmpHeader(bytes);
    if (!hd) { _HOST_CROP.fail = "BMP 头解析失败"; return null; }
    if (hd.width !== n || hd.height !== n) {
        _HOST_CROP.fail = "BMP 尺寸 " + hd.width + "x" + hd.height + " != " + n + "x" + n;
        return null;
    }
    const rowBytes = n * 3;
    const out = new Uint8Array(n * n * 3);
    for (let y = 0; y < n; y++) {
        const src = hd.topDown
            ? hd.dataOffset + y * hd.stride
            : hd.dataOffset + (n - 1 - y) * hd.stride;
        let d = y * rowBytes;
        for (let i = 0; i < rowBytes; i++) out[d + i] = bytes[src + i];
    }
    return out;
}

function hostGrayArea30(srcMat, cw, ch, n) {
    const nn = (n > 0) ? n : 30;
    const _t0 = Date.now();
    let sub = null, mf = null, g32 = null, d32 = null, d8 = null;
    try {
        const ns = cvRoot();
        if (!ns) { _HOST_CROP.fail = "OpenCvSharp 命名空间不可见"; return null; }
        const Cv2 = ns.Cv2, SizeCtor = ns.Size, MT = ns.Mat;
        const CC = ns.ColorConversionCodes;
        const area = interpArea(ns);
        if (!Cv2 || typeof Cv2.Resize !== "function" || typeof Cv2.CvtColor !== "function") {
            _HOST_CROP.fail = "Cv2.Resize/CvtColor 不可见"; return null;
        }
        if (typeof SizeCtor !== "function" || typeof MT !== "function" || !CC) {
            _HOST_CROP.fail = "Size/Mat/ColorConversionCodes 不可见"; return null;
        }
        if (area === null) { _HOST_CROP.fail = "InterpolationFlags.Area 不可见"; return null; }
        if (!srcMat) return null;

        mf = new MT();
        srcMat.ConvertTo(mf, ns.MatType.CV_32FC3);

        g32 = new MT();
        Cv2.CvtColor(mf, g32, CC.BGR2GRAY, 0);

        d32 = new MT();
        Cv2.Resize(g32, d32, new SizeCtor(nn, nn), 0, 0, area);

        d8 = new MT();
        d32.ConvertTo(d8, ns.MatType.CV_8U);

        const sz = matSize(d8);
        if (sz.cols !== nn || sz.rows !== nn) { _HOST_CROP.fail = "灰度输出 " + sz.cols + "x" + sz.rows; return null; }
        if (d8.Channels && d8.Channels() !== 1) { _HOST_CROP.fail = "灰度输出通道数 " + d8.Channels(); return null; }

        const bytes = toBmpBytes(d8);
        if (!bytes) return null;
        const hd = parseBmpHeader8(bytes);
        if (!hd || hd.width !== nn || hd.height !== nn) { _HOST_CROP.fail = "灰度 BMP 头不符"; return null; }

        const out = new Uint8Array(nn * nn);
        for (let y = 0; y < nn; y++) {
            const src = hd.topDown
                ? hd.dataOffset + y * hd.stride
                : hd.dataOffset + (nn - 1 - y) * hd.stride;
            const dst = y * nn;
            for (let x = 0; x < nn; x++) out[dst + x] = bytes[src + x];
        }
        if (DIAG.on) _HOST_CROP.fast++;
        return out;
    } catch (e) {
        _HOST_CROP.fail = "hostGrayArea30 异常：" + ((e && e.message) ? e.message : e);
        return null;
    } finally {
        if (DIAG.on) {
            _HOST_CROP.ms += Date.now() - _t0;
            _HOST_CROP.calls++;
        }
        try { if (d8) d8.Dispose(); } catch (e) { }
        try { if (d32) d32.Dispose(); } catch (e) { }
        try { if (g32) g32.Dispose(); } catch (e) { }
        try { if (mf) mf.Dispose(); } catch (e) { }
        try { if (sub) sub.Dispose(); } catch (e) { }
    }
}

function parseBmpHeader8(bytes) {
    if (!bytes || bytes.length < 54) return null;
    if (bytes[0] !== 0x42 || bytes[1] !== 0x4D) return null;
    const rd32 = function (off) {
        return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
    };
    const rd16 = function (off) { return bytes[off] | (bytes[off + 1] << 8); };
    const dataOffset = rd32(10);
    const dibSize = rd32(14);
    const width = rd32(18) | 0;
    const rawH = rd32(22) | 0;
    const height = Math.abs(rawH);
    const bpp = rd16(28);
    if (dibSize < 40 || width <= 0 || height <= 0 || bpp !== 8) return null;
    const stride = ((width + 3) >> 2) << 2;
    return { dataOffset, width, height, topDown: rawH < 0, stride, bpp };
}

function bgrToGray(bgr, n) {
    const out = new Uint8Array(n * n);
    for (let i = 0, p = 0; i < out.length; i++, p += 3) {
        out[i] = Math.max(0, Math.min(255, Math.round(0.114 * bgr[p] + 0.587 * bgr[p + 1] + 0.299 * bgr[p + 2])));
    }
    return out;
}

function hostCropMulti(srcMat, x, y, cw, ch, sizes, asGray) {
    const _t0 = DIAG.on ? Date.now() : 0;
    try {
        return _hostCropMultiImpl(srcMat, x, y, cw, ch, sizes, asGray);
    } finally {
        if (DIAG.on) {
            _HOST_CROP.ms += Date.now() - _t0;
            _HOST_CROP.calls++;
        }
    }
}

function _hostCropMultiImpl(srcMat, x, y, cw, ch, sizes, asGray) {
    if (!srcMat || !sizes || !sizes.length) return null;
    const ns = cvRoot();
    if (!ns) { _HOST_CROP.fail = "OpenCvSharp 命名空间不可见"; _HOST_CROP.slow++; return null; }
    const Cv2 = ns.Cv2, SizeCtor = ns.Size;
    const area = interpArea(ns);
    if (!Cv2 || typeof Cv2.Resize !== "function") { _HOST_CROP.fail = "Cv2.Resize 不可见"; _HOST_CROP.slow++; return null; }
    if (typeof SizeCtor !== "function") { _HOST_CROP.fail = "Size 不可见"; _HOST_CROP.slow++; return null; }
    if (area === null) { _HOST_CROP.fail = "InterpolationFlags.Area 不可见"; _HOST_CROP.slow++; return null; }
    const MT = ns.Mat;
    if (typeof MT !== "function") { _HOST_CROP.fail = "Mat 构造器不可见"; _HOST_CROP.slow++; return null; }

    let sub = null;
    const dsts = [];
    try {
        sub = srcMat.SubMat(y, y + ch, x, x + cw);

        const result = {};
        for (let i = 0; i < sizes.length; i++) {
            const n = sizes[i];
            if (!(n > 0)) continue;
            const dst = new MT();
            dsts.push(dst);
            Cv2.Resize(sub, dst, new SizeCtor(n, n), 0, 0, area);

            const cols = matSize(dst).cols, rows = matSize(dst).rows;
            if (cols !== n || rows !== n) { _HOST_CROP.fail = "Resize 输出 " + cols + "x" + rows; _HOST_CROP.slow++; return null; }

            const bytes = toBmpBytes(dst);
            if (!bytes) { _HOST_CROP.slow++; return null; }
            if (DIAG.on) _HOST_CROP.bytes[n] = lenOf(bytes);

            const tight = bmpToTightBgr(bytes, n);
            if (!tight) { _HOST_CROP.slow++; return null; }
            result[n] = asGray ? bgrToGray(tight, n) : tight;
        }
        _HOST_CROP.fast++;
        return result;
    } catch (e) {
        _HOST_CROP.fail = "宿主链路异常：" + ((e && e.message) ? e.message : e);
        _HOST_CROP.slow++;
        return null;
    } finally {
        for (let i = 0; i < dsts.length; i++) { try { dsts[i].Dispose(); } catch (e) { } }
        if (sub) { try { sub.Dispose(); } catch (e) { } }
    }
}

return { srcMatOf: srcMatOf, matSize: matSize, disposeRegion: disposeRegion, disposeRo: disposeRo, capture: capture, hostResolution: hostResolution, checkResolution: checkResolution, cropBase: cropBase, initPixelReader: initPixelReader, pixelReady: pixelReady, px: px, DIAG: DIAG, bulkStatsSnapshot: bulkStatsSnapshot, toBytesStatsSnapshot: toBytesStatsSnapshot, readMatBgrRect: readMatBgrRect, readMatBgr: readMatBgr, loadMat: loadMat, setRoThreshold: setRoThreshold, makeTemplateRo: makeTemplateRo, findAll: findAll, makeOcrRo: makeOcrRo, ocrText: ocrText, writeText: writeText, saveFrame: saveFrame, readText: readText, ensureDir: ensureDir, isCancelled: isCancelled, setForceIgnoreCancel: setForceIgnoreCancel, sleepMs: sleepMs, settingBool: settingBool, settingText: settingText, settingList: settingList, hostCropStats: hostCropStats, hostCropReset: hostCropReset, hostGrayArea30: hostGrayArea30, bgrToGray: bgrToGray, hostCropMulti: hostCropMulti };
};
var __scan = __req("scan.js");
return { run: __scan.run };
})();
