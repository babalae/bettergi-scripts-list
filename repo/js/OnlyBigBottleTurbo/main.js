// OnlyBigBottleTurbo v2.0.0
const GRID_COLS = 9;
const GRID_ROWS = 4;
const CELL_STEP_X = 139.2;
const CELL_STEP_Y = 168;
const CELL_FIRST_X = 114;
const CELL_FIRST_ROW_Y = 254;
const SLOT_TOLERANCE_X = 16;
const SLOT_TOLERANCE_Y = 18;

// 随包星级模板最大为 127×43。行带覆盖允许的中心偏移及整张模板，包括首列左缘。
const ROW_X = CELL_FIRST_X - SLOT_TOLERANCE_X - 64;
const ROW_RIGHT = Math.ceil(CELL_FIRST_X + (GRID_COLS - 1) * CELL_STEP_X + SLOT_TOLERANCE_X + 64);
const ROW_BANDS = Array.from({ length: GRID_ROWS }, (_, row) => ({
    x: ROW_X, y: CELL_FIRST_ROW_Y + row * CELL_STEP_Y - SLOT_TOLERANCE_Y - 22,
    w: ROW_RIGHT - ROW_X, h: 2 * (SLOT_TOLERANCE_Y + 22)
}));
const FIRST_CELL_BAND = { ...ROW_BANDS[0], w: 2 * (CELL_FIRST_X - ROW_X) };

const SCREEN_W = 1920;
const SCREEN_H = 1080;
const FILTER_ICON = "Assets/RecognitionObject/分解筛选.png";
const SORT_ICON = "Assets/RecognitionObject/倒序.png";
const EXECUTE = "Assets/RecognitionObject/执行分解.png";
const CONFIRM = "Assets/RecognitionObject/进行分解.png";
let storedExpOcrRo, screenOcrRo, countOcrRo, defaultCountOcrRo;

// 原神 +0 圣遗物固定经验值（均为 420 的整数倍）
const STAR_EXP = { 1: 420, 2: 840, 3: 1260, 4: 2520 };
const BIG_BOTTLE_EXP = 10000;
const SMALL_BOTTLE_EXP = 2500;
// 游戏中未满 1 小瓶的储备余量恒在 [0, 2499] 区间
const MAX_STORED_EXP = SMALL_BOTTLE_EXP - 1;
const ROUND_START_DELAYS_MS = [0, 150, 200, 250, 300];

// ---------- 配置读取 ----------
const STAR_THRESHOLD = readBoundedNumber(settings.Threshold1, 0.97, 0.95, 1);
const REWARD_THRESHOLD = readBoundedNumber(settings.Threshold2, 0.985, 0.95, 1);
const PROTECTED_THRESHOLD = 0.93;
const MAX_ALLOWED_STAR = settings.maxStar == null ? 3 : Number(settings.maxStar);

const FAST_CLICK_MOVE_DELAY_MS = readBoundedNumber(settings.fastClickMoveDelayMs, 2, 0, 100);
const FAST_CLICK_HOLD_MS = readBoundedNumber(settings.fastClickHoldMs, 20, 10, 100);
const FAST_CLICK_SETTLE_MS = readBoundedNumber(settings.fastClickSettleMs, 30, 15, 200);
// 运行时自适应点击节拍：正常保持配置极速，若遇游戏低帧/卡顿吞点击则自动微幅降速防连续漏点
let runtimeClickHoldMs = FAST_CLICK_HOLD_MS;
let runtimeClickSettleMs = FAST_CLICK_SETTLE_MS;
const POST_SALVAGE_MIN_WAIT_MS = 260;

// ---------- 模板初始化（仅加载一次 Mat，按行构建紧 ROI 模板） ----------
const STAR_META = [
    { level: 1, path: "Assets/RecognitionObject/一星.png", exp: STAR_EXP[1] },
    { level: 2, path: "Assets/RecognitionObject/二星.png", exp: STAR_EXP[2] },
    { level: 3, path: "Assets/RecognitionObject/三星.png", exp: STAR_EXP[3] },
    { level: 4, path: "Assets/RecognitionObject/四星.png", exp: STAR_EXP[4] },
    { level: 5, path: "Assets/RecognitionObject/五星.png", exp: 0 }
];

const ownedMats = new Set();
const ownedRos = new Set();

function buildStarRowTemplates(meta, threshold) {
    const mat = loadMat(meta.path);
    function build(band) {
        const ro = RecognitionObject.TemplateMatch(mat, band.x, band.y, band.w, band.h);
        return prepareTemplate(ro, threshold, true);
    }
    return { level: meta.level, exp: meta.exp, rowRos: ROW_BANDS.map(build), firstRo: build(FIRST_CELL_BAND) };
}

const ALLOWED_STARS = [];
const PROTECTED_STARS = [];

// ---------- 运行时状态与遥测统计 ----------
let bigRo, mixedRo, threeSmallRo;
let activeBottleType = settings.bottleType === "只要小瓶" ? "只要小瓶" : "只要大瓶";

const templateCache = Object.create(null);
const buttonRoiCache = Object.create(null);
let digitTemplatesCache = null;

const stats = {
    startTime: Date.now(),
    rounds: 0,
    bigBottles: 0,
    smallBottles: 0,
    materials: 0,
    burstDropRounds: 0,
    burstDrops: 0,
    framesCaptured: 0,
    rewardChecks: 0,
    rowScans: 0,
    protectedSkipped: 0,
    conflictSkipped: 0,
    stepFixups: 0,
    emptyRecoveries: 0,
    endReason: ""
};
let pendingSubmission = false;

// ============================================================================
// 主流程
// ============================================================================
(async function main() {
    try {
        if (!Number.isInteger(MAX_ALLOWED_STAR) || MAX_ALLOWED_STAR < 1 || MAX_ALLOWED_STAR > 4) {
            throw new Error("最高星级配置必须为 1 至 4，已停止");
        }
        storedExpOcrRo = RecognitionObject.Ocr(1528, 878, 142, 46);
        defaultCountOcrRo = RecognitionObject.Ocr(20, 860, 360, 110);
        screenOcrRo = RecognitionObject.Ocr(0, 0, SCREEN_W, SCREEN_H);
        for (const meta of STAR_META) {
            const protectedStar = meta.level > MAX_ALLOWED_STAR;
            (protectedStar ? PROTECTED_STARS : ALLOWED_STARS).push(
                buildStarRowTemplates(meta, protectedStar ? PROTECTED_THRESHOLD : STAR_THRESHOLD)
            );
        }
        await run();
    } catch (error) {
        const reason = (error && error.message) || String(error);
        log.error(`脚本已停止：${reason}`);
        emitFinalReport(reason);
    } finally {
        for (const ro of ownedRos) release(ro);
        for (const mat of ownedMats) release(mat);
        release(countOcrRo);
        release(defaultCountOcrRo);
        release(screenOcrRo);
        release(storedExpOcrRo);
    }
})();

async function run() {
    withFrame(() => {}); // 发送输入前先核验逻辑画面尺寸
    if (!await openArtifactBag()) throw new Error("未能进入圣遗物背包界面");
    await handleAutoSwitchMode();
    initRewardTemplates();
    if (!await enterSalvageAndConfigure()) throw new Error("未能核实分解页筛选步骤或排序图标");

    log.info(`开始极速分解｜模式：${activeBottleType}｜上限：${MAX_ALLOWED_STAR}星`);
    while (true) {
        const plan = await prepareRound();
        if (!plan) break;
        const selection = await selectMaterials(plan);
        if (!selection) break;
        await verifyAndExecute(selection);
        await confirmAndWaitReset();
        stats.rounds++;
        stats.materials += selection.count;
        stats.bigBottles += selection.reward.big;
        stats.smallBottles += selection.reward.small;
        pendingSubmission = false;
    }
    await genshin.returnMainUi();
    emitFinalReport();
}

// ============================================================================
// 启动阶段：背包大小瓶识别（OCR 优先 + 单阈值缓存模板兜底）
// ============================================================================
async function handleAutoSwitchMode() {
    const rawThreshold = settings.autoSwitchCount;
    if (rawThreshold === undefined || rawThreshold === null || String(rawThreshold).trim() === "") {
        return;
    }

    const switchThreshold = Number(rawThreshold);
    if (!Number.isSafeInteger(switchThreshold) || switchThreshold < 0) {
        log.warn(`临界小瓶数量配置无效（${rawThreshold}），回退为手动模式：${activeBottleType}`);
        return;
    }

    const recognizeBig = readCheckbox(settings.recognizeBig);
    // 临界值为 0 且无需通知时直接使用大瓶模式。
    if (switchThreshold === 0 && !recognizeBig) {
        activeBottleType = "只要大瓶";
        return;
    }

    const filterSteps = [
        { path: "Assets/RecognitionObject/筛选.png", post: 150, tapBlank: true },
        { path: "Assets/RecognitionObject/重置.png", post: 120 },
        { path: "Assets/RecognitionObject/祝圣之霜定义.png", post: 120 },
        { path: "Assets/RecognitionObject/未装备.png", post: 120 },
        { path: "Assets/RecognitionObject/未锁定.png", post: 120 },
        { path: "Assets/RecognitionObject/确认.png", post: 150, tapBlank: true }
    ];

    for (const step of filterSteps) {
        if (!await findAndClick(step.path, 3000)) {
            throw new Error(`背包筛选步骤未完成（${step.path}），已停止导航`);
        }
        await sleep(step.post);
        if (step.tapBlank) {
            click(30, 30);
            await sleep(80);
        }
    }

    const smallBottleRo = getCachedTemplateRo("Assets/RecognitionObject/背包小瓶.png");
    const { iconSeen: smallIconSeen, count: small } = await readBottleCount(smallBottleRo);
    if (switchThreshold > 0 && small < 0) {
        activeBottleType = "只要大瓶";
        const reason = smallIconSeen ? "检测到背包小瓶图标，但数量读取失败" : "未检测到背包小瓶图标";
        log.error(`${reason}，本次不补小瓶，使用「只要大瓶」`);
    } else {
        activeBottleType = switchThreshold === 0 || small >= switchThreshold ? "只要大瓶" : "只要小瓶";
    }

    if (recognizeBig) {
        const bigBottleRo = getCachedTemplateRo("Assets/RecognitionObject/背包大瓶.png");
        if (smallIconSeen && await findAndClick("Assets/RecognitionObject/背包小瓶.png", 1500)) await sleep(200);
        const { count: big } = await readBottleCount(bigBottleRo);
        sendNotification(`当前背包大瓶数量为${big < 0 ? "未知" : big}，小瓶数量为${small < 0 ? "未知" : small}`);
    }
}

async function readBottleCount(ro) {
    let iconSeen = false;
    for (let i = 0; i < 4; i++) {
        const count = withFrame(frame => {
            const icon = findBox(frame, ro);
            if (!icon) return -1;
            iconSeen = true;
            return readBottleDigitFast(frame, icon.x, icon.y + 110, 122, 30);
        });
        if (count >= 0) return { iconSeen, count };
        if (i < 3) await sleep(50);
    }
    return { iconSeen, count: -1 };
}

/**
 * 优先使用 BetterGI 0.64 原生 OCR（1 次调用），失败时降级为单阈值缓存数字模板匹配（10 次调用），
 * 替代原版 100 次 InitTemplate + 100 次 findMulti。
 */
function readBottleDigitFast(frame, x, y, w, h) {
    w = Math.min(w, frame.width - x);
    h = Math.min(h, frame.height - y);
    if (x < 0 || y < 0 || w < 12 || h < 17) return -1;
    const ocrRo = RecognitionObject.Ocr(x, y, w, h);
    try {
        const value = readSingleNumber(frame, ocrRo);
        if (value >= 0) return value;
    } finally {
        release(ocrRo);
    }

    // 数字图缓存复用，每次按实际数量位置创建 ROI。
    if (!digitTemplatesCache) {
        digitTemplatesCache = [];
        for (let d = 0; d <= 9; d++) {
            digitTemplatesCache[d] = loadMat(`Assets/RecognitionObject/背包物品数字/${d}.png`);
        }
    }

    const candidates = [];
    for (let d = 0; d <= 9; d++) {
        const ro = RecognitionObject.TemplateMatch(digitTemplatesCache[d], x, y, w, h);
        try {
            ro.Threshold = 0.88;
            ro.InitTemplate();
            for (const b of findBoxes(frame, ro)) {
                candidates.push({ digit: d, x: b.x, y: b.y, w: b.width, h: b.height });
            }
        } finally {
            release(ro);
        }
    }

    if (candidates.length === 0) return -1;
    candidates.sort((a, b) => a.x - b.x);

    const adopted = [];
    for (const c of candidates) {
        let overlap = false;
        for (const a of adopted) {
            const xOv = Math.max(0, Math.min(c.x + c.w, a.x + a.w) - Math.max(c.x, a.x));
            const yOv = Math.max(0, Math.min(c.y + c.h, a.y + a.h) - Math.max(c.y, a.y));
            if (xOv > 2 && yOv > 2) {
                if (c.digit !== a.digit) return -1;
                overlap = true;
                break;
            }
        }
        if (!overlap) adopted.push(c);
    }

    const value = adopted.reduce((num, item) => num * 10 + item.digit, 0);
    return Number.isSafeInteger(value) ? value : -1;
}

// ============================================================================
// 分解界面初始化与模板准备
// ============================================================================
function initRewardTemplates() {
    function build(name) {
        const ro = RecognitionObject.TemplateMatch(loadMat(`Assets/RecognitionObject/${name}.png`), 1670, 900, 220, 80);
        return prepareTemplate(ro, REWARD_THRESHOLD, true);
    }
    bigRo = build("大瓶");
    mixedRo = build("大瓶和小瓶");
    threeSmallRo = build("三个小瓶");
}

async function openArtifactBag() {
    for (let attempt = 0; attempt < 3; attempt++) {
        await genshin.returnMainUi();
        // 避免刚从上一脚本退回主界面时立刻按 B 被界面切换动画吞掉
        await sleep(attempt === 0 ? 250 : 500);
        keyPress("B");
        if (await findAndClick(["Assets/RecognitionObject/狗粮界面1.png", "Assets/RecognitionObject/狗粮界面2.png"], 3000)) {
            return true;
        }
    }
    return false;
}

async function enterSalvageAndConfigure() {
    // 「分解」切页与筛选抽屉存在淡入不可交互期，保留安全过渡等待避免点击被动画吞掉
    if (!await findAndClick("Assets/RecognitionObject/分解.png", 3000, 25)) {
        log.error("未找到「分解」入口按钮");
        return false;
    }
    await sleep(350);
    if (!await findAndClick(FILTER_ICON, 3000, 25)) {
        log.error("未找到分解页「筛选」图标");
        return false;
    }
    await sleep(150);
    if (!await findAndClick("Assets/RecognitionObject/分解未锁定.png", 3000, 25)) {
        log.error("未找到「未锁定」筛选项");
        return false;
    }
    if (!await findAndClick("Assets/RecognitionObject/分解确认.png", 3000, 25)) {
        log.error("未找到筛选「确认」按钮");
        return false;
    }
    await sleep(120);
    if (!await findAndClick(SORT_ICON, 3000, 25)) {
        log.error("未找到「倒序」排序图标");
        return false;
    }
    await sleep(120);
    return true;
}

// ---------- 单轮选料：每轮独立读取储备，只增加选中，不重复点击 ----------
function inspectRoundStart(frame, targetExp) {
    if (!isClearSalvagePage(frame)) return null;
    const stored = readStoredExpFromFrame(frame);
    const blockedSlots = new Uint8Array(GRID_ROWS * GRID_COLS);
    // 预留一件最高星材料和一个小瓶的经验，减少漏点后重扫。
    const budget = targetExp + STAR_EXP[MAX_ALLOWED_STAR] + SMALL_BOTTLE_EXP;
    const candidates = scanSafeCandidatesProgressive(frame, budget, blockedSlots);
    return { targetExp, stored, candidates, blockedSlots };
}

async function prepareRound() {
    const targetExp = activeBottleType === "只要大瓶" ? BIG_BOTTLE_EXP : 3 * SMALL_BOTTLE_EXP;
    let observations, stickyBlocked;
    for (let i = 0; i < ROUND_START_DELAYS_MS.length; i++) {
        if (i) await sleep(ROUND_START_DELAYS_MS[i]);
        // 每次复查都重新等待页面就绪，动画中的无效帧不算空扫。
        const deadline = Date.now() + 1000;
        let plan;
        do {
            plan = withFrame(frame => {
                const sample = inspectRoundStart(frame, targetExp);
                if (sample && !sample.candidates.length && i < 2 && stats.rounds > 0) {
                    click(30, 30);
                }
                return sample;
            });
            if (plan) break;
            await sleep(60);
        } while (Date.now() < deadline);
        if (!plan) throw new Error("批首未核实分解页、零选中及空预览，已停止");

        if (i === 0 && plan.candidates.length) return plan;

        // 独立保存各帧的原始位置用于判稳，累计禁用槽位只用于选料。
        if (i === 0) {
            observations = [];
            stickyBlocked = new Uint8Array(plan.blockedSlots.length);
        }
        if (plan.candidates.some(item => stickyBlocked[item.slotKey])) {
            throw new Error("空扫复查候选曾命中保护星级或冲突，已停止");
        }
        for (let k = 0; k < stickyBlocked.length; k++) {
            if (plan.blockedSlots[k]) stickyBlocked[k] = plan.blockedSlots[k];
        }
        if (plan.candidates.length) {
            plan.blockedSlots = stickyBlocked;
            stats.emptyRecoveries++;
            return plan;
        }
        observations.push(plan.blockedSlots);
    }

    const recent = observations.slice(-3);
    if (recent.some(slots => slots.includes(2))) throw new Error("空扫复查存在星级冲突，已停止");
    const first = recent[0];
    const nonFirstStable = recent.every(slots => {
        for (let k = 1; k < slots.length; k++) {
            if (slots[k] !== first[k]) return false;
        }
        return true;
    });
    const hasProtectedOutsideFirst = first.slice(1).includes(1);
    const fullStable = nonFirstStable && recent.every(slots => slots[0] === first[0]);
    if (!nonFirstStable || (!hasProtectedOutsideFirst && !fullStable)) {
        throw new Error("分解网格未稳定，已停止");
    }
    if (hasProtectedOutsideFirst || first[0] === 1) {
        stats.endReason = "连续仅识别到受保护材料";
    } else {
        stats.endReason = "未检测到星级";
        log.warn("多次未检测到星级，列表可能为空或识别受阻");
    }
    return null;
}

function computeBurstExpBounds(burstExps, actual) {
    if (!Number.isInteger(actual) || actual < 1 || actual > burstExps.length) {
        throw new Error("脉冲选中件数无效");
    }
    const sum = values => values.reduce((total, exp) => total + exp, 0);
    if (actual === burstExps.length) {
        const total = sum(burstExps);
        return { min: total, max: total };
    }
    // 无法定位漏点，实际选中经验介于最小和最大的 actual 件之和之间。
    const sorted = burstExps.slice().sort((a, b) => a - b);
    return { min: sum(sorted.slice(0, actual)), max: sum(sorted.slice(-actual)) };
}

function recordBurstDrops(attempted, actual) {
    stats.burstDropRounds++;
    stats.burstDrops += attempted - actual;
    const hold = Math.max(runtimeClickHoldMs, Math.min(45, runtimeClickHoldMs + 6));
    const settle = Math.max(runtimeClickSettleMs, Math.min(60, runtimeClickSettleMs + 10));
    const changed = hold !== runtimeClickHoldMs || settle !== runtimeClickSettleMs;
    runtimeClickHoldMs = hold;
    runtimeClickSettleMs = settle;
    log.warn(`脉冲点击 ${attempted} 件，稳定选中 ${actual} 件，漏 ${attempted - actual} 件｜节拍${changed ? "放慢至" : "保持"} ${hold}/${settle}ms`);
}

async function selectMaterials(plan) {
    const { targetExp, stored, blockedSlots } = plan;
    let candidates = plan.candidates;
    let cursor = 0;
    const clickedSlots = new Map();
    const burstExps = [];
    const burstTarget = targetExp - (stored < 0 ? MAX_STORED_EXP : stored);
    let plannedExp = 0;
    let firstChecksLeft = 3;
    let lastLevel;

    async function selectItem(item) {
        if (clickedSlots.has(item.slotKey)) throw new Error("同轮重复槽位，已停止");
        await fastClickAt(item.x, item.y);
        clickedSlots.set(item.slotKey, item.level);
        lastLevel = item.level;
    }

    while (cursor < candidates.length && plannedExp < burstTarget) {
        const item = candidates[cursor++];
        await selectItem(item);
        plannedExp += item.exp;
        burstExps.push(item.exp);

        // 首格未能正向识别时，移开焦点后只查 160×80 的首格区域。
        while (firstChecksLeft > 0 && !clickedSlots.has(0) && !blockedSlots[0]) {
            firstChecksLeft--;
            const first = withFrame(frame => {
                if (!onSalvagePage(frame)) throw new Error("首格复核时无法确认分解页，已停止");
                return scanSafeCandidatesProgressive(frame, Infinity, blockedSlots, true)[0];
            });
            if (first) {
                candidates.splice(cursor, 0, first);
                break;
            }
            if (cursor < candidates.length && plannedExp + candidates[cursor].exp < burstTarget) break;
            if (firstChecksLeft && !blockedSlots[0]) await sleep(30);
        }
    }

    await sleep(30);
    let { count, reward } = await readSelection(burstExps.length, true);
    const dropped = burstExps.length - count;
    if (dropped) {
        recordBurstDrops(burstExps.length, count);
        lastLevel = null; // 无法证明脉冲末件确实选中
    }
    const bounds = computeBurstExpBounds(burstExps, count);
    let minTotal = bounds.min + (stored < 0 ? 0 : stored);
    let maxTotal = bounds.max + (stored < 0 ? MAX_STORED_EXP : stored);

    // 小瓶模式出现大瓶时也停止投料，交给提交前核验判断是否为合法跨窗。
    const hasTarget = () => reward && (targetExp !== BIG_BOTTLE_EXP || reward.big);
    while (!hasTarget()) {
        // 件数可能先于预览刷新。可能已达标时先复读，确定已达标时绝不再加料。
        if (maxTotal >= targetExp) {
            await sleep(120);
            ({ reward } = await readSelection(count));
            if (hasTarget()) break;
            if (minTotal >= targetExp) throw new Error("总经验已达标，但产物预览尚未核实，已停止");
        }
        if (cursor === candidates.length) {
            candidates = withFrame(frame => {
                if (!onSalvagePage(frame) || readSelectionCount(frame) !== count) {
                    throw new Error("补点重扫时页面或件数变化，已停止");
                }
                const fresh = scanSafeCandidatesProgressive(frame, Infinity, blockedSlots);
                for (const key of clickedSlots.keys()) {
                    if (blockedSlots[key]) throw new Error("已点击槽位出现保护星级或冲突，已停止");
                }
                const remaining = fresh.filter(item => {
                    const level = clickedSlots.get(item.slotKey);
                    if (level && level !== item.level) throw new Error("已点击槽位的星级发生变化，已停止");
                    return !level;
                });
                reward = detectBottleReward(frame);
                return remaining;
            });
            if (hasTarget()) break;
            cursor = 0;
            if (!candidates.length) {
                if (dropped) throw new Error("脉冲漏点后没有可安全补点的新格，已保留现场");
                stats.endReason = "剩余可识别材料不足目标";
                return null;
            }
        }
        if (reward && maxTotal < 3 * SMALL_BOTTLE_EXP) throw new Error("小瓶预览与投料经验不符，已停止");
        const item = candidates[cursor++];
        await selectItem(item);
        ({ count, reward } = await readSelection(count + 1));
        minTotal += item.exp;
        maxTotal += item.exp;
        stats.stepFixups++;
    }
    return { count, reward, minTotal, maxTotal, targetExp, lastLevel };
}

async function verifyAndExecute(selection) {
    const { count, reward, minTotal, maxTotal, targetExp, lastLevel } = selection;
    await sleep(30);
    withFrame(frame => {
        if (count < 1 || !onSalvagePage(frame) || readSelectionCount(frame) !== count) {
            throw new Error("提交前页面或选中件数发生变化，已停止");
        }
        const verified = detectBottleReward(frame);
        if (!verified || verified.big !== reward.big || verified.small !== reward.small) {
            throw new Error("提交前产物预览发生变化，已停止");
        }
        const bottleExp = verified.big * BIG_BOTTLE_EXP + verified.small * SMALL_BOTTLE_EXP;
        // 正常区间宽 2500。只有四星末件可能从目标下方跨过整个区间，最多超出 19。
        const crossed = bottleExp === targetExp + SMALL_BOTTLE_EXP && lastLevel === 4;
        if (bottleExp !== targetExp && !crossed) throw new Error("产物不符合目标或四星临界条件，已停止");
        const upper = targetExp + (crossed ? STAR_EXP[4] : SMALL_BOTTLE_EXP);
        if (maxTotal < bottleExp || minTotal >= upper) throw new Error("产物与本轮总经验不符，已停止");
        if (!clickSubmitButton(frame, EXECUTE)) throw new Error("未核实执行分解按钮，已停止");
    });
}

async function confirmAndWaitReset() {
    await sleep(140);
    const deadline = Date.now() + 3000;
    let attempts = 0;
    do {
        if (!withFrame(frame => clickSubmitButton(frame, CONFIRM))) {
            await sleep(30);
            continue;
        }
        attempts++;
        await sleep(140);
        if (!withFrame(frame => !!findButtonBox(frame, CONFIRM))) {
            if (await waitForSalvageReset()) return;
            throw new Error("已尝试确认，但未核实结算及清空");
        }
        if (attempts >= 3) throw new Error("确认已尝试 3 次，弹窗仍未关闭");
    } while (Date.now() < deadline);
    throw new Error("未能在时限内核实确认弹窗关闭");
}

function readSingleNumber(frame, ro, stored = false) {
    try {
        const texts = findBoxes(frame, ro).map(b => b.text.trim());
        // 单独的标签和数字可以分块返回。拒绝把两个数字、负号或分母拼成余量。
        if (stored && texts.length === 2 && /^已(?:储存|存储)经验[：:]?$/.test(texts[0])) texts.shift();
        if (texts.length !== 1) return -1;
        const value = stored ? texts[0].replace(/^已(?:储存|存储)经验[：:]?\s*/, "") : texts[0];
        if (!/^\d+$/.test(value)) return -1;
        const n = Number(value);
        return Number.isSafeInteger(n) ? n : -1;
    } catch (_) {
        return -1;
    }
}

function readStoredExpFromFrame(frame) {
    const n = readSingleNumber(frame, storedExpOcrRo, true);
    return n <= MAX_STORED_EXP ? n : -1;
}

// 件数必须带选中语义。背包容量、经验值和单独的 0 都不能证明已经清空。
function selectionCountFrom(boxes) {
    const label = /^(?:已选(?:择|中)?的?(?:圣遗物|材料|物品)?(?:数量|个数)?|选中数量)[：:]?/;
    const number = /^(\d{1,3})(?:\/(\d{1,4}))?(?:(?:件|个)(?:圣遗物|材料|物品)?)?$/;
    const results = [];
    for (const box of boxes) {
        const text = box.text.replace(/\s/g, "");
        if (!label.test(text)) continue;
        let raw = text.replace(label, "");
        let valueBox = box;
        if (!raw) {
            const right = boxes.filter(other => other !== box && other.x >= box.x + box.width - 3 &&
                other.x <= box.x + box.width + 48 && Math.abs(other.y + other.height / 2 - box.y - box.height / 2) <= 10);
            if (right.length !== 1) return null;
            valueBox = right[0];
            raw = valueBox.text.replace(/\s/g, "");
        }
        const m = number.exec(raw);
        if (!m || (m[2] && (Number(m[2]) === 0 || Number(m[1]) > Number(m[2])))) return null;
        results.push({ n: Number(m[1]), x: box.x, y: Math.min(box.y, valueBox.y),
            right: valueBox.x + valueBox.width, bottom: Math.max(box.y + box.height, valueBox.y + valueBox.height) });
    }
    return results.length === 1 ? results[0] : null;
}

function readSelectionCount(frame) {
    const roi = countOcrRo || defaultCountOcrRo;
    const hit = selectionCountFrom(findBoxes(frame, roi)) || selectionCountFrom(findBoxes(frame, screenOcrRo));
    if (!hit) return -1;
    if (!countOcrRo) {
        const x = Math.max(0, hit.x - 16), y = Math.max(0, hit.y - 12);
        countOcrRo = RecognitionObject.Ocr(x, y, Math.min(SCREEN_W, hit.right + 64) - x,
            Math.min(SCREEN_H, hit.bottom + 12) - y);
    }
    return hit.n;
}

function onSalvagePage(frame) {
    return (findButtonBox(frame, SORT_ICON) || findButtonBox(frame, FILTER_ICON)) &&
        !findBox(frame, getCachedTemplateRo(CONFIRM));
}

function isClearSalvagePage(frame) {
    return onSalvagePage(frame) && readSelectionCount(frame) === 0 && detectBottleReward(frame) === null;
}

async function readSelection(expected, allowBurstDrops = false) {
    const deadline = Date.now() + 1000;
    let previous = -1;
    let stable = 0;
    do {
        const sample = withFrame(frame => {
            const count = onSalvagePage(frame) ? readSelectionCount(frame) : -1;
            if (count > expected) throw new Error(`选中件数超过预期（${count}/${expected}），已停止`);
            stable = count === previous ? stable + 1 : 1;
            previous = count;
            // 满额立即返回；仅脉冲批末允许连续三次读到相同正数，且至少选中一半。
            if (count === expected || (allowBurstDrops && count > 0 && count * 2 >= expected && stable >= 3)) {
                return { count, reward: detectBottleReward(frame) };
            }
            return null;
        });
        if (sample) return sample;
        await sleep(60);
    } while (Date.now() < deadline);
    throw new Error(`无法确认分解页已选 ${expected} 件（读到 ${previous < 0 ? "未知" : previous}），已停止`);
}

async function waitForSalvageReset() {
    await sleep(POST_SALVAGE_MIN_WAIT_MS);
    // 底层件数可能已归零，但「获得物品」仍覆盖网格。
    const tapped = withFrame(frame => {
        if (findButtonBox(frame, CONFIRM)) return false;
        click(30, 30);
        return true;
    });
    if (!tapped) return false;
    await sleep(60);
    const deadline = Date.now() + 4000;
    let stable = 0;
    do {
        const clear = withFrame(frame => {
            if (isClearSalvagePage(frame)) return true;
            if (!findBox(frame, getCachedTemplateRo(CONFIRM))) click(30, 30);
            return false;
        });
        stable = clear ? stable + 1 : 0;
        if (stable === 2) return true;
        await sleep(40);
    } while (Date.now() < deadline);
    return false;
}

function toSlot(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const col = Math.round((x - CELL_FIRST_X) / CELL_STEP_X);
    const row = Math.round((y - CELL_FIRST_ROW_Y) / CELL_STEP_Y);
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS ||
        Math.abs(x - Math.round(CELL_FIRST_X + col * CELL_STEP_X)) > SLOT_TOLERANCE_X ||
        Math.abs(y - CELL_FIRST_ROW_Y - row * CELL_STEP_Y) > SLOT_TOLERANCE_Y) return null;
    return { row, key: row * GRID_COLS + col };
}

function scanSafeCandidatesProgressive(frame, targetBudgetExp, blockedSlots, firstOnly = false) {
    const safeBySlot = new Array(GRID_ROWS * GRID_COLS).fill(null);
    let accumulatedExp = 0;

    for (let r = 0; r < (firstOnly ? 1 : ROW_BANDS.length); r++) {
        // A. 先扫本行所有受保护星级（含五星），直接标记 blockedSlots
        for (const pStar of PROTECTED_STARS) {
            for (const box of findBoxes(frame, firstOnly ? pStar.firstRo : pStar.rowRos[r])) {
                const cx = Math.round(box.x + box.width / 2);
                const cy = Math.round(box.y + box.height / 2);
                const slot = toSlot(cx, cy);
                if (!slot || slot.row !== r || (firstOnly && slot.key !== 0)) throw new Error("保护星级命中偏离网格，已停止");
                if (blockedSlots[slot.key] === 0) {
                    blockedSlots[slot.key] = 1;
                    stats.protectedSkipped++;
                }
            }
        }

        if (firstOnly && blockedSlots[0]) return [];

        // B. 再扫本行允许星级，O(1) 槽位写入与冲突检测
        for (const aStar of ALLOWED_STARS) {
            for (const box of findBoxes(frame, firstOnly ? aStar.firstRo : aStar.rowRos[r])) {
                const cx = Math.round(box.x + box.width / 2);
                const cy = Math.round(box.y + box.height / 2);
                const slot = toSlot(cx, cy);

                if (!slot || slot.row !== r || (firstOnly && slot.key !== 0) || blockedSlots[slot.key] !== 0) {
                    continue;
                }

                const existing = safeBySlot[slot.key];
                if (existing) {
                    if (existing.level !== aStar.level) {
                        // 同一格命中两个不同星级 → 标记冲突并移除
                        accumulatedExp -= existing.exp;
                        safeBySlot[slot.key] = null;
                        blockedSlots[slot.key] = 2;
                        stats.conflictSkipped++;
                    }
                    continue;
                }

                safeBySlot[slot.key] = {
                    x: cx,
                    y: cy,
                    level: aStar.level,
                    exp: aStar.exp,
                    slotKey: slot.key
                };
                accumulatedExp += aStar.exp;
            }
        }

        if (!firstOnly) stats.rowScans++;
        if (accumulatedExp >= targetBudgetExp) {
            break;
        }
    }

    return safeBySlot.filter(item => item !== null);
}

// ============================================================================
// 产物识别、快速点击、紧 ROI 按钮缓存与工具函数
// ============================================================================
function detectBottleReward(frame) {
    const big = !!findBox(frame, bigRo);
    const mixed = !!findBox(frame, mixedRo);
    const small = !!findBox(frame, threeSmallRo);
    if (Number(big) + Number(mixed) + Number(small) > 1) throw new Error("产物模板同时命中，已停止");
    stats.rewardChecks++;
    if (big) return { big: 1, small: 0 };
    if (mixed) return { big: 1, small: 1 };
    if (small) return { big: 0, small: 3 };
    return null;
}

async function fastClickAt(x, y) {
    moveMouseTo(x, y);
    if (FAST_CLICK_MOVE_DELAY_MS > 0) {
        await sleep(FAST_CLICK_MOVE_DELAY_MS);
    }
    leftButtonDown();
    try {
        await sleep(runtimeClickHoldMs);
    } finally {
        leftButtonUp();
    }
    await sleep(runtimeClickSettleMs);
}

// 只同步读取或点击。截图与原生匹配结果不离开本次采样。
function withFrame(read) {
    const frame = captureGameRegion();
    try {
        if (frame.width !== SCREEN_W || frame.height !== SCREEN_H) {
            throw new Error(`收到 ${frame.width}×${frame.height} 截图，需要宿主提供 1920×1080 逻辑画面`);
        }
        stats.framesCaptured++;
        return read(frame);
    } finally {
        frame.dispose();
    }
}

function release(resource) {
    if (!resource) return;
    if (typeof resource.dispose === "function") resource.dispose();
    else if (typeof resource.Dispose === "function") resource.Dispose();
}

function loadMat(path) {
    const mat = file.ReadImageMatSync(path);
    ownedMats.add(mat);
    return mat;
}

function prepareTemplate(ro, threshold, color = false) {
    ownedRos.add(ro);
    if (color) ro.Use3Channels = true;
    if (threshold !== undefined) ro.Threshold = threshold;
    ro.InitTemplate();
    return ro;
}

function snapshot(box) {
    const { x, y, width, height } = box;
    if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 ||
        x + width > SCREEN_W || y + height > SCREEN_H) throw new Error("识别结果的坐标超出逻辑画面");
    return { x, y, width, height, text: box.text || "" };
}

function findBox(frame, ro) {
    const hit = frame.find(ro);
    try {
        return hit && hit.isExist() ? snapshot(hit) : null;
    } finally {
        release(hit);
    }
}

function findBoxes(frame, ro) {
    const matches = frame.findMulti(ro);
    try {
        const n = matches.count ?? matches.Count ?? matches.length;
        if (!Number.isSafeInteger(n) || n < 0) throw new Error("无法读取 findMulti 结果数量");
        const hits = [];
        try {
            for (let i = 0; i < n; i++) hits.push(matches[i]);
            return hits.map(snapshot);
        } finally {
            for (const hit of hits) release(hit);
        }
    } finally {
        release(matches);
    }
}

function getCachedTemplateRo(path) {
    if (!templateCache[path]) {
        const mat = loadMat(path);
        const ro = RecognitionObject.TemplateMatch(mat);
        // 按钮全屏与局部匹配使用相同阈值，降低背景和抗锯齿差异带来的漏检。
        const button = path === EXECUTE || path === CONFIRM || path === SORT_ICON || path === FILTER_ICON;
        templateCache[path] = { mat, ro: prepareTemplate(ro, button ? 0.88 : undefined) };
    }
    return templateCache[path].ro;
}

function findButtonBox(frame, path) {
    const cached = buttonRoiCache[path];
    const hit = (cached && findBox(frame, cached)) || findBox(frame, getCachedTemplateRo(path));
    if (hit && !cached) {
        const x = Math.max(0, hit.x - 40), y = Math.max(0, hit.y - 30);
        const w = Math.min(frame.width, hit.x + hit.width + 40) - x;
        const h = Math.min(frame.height, hit.y + hit.height + 30) - y;
        const ro = RecognitionObject.TemplateMatch(templateCache[path].mat, x, y, w, h);
        buttonRoiCache[path] = prepareTemplate(ro, 0.88);
    }
    return hit;
}

function clickCenter(box) {
    click(Math.floor(box.x + box.width / 2), Math.floor(box.y + box.height / 2));
}

function clickSubmitButton(frame, path) {
    if (path !== EXECUTE && path !== CONFIRM) throw new Error("非法提交按钮，已停止");
    const hit = findButtonBox(frame, path);
    if (!hit) return false;
    if (path === CONFIRM) pendingSubmission = true;
    clickCenter(hit);
    return true;
}

async function findAndClick(target, timeout = 3000, interval = 25) {
    const paths = Array.isArray(target) ? target : [target];
    if (paths.includes(EXECUTE) || paths.includes(CONFIRM)) throw new Error("导航不得提交分解");
    const ros = paths.map(getCachedTemplateRo);
    const start = Date.now();
    do {
        const clicked = withFrame(frame => {
            for (const ro of ros) {
                const hit = findBox(frame, ro);
                if (!hit) continue;
                const x = Math.floor(hit.x + hit.width / 2), y = Math.floor(hit.y + hit.height / 2);
                for (const path of [EXECUTE, CONFIRM]) {
                    const button = findBox(frame, getCachedTemplateRo(path));
                    if (button && x >= button.x && x < button.x + button.width &&
                        y >= button.y && y < button.y + button.height) {
                        throw new Error("导航目标与分解提交按钮重叠，已停止");
                    }
                }
                clickCenter(hit);
                return true;
            }
            return false;
        });
        if (clicked) return true;
        await sleep(interval);
    } while (Date.now() - start <= timeout);
    return false;
}

function emitFinalReport(stopReason = "") {
    const elapsedSec = ((Date.now() - stats.startTime) / 1000).toFixed(1);
    let notifyMsg = stats.rounds
        ? `已核实分解 ${stats.materials} 件，获得 ${stats.bigBottles} 个大瓶、${stats.smallBottles} 个小瓶。`
        : "尚无已核实的分解轮次。";
    if (pendingSubmission) notifyMsg += "本轮已尝试确认，结算结果未知，请检查游戏。";
    if (stopReason) notifyMsg += `（提前停止：${stopReason}）`;
    const telemetry = `耗时 ${elapsedSec}s｜轮次 ${stats.rounds}｜截屏 ${stats.framesCaptured}｜产物校验 ${stats.rewardChecks}｜行扫描 ${stats.rowScans}｜补点 ${stats.stepFixups}｜保护/冲突命中 ${stats.protectedSkipped}/${stats.conflictSkipped}`;

    const dropInfo = stats.burstDrops ? `｜脉冲漏点 ${stats.burstDropRounds}轮/${stats.burstDrops}件` : "";
    const endInfo = !stopReason && stats.endReason ? `｜结束：${stats.endReason}` : "";
    const recoveryInfo = stats.emptyRecoveries ? `｜空扫恢复 ${stats.emptyRecoveries}次` : "";
    log.info(`${notifyMsg}（${telemetry}${dropInfo}${endInfo}${recoveryInfo}）`);
    sendNotification(notifyMsg);
}

function sendNotification(message) {
    try {
        notification.send(message);
    } catch (error) {
        log.warn(`通知发送失败：${(error && error.message) || String(error)}`);
    }
}

function readCheckbox(value) {
    const raw = String(value).trim().toLowerCase();
    return raw === "true" || raw === "1";
}

function readBoundedNumber(value, fallback, min, max) {
    if (value == null || String(value).trim() === "") return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
}
