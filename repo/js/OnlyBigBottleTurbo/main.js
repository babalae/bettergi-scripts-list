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

// ---------- 配置读取 ----------
const STAR_THRESHOLD = readBoundedNumber(settings.Threshold1, 0.97, 0.95, 1);
const REWARD_THRESHOLD = readBoundedNumber(settings.Threshold2, 0.985, 0.95, 1);
const PROTECTED_THRESHOLD = 0.93;
const MAX_ALLOWED_STAR = settings.maxStar == null ? 3 : Number(settings.maxStar);

const FAST_CLICK_MOVE_DELAY_MS = readBoundedNumber(settings.fastClickMoveDelayMs, 2, 0, 100);
const FAST_CLICK_HOLD_MS = readBoundedNumber(settings.fastClickHoldMs, 16, 10, 100);
const FAST_CLICK_SETTLE_MS = readBoundedNumber(settings.fastClickSettleMs, 24, 15, 200);
// 运行时自适应点击节拍：正常保持配置极速，若遇游戏低帧/卡顿吞点击则自动微幅降速防连续漏点
let runtimeClickHoldMs = FAST_CLICK_HOLD_MS;
let runtimeClickSettleMs = FAST_CLICK_SETTLE_MS;
const POST_SALVAGE_MIN_WAIT_MS = readBoundedNumber(settings.postSalvageMinWaitMs, 260, 150, 1500);
const STRICT_PURE_BOTTLE = readCheckbox(settings.strictPureBottle, true);
const DRY_RUN = readCheckbox(settings.dryRun);
const DEBUG_LOG = readCheckbox(settings.debugLog);

// ---------- 模板初始化（仅加载一次 Mat，按行构建紧 ROI 模板） ----------
const STAR_META = [
    { level: 1, name: "一星", path: "Assets/RecognitionObject/一星.png", exp: STAR_EXP[1] },
    { level: 2, name: "二星", path: "Assets/RecognitionObject/二星.png", exp: STAR_EXP[2] },
    { level: 3, name: "三星", path: "Assets/RecognitionObject/三星.png", exp: STAR_EXP[3] },
    { level: 4, name: "四星", path: "Assets/RecognitionObject/四星.png", exp: STAR_EXP[4] },
    { level: 5, name: "五星", path: "Assets/RecognitionObject/五星.png", exp: 0 }
];

const ownedMats = new Set();
const ownedRos = new Set();

function buildStarRowTemplates(meta, threshold) {
    const mat = loadMat(meta.path);
    function build(band) {
        const ro = RecognitionObject.TemplateMatch(mat, band.x, band.y, band.w, band.h);
        ro.Use3Channels = true;
        ro.Threshold = threshold;
        return prepareTemplate(ro);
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
    starCounts: [0, 0, 0, 0, 0], // index 1..4
    unknownStarCount: 0,
    burstDropRounds: 0,
    burstDrops: 0,
    inferredFirst: 0,
    framesCaptured: 0,
    rewardChecks: 0,
    rowScans: 0,
    protectedSkipped: 0,
    conflictSkipped: 0,
    stepFixups: 0,
    trimFixups: 0
};

// 储备余量估计（已知时用于精准预测，未知时使用保守安全下界避免超标）
let storedExpKnown = false;
let storedExpEstimate = 0;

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
        const reason = error.message || String(error);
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
    debugInfo(`启动配置：maxStar=${MAX_ALLOWED_STAR}, mode=${activeBottleType}, click=${FAST_CLICK_MOVE_DELAY_MS}/${FAST_CLICK_HOLD_MS}/${FAST_CLICK_SETTLE_MS}ms, strictPure=${STRICT_PURE_BOTTLE}`);

    captureFrame().dispose(); // 在发送任何输入前核验宿主的逻辑画面尺寸
    if (!await openArtifactBag()) {
        const reason = "未能进入圣遗物背包界面";
        log.error(`${reason}，脚本停止`);
        emitFinalReport(reason);
        return;
    }

    // 1. 可选：自动切换大小瓶模式
    await handleAutoSwitchMode();

    // 2. 初始化产物预览模板（220×80 紧 ROI，3 通道）
    initRewardTemplates();

    // 3. 进入分解页并核对导航锚点。
    if (!await enterSalvageAndConfigure()) {
        const reason = "未能核实分解页筛选步骤或排序图标";
        log.error(`${reason}，已停止`);
        emitFinalReport(reason);
        return;
    }

    log.info(`开始${DRY_RUN ? "【无损演练】" : "极速分解"}｜模式：${activeBottleType}｜上限：${MAX_ALLOWED_STAR}星｜严格纯瓶：${STRICT_PURE_BOTTLE ? "开" : "关"}`);

    // 4. 核心分解主循环（上一轮结算就绪帧直接复用为下一轮批首帧，省去重复抓帧与 OCR）
    let carriedFrame = null;
    try {
        while (true) {
            const roundResult = await executeOneSalvageRound(carriedFrame);
            carriedFrame = roundResult.nextFrame || null;
            if (roundResult.status === "dry_run_done") {
                // 演练模式停留在分解预览页，不返回主界面，同时发送试选汇总通知
                if (roundResult.summary) sendNotification(roundResult.summary);
                return;
            }
            if (roundResult.status === "done") {
                break;
            }
            if (roundResult.status === "error") {
                const reason = roundResult.reason || "本轮出现异常，已安全停止";
                log.error(reason);
                emitFinalReport(reason);
                return;
            }
        }
    } finally {
        if (carriedFrame) carriedFrame.dispose();
    }

    if (!DRY_RUN) await genshin.returnMainUi();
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

    // 临界值为 0 且无需通知时直接使用大瓶模式。
    if (switchThreshold === 0 && !readCheckbox(settings.recognizeBig)) {
        activeBottleType = "只要大瓶";
        debugInfo("临界小瓶数量为 0 且未启用大瓶通知，跳过背包识图，直接使用：只要大瓶");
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
        if (step.post) await sleep(step.post);
        if (step.tapBlank) {
            click(30, 30);
            await sleep(80);
        }
    }

    const smallBottleRo = getCachedTemplateRo("Assets/RecognitionObject/背包小瓶.png");
    const bigBottleRo = getCachedTemplateRo("Assets/RecognitionObject/背包大瓶.png");

    let digitsSmall = -1;
    let digitsBig = -1;

    // 同帧定位 + 同帧 OCR，避免额外截屏
    for (let i = 0; i < 4 && digitsSmall < 0; i++) {
        const rg = captureFrame();
        try {
            const res = findBox(rg, smallBottleRo);
            if (res) {
                digitsSmall = readBottleDigitFast(rg, res.x, res.y + 110, 122, 30);
            }
        } finally {
            rg.dispose();
        }
        if (digitsSmall < 0 && i < 3) await sleep(50);
    }

    if (digitsSmall < 0) {
        log.warn(`小瓶数量未识别，${switchThreshold === 0 ? "临界值为 0，使用大瓶模式" : "沿用手动模式"}`);
    }

    if (switchThreshold === 0 || digitsSmall >= 0) {
        activeBottleType = digitsSmall >= switchThreshold || switchThreshold === 0 ? "只要大瓶" : "只要小瓶";
    }

    if (readCheckbox(settings.recognizeBig)) {
        await findAndClick("Assets/RecognitionObject/背包小瓶.png", 1500);
        await sleep(200);
        for (let i = 0; i < 4 && digitsBig < 0; i++) {
            const rg = captureFrame();
            try {
                const res = findBox(rg, bigBottleRo);
                if (res) {
                    digitsBig = readBottleDigitFast(rg, res.x, res.y + 110, 122, 30);
                }
            } finally {
                rg.dispose();
            }
            if (digitsBig < 0 && i < 3) await sleep(50);
        }
        debugInfo(`自动模式切换：小瓶=${digitsSmall}，大瓶=${digitsBig}（临界=${switchThreshold}）→ ${activeBottleType}`);
        sendNotification(`当前背包大瓶数量为${digitsBig < 0 ? "未知" : digitsBig}，小瓶数量为${digitsSmall < 0 ? "未知" : digitsSmall}`);
    } else {
        debugInfo(`自动模式切换：小瓶=${digitsSmall}（临界=${switchThreshold}）→ ${activeBottleType}`);
    }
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
        ro.Threshold = 0.88;
        try {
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

    if (adopted.length === 0) return -1;
    const value = adopted.reduce((num, item) => num * 10 + item.digit, 0);
    return Number.isSafeInteger(value) ? value : -1;
}

// ============================================================================
// 分解界面初始化与模板准备
// ============================================================================
function initRewardTemplates() {
    function build(name) {
        const ro = RecognitionObject.TemplateMatch(loadMat(`Assets/RecognitionObject/${name}.png`), 1670, 900, 220, 80);
        ro.Threshold = REWARD_THRESHOLD;
        ro.Use3Channels = true;
        return prepareTemplate(ro);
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

// ============================================================================
// 单轮从零选中开始，脉冲连点后批末核对件数，提交前独立复核预览。
// ============================================================================
async function executeOneSalvageRound(preverifiedStartFrame = null) {
    const isBigMode = activeBottleType === "只要大瓶";
    const targetExp = isBigMode ? BIG_BOTTLE_EXP : (SMALL_BOTTLE_EXP * 3); // 10000 或 7500
    // 规划扫描目标带一点冗余（+1 件高星余量），保证需要补点时队列足够
    const scanBudgetExp = targetExp + STAR_EXP[MAX_ALLOWED_STAR] + SMALL_BOTTLE_EXP;

    const history = [];
    let uncertainBurst = null;
    let selectedCount = 0;
    let dropped = 0;
    const clickedSlotSet = new Set();
    // 本轮任一帧出现过保护命中或星级冲突的格，后续重扫也不放行。
    const blockedSlots = new Uint8Array(GRID_ROWS * GRID_COLS);
    let candidates;
    let cursor = 0;
    let roundMinExp = 0;
    let roundMaxExp = 0;
    let hasInferredInRound = false;
    let reward = null;
    let frame = preverifiedStartFrame || (await selectionFrame(0)).frame;
    try {
        if (detectBottleReward(frame)) throw new Error("批首仍有产物预览，已停止");
        const ocrStored = readStoredExpFromFrame(frame);
        if (ocrStored >= 0) {
            storedExpEstimate = ocrStored;
            storedExpKnown = true;
        }
        const burstTargetExp = Math.max(1, targetExp - (storedExpKnown ? storedExpEstimate : MAX_STORED_EXP));
        candidates = scanSafeCandidatesProgressive(frame, scanBudgetExp, blockedSlots);
        if (!candidates.length) return { status: "done" };

        // 1. 首次安全点击移走焦点。按实际星级累加经验，首格与其余格共用一次批末件数核验。
        frame.dispose();
        frame = null;
        let firstChecksLeft = 3;
        while (cursor < candidates.length && roundMinExp < burstTargetExp) {
            const item = candidates[cursor++];
            if (clickedSlotSet.has(item.slotKey)) throw new Error("同轮重复槽位，已停止");
            await fastClickAt(item.x, item.y);
            clickedSlotSet.add(item.slotKey);
            history.push(item);
            roundMinExp += item.minExp;
            roundMaxExp += item.maxExp;

            // fastClickAt 已含稳定等待。若动画未结束或首击漏点，借下一次安全点击再试。
            while (firstChecksLeft > 0 && !clickedSlotSet.has(0) && !blockedSlots[0]) {
                firstChecksLeft--;
                frame = captureFrame();
                if (!onSalvagePage(frame)) throw new Error("首格复核时无法确认分解页，已停止");
                const [first] = scanSafeCandidatesProgressive(frame, Infinity, blockedSlots, true);
                frame.dispose();
                frame = null;
                if (first) {
                    candidates.splice(cursor, 0, first);
                    break;
                }
                // 下一格就会凑满时，先用完剩余的首格复查机会，避免排队后却没有点击。
                if (cursor < candidates.length && roundMinExp + candidates[cursor].exp < burstTargetExp) break;
                if (firstChecksLeft > 0 && !blockedSlots[0]) await sleep(30);
            }
        }
        const burstCount = cursor;

        // 2. 仅批末允许稳定的小幅漏点。点过的格仍全部保留在 clickedSlotSet 中。
        await sleep(30);
        ({ frame, actual: selectedCount } = await selectionFrame(burstCount, true));
        dropped = burstCount - selectedCount;
        if (dropped > 0) {
            // 无法定位漏掉的格。整段脉冲移出可撤选列表，history 此后只收逐件核实的补点。
            uncertainBurst = history.splice(0);
            const exps = uncertainBurst.map(item => item.exp).sort((a, b) => a - b);
            for (let i = 0; i < dropped; i++) {
                roundMinExp -= exps[exps.length - 1 - i];
                roundMaxExp -= exps[i];
            }
            stats.burstDropRounds++;
            stats.burstDrops += dropped;
            // 游戏掉帧吞点击时自动微幅放慢本轮之后的点击节拍，避免后续轮次反复漏点
            runtimeClickHoldMs = Math.min(45, runtimeClickHoldMs + 6);
            runtimeClickSettleMs = Math.min(60, runtimeClickSettleMs + 10);
            log.warn(`脉冲点击 ${burstCount} 件，稳定选中 ${selectedCount} 件，漏 ${dropped} 件，按实选件数继续（已自适应调整点击节拍至 ${runtimeClickHoldMs}/${runtimeClickSettleMs}ms）`);
        }
        reward = detectBottleReward(frame);

        // 3. 储备余量未知或脉冲漏点时，逐格微调补点直到命中目标
        while (!reward || (isBigMode && !reward.big)) {
            if (roundMinExp >= targetExp) {
                // 件数可能先于产物文字刷新，只重读界面，不再加料。
                frame.dispose();
                frame = null;
                await sleep(120);
                frame = (await selectionFrame(selectedCount)).frame;
                reward = detectBottleReward(frame);
                if (reward && (!isBigMode || reward.big > 0)) break;
                throw new Error("已选材料经验达到目标，但产物预览尚未核实，保留现场");
            }

            if (cursor === candidates.length) {
                candidates = scanSafeCandidatesProgressive(frame, Infinity, blockedSlots).filter(c => !clickedSlotSet.has(c.slotKey));
                cursor = 0;
                if (!candidates.length) {
                    if (dropped) throw new Error("脉冲漏点后没有可安全补点的新格，未达标，已保留现场");
                    // 剩余允许星级材料已全部选完仍不足 1 瓶，属于正常耗尽收尾
                    return { status: "done" };
                }
            }

            const item = candidates[cursor++];
            if (clickedSlotSet.has(item.slotKey)) throw new Error("同轮重复槽位，已停止");
            stats.stepFixups++;
            await fastClickAt(item.x, item.y);
            frame.dispose();
            frame = null;
            ({ frame, actual: selectedCount } = await selectionFrame(selectedCount + 1));
            clickedSlotSet.add(item.slotKey);
            history.push(item);
            roundMinExp += item.minExp;
            roundMaxExp += item.maxExp;
            if (item.inferred) hasInferredInRound = true;
            reward = detectBottleReward(frame);
        }

        if (!isBigMode && !STRICT_PURE_BOTTLE && reward.big && reward.small) {
            throw new Error("小瓶模式出现超出目标的混合产物，已停止");
        }
        for (let trim = 0; STRICT_PURE_BOTTLE && isMixedOrWrongReward(reward, isBigMode); trim++) {
            if (trim === 3 || !history.length) throw new Error("无法凑成所需纯瓶，已停止");
            const removeIdx = pickTrimIndex(history, roundMinExp, roundMaxExp, isBigMode);
            const target = history[removeIdx];
            await fastClickAt(target.x, target.y);
            frame.dispose();
            frame = null;
            ({ frame, actual: selectedCount } = await selectionFrame(selectedCount - 1));
            history.splice(removeIdx, 1);
            clickedSlotSet.delete(target.slotKey);
            roundMinExp -= target.minExp;
            roundMaxExp -= target.maxExp;
            stats.trimFixups++;
            reward = detectBottleReward(frame);
            if (!reward || (isBigMode && !reward.big)) throw new Error("撤选后已低于目标或无法识别产物，已保留现场");
        }

        // 第二次独立采样。执行按钮、实际件数、预览和页面必须在同一帧成立。
        frame.dispose();
        frame = null;
        await sleep(30);
        frame = (await selectionFrame(selectedCount)).frame;
        const verified = detectBottleReward(frame);
        if (!selectedCount || !verified || verified.big !== reward.big || verified.small !== reward.small ||
            (STRICT_PURE_BOTTLE && isMixedOrWrongReward(verified, isBigMode))) {
            throw new Error("提交前产物或选中状态发生变化，已停止");
        }
        const bottleExp = verified.big * BIG_BOTTLE_EXP + verified.small * SMALL_BOTTLE_EXP;
        const minTotal = roundMinExp + (storedExpKnown ? storedExpEstimate : 0);
        const maxTotal = roundMaxExp + (storedExpKnown ? storedExpEstimate : MAX_STORED_EXP);
        if (maxTotal < bottleExp || minTotal >= bottleExp + SMALL_BOTTLE_EXP) {
            throw new Error("预览瓶数与本轮材料经验不符，已停止");
        }
        if (DRY_RUN) {
            const slots = history.map(c => `#${c.slotKey}(${c.level}星)`).join(", ");
            const details = dropped ? `脉冲漏 ${dropped} 件，具体格未知｜已核实补点：${slots || "无"}` : slots;
            const summary = `【无损演练】核对 ${selectedCount} 件（${formatRoundExp(roundMinExp, roundMaxExp)} EXP）→ ${reward.big}大${reward.small}小｜${details}`;
            log.info(summary);
            return { status: "dry_run_done", summary };
        }
        if (!clickSubmitButton(frame, EXECUTE)) throw new Error("未核实执行分解按钮，已停止");
    } finally {
        if (frame) frame.dispose();
    }

    // 等待「进行分解」确认弹窗淡入至可交互状态，避免动画中途吞点击
    await sleep(140);
    const deadline = Date.now() + 3000;
    let confirmed = false;
    let confirmRetries = 0;
    do {
        const dialog = captureFrame();
        try {
            if (clickSubmitButton(dialog, CONFIRM)) {
                confirmed = true;
            }
        } finally {
            dialog.dispose();
        }
        if (confirmed) {
            // 点击后复核弹窗是否确实关闭；若弹窗仍在屏上说明点击被动画吞掉，安全重试
            await sleep(140);
            const verifyDialog = captureFrame();
            let stillOpen = false;
            try {
                stillOpen = !!findButtonBox(verifyDialog, CONFIRM);
            } finally {
                verifyDialog.dispose();
            }
            if (!stillOpen) break;
            if (++confirmRetries > 2) break;
            confirmed = false;
        } else {
            await sleep(30);
        }
    } while (Date.now() < deadline);
    if (!confirmed) throw new Error("未核实进行分解弹窗，已停止");

    const nextFrame = await waitForSalvageReset();
    if (!nextFrame) {
        throw new Error("已点击确认，但未核实结算及清空，本轮结果未知，请检查游戏");
    }
    stats.rounds++;
    stats.bigBottles += reward.big;
    stats.smallBottles += reward.small;
    for (const item of history) {
        if (item.inferred) stats.inferredFirst++;
        else stats.starCounts[item.level]++;
    }
    if (uncertainBurst) {
        const level = uncertainBurst[0].level;
        const actualBurst = uncertainBurst.length - dropped;
        if (uncertainBurst.every(item => item.level === level)) stats.starCounts[level] += actualBurst;
        else stats.unknownStarCount += actualBurst;
    }
    if (dropped || hasInferredInRound) {
        // 下轮由批首同帧 OCR 重新校准余量。
        storedExpKnown = false;
    } else if (storedExpKnown) {
        storedExpEstimate += roundMinExp - reward.big * BIG_BOTTLE_EXP - reward.small * SMALL_BOTTLE_EXP;
        storedExpKnown = storedExpEstimate >= 0 && storedExpEstimate <= MAX_STORED_EXP;
    }
    debugInfo(`第 ${stats.rounds} 轮：${formatRoundExp(roundMinExp, roundMaxExp)} EXP → ${reward.big}大${reward.small}小`);
    return { status: "continue", nextFrame };
}

function formatRoundExp(min, max) {
    return min === max ? String(min) : `${min}～${max}`;
}

function isMixedOrWrongReward(reward, isBigMode) {
    return !reward || (isBigMode ? reward.big !== 1 || reward.small !== 0 : reward.big !== 0 || reward.small !== 3);
}

/**
 * 严格纯瓶模式智能撤选：优先挑选移除后剩余总经验仍落在目标纯瓶区间内的已选材料
 * （大瓶区间 [10000, 12499]，小瓶区间 [7500, 9999]），避免误撤大件导致跌破目标。
 */
function pickTrimIndex(history, roundMinExp, roundMaxExp, isBigMode) {
    const pureMin = isBigMode ? BIG_BOTTLE_EXP : (SMALL_BOTTLE_EXP * 3);
    const pureMax = isBigMode ? (BIG_BOTTLE_EXP + MAX_STORED_EXP) : (BIG_BOTTLE_EXP - 1);
    const minTotal = roundMinExp + (storedExpKnown ? storedExpEstimate : 0);
    const maxTotal = roundMaxExp + (storedExpKnown ? storedExpEstimate : MAX_STORED_EXP);

    // 优先确保撤选后整个区间达标，否则选可能达标且经验最小的材料，最后兜底回退末件。
    let bestIdx = -1;
    for (let i = history.length - 1; i >= 0; i--) {
        const nextMin = minTotal - history[i].minExp;
        const nextMax = maxTotal - history[i].maxExp;
        if (nextMin >= pureMin && nextMax <= pureMax) return i;
        if (nextMax >= pureMin && nextMin <= pureMax &&
            (bestIdx === -1 || history[i].exp < history[bestIdx].exp)) bestIdx = i;
    }
    return bestIdx === -1 ? history.length - 1 : bestIdx;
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

function readSelectionCount(frame, fullTexts) {
    if (!fullTexts) {
        const roi = countOcrRo || defaultCountOcrRo;
        if (roi) {
            const hit = selectionCountFrom(findBoxes(frame, roi));
            if (hit) {
                if (!countOcrRo) {
                    const x = Math.max(0, hit.x - 16), y = Math.max(0, hit.y - 12);
                    countOcrRo = RecognitionObject.Ocr(x, y, Math.min(SCREEN_W, hit.right + 64) - x,
                        Math.min(SCREEN_H, hit.bottom + 12) - y);
                }
                return hit.n;
            }
        }
    }
    const hit = selectionCountFrom(fullTexts || findBoxes(frame, screenOcrRo));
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

async function selectionFrame(expected, allowBurstDrops = false) {
    const deadline = Date.now() + 1000;
    let actual = -1;
    let stable = 0;
    do {
        const frame = captureFrame();
        let keep = false;
        try {
            const previous = actual;
            actual = onSalvagePage(frame) ? readSelectionCount(frame) : -1;
            if (actual === expected) {
                keep = true;
                return { frame, actual };
            }
            if (allowBurstDrops) {
                const maxAllowedDrops = Math.max(4, Math.floor(expected / 2));
                if (actual > 0 && actual < expected && expected - actual <= maxAllowedDrops) {
                    // 防止件数尚在刷新：仅接受连续 3 帧一致的正数，读满则立即走上面的快路径。
                    stable = actual === previous ? stable + 1 : 1;
                    if (stable >= 3) {
                        keep = true;
                        return { frame, actual };
                    }
                } else {
                    stable = 0;
                }
            }
        } finally {
            if (!keep) frame.dispose();
        }
        await sleep(60);
    } while (Date.now() < deadline);
    throw new Error(`无法确认分解页已选 ${expected} 件（读到 ${actual < 0 ? "未知" : actual}），已停止`);
}

async function waitForSalvageReset() {
    await sleep(POST_SALVAGE_MIN_WAIT_MS);
    click(30, 30);
    await sleep(60);

    const deadline = Date.now() + 4000;
    let stable = 0;
    do {
        const frame = captureFrame();
        let keep = false;
        try {
            // 仅用紧 ROI 检测：已回到分解页 + 已选归零 + 产物预览清空，连续 2 帧成立后直接复用该帧进入下一轮
            if (onSalvagePage(frame) && readSelectionCount(frame) === 0 && detectBottleReward(frame) === null) {
                if (++stable >= 2) {
                    keep = true;
                    return frame;
                }
            } else {
                stable = 0;
                if (!findBox(frame, getCachedTemplateRo(CONFIRM))) {
                    click(30, 30);
                }
            }
        } finally {
            if (!keep) frame.dispose();
        }
        await sleep(40);
    } while (Date.now() < deadline);
    return null;
}

function toSlot(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const col = Math.round((x - CELL_FIRST_X) / CELL_STEP_X);
    const row = Math.round((y - CELL_FIRST_ROW_Y) / CELL_STEP_Y);
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS ||
        Math.abs(x - Math.round(CELL_FIRST_X + col * CELL_STEP_X)) > SLOT_TOLERANCE_X ||
        Math.abs(y - CELL_FIRST_ROW_Y - row * CELL_STEP_Y) > SLOT_TOLERANCE_Y) return null;
    return { row, col, key: row * GRID_COLS + col };
}

function scanSafeCandidatesProgressive(frame, targetBudgetExp, blockedSlots, firstOnly = false) {
    const safeBySlot = new Array(GRID_ROWS * GRID_COLS).fill(null);
    let accumulatedExp = 0;

    for (let r = 0; r < (firstOnly ? 1 : ROW_BANDS.length); r++) {
        if (!firstOnly) stats.rowScans++;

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
                    minExp: aStar.exp,
                    maxExp: aStar.exp,
                    slotKey: slot.key,
                    inferred: false
                };
                accumulatedExp += aStar.exp;
            }
        }

        if (accumulatedExp >= targetBudgetExp) {
            break;
        }
    }

    // 槽位数组天然按「从上到下、从左到右」有序，无需再 sort
    const ordered = [];
    for (let i = 0; i < safeBySlot.length; i++) {
        if (safeBySlot[i] !== null) {
            ordered.push(safeBySlot[i]);
        }
    }
    return ordered;
}

// ============================================================================
// 产物识别、快速点击、紧 ROI 按钮缓存与工具函数
// ============================================================================
function detectBottleReward(frame) {
    stats.rewardChecks++;
    const big = !!findBox(frame, bigRo);
    const mixed = !!findBox(frame, mixedRo);
    const small = !!findBox(frame, threeSmallRo);
    if (Number(big) + Number(mixed) + Number(small) > 1) throw new Error("产物模板同时命中，已停止");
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
    if (runtimeClickSettleMs > 0) {
        await sleep(runtimeClickSettleMs);
    }
}

function captureFrame() {
    stats.framesCaptured++;
    const frame = captureGameRegion();
    if (frame.width !== SCREEN_W || frame.height !== SCREEN_H) {
        const size = `${frame.width}×${frame.height}`;
        frame.dispose();
        throw new Error(`收到 ${size} 截图，需要宿主提供 1920×1080 逻辑画面`);
    }
    return frame;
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

function prepareTemplate(ro) {
    ownedRos.add(ro);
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
        if (path === EXECUTE || path === CONFIRM || path === SORT_ICON || path === FILTER_ICON) {
            // 按钮模板（尤其是 334×44 的「进行分解」弹窗按钮）在 1080p/1440p 下存在抗锯齿与背景微差，
            // 使用 0.88 灰度匹配既杜绝误匹配，又避免 0.97 3通道过严导致弹窗识别超时。
            ro.Threshold = 0.88;
        }
        templateCache[path] = { mat, ro: prepareTemplate(ro) };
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
        ro.Threshold = 0.88;
        buttonRoiCache[path] = prepareTemplate(ro);
    }
    return hit;
}

function clickCenter(box) {
    click(Math.floor(box.x + box.width / 2), Math.floor(box.y + box.height / 2));
}

function clickSubmitButton(frame, path) {
    if (DRY_RUN || (path !== EXECUTE && path !== CONFIRM)) throw new Error("当前模式禁止提交分解");
    const hit = findButtonBox(frame, path);
    if (hit) clickCenter(hit);
    return !!hit;
}

async function findAndClick(target, timeout = 3000, interval = 25) {
    const paths = Array.isArray(target) ? target : [target];
    if (paths.includes(EXECUTE) || paths.includes(CONFIRM)) throw new Error("导航不得提交分解");
    const ros = paths.map(getCachedTemplateRo);
    const start = Date.now();
    do {
        const frame = captureFrame();
        try {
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
        } finally {
            frame.dispose();
        }
        await sleep(interval);
    } while (Date.now() - start <= timeout);
    return false;
}

function emitFinalReport(stopReason = "") {
    const elapsedSec = ((Date.now() - stats.startTime) / 1000).toFixed(1);
    const parts = ["分解了"];
    const starNames = ["", "一星", "二星", "三星", "四星"];
    for (let s = 1; s <= 4; s++) {
        if (stats.starCounts[s] > 0) parts.push(`${stats.starCounts[s]}个${starNames[s]}，`);
    }
    if (stats.inferredFirst > 0) parts.push(`${stats.inferredFirst}个首格推定，`);
    if (stats.unknownStarCount > 0) parts.push(`${stats.unknownStarCount}件星级未能细分，`);

    parts.push("获得");
    if (stats.bigBottles > 0) parts.push(`${stats.bigBottles}个大瓶`);
    if (stats.smallBottles > 0) {
        if (stats.bigBottles > 0) parts.push("，");
        parts.push(`${stats.smallBottles}个小瓶`);
    }

    const isSettlementUnknown = stopReason && stopReason.includes("结果未知");
    let notifyMsg;
    if (stats.rounds > 0) {
        const baseSummary = parts.join("");
        notifyMsg = stopReason ? `${baseSummary}（提前停止：${stopReason}）` : baseSummary;
    } else if (isSettlementUnknown) {
        notifyMsg = `尚无已核实轮次，本轮结果未知（${stopReason}）`;
    } else {
        notifyMsg = stopReason ? `没有分解任何物品。（提前停止：${stopReason}）` : "没有分解任何物品。";
    }
    const telemetry = `耗时 ${elapsedSec}s｜轮次 ${stats.rounds}｜截屏 ${stats.framesCaptured}｜产物校验 ${stats.rewardChecks}｜行扫描 ${stats.rowScans}｜补点/撤选 ${stats.stepFixups}/${stats.trimFixups}｜保护/冲突命中 ${stats.protectedSkipped}/${stats.conflictSkipped}`;

    const dropInfo = stats.burstDrops ? `｜脉冲漏点 ${stats.burstDropRounds}轮/${stats.burstDrops}件` : "";
    log.info(`${notifyMsg}（${telemetry}${dropInfo}）`);
    sendNotification(notifyMsg);
}

function sendNotification(message) {
    try {
        notification.send(message);
    } catch (error) {
        log.warn(`通知发送失败：${error.message || error}`);
    }
}

function readCheckbox(value, fallback = false) {
    if (value == null || value === "") return fallback;
    if (value === false || value === 0) return false;
    const raw = String(value).trim().toLowerCase();
    if (raw === "false" || raw === "0") return false;
    return true;
}

function readBoundedNumber(value, fallback, min, max) {
    if (value == null || String(value).trim() === "") return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
}

function debugInfo(msg) {
    if (DEBUG_LOG) {
        log.info(`[DEBUG] ${msg}`);
    }
}
