//自定义配置变量预声明
let accountName;
let pickup_Mode;
let dumpers;
let findFInterval;
let checkDelay;
let rollingDelay;
let pickupDelay;
let timeMove;
let timeMoveUp;
let timeMoveDown;
let priorityTags;
let excludeTags;
let operationMode;
let efficiencyIndex;
let targetEliteNum;
let targetMonsterNum;
let curiosityFactor;
let ignoreRate;
let partyName;
let validateTeamMembers;
let groupSettings;
let groupTags;

// 全局状态变量
let coordCache = { X: 0, Y: 0 };   // 坐标缓存，供 ① ② ④ 复用
let needRefreshCoord = true;       // 强制刷新坐标缓存
let coordCacheMapName;
let coordCacheMatchMethod;
let targetItems;
let shouldSwitchFurina = false;
let furinaDetectedMap = "";
let lastRollTime = new Date();
let blacklist = [];
let blacklistSet = new Set();
let blacklistWritable = false;
let unloadedRouteRecords = [];
const lastFileErrors = {};
const routeFailures = new Map();
let state;
let pathings;
let localeTimeSupported;
let lastBuffTime = 0;
let currentFood = "";
let monsterInfoObject;
let htmlRouteCachePromise = null;
let htmlPanelWindowId = null;
let htmlPreviewMode = false;
const HTML_CONFIG_ID = "auto-hoeing-config";
const HTML_CONFIG_PATH = "assets/config.html";
const HTML_CONFIG_IDLE_DELAY_MS = 60 * 1000;
const HTML_CONFIG_COUNTDOWN_MS = 10 * 1000;
const FORBIDDEN_ROUTE_KEYWORDS = ['莫酱', '汐酱'];
const HTML_RUNTIME_FIELDS = [
    "openHtmlConfig", "htmlTheme", "operationMode", "groupIndex", "partyName", "validateTeamMembers", "disableAsync",
    "sortMode", "pickup_Mode", "onlyRelatedItems", "disableSecondCheck", "activeDumperMode", "eatBuff",
    "detectRevival", "detectHealthBar", "timeRule", "findFInterval", "pickupDelay", "rollingDelay", "timeMove",
    "enableCoordCheck", "useCrystalflyCatcher", "logMonsterCount", "targetMonsters"
];
const HTML_ROUTE_FIELDS = [
    "accountName", "tagsForGroup2", "tagsForGroup3", "tagsForGroup4", "tagsForGroup5", "tagsForGroup6",
    "tagsForGroup7", "tagsForGroup8", "tagsForGroup9", "tagsForGroup10", "targetEliteNum", "targetMonsterNum",
    "priorityTags", "excludeTags", "efficiencyIndex", "curiosityFactor", "ignoreRate",
    "targetMonsters"
];
const HTML_CONFIG_SELECTS = Object.freeze({
    htmlTheme: ["浅蓝", "粉红", "深灰", "绿色"],
    operationMode: ["运行锄地路线", "调试路线分配", "启用仅指定怪物模式"],
    groupIndex: ["路径组一", "路径组二", "路径组三", "路径组四", "路径组五", "路径组六", "路径组七", "路径组八", "路径组九", "路径组十"],
    sortMode: ["原文件顺序", "效率降序", "高收益优先"],
    pickupMode: ["模板匹配拾取，拾取狗粮和怪物材料", "模板匹配拾取，只拾取狗粮", "bgi原版拾取", "不拾取任何物品"]
});

// 基础识别区域（基于 1920×1080 分辨率）
const SCREEN_WIDTH = 1920;
const SCREEN_HEIGHT = 1080;
const SCREEN_REGIONS = Object.freeze({
    itemFull: [0, 0, SCREEN_WIDTH, SCREEN_HEIGHT],
    frozen: [1379, 574, 84, 39],
    revival: [755, 915, 362, 122],
    cooking: [1547, 965, 268, 94],
    whiteFurina: [1634, 967, 116, 103],
    flying: [1657, 945, 101, 84],
    dialogue: [1102, 335, 34, 400],
    mainUi: [0, 0, 150, 150],
    scroll: [1017, 496, 512, 85],
    crystalFly: [0, 0, 450, 540],
    revivalUi: [450, 200, 1000, 250]
});

// ① 启动与配置参数
const DEFAULT_ELITE_TARGET_NUM = 400;
const DEFAULT_MONSTER_TARGET_NUM = 2000;
const WARNING_DISPLAY_DELAY_MS = 5000;
const ACCOUNT_WARNING_INTERVAL_MS = 500;

// ② 路线预处理与组合选择参数
const DEFAULT_ROUTE_TIME_SECONDS = 60;
// 限制单层状态和累计回溯节点，避免异常路线库占满脚本宿主的内存。
const ROUTE_PLAN_STATE_LIMIT = 30000;
const ROUTE_PLAN_WORK_LIMIT = 250000;

// ④ 路线执行、拾取与药品参数
const BUFF_COOLDOWN_MS = 300 * 1000;
const INVENTORY_ACTION_DELAY_MS = 300;
const PICKUP_CONFIRM_POLL_MS = 16;
const PICKUP_EMPTY_SCROLL_INTERVAL_MS = 200;
const PICKUP_DUPLICATE_Y_THRESHOLD = 20;
const PICKUP_DUPLICATE_DELAY_MS = 160;
const PICKUP_REGION = { x: 1219, yOffset: -15, width: 154, height: 30 };
const BACKPACK_OCR_REGION = { x: 560, y: 450, width: 800, height: 170 };
const ITEM_OCR_REGION = { x: 1210, yOffset: -30, width: 250, height: 60 };
const HEALTH_BAR_SAMPLE_REGION = { x: 815, y: 1005, width: 8, height: 8 };
const ITEM_OCR_MATCH_THRESHOLD = 0.75;
const HEALTH_BAR_GREEN_THRESHOLD = 14;
const HEALTH_BAR_YELLOW_THRESHOLD = 30;
const MEDICINE_CHECK_INTERVAL_MS = 25;
const MEDICINE_COUNT_WINDOW_MS = 60 * 1000;
const MEDICINE_CONFIRM_THRESHOLD = 3;
const MEDICINE_CONFIRM_WAIT_CYCLES = 10;
const ERROR_CHECK_INTERVAL_LOOPS = 5;
const COOKING_CHECK_INTERVAL_LOOPS = 100;
const ERROR_LOOP_DELAY_MS = 50;
const FREEZE_ESCAPE_PRESS_COUNT = 3;
const FREEZE_ESCAPE_INTERVAL_MS = 30;
const RECOVERY_DELAY_MS = 500;
const BACKPACK_CHECK_INTERVAL_CYCLES = 30;
const FAST_MATCH_TIMEOUT_MS = 2;
const FAST_MATCH_INTERVAL_MS = 3;
const MAIN_UI_CHECK_TIMEOUT_MS = 10;

// ④ 晶蝶与泥头车参数
const CRYSTALFLY_DISTANCE_ADVANTAGE = 500;
const CRYSTALFLY_MAX_CATCHER_DISTANCE = 2200;
const CRYSTALFLY_UI_DELAY_MS = 200;
const CRYSTALFLY_FIND_TIMEOUT_MS = 500;
const DUMPER_COOLDOWN_MS = 10 * 1000;
const DUMPER_MIN_TRIGGER_DISTANCE = 5;
const DUMPER_MAX_TRIGGER_DISTANCE = 30;
const DUMPER_POLL_CYCLES = 10;
const DUMPER_POLL_INTERVAL_MS = 50;
const REVIVAL_UI_CHECK_ATTEMPTS = 10;
const REVIVAL_UI_CHECK_INTERVAL_MS = 200;
const DUMPER_KEY_DELAY_MS = 400;

// ⑤ 路线校验与历史记录参数
const ROUTE_COORD_SAME_THRESHOLD = 5;
const ROUTE_COORD_END_THRESHOLD = 30;
const ROUTE_COMPLETION_UI_TIMEOUT_MS = 2000;
const RECONNECT_CHECK_TIMEOUT_MS = 300;
const RUN_RECORD_LIMIT = 7;
const PICKUP_HISTORY_LIMIT = 20;

// ⑥ 截图缓存与识别对象预加载
const GAME_REGION_CACHE_SIZE = 5; // 游戏区域截图缓存大小上限
const gameRegionManager = {
    cache: [], // 缓存队列，保存近GAME_REGION_CACHE_SIZE张截图
    lastCapture: new Date(),
    isDisposing: false,
    isCapturing: false
};

const itemFullRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/itemFull.png"), ...SCREEN_REGIONS.itemFull);
const frozenRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/解除冰冻.png"), ...SCREEN_REGIONS.frozen);
const revivalRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/复苏.png"), ...SCREEN_REGIONS.revival);
revivalRo.Threshold = 0.95;
revivalRo.InitTemplate();
const cookingRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/烹饪界面.png"), ...SCREEN_REGIONS.cooking);
cookingRo.Threshold = 0.95;
cookingRo.InitTemplate();
const whiteFurinaRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/白芙图标.png"), ...SCREEN_REGIONS.whiteFurina);
whiteFurinaRo.Threshold = 0.97;
whiteFurinaRo.InitTemplate();
const flyingRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/飞行状态.png"), ...SCREEN_REGIONS.flying);
flyingRo.Threshold = 0.97;
flyingRo.InitTemplate();
const fIconRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/F_Dialogue.png'), ...SCREEN_REGIONS.dialogue);
fIconRo.Threshold = 0.95;
fIconRo.InitTemplate();
const mainUIRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/MainUI.png"), ...SCREEN_REGIONS.mainUi);
const scrollRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/拾取滚轮.png"), ...SCREEN_REGIONS.scroll);
const imageMat = file.ReadImageMatSync("assets/三色血条.png");
const img = new ImageRegion(imageMat, 0, 0);
const revivalMedicineRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/复活药.png"));

(async function () {
    //通用预处理
    await loadConfig();
    loadRouteFailures();
    localeTimeSupported = await checkLocaleTimeSupport();
    if (!await openHoeingHtmlConfigPanel()) return;
    // HTML 面板可能修改了当前配置；重新派生运行时变量。
    await loadConfig();
    let switchPartyTask;
    if (["运行锄地路线", "启用仅指定怪物模式"].includes(operationMode)) {
        switchPartyTask = switchPartyIfNeeded(partyName);
    }
    if (settings.disableAsync && switchPartyTask) {
        const switchSuccess = await switchPartyTask;
        if (!switchSuccess) {
            log.error("队伍切换失败，脚本终止");
            return;
        }
    }
    targetItems = await loadTargetItems();
    dispatcher.AddTrigger(new RealtimeTimer("AutoSkip"));
    await loadBlacklist();
    await rotateWarnIfAccountEmpty();


    if (operationMode === "启用仅指定怪物模式") {
        await filterPathingsByTargetMonsters();
        if (!settings.disableAsync) {
            const switchSuccess = await switchPartyTask;
            if (!switchSuccess) {
                log.error("队伍切换失败，脚本终止");
                return;
            }
        }
        await updateRecords(pathings, accountName);
        await processPathingsByGroup(pathings, accountName);
        return;

    } else {
        //预处理路线并建立对象
        pathings = await processPathings();
        //按照用户配置标记路线
        await markPathings(pathings, priorityTags, excludeTags);
        //找出最优组合
        const estimatedGain = await findBestRouteGroups(pathings, efficiencyIndex, targetEliteNum, targetMonsterNum);
        //分配到不同路径组
        await assignGroups(pathings, groupTags);

        //根据操作模式选择不同的处理方式
        if (operationMode === "调试路线分配") {
            await printGroupSummary(estimatedGain);
            log.info("开始复制并输出地图追踪文件\n请前往js文件夹查看");
            log.info(`交互或拾取："调试路线分配"`);
            await copyPathingsByGroup(pathings);
            await updateRecords(pathings, accountName);
        } else if (operationMode === "运行锄地路线") {
            if (!settings.disableAsync) {
                const switchSuccess = await switchPartyTask;
                if (!switchSuccess) {
                    log.error("队伍切换失败，脚本终止");
                    return;
                }
            }
            log.info("开始运行锄地路线");
            await updateRecords(pathings, accountName);
            await processPathingsByGroup(pathings, accountName);
        } else {
            log.warn(`未知执行模式「${operationMode}」，按运行锄地路线处理`);
            if (!settings.disableAsync) {
                const switchSuccess = await switchPartyTask;
                if (!switchSuccess) {
                    log.error("队伍切换失败，脚本终止");
                    return;
                }
            }
            await updateRecords(pathings, accountName);
            await processPathingsByGroup(pathings, accountName);
        }
    }
})();
/* ========================= ① 启动与配置 =========================
 * 负责：读取/生成用户配置、检测本地时间格式、提示未打开自定义配置等
 * 为后续所有模块提供经过校验的 settings 与全局常量
 * ============================================================= */

/**
 * 配置加载 / 创建函数
 * 依赖全局变量：settings、accountName
 * 1. 当 groupIndex 为"路径组一"时，把当前 UI 上的字段落盘到 settings/{accountName}.json；
 * 2. 其它组则尝试读盘，失败就报错并 10s 后退出；
 * 3. 无论读写，最终都把结果同步回全局 settings；
 * 4. 若配置里出现"莫酱""汐酱"关键词，直接终止脚本。
 */
async function loadConfig() {
    operationMode = settings.operationMode || "运行锄地路线";
    // 旧版配置可能仍保存着已移除的强制刷新模式，改由 HTML 第三页操作。
    if (operationMode === "强制刷新所有运行记录") {
        operationMode = "运行锄地路线";
        settings.operationMode = operationMode;
    }
    accountName = settings.accountName || "默认账户";
    if (operationMode !== '启用仅指定怪物模式') {
        /* -------- 1. 构造 10 个分组标签 + 其它字段的默认值 -------- */
        const buildCfgObj = () => ({
            tagsForGroup2: settings.tagsForGroup2 ?? '',
            tagsForGroup3: settings.tagsForGroup3 ?? '',
            tagsForGroup4: settings.tagsForGroup4 ?? '',
            tagsForGroup5: settings.tagsForGroup5 ?? '',
            tagsForGroup6: settings.tagsForGroup6 ?? '',
            tagsForGroup7: settings.tagsForGroup7 ?? '',
            tagsForGroup8: settings.tagsForGroup8 ?? '',
            tagsForGroup9: settings.tagsForGroup9 ?? '',
            tagsForGroup10: settings.tagsForGroup10 ?? '',
            efficiencyIndex: settings.efficiencyIndex ?? 0.25,
            curiosityFactor: settings.curiosityFactor ?? '0',
            ignoreRate: settings.ignoreRate ?? -1,
            targetEliteNum: settings.targetEliteNum ?? DEFAULT_ELITE_TARGET_NUM,
            targetMonsterNum: settings.targetMonsterNum ?? 2000,
            priorityTags: settings.priorityTags ?? '',
            excludeTags: settings.excludeTags ?? '蕈兽，传奇，狭窄地形'
        });

        /* -------- 2. 关键词黑名单检查 -------- */
        const checkForbidden = (cfgStr) => {
            FORBIDDEN_ROUTE_KEYWORDS.forEach(word => {
                if (cfgStr.includes(word)) {
                    log.error(`路线选择与分组配置中包含关键词（${word}），强制终止！`);
                    throw new Error('禁止以汐酱或莫酱作为关键词');
                }
            });
        };

        /* -------- 3. 主逻辑 -------- */
        if (settings.groupIndex === '路径组一') {
            const cfg = buildCfgObj();
            const cfgStr = JSON.stringify(cfg, null, 2);
            checkForbidden(cfgStr);

            const filePath = `settings/${accountName}.json`;
            await writeTextChecked(filePath, cfgStr);
        } else if (settings.groupIndex) {
            let cfg;
            try {
                const raw = await file.readText(`settings/${accountName}.json`);
                cfg = JSON.parse(raw);
            } catch (e) {
                log.error(`配置文件 settings/${accountName}.json 不存在或格式错误，请先在"路径组一"运行一次！`);
                throw new Error('无可用的配置文件');
            }
            /* 把读到的字段同步回全局 settings */
            for (const key in cfg) {
                settings[key] = cfg[key];
            }
        } else {
            log.error(`你没打开过自定义配置，请阅读readme并按要求配置后再运行`);
            await sleep(10000);
            log.warn("超时未退出，尝试以默认配置运行,但仍建议阅读文档后再运行")
        }
    }
    //加载自定义配置
    pickup_Mode = settings.pickup_Mode || "模板匹配拾取，拾取狗粮和怪物材料";
    dumpers = settings.activeDumperMode
        ? settings.activeDumperMode.split('，').map(item => item.trim()).filter(Boolean).map(item => {
            const num = Number(item);
            return [1, 2, 3, 4].includes(num) ? { type: 'number', value: num }
                 : !isNaN(num)                 ? null
                 :                               { type: 'name', value: item };
        }).filter(Boolean)
        : [];

    findFInterval = Math.max(16, Math.min(200, parseNumericSetting(settings.findFInterval, 100)));
    checkDelay = Math.round(findFInterval / 2);
    rollingDelay = parseNumericSetting(settings.rollingDelay, 32);
    pickupDelay = parseNumericSetting(settings.pickupDelay, 100);
    timeMove = parseNumericSetting(settings.timeMove, 1000);
    timeMoveUp = Math.round(timeMove * 0.45);
    timeMoveDown = Math.round(timeMove * 0.55);
    settings.detectRevival = parseNonNegativeIntegerSetting(settings.detectRevival);
    settings.detectHealthBar = parseNonNegativeIntegerSetting(settings.detectHealthBar);

    priorityTags = (settings.priorityTags ?? '').split("，").map(tag => tag.trim()).filter(tag => tag.length > 0);
    excludeTags = (settings.excludeTags ?? '').split("，").map(tag => tag.trim()).filter(tag => tag.length > 0);
    if (!pickup_Mode.includes("模板匹配")) {
        excludeTags.push("沙暴");
        log.warn("拾取模式不是模板匹配，无法处理沙暴路线，自动排除所有沙暴路线");
    }

    efficiencyIndex = parseNumericSetting(settings.efficiencyIndex, 0.25);

    const targets = routeSelectionTargets(settings);
    targetEliteNum = targets.elite;
    targetMonsterNum = targets.monster;
    curiosityFactor = parseNumericSetting(settings.curiosityFactor, 0);
    ignoreRate = parseNumericSetting(settings.ignoreRate, -1);

    partyName = settings.partyName ?? "";
    validateTeamMembers = (settings.validateTeamMembers ?? '')
        .split('，')
        .map(name => name.trim())
        .filter(name => name.length > 0);
    groupSettings = Array.from({ length: 10 }, (_, i) =>
        settings[`tagsForGroup${i + 1}`] ?? ''
    );
    groupTags = groupSettings.map(str =>
        str.split('，').map(tag => tag.trim()).filter(Boolean)
    );
}

/* ========================= HTML 配置面板 ========================= */
const HTML_SHARED_ROUTE_FIELDS = [
    "tagsForGroup2", "tagsForGroup3", "tagsForGroup4", "tagsForGroup5", "tagsForGroup6",
    "tagsForGroup7", "tagsForGroup8", "tagsForGroup9", "tagsForGroup10", "targetEliteNum",
    "targetMonsterNum", "priorityTags", "excludeTags", "efficiencyIndex",
    "curiosityFactor", "ignoreRate"
];

function relativeFailureRoutePath(fullPath) {
    return String(fullPath).replace(/\\/g, "/").replace(/^pathing\//i, "");
}

function loadRouteFailures() {
    const raw = settings.routeFailureState;
    if (!raw) return;
    try {
        const entries = JSON.parse(raw);
        for (const entry of entries) {
            if (entry && typeof entry.path === "string" && Number.isSafeInteger(entry.count) && entry.count > 0) {
                routeFailures.set(entry.path.toLowerCase(), { path: entry.path, count: entry.count, blocked: entry.blocked === true });
            }
        }
    } catch (error) {
        log.warn(`读取自动路线黑名单失败：${error.message}`);
    }
}

function saveRouteFailures() {
    settings.routeFailureState = JSON.stringify([...routeFailures.values()]);
}

function recordRouteOutcome(fullPath, success) {
    const limit = parseNonNegativeIntegerSetting(settings.routeFailureLimit);
    if (!limit) return;
    const path = relativeFailureRoutePath(fullPath);
    const key = path.toLowerCase();
    const previous = routeFailures.get(key);
    if (previous?.blocked) return;
    if (success) {
        if (!routeFailures.delete(key)) return;
    } else {
        const count = (previous?.count || 0) + 1;
        const blocked = count >= limit;
        routeFailures.set(key, { path, count, blocked });
        if (blocked) log.warn(`路线 ${path} 连续失败 ${count} 次，已加入自动路线黑名单`);
    }
    saveRouteFailures();
}

// 面板只提交本次解除的路线，计数和名单始终由脚本维护。
function applyRouteFailureSettings(limit, removedPaths) {
    const removed = new Set(removedPaths.map(path => path.toLowerCase()));
    let changed = false;
    for (const [key, entry] of routeFailures) {
        if (entry.blocked ? removed.has(key) : limit === 0) {
            routeFailures.delete(key);
            changed = true;
        }
    }
    if (changed) saveRouteFailures();
    if (limit !== parseNonNegativeIntegerSetting(settings.routeFailureLimit)) settings.routeFailureLimit = limit;
}

function htmlConfigAccountError(rawAccount) {
    const value = String(rawAccount || "").trim();
    if (!value) return "账户名称不能为空";
    if (value === "." || value === ".." || /[\\/:*?"<>|\x00-\x1f]/.test(value) || /[. ]$/.test(value) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(value)) {
        return "账户名称不能包含路径符号、控制字符或 Windows 文件名保留名称";
    }
    return "";
}

function htmlStringList(value) {
    return String(value || "").split(/[，,;；\r\n]+/).map(item => item.trim()).filter(Boolean);
}

function htmlParseRouteDescription(description) {
    const result = { time: DEFAULT_ROUTE_TIME_SECONDS, monsterInfo: {} };
    const text = String(description || "");
    const timeMatch = text.match(/预计用时([\d.]+)秒/);
    if (timeMatch) result.time = Number(timeMatch[1]) || DEFAULT_ROUTE_TIME_SECONDS;
    const monsterMatch = text.match(/包含以下怪物：(.*?)。/);
    if (!monsterMatch) return result;
    monsterMatch[1].split("、").forEach(item => {
        const parts = item.split("只");
        if (parts.length < 2) return;
        const count = Math.ceil(Number(parts[0].trim()) || 0);
        const name = parts.slice(1).join("只").trim();
        if (name && count > 0) result.monsterInfo[name] = count;
    });
    return result;
}

function htmlApplyHistoryTime(route, record, routeConfig) {
    // 与 initializeCdTime/processPathings 保持一致：缺少记录时按 7 个 -1 初始化，
    // 文件中的记录在落盘时为倒序，读取后需要翻转回运行时顺序。
    const loaded = record && Array.isArray(record.records) ? record.records.slice().reverse() : [];
    const values = [...new Array(RUN_RECORD_LIMIT).fill(-1), ...loaded]
        .slice(-RUN_RECORD_LIMIT)
        .filter(value => Number(value) > 0)
        .map(Number);
    const pool = [];
    const curiosity = Math.max(0, Math.min(1, parseNumericSetting(routeConfig.curiosityFactor, 0)));
    for (let index = 0; index < RUN_RECORD_LIMIT; index++) pool.push(index < values.length ? values[index] : route.t * (1 - curiosity));
    const max = Math.max(...pool);
    const min = Math.min(...pool);
    const trimmed = pool.slice();
    const maxIndex = trimmed.indexOf(max);
    if (maxIndex >= 0) trimmed.splice(maxIndex, 1);
    const minIndex = trimmed.indexOf(min);
    if (minIndex >= 0) trimmed.splice(minIndex, 1);
    if (trimmed.length) route.t = trimmed.reduce((sum, value) => sum + value, 0) / trimmed.length;
}

// 预览和运行都按怪物图鉴中的可能掉落补充标签，沿用路线的统一去重逻辑。
function appendMonsterDropTags(tags, monster) {
    if (!Array.isArray(monster.item)) return;
    for (const item of monster.item) {
        if (typeof item === "string" && item.trim()) tags.push(item.trim());
    }
}

async function getHtmlRouteCache() {
    if (htmlRouteCachePromise) return htmlRouteCachePromise;
    htmlRouteCachePromise = (async () => {
        const monsterRaw = await file.readText("assets/monsterInfo.json");
        monsterInfoObject = JSON.parse(monsterRaw);
        const monsterMap = new Map(monsterInfoObject.map(item => [item.name, item]));
        const files = await readFolder("pathing", "json");
        const routes = [];
        for (const entry of files) {
            try {
                const json = JSON.parse(await file.readText(entry.fullPath));
                const info = json.info && typeof json.info === "object" ? json.info : {};
                const parsed = htmlParseRouteDescription(info.description);
                const tags = Array.isArray(info.tags) ? info.tags.slice() : [];
                let m = 0, e = 0, moraM = 0, moraE = 0;
                for (const [name, count] of Object.entries(parsed.monsterInfo)) {
                    const monster = monsterMap.get(name);
                    if (!monster) continue;
                    if (monster.type === "普通") {
                        m += count;
                        moraM += count * 40.5 * monster.moraRate;
                    } else if (monster.type === "精英") {
                        e += count;
                        moraE += count * 200 * monster.moraRate;
                    }
                    if (monster.moraRate > 1) {
                        tags.push("高收益");
                        if (monster.type === "精英") tags.push("精英高收益");
                    }
                    if (Array.isArray(monster.tags)) tags.push(...monster.tags);
                    appendMonsterDropTags(tags, monster);
                }
                routes.push({
                    fullPath: entry.fullPath,
                    fileName: entry.fileName,
                    relativePath: String(entry.fullPath).replace(/^pathing[\\/]/i, "").replace(/\\/g, "/"),
                    description: String(info.description || ""),
                    name: String(info.name || entry.fileName),
                    tags: [...new Set(tags)],
                    monsterInfo: parsed.monsterInfo,
                    t: parsed.time,
                    m, e, original_e: e, mora_m: moraM, mora_e: moraE,
                    map_name: info.map_name || "Teyvat",
                    map_match_method: info.map_match_method || "",
                    positionCount: Array.isArray(json.positions) ? json.positions.length : 0
                });
            } catch (error) {
                log.warn(`HTML 路线预览跳过无效路线 ${entry.fullPath}：${error.message}`);
            }
        }
        return routes;
    })().catch(error => {
        htmlRouteCachePromise = null;
        throw error;
    });
    return htmlRouteCachePromise;
}

// BGI 普通读取失败和空文件都返回空串。仅在回调明确报告文件或目录不存在时初始化。
async function readAccountArray(path) {
    let readError;
    const raw = await file.readText(path, error => { readError = error; });
    if (readError) {
        if (/^System\.IO\.(FileNotFoundException|DirectoryNotFoundException):/.test(readError)) return [];
        throw new Error(`无法读取 ${path}，请检查文件占用和访问权限`);
    }
    if (!raw || !raw.trim()) throw new Error(`${path} 为空`);
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        throw new Error(`${path} 不是有效的 JSON`);
    }
    if (!Array.isArray(data)) throw new Error(`${path} 的内容应为数组`);
    return data;
}

async function writeTextChecked(path, content) {
    if (!await file.writeText(path, content, false)) {
        throw new Error(`写入文件失败：${path}`);
    }
}

async function readRouteRecords(account) {
    const path = `records/${account}.json`;
    const records = await readAccountArray(path);
    if (records.some(r => !r || typeof r.fileName !== "string" || !r.fileName ||
        (r.records != null && (!Array.isArray(r.records) || !r.records.every(Number.isFinite))) ||
        (r.items != null && !Array.isArray(r.items)))) {
        throw new Error(`${path} 中的路线记录格式错误`);
    }
    return records;
}

// 同一账户的同一操作连续失败时只报告一次，成功后清除对应的错误。
function shouldLogFileError(operation, account, message) {
    const last = lastFileErrors[operation];
    if (last && last.account === account && last.message === message) return false;
    lastFileErrors[operation] = { account, message };
    return true;
}

async function readHtmlRouteRecords(account) {
    try {
        const records = await readRouteRecords(account);
        lastFileErrors.previewRecords = null;
        return records;
    } catch (error) {
        // 预览允许继续打开面板，写回前必须重新读取，避免用空预览覆盖原记录。
        if (shouldLogFileError("previewRecords", account, error.message)) {
            log.warn(`${error.message}，预览暂不显示历史`);
        }
        return [];
    }
}

function htmlRouteClone(route, record, routeConfig) {
    const clone = {
        ...route,
        tags: [...route.tags],
        monsterInfo: { ...route.monsterInfo },
        records: record && Array.isArray(record.records)
            ? [...new Array(RUN_RECORD_LIMIT).fill(-1), ...record.records.slice().reverse()].slice(-RUN_RECORD_LIMIT)
            : new Array(RUN_RECORD_LIMIT).fill(-1),
        items: record && Array.isArray(record.items) ? record.items : [],
        cdTime: record?.cdTime || ""
    };
    htmlApplyHistoryTime(clone, record, routeConfig);
    const ignoreRateValue = parseNumericSetting(routeConfig.ignoreRate, -1);
    if (ignoreRateValue >= 0 && clone.e > 0 && !["精英高收益", "高危", "传奇"].some(tag => clone.tags.includes(tag)) && clone.m / clone.e > ignoreRateValue) {
        clone.e = 0;
        clone.mora_e = 0;
    }
    // 原运行逻辑在 ignoreRate 处理后才追加路径组自定义标签，保持顺序一致。
    const text = `${clone.fullPath} ${clone.description}`;
    const configuredGroups = Array.from({ length: 9 }, (_, index) => htmlStringList(routeConfig[`tagsForGroup${index + 2}`]));
    configuredGroups.forEach(tags => tags.forEach(tag => { if (text.includes(tag)) clone.tags.push(tag); }));
    clone.tags = [...new Set(clone.tags)];
    const cd = record?.cdTime ? new Date(record.cdTime) : new Date(0);
    clone.cdTime = Number.isNaN(cd.getTime()) ? "" : cd.toISOString();
    return clone;
}

async function buildHtmlRoutePreview(payload) {
    const source = payload && payload.settings ? payload.settings : settings;
    const account = String(source.accountName || accountName || "默认账户").trim() || "默认账户";
    const records = await readHtmlRouteRecords(account);
    const recordMap = new Map(records.map(record => [String(record.fileName || ""), record]));
    const restoredPaths = new Set((payload?.removedRoutes || []).map(path => path.toLowerCase()));
    const routeConfig = source;
    const cached = await getHtmlRouteCache();
    const routes = cached.map(route => htmlRouteClone(route, recordMap.get(route.fileName), routeConfig));
    const currentMode = HTML_CONFIG_SELECTS.operationMode.includes(String(source.operationMode)) ? String(source.operationMode) : "运行锄地路线";
    if (currentMode === "启用仅指定怪物模式") {
        const targets = htmlStringList(source.targetMonsters);
        routes.forEach(route => {
            const key = route.relativePath.toLowerCase();
            const blocked = routeFailures.get(key)?.blocked && !restoredPaths.has(key);
            route.selected = !blocked && targets.some(target => `${route.fullPath} ${route.description}`.includes(target));
            route.group = route.selected ? 1 : 0;
        });
    } else {
        let priorities = htmlStringList(source.priorityTags);
        let excludes = htmlStringList(source.excludeTags);
        if (!String(source.pickup_Mode || "").includes("模板匹配")) excludes = [...new Set([...excludes, "沙暴"])];
        const oldSortMode = settings.sortMode;
        const oldPreviewMode = htmlPreviewMode;
        settings.sortMode = HTML_CONFIG_SELECTS.sortMode.includes(String(source.sortMode)) ? String(source.sortMode) : "高收益优先";
        htmlPreviewMode = true;
        try {
            await markPathings(routes, priorities, excludes, restoredPaths);
            const { elite, monster } = routeSelectionTargets(source);
            await findBestRouteGroups(routes, parseNumericSetting(source.efficiencyIndex, 0.25), elite, monster);
            await assignGroups(routes, Array.from({ length: 10 }, (_, index) => htmlStringList(source[`tagsForGroup${index + 1}`])));
        } finally {
            settings.sortMode = oldSortMode;
            htmlPreviewMode = oldPreviewMode;
        }
    }
    const groupSummary = [];
    for (let group = 1; group <= 10; group++) {
        const selected = routes.filter(route => route.selected && route.group === group);
        groupSummary.push({
            group,
            name: `路径组${["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"][group - 1]}`,
            configuredTags: group === 1 ? "" : String(source[`tagsForGroup${group}`] || ""),
            routeCount: selected.length,
            elites: selected.reduce((sum, route) => sum + (route.e || 0), 0),
            monsters: selected.reduce((sum, route) => sum + (route.m || 0), 0),
            estimatedTime: selected.reduce((sum, route) => sum + (route.t || 0), 0)
        });
    }
    const selectedRoutes = routes.filter(route => route.selected);
    const currentGroup = HTML_CONFIG_SELECTS.groupIndex.indexOf(String(source.groupIndex || "路径组一")) + 1 || 1;
    return {
        currentGroup,
        total: {
            routeCount: selectedRoutes.length,
            elites: selectedRoutes.reduce((sum, route) => sum + (route.e || 0), 0),
            monsters: selectedRoutes.reduce((sum, route) => sum + (route.m || 0), 0),
            estimatedTime: selectedRoutes.reduce((sum, route) => sum + (route.t || 0), 0)
        },
        groups: groupSummary,
        routes: routes.map(route => ({
            path: route.relativePath,
            fileName: route.fileName,
            name: route.name,
            tags: route.tags,
            description: route.description,
            e: route.e,
            m: route.m,
            t: route.t,
            selected: Boolean(route.selected),
            group: route.group || 0,
            cdTime: route.cdTime,
            records: Array.isArray(route.records) ? route.records.slice() : [],
            items: Array.isArray(route.items) ? route.items.slice() : [],
            available: !route.cdTime || Date.now() > new Date(route.cdTime).getTime()
        }))
    };
}

function htmlSettingSnapshot() {
    const result = {};
    [...HTML_RUNTIME_FIELDS, ...HTML_ROUTE_FIELDS].forEach(name => { result[name] = settings[name] ?? ""; });
    if (!HTML_CONFIG_SELECTS.htmlTheme.includes(result.htmlTheme)) result.htmlTheme = "浅蓝";
    result.routeFailureLimit = parseNonNegativeIntegerSetting(settings.routeFailureLimit);
    if (!result.operationMode || result.operationMode === "强制刷新所有运行记录") result.operationMode = "运行锄地路线";
    if (!result.openHtmlConfig && result.openHtmlConfig !== false) result.openHtmlConfig = true;
    return result;
}

async function collectHoeingHtmlInformation(account, preview) {
    const records = await readHtmlRouteRecords(account);
    let blacklistValues = [];
    try {
        const value = await readAccountArray(`blacklists/${account}.json`);
        blacklistValues = value.map(item => String(item)).filter(Boolean);
        lastFileErrors.previewBlacklist = null;
    } catch (error) {
        if (shouldLogFileError("previewBlacklist", account, error.message)) {
            log.warn(`${error.message}，预览暂不显示黑名单`);
        }
    }
    const currentNames = new Set((preview?.routes || []).map(route => route.fileName));
    const staleRecords = records.filter(record => !currentNames.has(String(record.fileName || ""))).length;
    const duplicateMap = new Map();
    (preview?.routes || []).forEach(route => duplicateMap.set(route.fileName, (duplicateMap.get(route.fileName) || 0) + 1));
    return {
        blacklist: blacklistValues,
        diagnostics: {
            account,
            routeFiles: preview?.routes?.length || 0,
            routeRecords: records.length,
            staleRecords,
            duplicateRouteNames: [...duplicateMap.values()].filter(count => count > 1).length,
            historyEntries: records.reduce((sum, record) => sum + (record.records || []).filter(v => Number.isFinite(v) && v > 0).length, 0),
            blacklistCount: blacklistValues.length
        }
    };
}

// 仅在面板初始化时从原始路线构建词库，避免把分组输入临时生成的标签当成候选。
function buildHtmlRouteKeywords(routes) {
    const builtInTags = ["水免", "次数盾", "高危", "传奇", "蕈兽", "小怪", "沙暴", "狭窄地形",
        "环境伤害", "高收益", "精英高收益", "水下"];
    const tags = new Set(builtInTags);
    const drops = new Set(), monsters = new Set(), folders = new Set(), files = new Set();
    const materials = new Set(monsterInfoObject.flatMap(m => Array.isArray(m.item) ? m.item : []));
    for (const route of routes) {
        for (const tag of route.tags) (materials.has(tag) ? drops : tags).add(tag);
        for (const name of Object.keys(route.monsterInfo)) monsters.add(name);
        const parts = route.relativePath.split("/");
        files.add(parts.pop().replace(/\.json$/i, ""));
        for (const part of parts) folders.add(part);
    }
    // 不推荐运行时会被关键词黑名单拦截的文件夹或其他词。
    const allowed = words => [...words].filter(value => typeof value === "string" && value.trim() &&
        !FORBIDDEN_ROUTE_KEYWORDS.some(word => value.includes(word)));
    return { builtInTags, tags: allowed(tags), drops: allowed(drops), monsters: allowed(monsters), folders: allowed(folders), files: allowed(files) };
}

async function collectHoeingHtmlModel() {
    const settingsSnapshot = htmlSettingSnapshot();
    const preview = await buildHtmlRoutePreview({ settings: settingsSnapshot });
    const information = await collectHoeingHtmlInformation(String(settingsSnapshot.accountName || "默认账户"), preview);
    return {
        settings: settingsSnapshot,
        blockedRoutes: [...routeFailures.values()].filter(entry => entry.blocked),
        routeFields: HTML_ROUTE_FIELDS,
        runtimeFields: HTML_RUNTIME_FIELDS,
        selects: HTML_CONFIG_SELECTS,
        keywords: buildHtmlRouteKeywords(await getHtmlRouteCache()),
        preview,
        information,
        startupDiagnostics: { hostModelReadyAt: Date.now() }
    };
}

function validateHoeingHtmlConfig(payload, model) {
    const data = payload && payload.settings ? payload.settings : {};
    const errors = [];
    const accountError = htmlConfigAccountError(data.accountName);
    if (accountError) errors.push(accountError);
    if (!HTML_CONFIG_SELECTS.operationMode.includes(String(data.operationMode || ""))) errors.push("执行模式无效");
    if (!HTML_CONFIG_SELECTS.groupIndex.includes(String(data.groupIndex || ""))) errors.push("路径组选择无效");
    if (!HTML_CONFIG_SELECTS.sortMode.includes(String(data.sortMode || ""))) errors.push("路线排序方式无效");
    if (!HTML_CONFIG_SELECTS.pickupMode.includes(String(data.pickup_Mode || ""))) errors.push("拾取模式无效");
    ["targetEliteNum", "targetMonsterNum", "efficiencyIndex", "curiosityFactor", "ignoreRate"].forEach(name => {
        if (data[name] !== "" && !Number.isFinite(Number(data[name]))) errors.push(`${name} 必须是数字`);
    });
    if (!/^\d+$/.test(String(data.routeFailureLimit)) || !Number.isSafeInteger(Number(data.routeFailureLimit))) errors.push("连续失败次数必须是非负整数");
    if (Number(data.curiosityFactor) < 0 || Number(data.curiosityFactor) > 1) errors.push("好奇系数必须在 0 到 1 之间");
    if (Number(data.efficiencyIndex) < 0) errors.push("效率权衡因数不能小于 0");
    if (String(data.pickup_Mode || "").includes("模板匹配") && (Number(data.findFInterval) < 16 || Number(data.findFInterval) > 200)) errors.push("识别间隔必须在 16 到 200 之间");
    if (String(data.operationMode) === "启用仅指定怪物模式" && !htmlStringList(data.targetMonsters).length) errors.push("仅指定怪物模式必须填写目标怪物");
    const original = model?.settings || {};
    if (String(data.groupIndex) !== "路径组一") {
        const changedRouteConfig = HTML_ROUTE_FIELDS.some(name => String(data[name] ?? "") !== String(original[name] ?? ""));
        if (changedRouteConfig) errors.push("当前不处于路径组一，路线选择配置无效；请切换到路径组一后再修改和保存");
    }
    return errors;
}

async function applyHoeingHtmlConfig(payload, model) {
    const data = payload.settings || {};
    const isGroupOne = String(data.groupIndex) === "路径组一";
    if (isGroupOne) {
        const account = String(data.accountName || "默认账户").trim();
        const shared = {};
        HTML_SHARED_ROUTE_FIELDS.forEach(name => { shared[name] = data[name] ?? ""; });
        await writeTextChecked(`settings/${account}.json`, JSON.stringify(shared, null, 2));
        HTML_SHARED_ROUTE_FIELDS.forEach(name => { settings[name] = shared[name]; });
        settings.accountName = account;
    }
    HTML_RUNTIME_FIELDS.forEach(name => {
        if (name === "openHtmlConfig") return;
        if (name === "htmlTheme" && !HTML_CONFIG_SELECTS.htmlTheme.includes(data[name])) return;
        if (Object.prototype.hasOwnProperty.call(data, name)) settings[name] = data[name];
    });
    settings.operationMode = data.operationMode === "强制刷新所有运行记录" ? "运行锄地路线" : String(data.operationMode || "运行锄地路线");
    applyRouteFailureSettings(parseNonNegativeIntegerSetting(data.routeFailureLimit), payload.removedRoutes || []);
    return { groupIndex: String(data.groupIndex), routeConfigSaved: isGroupOne };
}

function defaultHoeingCdTime() {
    const date = new Date(0);
    return localeTimeSupported === false ? date.toISOString() : date.toLocaleString();
}

async function refreshHoeingRecords(account, mode) {
    const cached = await getHtmlRouteCache();
    if (!cached.length) throw new Error("未读取到有效路线，已取消记录操作");
    const existing = mode === "clearHistory" ? [] : await readRouteRecords(account);
    const recordMap = new Map(existing.map(record => [record.fileName, record]));
    const cd = defaultHoeingCdTime();
    const result = cached.map(route => {
        const old = recordMap.get(route.fileName) || {};
        recordMap.delete(route.fileName);
        if (mode === "clearHistory") {
            return { fileName: route.fileName, 标签: route.tags, 预计用时: Number(route.t).toFixed(2), cdTime: cd, records: new Array(RUN_RECORD_LIMIT).fill(-1), items: [] };
        }
        return { fileName: route.fileName, 标签: old.标签 || route.tags, 预计用时: old.预计用时 || Number(route.t).toFixed(2), cdTime: cd, records: Array.isArray(old.records) ? old.records : [], items: Array.isArray(old.items) ? old.items : [] };
    });
    // 仅刷新 CD 时，未加载的路线也要保留历史。
    for (const record of recordMap.values()) result.push({ ...record, cdTime: cd });
    await writeTextChecked(`records/${account}.json`, JSON.stringify(result, null, 2));
    return result.length;
}

async function openHoeingHtmlConfigPanel() {
    if (settings.openHtmlConfig === false || String(settings.openHtmlConfig).toLowerCase() === "false") return true;
    if (typeof htmlMask === "undefined") {
        log.error("当前 BetterGI 未提供 HTML 配置面板能力，请升级到 0.62.0 或更高版本");
        return false;
    }
    let model = null;
    try {
        model = await collectHoeingHtmlModel();
        await genshin.returnMainUi();
        htmlPanelWindowId = htmlMask.show(HTML_CONFIG_PATH, HTML_CONFIG_ID);
        htmlMask.setClickThrough(htmlPanelWindowId, false);
        htmlMask.send(htmlPanelWindowId, "/init", JSON.stringify(model));
        while (htmlMask.exists(htmlPanelWindowId)) {
            await sleep(1);
            const raw = await htmlMask.receive(htmlPanelWindowId, 500);
            if (!raw) continue;
            let message;
            try { message = JSON.parse(raw); } catch { continue; }
            if (message.url === "/cancel") {
                htmlMask.close(htmlPanelWindowId);
                return false;
            }
            if (message.url === "/diagnostic") {
                htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: true }));
                continue;
            }
            if (message.url === "/preview") {
                try {
                    const payload = message.data || {};
                    const preview = await buildHtmlRoutePreview(payload);
                    const previewSettings = payload.settings || {};
                    const previewAccount = String(previewSettings.accountName || accountName || "默认账户").trim() || "默认账户";
                    const information = await collectHoeingHtmlInformation(previewAccount, preview);
                    htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: true, preview, information }));
                } catch (error) {
                    htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: false, errors: [error.message] }));
                }
                continue;
            }
            if (message.url === "/refresh-records") {
                const account = String(message.data?.account || model.settings.accountName || "").trim();
                const accountError = htmlConfigAccountError(account);
                if (accountError) {
                    htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: false, errors: [accountError] }));
                    continue;
                }
                try {
                    const count = await refreshHoeingRecords(account, String(message.data?.mode || "resetCd"));
                    const preview = await buildHtmlRoutePreview(message.data);
                    const information = await collectHoeingHtmlInformation(account, preview);
                    htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: true, count, preview, information }));
                } catch (error) {
                    htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: false, errors: [error.message] }));
                }
                continue;
            }
            if (message.url !== "/save") continue;
            const errors = validateHoeingHtmlConfig(message.data, model);
            if (errors.length) {
                htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: false, errors }));
                continue;
            }
            try {
                const result = await applyHoeingHtmlConfig(message.data, model);
                htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: true, result }));
                await sleep(80);
                htmlMask.close(htmlPanelWindowId);
                return true;
            } catch (error) {
                htmlMask.respond(htmlPanelWindowId, message.requestId, JSON.stringify({ ok: false, errors: [`保存配置失败：${error.message}`] }));
            }
        }
        return false;
    } catch (error) {
        if (htmlPanelWindowId) {
            try { htmlMask.close(htmlPanelWindowId); } catch { /* 窗口可能已关闭 */ }
        }
        log.error(`打开 HTML 配置面板失败：${error.message}`);
        return false;
    } finally {
        htmlPanelWindowId = null;
    }
}

/**
 * 检测本机 toLocaleString() 是否能被 Date.parse 正确解析。
 * 若解析失败，会连续输出 3 条警告并阻塞 5 秒，最后返回 false。
 * @returns {boolean}  true  -> 本地时间可用
 *                     false -> 只能退而用 UTC 时间
 */
async function checkLocaleTimeSupport() {
    const localStr = new Date().toLocaleString();
    const ok = !isNaN(Date.parse(localStr));
    if (!ok) {
        ['当前设备本地时间格式无法解析',
            '建议不要使用12小时时间制',
            '已将记录改为使用 utc 时间'].forEach(t => log.warn(`${t}`));
        await sleep(WARNING_DISPLAY_DELAY_MS);
    }
    return ok;
}

/**
 * 自定义配置未启用警告
 * 若 settings.accountName 为空，则在控制台滚动输出 5 次提示，
 * 提醒用户先阅读 README 后再使用，防止因未配置导致后续逻辑异常。
 * 依赖全局：settings、log、sleep
 */
async function rotateWarnIfAccountEmpty() {
    if (!settings.accountName) {
        for (let i = 0; i < 5; i++) {
            let originalMessage = "   请先阅读js文件夹中的【README.md】后使用";
            let offset = i % originalMessage.length;
            let message = originalMessage.slice(-offset) + originalMessage.slice(0, -offset);
            log.error(message);
            await sleep(ACCOUNT_WARNING_INTERVAL_MS);
        }
    }
}

/* ========================= ② 路线预处理与策略计算 =========================
 * 负责：解析路线 JSON → 计算怪物数量/收益/时间 → 按用户标签、优先级、排除词过滤
 * 最终产出：已标记 selected + group 的最优路线集合
 * ====================================================================== */

/**
 * 路线预处理核心函数
 * 1. 读取 assets/monsterInfo.json 建立怪物-收益映射表
 * 2. 扫描 pathing/ 目录下所有 *.json 路线文件，反序列化 info.description
 *    提取「预计用时」与「怪物清单」并计算普通/精英怪数量及对应摩拉收益
 * 3. 根据 settings.ignoreRate 过滤高小怪占比路线
 * 4. 若开启自我优化且存在历史运行时长，则对「预计用时」做削峰填谷取均值
 * 返回已附加 {t, m, e, mora_m, mora_e, tags, map_name, ...} 的完整路径对象数组
 * 依赖全局：settings、accountName、file、initializeCdTime、readFolder
 */
async function processPathings() {
    // 读取怪物信息
    const monsterInfoContent = await file.readText("assets/monsterInfo.json");
    monsterInfoObject = JSON.parse(monsterInfoContent);

    // 读取路径文件夹中的所有文件
    log.info("开始读取路径文件");
    let pathings = await readFolder("pathing", "json");

    //加载路线cd信息
    log.info("路径文件读取完成，开始加载cd信息");
    const previousRecords = await initializeCdTime(pathings, accountName);

    // 定义解析 description 的函数
    function parseDescription(desc) {
        const routeInfo = {
            time: DEFAULT_ROUTE_TIME_SECONDS,
            monsterInfo: {}
        };

        // 正则表达式匹配预计用时
        const timeMatch = desc.match(/预计用时([\d\.]+)秒/);
        if (timeMatch) {
            routeInfo.time = parseFloat(timeMatch[1]);
        }

        // 正则表达式匹配怪物信息
        const monsterMatch = desc.match(/包含以下怪物：(.*?)。/);
        if (monsterMatch) {
            const monsterList = monsterMatch[1].split('、');
            monsterList.forEach(monsterStr => {
                if (!monsterStr) return; // 跳过空字符串（如末尾多余的顿号）
                const parts = monsterStr.split('只');
                if (parts.length < 2) return; // 缺少"只"，格式不合法，跳过
                const count = Math.ceil(parseFloat(parts[0].trim()) || 0);
                const name = parts[1].trim();
                if (name) routeInfo.monsterInfo[name] = count;
            });
        }

        return routeInfo;
    }
    let index = 0;
    const validPathings = [];
    log.info("cd信息加载完成，开始处理路线详细信息");
    // 遍历每个路径文件并处理
    for (const pathing of pathings) {
        index++;
        pathing.index = index;
        let parsedContent;
        try {
            const pathingContent = await file.readText(pathing.fullPath);
            parsedContent = JSON.parse(pathingContent);
        } catch (error) {
            log.error(`读取或解析路线文件失败，跳过 ${pathing.fullPath}：${error.message}`);
            continue;
        }

        if (!parsedContent.info || typeof parsedContent.info !== "object" ||
            !Array.isArray(parsedContent.positions)) {
            log.error(`路线文件结构无效，跳过 ${pathing.fullPath}：缺少 info 或 positions`);
            continue;
        }

        const description = typeof parsedContent.info.description === "string"
            ? parsedContent.info.description
            : "";
        if (parsedContent.info.tags !== undefined && !Array.isArray(parsedContent.info.tags)) {
            log.error(`路线文件标签格式无效，跳过 ${pathing.fullPath}：info.tags 必须为数组`);
            continue;
        }
        pathing.tags = parsedContent.info.tags || [];

        // 解析 description 获取预计用时和怪物信息
        const routeInfo = parseDescription(description);

        //pathing 对象的属性
        pathing.t = routeInfo.time; // description 中有值则覆盖
        pathing.monsterInfo = routeInfo.monsterInfo;

        pathing.m = 0; // 普通怪物数量
        pathing.e = 0; // 精英怪物数量
        pathing.original_e = 0; // 原始精英数量（用于统计被忽略的）
        pathing.mora_m = 0; // 普通怪物摩拉值
        pathing.mora_e = 0; // 精英怪物摩拉值

        // 处理怪物信息
        for (const [monsterName, count] of Object.entries(routeInfo.monsterInfo)) {
            const monster = monsterInfoObject.find(m => m.name === monsterName);

            if (monster) {
                if (monster.type === "普通") {
                    pathing.m += count; // 增加普通怪物数量
                    pathing.mora_m += count * 40.5 * monster.moraRate; // 增加普通怪物摩拉值
                } else if (monster.type === "精英") {
                    pathing.e += count; // 增加精英怪物数量
                    pathing.mora_e += count * 200 * monster.moraRate; // 增加精英怪物摩拉值
                    pathing.original_e += count; // 记录原始精英数量
                }

                if (monster.moraRate > 1) {
                    pathing.tags.push('高收益');
                    if (monster.type === "精英") {
                        pathing.tags.push('精英高收益');
                    }
                }

                // 添加标签
                if (monster.tags && monster.tags.length > 0) {
                    pathing.tags.push(...monster.tags);
                }
                appendMonsterDropTags(pathing.tags, monster);
            }
        }

        // ===== 根据 ignoreRate 过滤 =====
        if (ignoreRate >= 0) {
            const protectTags = ['精英高收益', '高危', '传奇'];
            const hasProtectTag = protectTags.some(tag => pathing.tags.includes(tag));

            if (!hasProtectTag && pathing.e > 0) {          // ① 先保证有精英
                const ratio = pathing.m / pathing.e;        // ② 再计算比例（e 已 > 0）
                if (ratio > ignoreRate) {                  // ③ 比例达标才清零
                    pathing.e = 0;
                    pathing.mora_e = 0;
                }
            }
        }

        const allTags = [...new Set(groupTags.slice(1).flat())];
        const textToMatch = (pathing.fullPath + " " + (description || ""));
        allTags.forEach(tag => {
            if (textToMatch.includes(tag)) {
                pathing.tags.push(tag);
            }
        });

        // 去除重复标签
        pathing.tags = [...new Set(pathing.tags)];
        // 处理 map_name 属性
        pathing.map_name = parsedContent.info?.map_name || "Teyvat"; // 如果有 map_name，则使用其值，否则默认为 "Teyvat"
        // 处理 map_match_method 属性
        pathing.map_match_method = parsedContent.info?.map_match_method || ""; // 如果有 map_match_method，则使用其值，否则默认为空字符串
        validPathings.push(pathing);
    }
    pathings = validPathings;
    // 目录枚举或个别路线解析失败时，后续写回仍保留这些路线的历史。
    const loadedNames = new Set(pathings.map(p => p.fileName));
    unloadedRouteRecords = previousRecords.filter(record => !loadedNames.has(record.fileName));

    for (const pathing of pathings) {
        if (pathing.records) {
            // 好奇系数：全局已解析，此处仅做 0-1 边界限制
            let cf = curiosityFactor;
            if (cf < 0) cf = 0;
            if (cf > 1) cf = 1;

            // 2. 构造 7 条内部样本
            const raw = Array.isArray(pathing.records) ? pathing.records.filter(v => v > 0) : [];
            const pool = [];
    for (let i = 0; i < RUN_RECORD_LIMIT; i++) {
                pool.push(i < raw.length ? raw[i] : pathing.t * (1 - cf)); // 补齐时带好奇系数
            }

            // 3. 削峰填谷 → 均值
            const copy = [...pool];
            const max = Math.max(...copy);
            const min = Math.min(...copy);
            const maxIdx = copy.indexOf(max);
            const minIdx = copy.indexOf(min);
            if (maxIdx > -1) copy.splice(maxIdx, 1);
            if (minIdx > -1 && copy.length) copy.splice(copy.indexOf(min), 1);

            const avg = copy.reduce((a, b) => a + b, 0) / copy.length;
            pathing.t = avg;
        }
    }
    log.info("预处理阶段完成");
    return pathings; // 返回处理后的 pathings 数组
}

/**
 * 路线打标与过滤
 * 1. 若路线文件名、已有标签或所含怪物名命中 excludeTags，置 unavailable
 * 2. 命中 priorityTags 的路线打上 prioritized 标记，后续选路时会被优先保留
 * 3. 最终给每条路线新增：
 *    available（bool）- 是否可参与后续选路
 *    prioritized（bool）- 是否优先保留
 * 依赖：pathings、priorityTags、excludeTags
 */
async function markPathings(pathings, priorityTags, excludeTags, restoredPaths = new Set()) {
    pathings.forEach(pathing => {
        pathing.tags = pathing.tags || [];
        pathing.monsterInfo = pathing.monsterInfo || {};
        pathing.prioritized = false;

        const key = relativeFailureRoutePath(pathing.fullPath).toLowerCase();
        const blocked = routeFailures.get(key)?.blocked && !restoredPaths.has(key);
        pathing.available = !blocked && !excludeTags.some(excludeTag => {
            const fullPathContainsExcludeTag = pathing.fullPath && pathing.fullPath.includes(excludeTag);
            const tagsContainExcludeTag = pathing.tags.some(tag => tag.includes(excludeTag));
            const monsterInfoContainsExcludeTag = Object.keys(pathing.monsterInfo).some(monsterName => monsterName.includes(excludeTag));
            return fullPathContainsExcludeTag || tagsContainExcludeTag || monsterInfoContainsExcludeTag;
        });

        pathing.prioritized = priorityTags.some(priorityTag => {
            const fullPathContainsPriorityTag = pathing.fullPath && pathing.fullPath.includes(priorityTag);
            const tagsContainPriorityTag = pathing.tags.some(tag => tag.includes(priorityTag));
            const monsterInfoContainsPriorityTag = Object.keys(pathing.monsterInfo).some(monsterName => monsterName.includes(priorityTag));
            return fullPathContainsPriorityTag || tagsContainPriorityTag || monsterInfoContainsPriorityTag;
        });
    });
}

// 运行和预览共用配置目标。精英填 0 恢复默认值，小怪填 0 则不设数量下限。
function routeSelectionTargets(source) {
    const elite = parseNumericSetting(source.targetEliteNum, DEFAULT_ELITE_TARGET_NUM);
    const monster = parseNumericSetting(source.targetMonsterNum, DEFAULT_MONSTER_TARGET_NUM);
    return {
        elite: Math.max(0, elite === 0 ? DEFAULT_ELITE_TARGET_NUM : elite),
        monster: Math.max(0, monster)
    };
}

// 精英和小怪分别封顶。选线不依赖分组或执行顺序，按同类怪物中倍率较高的部分估算。
// 例如 3 倍怪先算 1 倍基础收益，再在 2 倍、3 倍这两档各计一次差额。
function selectRoutePlan(pathings, k, eliteTarget, monsterTarget) {
    const options = pathings.filter(p => p.available && (p.e > 0 || p.m > 0) &&
        Number.isSafeInteger(p.e) && p.e >= 0 && Number.isSafeInteger(p.m) && p.m >= 0 &&
        Number.isFinite(p.t) && p.t >= 0)
        .map(p => ({ route: p, cost: p.t, counts: [] }));
    const goals = [], rewards = [];
    const monsters = new Map(monsterInfoObject.map(m => [m.name, m]));

    function addGoal(counts, limit, penalty) {
        let available = 0, fixed = 0;
        options.forEach((item, i) => {
            available += counts[i];
            if (item.route.prioritized) fixed += counts[i];
        });
        const need = Math.min(limit, available) - fixed;
        if (need <= 0 || penalty === 0) return;
        if (penalty !== Infinity && available <= limit) {
            // 这一档即使全选也不会封顶，直接从用时中扣掉等价收益。
            options.forEach((item, i) => { item.cost -= penalty * counts[i]; });
            return;
        }
        goals.push({ need, penalty, price: 0 });
        options.forEach((item, i) => item.counts.push(Math.min(counts[i], need)));
    }

    function addType(field, type, unit, target) {
        const cap = Math.max(0, Math.floor(target));
        const counts = options.map(item => item.route[field]);
        // 按配置目标选取整条路线。可用数量不足时，尽量满足该类目标。
        addGoal(counts, Math.ceil(target), Infinity);
        rewards.push({ counts, cap, unit });
        if (!cap) return;
        const rates = new Set();
        const premiums = options.map(({ route }) => {
            const list = [];
            if (route[field] && route["mora_" + field] > unit * route[field]) {
                for (const [name, count] of Object.entries(route.monsterInfo)) {
                    const m = monsters.get(name);
                    if (m?.type === type && m.moraRate > 1 && count > 0) {
                        list.push({ rate: m.moraRate, count });
                        rates.add(m.moraRate);
                    }
                }
            }
            return list;
        });
        let previous = 1;
        for (const rate of [...rates].sort((a, b) => a - b)) {
            const amounts = premiums.map(list => list.reduce((n, m) => n + (m.rate >= rate ? m.count : 0), 0));
            const extra = (rate - previous) * unit;
            rewards.push({ counts: amounts, cap, unit: extra });
            addGoal(amounts, cap, k * extra);
            previous = rate;
        }
    }

    addType("e", "精英", 200, eliteTarget);
    addType("m", "普通", 40.5, monsterTarget);
    const picked = solveRouteCover(options.filter(item => !item.route.prioritized), goals);
    options.forEach(item => { item.route.selected = item.route.prioritized || picked.has(item); });

    let gain = 0;
    for (const { counts, cap, unit } of rewards) {
        const total = counts.reduce((sum, n, i) => sum + (options[i].route.selected ? n : 0), 0);
        gain += unit * Math.min(total, cap);
    }
    return gain;
}

// 最小化「用时 + 未拿到的倍率奖励折算的秒数」。数量下限不能放弃，故缺额代价为 Infinity。
// 给目标估算单位时间后：路线剩余代价 = 路线成本 - 各项数量 × 单价之和。
// 每项单价限制在 [0, 缺额代价] 内，估价的精度只影响搜索规模。
function priceRouteGoals(items, goals) {
    for (const item of items) item.reduced = item.cost;
    for (let pass = 0; pass < 12; pass++) {
        let changed = false;
        // 先估高倍率档，再估包含它的低倍率档。
        for (let j = goals.length - 1; j >= 0; j--) {
            const goal = goals[j];
            const sorted = items.filter(item => item.counts[j]);
            for (const item of sorted) item.ratio = item.reduced / item.counts[j] + goal.price;
            sorted.sort((a, b) => a.ratio - b.ratio);
            let need = goal.need;
            for (const item of sorted) {
                need -= item.counts[j];
                if (need > 0) continue;
                const price = Math.max(0, Math.min(goal.penalty, item.ratio));
                const delta = price - goal.price;
                if (Math.abs(delta) > 1e-8) {
                    for (const other of sorted) other.reduced -= other.counts[j] * delta;
                    goal.price = price;
                    changed = true;
                }
                break;
            }
        }
        if (!changed) break;
    }
}

// 从全选开始，先移除能够省时且不降低目标值的路线，得到满足数量要求的可行解。
function initialRouteCover(items, goals) {
    items.sort((a, b) => b.reduced - a.reduced);
    const picked = new Set(items);
    const surplus = goals.map((goal, j) => items.reduce((sum, item) => sum + item.counts[j], 0) - goal.need);
    let gap = 0;
    for (const item of items) {
        let saving = item.cost;
        for (let j = 0; j < goals.length; j++) {
            const missing = item.counts[j] - Math.max(0, surplus[j]);
            if (missing > 0) saving -= goals[j].penalty * missing;
        }
        if (saving >= 0) {
            picked.delete(item);
            for (let j = 0; j < goals.length; j++) surplus[j] -= item.counts[j];
            gap += Math.max(0, -item.reduced);
        } else {
            gap += Math.max(0, item.reduced);
        }
    }
    // 与理论下界的差距由选线损失和数量偏差组成，两者都非负。
    goals.forEach((goal, j) => {
        gap += surplus[j] >= 0 ? surplus[j] * goal.price : -surplus[j] * (goal.penalty - goal.price);
    });
    return { picked, gap };
}

function solveRouteCover(items, goals) {
    priceRouteGoals(items, goals);
    const initial = initialRouteCover(items, goals);
    if (!Number.isFinite(initial.gap)) {
        log.warn("路线权衡计算超出数值范围，保留满足可用数量下限的初始组合");
        return initial.picked;
    }
    if (initial.gap <= 1e-8) return initial.picked;

    // 选入正代价路线、放弃负代价路线，损失至少为剩余代价的绝对值。
    // 从小到大扩展允许的损失。只要找到预算内的最优组合，预算外就不可能有更好的解。
    let work = 0;
    for (let budget = 1; ; budget *= 2) {
        const limit = Math.min(budget, initial.gap);
        const picked = new Set(), free = [];
        const need = goals.map(g => g.need);
        for (const item of items) {
            if (Math.abs(item.reduced) <= limit) {
                free.push(item);
            } else if (item.reduced < 0) {
                picked.add(item);
                for (let j = 0; j < goals.length; j++) need[j] -= item.counts[j];
            }
        }
        free.sort((a, b) => Math.abs(b.reduced) - Math.abs(a.reduced));
        const left = goals.map((_, j) => free.reduce((n, item) => n + item.counts[j], 0));

        // 已超额和剩余路线无法填补的部分都已确定，结算后将需求压缩到 [0, left]。
        function settle(remaining, loss) {
            for (let j = 0; j < goals.length; j++) {
                const goal = goals[j];
                if (remaining[j] < 0) {
                    loss -= goal.price * remaining[j];
                    remaining[j] = 0;
                } else if (remaining[j] > left[j]) {
                    loss += (remaining[j] - left[j]) * (goal.penalty - goal.price);
                    remaining[j] = left[j];
                }
            }
            return loss;
        }

        // 逐条做 0/1 背包，需求相同的组合只留损失最小的一个。
        const loss = settle(need, 0);
        let states = new Map();
        if (loss <= limit) states.set(need.join(), { need, loss });
        for (const item of free) {
            if (!states.size) break;
            for (let j = 0; j < goals.length; j++) left[j] -= item.counts[j];
            const next = new Map();
            for (const state of states.values()) {
                for (const take of [false, true]) {
                    const cost = state.loss + Math.max(0, take ? item.reduced : -item.reduced);
                    if (cost > limit) continue;
                    const remaining = state.need.slice();
                    if (take) {
                        for (let j = 0; j < goals.length; j++) remaining[j] -= item.counts[j];
                    }
                    const loss = settle(remaining, cost);
                    if (loss > limit) continue;
                    const key = remaining.join();
                    if (next.has(key) && next.get(key).loss <= loss) continue;
                    const path = take ? { item, prev: state.path } : state.path;
                    next.set(key, { need: remaining, loss, path });
                }
            }
            work += next.size;
            if (next.size > ROUTE_PLAN_STATE_LIMIT || work > ROUTE_PLAN_WORK_LIMIT) {
                log.warn("路线组合过多，使用已满足可用数量下限的初始组合，未保证最优");
                return initial.picked;
            }
            states = next;
        }
        // 路线耗尽后 left 全为 0，所有可行解已合并到同一状态。
        if (states.size) {
            for (let node = states.values().next().value.path; node; node = node.prev) picked.add(node.item);
            return picked;
        }
        if (limit >= initial.gap) return initial.picked;
    }
}

/**
 * 在满足数量目标和可用优先路线的前提下，最大化「有效摩拉 × 权衡因数 - 预计秒数」。
 * E1、E2 仅用于组内效率排序，不参与组合选择。返回整轮封顶后的预计收益。
 */
async function findBestRouteGroups(pathings, efficiencyIndex, targetEliteNum, targetMonsterNum) {
    log.info("开始根据配置寻找路线组合");
    if (!Number.isFinite(efficiencyIndex) || efficiencyIndex < 0) efficiencyIndex = 0.25;

    let maxE1 = -Infinity, maxE2 = -Infinity;
    let minE1 = Infinity, minE2 = Infinity;

    pathings.forEach(p => {
        p.selected = false;

        if (p.e !== 0) {
            p.E1 = (efficiencyIndex * p.mora_e - p.t) / p.e;
        } else {
            p.E1 = null;
        }

        if (p.m !== 0) {
            p.E2 = (efficiencyIndex * p.mora_m - p.t) / p.m;
        } else {
            p.E2 = null;
        }

        if (p.e !== 0) maxE1 = Math.max(maxE1, p.E1);
        if (p.m !== 0) maxE2 = Math.max(maxE2, p.E2);
        if (p.e !== 0) minE1 = Math.min(minE1, p.E1 ?? Infinity);
        if (p.m !== 0) minE2 = Math.min(minE2, p.E2 ?? Infinity);
    });

    pathings.forEach(p => {
        if (p.e === 0) {
            p.E1 = minE1 - 1;
        }
        if (p.m === 0) {
            p.E2 = minE2 - 1;
        }
        if (p.prioritized) {
            p.E1 += (maxE1 - minE1 + 2);
            p.E2 += (maxE2 - minE2 + 2);
        }
    });

    const totalGainCombined = selectRoutePlan(pathings, efficiencyIndex, targetEliteNum, targetMonsterNum);
    let totalSelectedElites = 0, totalSelectedMonsters = 0, totalTimeCombined = 0;
    for (const p of pathings) {
        if (!p.selected) continue;
        totalSelectedElites += p.e;
        totalSelectedMonsters += p.m;
        totalTimeCombined += p.t;
    }

    // 按原规则更新小怪标签并排序。
    pathings.forEach(p => {
        // 1. 统一先删掉旧的小怪标签（不管之前有没有）
        p.tags = p.tags.filter(t => t !== '小怪');

        // 2. 按最新条件重新判断
        if (p.selected && p.e === 0 &&
            !p.tags.includes('传奇') && !p.tags.includes('高危')) {
            p.tags.push('小怪');
        }
    });

    switch (settings.sortMode) {
        case "效率降序":
            log.info("使用效率降序运行");
            pathings.sort((a, b) => b.E1 - a.E1 || b.E2 - a.E2);
            break;

        case "高收益优先":
            log.info("使用高收益优先运行");
            pathings.sort((a, b) => {
                const aHigh = a.tags.includes("高收益") ? 1 : 0;
                const bHigh = b.tags.includes("高收益") ? 1 : 0;
                return bHigh - aHigh || a.fileName.localeCompare(b.fileName); // 有标签的在前，同标签按文件名排序
            });
            break;

        default:
            log.info("使用原文件顺序运行");
            pathings.sort((a, b) => a.fileName.localeCompare(b.fileName)); // 按文件名排序
    }
    log.info("路线组合结果如下：");
    log.info(`总精英怪数量: ${totalSelectedElites.toFixed(0)}`);
    log.info(`总普通怪数量: ${totalSelectedMonsters.toFixed(0)}`);
    log.info(`总收益: ${totalGainCombined.toFixed(0)} 摩拉`);
    const h = Math.floor(totalTimeCombined / 3600);
    const m = Math.floor((totalTimeCombined % 3600) / 60);
    const s = totalTimeCombined % 60;
    log.info(`预计总用时: ${h} 时 ${m} 分 ${s.toFixed(0)} 秒`);
    if (totalSelectedElites < targetEliteNum || totalSelectedMonsters < targetMonsterNum || totalSelectedElites > targetEliteNum * 1.1) {
        log.warn("警告，可能条件填写不合理，分配结果与目标存在较大差异");
        if (!htmlPreviewMode) await sleep(WARNING_DISPLAY_DELAY_MS);
    }
    return totalGainCombined;
}

/**
 * 把已选路线分配到 10 个用户分组
 * 规则：
 * 1. 只处理 selected 的路线
 * 2. 按 groupTags[1]~groupTags[9] 顺序匹配，命中即分到对应组（2-10）
 * 3. 若均不匹配则默认分到组 1（groupTags[0] 作为兜底）
 * 结果：pathing.group = 1..10，后续按组批量执行
 * 依赖：pathings（已有 selected & tags）、groupTags
 */
async function assignGroups(pathings, groupTags) {
    pathings.forEach(pathing => {
        if (pathing.selected) {
            pathing.group = 1;
            for (let i = 1; i <= 9; i++) {
                if (groupTags[i].some(tag => pathing.tags.includes(tag))) {
                    pathing.group = i + 1;
                    break;
                }
            }
        }
    });
}

/**
 * 仅指定怪物模式入口
 * 1. 解析用户填写的目标怪物字符串（中文逗号分隔）
 * 2. 强制使用“路径组一”并构造空分组，避免后续数组越界
 * 3. 调用 processPathings 取得全部路线对象
 * 4. 逐路线在「文件名 + 描述」中全文匹配任一目标怪物关键字
 * 结果：pathings[].selected = 是否命中；pathings[].group = 1 或 0
 * 依赖：settings、file、processPathings、pathings（全局）
 */
async function filterPathingsByTargetMonsters() {
    // 1. 日志 & 检查空值
    if (settings.targetMonsters) {
        log.info(`当前目标怪物信息：${settings.targetMonsters}`);
    } else {
        log.error(`当前目标怪物为空，请阅读readme后重新检查自定义配置`);
    }

    // 2. 拆分成数组
    const targetMonsters = (settings.targetMonsters ?? "")
        .split("，")        // 中文逗号
        .map(s => s.trim())
        .filter(Boolean);

    // 3. 固定用路径组一
    settings.groupIndex = "路径组一";

    // 4. 构造空分组，避免后续越界

    // 5. 预处理拿到完整路线
    pathings = await processPathings();

    // 6. 逐路线匹配 description 与文件名
    for (const p of pathings) {
        let desc = '';
        try {
            const raw = await file.readText(p.fullPath);
            desc = (JSON.parse(raw).info?.description || '');
        } catch { /* 忽略读失败 */ }

        const textToSearch = (p.fullPath || '') + ' ' + desc;
        p.selected = !routeFailures.get(relativeFailureRoutePath(p.fullPath).toLowerCase())?.blocked && targetMonsters.some(m => textToSearch.includes(m));
        p.group = p.selected ? 1 : 0;   // 选中→组1，否则组0
    }
    const selectedCount = pathings.filter(p => p.selected).length;
    log.info(`目标怪物模式：共找到 ${selectedCount} 条相关路线`);
}

/* ========================= ③ 运行前配置与调试输出 =========================
 * 负责：调试路线分配与配置结果输出
 * 调试模式下导出各组统计与路线文件，供人工核对
 * ====================================================================== */

/**
 * 调试-分组汇总打印
 * 仅统计 group=1..10 且 selected 的路线，累加精英数、小怪数、总收益与总时长
 * 输出每组的路线条数、精英/小怪数量、预计收益（摩拉）与预计用时（时:分:秒）
 * 用于“调试路线分配”模式快速核对各组工作量
 * 将汇总结果写入 调试结果/路线分配结果.txt 文件
 * 依赖全局：pathings
 */
async function printGroupSummary(estimatedGain) {
    // 创建结果字符串
    let resultText = "路线分配结果汇总\n";
    resultText += "=".repeat(50) + "\n\n";

    // 统计所有选中的路线
    const selectedPathings = pathings.filter(p => p.selected);
    resultText += `总选中路线数: ${selectedPathings.length} 条\n\n`;

    let totalElites = 0, totalMonsters = 0, totalTime = 0, totalIgnoredElites = 0;

    for (let g = 1; g <= 10; g++) {
        const groupPath = pathings.filter(p => p.group === g && p.selected);
        if (groupPath.length === 0) continue;   // 跳过空组

        let elites = 0, monsters = 0, gain = 0, time = 0, ignoredElites = 0;

        for (const p of groupPath) {
            elites += p.e || 0;
            monsters += p.m || 0;
            gain += p.mora_e + p.mora_m || 0;
            time += p.t || 0;
            ignoredElites += (p.original_e || 0) - (p.e || 0);
        }

        // 累加到总计
        totalElites += elites;
        totalMonsters += monsters;
        totalTime += time;
        totalIgnoredElites += ignoredElites;

        const h = Math.floor(time / 3600);
        const m = Math.floor((time % 3600) / 60);
        const s = time % 60;

        // 构建输出内容
        const tagLine = g === 1 ? "  未能进入其他组的留在路径组一" : `  选择的标签:【${settings[`tagsForGroup${g}`] || ''}】`;
        const outputLines = [
            `第${g}组 总计：`,
            tagLine,
            `  路线条数: ${groupPath.length}`,
            `  精英怪数: ${elites.toFixed(0)}`,
            `  被忽视精英数: ${ignoredElites.toFixed(0)}`,
            `  小怪数  : ${monsters.toFixed(0)}`,
            `  预计收益: ${gain.toFixed(0)} 摩拉`,
            `  预计用时: ${h} 时 ${m} 分 ${s.toFixed(0)} 秒`,
            "" // 空行
        ];

        // 输出到控制台和结果文本
        outputLines.forEach(line => {
            if (line === "") {
                // 空行不输出到控制台，但保留在结果文本中
                resultText += "\n";
            } else {
                log.info(line);
                resultText += line + "\n";
            }
        });
    }

    // 添加总计信息
    const totalH = Math.floor(totalTime / 3600);
    const totalM = Math.floor((totalTime % 3600) / 60);
    const totalS = totalTime % 60;

    resultText += "=".repeat(50) + "\n";
    resultText += "总体统计：\n";
    resultText += `  总路线数: ${selectedPathings.length} 条\n`;
    resultText += `  总精英怪: ${totalElites.toFixed(0)}\n`;
    resultText += `  被忽视精英怪数: ${totalIgnoredElites.toFixed(0)}\n`;
    resultText += `  总小怪数: ${totalMonsters.toFixed(0)}\n`;
    resultText += `  总收益  : ${estimatedGain.toFixed(0)} 摩拉\n`;
    resultText += `  总用时  : ${totalH} 时 ${totalM} 分 ${totalS.toFixed(0)} 秒\n`;
    resultText += "=".repeat(50) + "\n\n";

    // 其他配置信息
    resultText += "配置参数：\n";
    resultText += `  摩拉/耗时权衡因数: ${settings.efficiencyIndex ?? ''}\n`;
    resultText += `  好奇系数: ${settings.curiosityFactor ?? ''}\n`;
    resultText += `  忽略比例: ${settings.ignoreRate ?? ''}\n`;
    resultText += `  目标精英数: ${settings.targetEliteNum ?? ''}\n`;
    resultText += `  目标小怪数: ${settings.targetMonsterNum ?? ''}\n`;
    resultText += `  优先级标签: ${settings.priorityTags || ''}\n`;
    resultText += `  排除标签: ${settings.excludeTags || ''}\n\n`;

    // 写入文件
    const filePath = "调试结果/路线分配结果.txt";
    try {
        await writeTextChecked(filePath, resultText);
        log.info(`路线分配结果已保存至: ${filePath}`);
    } catch (error) {
        log.error(`保存路线分配结果文件失败: ${error.message}`);
    }
}

/**
 * 调试-按组导出路线文件
 * 仅复制被选中的路线（selected===true）到本地调试目录
 * 输出结构：调试结果/group{1..10}/原相对路径/文件名.json
 * 用于“调试路线分配”模式，人工核对各组最终路线清单
 * 依赖：file 读写接口、pathings（已有 selected & group）
 */
async function copyPathingsByGroup(pathings) {
    // 遍历 pathings 数组
    for (const pathing of pathings) {
        // 只处理 selected 为 true 的项
        if (pathing.selected) {
            // 读取文件内容
            const content = await file.readText(pathing.fullPath);
            // 构造目标路径
            const groupFolder = `调试结果/group${pathing.group}`;
            const targetPath = `${groupFolder}/${pathing.fullPath}`;
            // 写入文件内容
            if (!content.trim()) {
                log.error(`读取调试路线失败，跳过导出：${pathing.fullPath}`);
                continue;
            }
            try {
                await writeTextChecked(targetPath, content);
            } catch (error) {
                log.error(`导出调试路线失败：${error.message}`);
            }
        }
    }
}

/* ========================= ④ 路线执行引擎 =========================
 * 负责：单条路线的真正执行（地图追踪）、并发拾取、异常状态检测、泥头车放技能
 * 通过 Promise.allSettled 并发跑主任务+拾取+异常监控+泥头车
 * ============================================================== */

/**
 * 单路线执行与并发监控
 * 1. 前置处理：白芙切黑芙、吃料理buff、水下路线补螃蟹技能
 * 2. 并发启动四个子任务：
 *    - pathingTask：真正执行地图追踪文件
 *    - pickupTask：模板匹配拾取物品
 *    - errorProcessTask：冻结/白芙/烹饪界面检测与脱困
 *    - blacklistTask：背包满时OCR识别并拉黑多余物品
 *    - dumperTask（可选）：接近战斗坐标时自动切人放E
 * 3. 全部子任务完成后返回，state.running 被置 false
 * 依赖全局：settings、state、pathings、targetItems、dumpers、shouldSwitchFurina、lastBuffTime 等
 */
async function runPath(fullPath, map_name, pm, pe) {
    //当需要切换芙宁娜形态时，执行一次强制黑芙
    if (shouldSwitchFurina) {
        shouldSwitchFurina = false;
        
        // 检测到白芙的地图 和 即将执行的路线地图 不同 传送换图本身会重置形态 
        // 因此只有检测到白芙的地图和即将执行的路线地图相同，才需要传送切换
        if(furinaDetectedMap === map_name) {
            log.info("上条路线识别到白芙，开始强制切换黑芙")
            
            // 使用保存的地图名判断
            if (furinaDetectedMap && furinaDetectedMap.includes("Enkanomiya")) {
                // 在渊下宫，传送到指定七天神像强制黑芙
                await genshin.tpToStatueOfTheSeven();
            } else {
                // 使用强制黑芙脚本传送至渊下宫切换黑芙
                await pathingScript.runFile("assets/强制黑芙.json");
            }
        }
        furinaDetectedMap = "";
    }
    const eatBuff = settings.eatBuff;
    if (typeof eatBuff === "string" && eatBuff && new Date() - lastBuffTime > BUFF_COOLDOWN_MS) {
        // 1. 数据预处理：分割、去空、去重
        let res = eatBuff
            .split('，')
            .map(item => item.trim())
            .filter(item => item.length > 0)
            .filter((item, index, arr) => arr.indexOf(item) === index);

        // 未配置有效料理时跳过背包操作，继续执行当前路线。
        if (res.length > 0) {
            // 2. 优化排序：currentFood 置顶以减少筛选操作
            if (currentFood && res.includes(currentFood)) {
                res = [currentFood, ...res.filter(item => item !== currentFood)];
            }
            await genshin.returnMainUi();
            keyPress("B");
            let type = "食物"
            await findAndClick([`assets/背包界面/${type}1.png`, `assets/背包界面/${type}2.png`]);
            // 3. 遍历数组，逐项执行
            for (const item of res) {
                if (currentFood !== item) {
                    await sleep(INVENTORY_ACTION_DELAY_MS);
                    await findAndClick(['assets/筛选1.png', 'assets/筛选2.png']);
                    await findAndClick("assets/重置.png");
                    await sleep(INVENTORY_ACTION_DELAY_MS);
                    await findAndClick("assets/搜索.png");
                    await sleep(INVENTORY_ACTION_DELAY_MS);
                    await findAndClick("assets/搜索成功点击.png");
                    // 真正输入当前这一项
                    log.info(`搜索${item}`);
                    currentFood = item;
                    inputText(item);
                    await findAndClick("assets/确认筛选.png");
                    while (await findAndClick("assets/确认筛选.png", false, FAST_MATCH_TIMEOUT_MS, FAST_MATCH_INTERVAL_MS)) {
                        await sleep(PICKUP_CONFIRM_POLL_MS);
                    }
                }
                await findAndClick("assets/使用.png");
            }
            await genshin.returnMainUi();
            lastBuffTime = new Date();
        }
    }
    /* ===== 1. 取得当前路线对象 ===== */
    let currentPathing = null;
    for (let i = 0; i < pathings.length; i++) {
        if (pathings[i].fullPath === fullPath) {
            currentPathing = pathings[i];
            break;
        }
    }

    if (currentPathing.tags) {
        if (currentPathing.tags.includes("水下")) {
            log.info("当前路线为水下路线，检查螃蟹技能");
            let skillRes = await findAndClick("assets/螃蟹技能图标.png", false, 1000);
            if (!skillRes) {
                log.info("识别到没有螃蟹技能，前往获取");
                await pathingScript.runFile("assets/学习螃蟹技能.json");
            }
        }
    }

    /* ===== 2. 重排 targetItems：当前路线拾取过的提前 ===== */
    const history = {};
    if (targetItems && currentPathing && currentPathing.items && currentPathing.items.length) {
        // 用对象当 Set 做 O(1) 查询
        for (let i = 0; i < currentPathing.items.length; i++) {
            history[currentPathing.items[i]] = true;
        }
        // 排序：命中历史 -> 提前，其余保持原序
        targetItems.sort(function (a, b) {
            const aHit = history[a.itemName] ? 1 : 0;
            const bHit = history[b.itemName] ? 1 : 0;
            return bHit - aHit;   // 1 在前，0 在后
        });
    }

    /* ===== 2.1 处理 onlyRelatedItems 配置 ===== */
    if (settings.onlyRelatedItems && targetItems && currentPathing && currentPathing.monsterInfo) {
        // 首先将所有图片的 enabled 记为 true
        for (const it of targetItems) {
            it.enabled = true;
        }

        // 将所有的怪物材料图片的 enabled 记为 false
        for (const it of targetItems) {
            if (it.isMonsterMaterial) {
                it.enabled = false;
            }
        }

        // 根据当前路线包含的怪物类型，找出这些怪物的 item 合并后去重
        const monsterItems = new Set();
        for (const [monsterName, count] of Object.entries(currentPathing.monsterInfo)) {
            const monster = monsterInfoObject.find(m => m.name === monsterName);
            if (monster && monster.item && monster.item.length > 0) {
                monster.item.forEach(itemName => monsterItems.add(itemName));
            }
        }

        // 将结果数组与图片的 itemName 进行对比，如果纯中文部分相同，则说明需要启用该怪物材料
        for (const it of targetItems) {
            if (it.isMonsterMaterial) {
                const cnPart = it.itemName.replace(/[^\u4e00-\u9fa5]/g, '');
                for (const monsterItem of monsterItems) {
                    const monsterCnPart = monsterItem.replace(/[^\u4e00-\u9fa5]/g, '');
                    if (cnPart === monsterCnPart) {
                        it.enabled = true;
                        break;
                    }
                }
                // 特别的，如果在历史中命中过，也视为相关，也改为 true
                if (history[it.itemName]) {
                    it.enabled = true;
                }
            }
        }
    }

    /* ===== 3. 原逻辑不变 ===== */
    state = { running: true, currentPathing: currentPathing };
    /* ---------- 主任务 ---------- */
    const pathingTask = (async () => {
        // 从 fullPath 中提取纯文件名（去掉路径和扩展名）
        const fileName = fullPath.split(/[\\/]/).pop();

        let doLogMonsterCount = true;
        log.info(`开始执行路线: ${fileName}`);
        await fakeLog(`${fileName}`, true);

        // 晶蝶辅助传送
        const catcherCoord = settings.useCrystalflyCatcher;
        if (catcherCoord && currentPathing) {
            try {
                await genshin.returnMainUi();
                needRefreshCoord = true;
                const currentPos = await getCachedPosition(map_name, currentPathing.map_match_method);
                const routeStartPosition = readRouteStartPosition(fullPath);
                if (currentPos && !(currentPos.X === 0 && currentPos.Y === 0) && routeStartPosition) {
                    const usedCrystalfly = await crystalflyAssistedTeleport(currentPos, routeStartPosition);

                    if (usedCrystalfly) {
                        await genshin.tp(routeStartPosition.X, routeStartPosition.Y, map_name, false);
                    }
                }
            } catch (error) {
                log.error(`晶蝶辅助传送获取坐标失败：${error.message}`);
            }
        }

        needRefreshCoord = true;
        let runRes;
        let returned = false;
        try {
            runRes = await pathingScript.runFile(fullPath);
            returned = true;
        } catch (error) {
            log.error(`执行地图追踪出现错误${error.message}`);
            runRes = undefined;
        }
        try {
            await sleep(1);
        } catch (e) {
            doLogMonsterCount = false;
        }
        if (settings.logMonsterCount && doLogMonsterCount && returned) {
            const m = Math.floor(pm);
            const e = Math.floor(pe);
            const lines = [];
            for (let i = 0; i < m; i++) lines.push('交互或拾取："小怪"');
            for (let i = 0; i < e; i++) lines.push('交互或拾取："精英"');
            if (lines.length) log.debug(lines.join('\n'));
        }
        await fakeLog(`${fileName}`, false);
        state.running = false;
        return { result: runRes, returned };
    })();

    /* ---------- 伴随任务 ---------- */
    const pickupTask = (async () => {
        if (pickup_Mode.includes("模板匹配")) {
            await recognizeAndInteract();
        }
        // bgi原版拾取：拾取由 BetterGI AutoPick 实时触发器完成（见 processPathingsByGroup 中的 AddTrigger("AutoPick")）。
        // BGI 原版拾取由 AutoPick 实时触发器处理，脚本不维护拾取历史。
    })();

    const eatMedecineTask = (async () => {
        if (settings.detectRevival || settings.detectHealthBar) {
            let eatRevivalMedecineCount = 0;
            let eatHealthBarMedecineCount = 0;
            let eatRevivalMedecineconfirmCount = 0;
            let eatHealthBarMedecineconfirmCount = 0;
            let countWindowStart = Date.now();
            const adjustConfirmCount = (count, shouldIncrease) =>
                Math.max(0, Math.min(MEDICINE_CONFIRM_THRESHOLD, count + (shouldIncrease ? 1 : -1)));
            while (state.running) {
                try { await sleep(MEDICINE_CHECK_INTERVAL_MS) } catch (e) { break; }
                if (Date.now() - countWindowStart >= MEDICINE_COUNT_WINDOW_MS) {
                    eatRevivalMedecineCount = 0;
                    eatHealthBarMedecineCount = 0;
                    countWindowStart = Date.now();
                }
                let loopCount = 0;
                while (state.running) {
                    try { await sleep(MEDICINE_CHECK_INTERVAL_MS) } catch (e) { break; }
                    loopCount++;
                    if (loopCount >= MEDICINE_CONFIRM_WAIT_CYCLES) {
                        break;
                    }
                }
                if (!await isMainUI(MAIN_UI_CHECK_TIMEOUT_MS)) continue;//不在主界面不判定吃药
                let shouldTakeMedicineRes = await shouldTakeMedicine(settings.detectRevival && settings.detectRevival > 0, settings.detectHealthBar && settings.detectHealthBar > 0);
                eatRevivalMedecineconfirmCount = adjustConfirmCount(
                    eatRevivalMedecineconfirmCount,
                    shouldTakeMedicineRes.shouldTake && shouldTakeMedicineRes.medicineType === "revival"
                );
                eatHealthBarMedecineconfirmCount = adjustConfirmCount(
                    eatHealthBarMedecineconfirmCount,
                    shouldTakeMedicineRes.shouldTake && shouldTakeMedicineRes.medicineType === "heal"
                );

                if (eatRevivalMedecineconfirmCount >= MEDICINE_CONFIRM_THRESHOLD) {
                    eatRevivalMedecineconfirmCount = 0;
                    if (eatRevivalMedecineCount < settings.detectRevival) {
                        keyPress("Z");
                        log.info(`交互或拾取："使用复活料理"`);
                        eatRevivalMedecineCount++;
                    }
                }
                if (eatHealthBarMedecineconfirmCount >= MEDICINE_CONFIRM_THRESHOLD) {
                    eatHealthBarMedecineconfirmCount = 0;
                    if (eatHealthBarMedecineCount < settings.detectHealthBar) {
                        keyPress("Z");
                        log.info(`交互或拾取："使用回血料理"`);
                        eatHealthBarMedecineCount++;
                    }
                }
            }
        }
    })();

    const errorProcessTask = (async () => {
        let errorProcessCount = 0;
        while (state.running) {
            if (errorProcessCount % ERROR_CHECK_INTERVAL_LOOPS === 0) {
                //每约250毫秒进行一次冻结检测和白芙检测
                if (await findAndClick(frozenRo, false, FAST_MATCH_TIMEOUT_MS, FAST_MATCH_INTERVAL_MS)) {
                    log.info("检测到冻结，尝试挣脱");
                    for (let m = 0; m < FREEZE_ESCAPE_PRESS_COUNT; m++) {
                        keyPress("VK_SPACE");
                        await sleep(FREEZE_ESCAPE_INTERVAL_MS);
                    }
                    continue;
                }
                if (!shouldSwitchFurina) {
                    if (await findAndClick(whiteFurinaRo, false, FAST_MATCH_TIMEOUT_MS, FAST_MATCH_INTERVAL_MS)) {
                        log.info("检测到白芙，本路线运行结束后切换芙宁娜形态");
                        shouldSwitchFurina = true;
                        furinaDetectedMap = map_name || ""; // 保存当前路线地图
                        continue;
                    }
                }
                if (await findAndClick(revivalRo, true, FAST_MATCH_TIMEOUT_MS, FAST_MATCH_INTERVAL_MS)) {
                    log.info("识别到复苏按钮，点击");
                    await sleep(RECOVERY_DELAY_MS);
                    continue;
                }
            }
            if (errorProcessCount % COOKING_CHECK_INTERVAL_LOOPS === 0) {
                //每约5000毫秒进行一次烹饪检测
                if (await findAndClick(cookingRo, false, FAST_MATCH_TIMEOUT_MS, FAST_MATCH_INTERVAL_MS)) {
                    log.info("检测到烹饪界面，尝试脱离");
                    keyPress("VK_ESCAPE");
                    await sleep(RECOVERY_DELAY_MS);
                    continue;
                }
            }
            errorProcessCount++;
            await sleep(ERROR_LOOP_DELAY_MS);
        }
    })(map_name);

    const blacklistTask = (async () => {
        async function checkItemFull() {
            const maxAttempts = 1;
            let attempts = 0;
            while (attempts < maxAttempts && state.running) {
                try {
                    const result = (await getGameRegion()).find(itemFullRo);
                    if (result.isExist()) {
                        return true;
                    }
                } catch (error) {
                    log.error(`识别图像时发生异常: ${error.message}`);
                    if (!state.running) break;
                    return false;
                }
                attempts++;
            }
            return false;
        }

        /**
         * 计算匹配度：itemName中文部分在识别文本中出现的最长长度占总长度的比例
         * @param {string} cnPart itemName的中文部分
         * @param {string} ocrText OCR识别到的文本
         * @returns {number} 0~1
         */
        function calcMatchRatio(cnPart, ocrText) {
            if (!cnPart || !ocrText) return 0;
            const len = cnPart.length;
            let maxMatch = 0;
            // 滑动窗口找最长连续子串
            for (let i = 0; i <= ocrText.length - len; i++) {
                let match = 0;
                for (let j = 0; j < len; j++) {
                    if (ocrText[i + j] === cnPart[j]) match++;
                }
                maxMatch = Math.max(maxMatch, match);
            }
            return maxMatch / len;
        }

        if (pickup_Mode.includes("模板匹配")) {
            while (state.running) {
                let sleepTimes = 0;
                while (state.running && sleepTimes < BACKPACK_CHECK_INTERVAL_CYCLES) {
                    await sleep(ERROR_LOOP_DELAY_MS);
                    sleepTimes++;
                }
                if (!state.running) break;

                if (await checkItemFull()) {
                    const { x: textX, y: textY, width: textWidth, height: textHeight } = BACKPACK_OCR_REGION;
                    let ocrText = null;
                    try {
                        const resList = (await getGameRegion()).findMulti(
                            RecognitionObject.ocr(textX, textY, textWidth, textHeight)
                        );
                        if (resList.count) {
                            let longest = resList[0];
                            for (let i = 1; i < resList.count; i++) {
                                if (resList[i].text.length > longest.text.length) longest = resList[i];
                            }
                            ocrText = longest.text.replace(/[^\u4e00-\u9fa5]/g, '');
                        }
                    } catch (e) {
                        log.error(`OCR异常: ${e.message}`);
                    }

                    if (ocrText) {
                        log.info(`识别到背包已满，识别到文本：${ocrText}`);
                        const ratioMap = new Map(); // itemName -> ratio

                        for (const targetItem of targetItems) {
                            const cnPart = targetItem.itemName.replace(/[^\u4e00-\u9fa5]/g, '');
                            const ratio = calcMatchRatio(cnPart, ocrText);
                            if (ratio > ITEM_OCR_MATCH_THRESHOLD) {
                                ratioMap.set(targetItem.itemName, ratio);
                            }
                        }

                        if (ratioMap.size > 0) {
                            // 找出最大匹配度
                            const maxRatio = Math.max(...ratioMap.values());
                            // 所有等于最大匹配度的项
                            const names = Array.from(ratioMap.entries())
                                .filter(([, r]) => r === maxRatio)
                                .map(([n]) => n)
                                .sort(); // 排序方便日志

                            log.warn(`以下物品匹配度最高且≥${ITEM_OCR_MATCH_THRESHOLD * 100}%（${(maxRatio * 100).toFixed(1)}%），加入黑名单：${names.join('、')}`);
                            const previousSize = blacklistSet.size;
                            for (const nm of names) {
                                if (!blacklistSet.has(nm)) {
                                    blacklistSet.add(nm);
                                    blacklist.push(nm);
                                }
                            }
                            if (blacklistSet.size > previousSize) await saveBlacklist();
                        }
                    }
                }
            }
        }
    })();

    /* ---------- 泥头车任务 ---------- */
    let dumperTask = null;
    if (dumpers.length > 0) {
        dumperTask = dumper(fullPath, map_name);
    }

    /* ---------- 并发等待 ---------- */
    const results = await Promise.allSettled([
        pathingTask,
        pickupTask,
        errorProcessTask,
        blacklistTask,
        eatMedecineTask,
        dumperTask
    ].filter(Boolean));
    // 主任务完成后返回宿主结果和调用状态，用于区分旧版宿主的空返回值与执行异常。
    return results[0].status === "fulfilled" ? results[0].value : undefined;
}

/**
 * 模板匹配拾取主循环
 * 持续识别屏幕 F 图标 → 根据物品名模板匹配 → 黑名单过滤 → 按键拾取
 * 同时通过滚轮上下翻页扩大识别范围，避免漏捡
 * 将本次拾取记录回写至当前路线对象，用于下次优先识别
 * 依赖全局：state、targetItems、blacklistSet、pickupDelay、rollingDelay 等
 */
async function recognizeAndInteract() {
    //log.info("调试-开始执行图像识别与拾取任务");
    let lastcenterYF = 0;
    let lastItemName = "";
    let thisMoveUpTime = 0;
    let lastMoveDown = 0;
    let itemName;
    //主循环
    while (state.running) {
        //log.info("调试-交互拾取进行中");
        let centerYF = await findFIcon();

        if (!centerYF) {
            if (new Date() - lastRollTime >= PICKUP_EMPTY_SCROLL_INTERVAL_MS) {
                lastRollTime = new Date();
                if (await hasScroll()) {
                    await keyMouseScript.runFile(`assets/滚轮下翻.json`);
                }
            }
            continue;
        }

        if (pickup_Mode.includes("模板匹配")) {
            itemName = await performTemplateMatch(centerYF);
        }
        if (itemName) {
            //log.info(`调试-识别到物品${itemName}`);
            if (Math.abs(lastcenterYF - centerYF) <= PICKUP_DUPLICATE_Y_THRESHOLD && lastItemName === itemName) {
                //log.info("调试-相同物品名和相近y坐标，本次不拾取");
                await sleep(PICKUP_DUPLICATE_DELAY_MS);
                lastcenterYF = -20;
                lastItemName = null;
            } else {
                if (blacklistSet.has(itemName)) {
                    //log.warn(`识别到黑名单物品${itemName}，不拾取`);
                } else {
                    keyPress("F");
                    log.info(`交互或拾取："${itemName}"`);
                    // 把本次拾取加入当前路线名单，保持最近的历史记录
                    if (state.currentPathing) {
                        state.currentPathing.items.push(itemName);
                        // 去重并保留最近记录
                        state.currentPathing.items = [...new Set(state.currentPathing.items)].slice(-PICKUP_HISTORY_LIMIT);
                    }
                    lastcenterYF = centerYF;
                    lastItemName = itemName;
                    await sleep(pickupDelay);
                }
            }
        } else {
            //log.warn("未识别到结果");
            lastItemName = "";
        }
        //log.info(`调试-执行滚轮动作`);
        const currentTime = new Date().getTime();
        if (currentTime - lastMoveDown > timeMoveUp) {
            await keyMouseScript.runFile(`assets/滚轮下翻.json`);
            if (thisMoveUpTime === 0) thisMoveUpTime = currentTime;
            if (currentTime - thisMoveUpTime >= timeMoveDown) {
                lastMoveDown = currentTime;
                thisMoveUpTime = 0;
            }
        } else {
            await keyMouseScript.runFile(`assets/滚轮上翻.json`);
        }
        await sleep(rollingDelay);
    }

    async function performTemplateMatch(centerYF) {
        let regionPerformTemplateMatch;
        try {
            regionPerformTemplateMatch = (await getGameRegion()).DeriveCrop(
                PICKUP_REGION.x,
                centerYF + PICKUP_REGION.yOffset,
                PICKUP_REGION.width,
                PICKUP_REGION.height
            );
            let firstMatch = null;
            for (const it of targetItems) {
                if (!it.enabled) continue;
                if (regionPerformTemplateMatch.find(it.roi).isExist()) {
                    firstMatch = it;
                    break;
                }
            }
            if (!firstMatch) return null;
            if (!settings.disableSecondCheck) {
                if (regionPerformTemplateMatch.find(firstMatch.roi).isExist()) {
                    return firstMatch.itemName;
                }
                return null;
            } else {
                return firstMatch.itemName;
            }
        } catch (e) {
            log.error(`performTemplateMatch: ${e.message}`);
        } finally {
            regionPerformTemplateMatch?.dispose();
        }
        return null;
    }

    async function findFIcon() {
        try {
            let result = (await getGameRegion()).find(fIconRo);
            if (result.isExist()) {
                return Math.round(result.y + result.height / 2);
            }
        } catch (error) {
            log.error(`识别图像时发生异常: ${error.message}`);
            if (!state.running)
                return null;
        }
        await sleep(checkDelay);
        return null;
    }

}

/**
 * 读取路线的第一个有效坐标，供晶蝶辅助传送使用。
 */
function readRouteStartPosition(pathFilePath) {
    try {
        const raw = file.readTextSync(pathFilePath);
        const json = JSON.parse(raw);
        const firstPosition = Array.isArray(json.positions)
            ? json.positions.find(position =>
                Number.isFinite(position?.x ?? position?.X) &&
                Number.isFinite(position?.y ?? position?.Y))
            : null;
        if (firstPosition) {
            return {
                X: firstPosition.x ?? firstPosition.X,
                Y: firstPosition.y ?? firstPosition.Y
            };
        }
        log.error(`路线文件中未找到有效起点坐标：${pathFilePath}`);
    } catch (error) {
        log.error(`读取路线文件获取初始坐标失败：${error.message}`);
    }
    return null;
}

/**
 * CrystalflyAssistedTeleport
 * 根据晶蝶诱捕装置配置，判断是否需要使用传送功能
 * @param {Object} currentPos - 当前角色坐标 {X, Y}
 * @param {{X: number, Y: number}} routeStartPosition - 路线起点坐标
 * 依赖全局：settings.useCrystalflyCatcher
 */
async function crystalflyAssistedTeleport(currentPos, routeStartPosition) {
    const catcherCoord = settings.useCrystalflyCatcher;

    const coordParts = catcherCoord.split('，');
    if (coordParts.length !== 2) {
        log.error(`晶蝶诱捕装置坐标格式错误：${catcherCoord}，正确格式应为"X，Y"（中文逗号分隔）`);
        return false;
    }
    const catcherX = parseFloat(coordParts[0].trim());
    const catcherY = parseFloat(coordParts[1].trim());
    if (isNaN(catcherX) || isNaN(catcherY)) {
        log.error(`晶蝶诱捕装置坐标解析失败：${catcherCoord}`);
        return false;
    }

    const currentDist = Math.sqrt(
        Math.pow(currentPos.X - routeStartPosition.X, 2) +
        Math.pow(currentPos.Y - routeStartPosition.Y, 2)
    );

    const catcherDist = Math.sqrt(
        Math.pow(catcherX - routeStartPosition.X, 2) +
        Math.pow(catcherY - routeStartPosition.Y, 2)
    );

    if (currentDist - catcherDist > CRYSTALFLY_DISTANCE_ADVANTAGE && catcherDist < CRYSTALFLY_MAX_CATCHER_DISTANCE) {
        log.info(`启用晶蝶辅助传送，当前位置距离起点: ${currentDist.toFixed(1)}，晶蝶装置距离起点: ${catcherDist.toFixed(1)}`);

        keyPress("M");
        await sleep(CRYSTALFLY_UI_DELAY_MS);

        const crystalFlyRo = RecognitionObject.TemplateMatch(
            file.ReadImageMatSync("assets/晶蝶装置.png"),
            ...SCREEN_REGIONS.crystalFly
        );
        crystalFlyRo.Threshold = 0.85;
        const clicked = await findAndClick(crystalFlyRo, true, CRYSTALFLY_FIND_TIMEOUT_MS);
        if (!clicked) {
            log.warn("未找到晶蝶诱捕装置，取消辅助传送");
            keyPress("VK_ESCAPE");
            return false;
        }

        await sleep(CRYSTALFLY_UI_DELAY_MS);
        keyPress("VK_ESCAPE");
        await sleep(CRYSTALFLY_UI_DELAY_MS);
        return true;
    }
    return false;
}

/**
 * 泥头车自动放 E
 * 读取当前路线坐标，若检测到即将进入战斗点（5-30 像素）且路线未使用按键 T，
 * 则按 dumpers 列表循环切人放 E，CD 10 秒；若检测到复活界面则立即退出
 * 返回前内部定义 isRevivalUI 用于自救
 * 依赖全局：state、dumpers、lastDumperTimer、dumperCD
 */
async function dumper(pathFilePath, map_name) {
    //log.info("开始泥头车");
    let lastDumperTimer = 0;
    const dumperCD = DUMPER_COOLDOWN_MS;
    try {
        const pathingContent = await file.readText(pathFilePath);
        const parsedContent = JSON.parse(pathingContent);
        const positions = parsedContent.positions;
        // 初始化 disableDumper 为 false
        let disableDumper = false;

        // 初始化 fightPositions 数组
        let fightPositions = [];

        // 遍历 positions 数组
        for (const pos of positions) {
            // 检查 action_params 是否包含 keypress(T)
            if (/keypress\s*\(\s*t\s*\)/i.test(pos.action_params)) {
                disableDumper = true;
            }

            // 如果 action 是 "fight"，则添加到 fightPositions
            if (pos.action === "fight") {
                fightPositions.push({
                    x: pos.x,
                    y: pos.y,
                    used: false
                });
            }
        }

        const info = parsedContent.info;
        const map_match_method = info.map_match_method || "";

        if (!disableDumper) {
            while (state.running) {
                //log.info("调试-泥头车循环");
                let sleepTimes = 0;
                while (state.running && sleepTimes < DUMPER_POLL_CYCLES) {
                    await sleep(DUMPER_POLL_INTERVAL_MS);
                    sleepTimes++;
                }
                if (!state.running) break;
                await sleep(1);
                if (await isMainUI() && !await findAndClick(flyingRo, false, FAST_MATCH_TIMEOUT_MS, FAST_MATCH_INTERVAL_MS)) {
                    //log.info("调试-获取坐标");
                    //在主界面才尝试获取坐标
                    let dumperDistance = 0;
                    try {
                        let shouldPressKeys = false;
                        const currentPosition = map_match_method && map_match_method !== ""
                            ? await genshin.getPositionFromMapWithMatchingMethod(map_name, map_match_method)
                            : await genshin.getPositionFromMap(map_name);
                        if (!currentPosition) {
                            continue;
                        }
                        for (let i = 0; i < fightPositions.length; i++) {
                            const fightPos = fightPositions[i];

                            if (fightPos.used) {
                                continue;
                            }

                            const distance = Math.sqrt(
                                Math.pow(currentPosition.X - fightPos.x, 2) +
                                Math.pow(currentPosition.Y - fightPos.y, 2)
                            );

                            if (distance <= DUMPER_MAX_TRIGGER_DISTANCE) {
                                fightPositions[i].used = true;
                            }

                            if (distance > DUMPER_MIN_TRIGGER_DISTANCE && distance <= DUMPER_MAX_TRIGGER_DISTANCE) {
                                if ((new Date() - lastDumperTimer) > dumperCD) {
                                    shouldPressKeys = true;
                                    lastDumperTimer = new Date();
                                    dumperDistance = distance;
                                }
                            }
                        }

                        if (shouldPressKeys) {
                            log.info(`距离下个战斗地点距离${dumperDistance.toFixed(2)}，启用泥头车`);
                            for (const item of dumpers) {
                                if (item.type === 'number') {
                                    log.info(`[泥头车]:尝试切换${item.value}号角色施放e技能`);
                                    keyPress(String(item.value));
                                    await sleep(DUMPER_KEY_DELAY_MS);
                                    keyPress('e');
                                    await sleep(DUMPER_KEY_DELAY_MS);
                                    keyPress('e');
                                    await sleep(DUMPER_KEY_DELAY_MS);
                                    keyPress('e');
                                    await sleep(DUMPER_KEY_DELAY_MS);
                                } else {
                                    log.info(`[泥头车]:尝试使用角色[${item.value}]施放e技能`);
                                    try {
                                        await dispatcher.RunCombatScript("e,e,e", item.value);
                                    } catch (error) {
                                        log.warn("js调用简易策略异常");
                                    }
                                }
                            }

                            for (let i = 0; i < REVIVAL_UI_CHECK_ATTEMPTS; i++) {
                                if (await isRevivalUI()) {
                                    //检测到复苏界面时，退出复苏界面
                                    keyPress("VK_ESCAPE");
                                    await sleep(RECOVERY_DELAY_MS);
                                    await genshin.returnMainUi();
                                } else {
                                    break;
                                }

                            }

                        }
                    } catch (error) {
                    }
                }
            }
        } else {
            log.info("当前路线含有按键T，不启用泥头车");
        }
    } catch (error) {
        log.error(`执行泥头车时出现异常: ${error.message}`);
    }
    //检查是否在复活界面
    async function isRevivalUI() {
        // 修改后的图像路径
        const imagePath = "assets/RevivalUI.png";

        // 修改后的识别区域（左上角区域）
        const [xMin, yMin, width, height] = SCREEN_REGIONS.revivalUi;
        let template = file.ReadImageMatSync(imagePath);
        let recognitionObject = RecognitionObject.TemplateMatch(template, xMin, yMin, width, height);
        // 尝试次数设置为 10 次
        const maxAttempts = REVIVAL_UI_CHECK_ATTEMPTS;

        let attempts = 0;
        while (attempts < maxAttempts && state.running) {
            try {
                let result = (await getGameRegion()).find(recognitionObject);
                if (result.isExist()) {
                    return true; // 如果找到图标，返回 true
                }
            } catch (error) {
                log.error(`识别图像时发生异常: ${error.message}`);
                return false; // 发生异常时返回 false
            }
            attempts++; // 增加尝试次数
            await sleep(REVIVAL_UI_CHECK_INTERVAL_MS);
        }
        return false; // 如果尝试次数达到上限或取消，返回 false
    }
}

/**
 * 检查是否需要使用药品
 * @param {boolean} useRevivalMedicine 是否检测复活药
 * @param {boolean} useHealMedicine 是否检测回血药
 * @returns {Object} 包含是否应该吃药以及药品种类的对象
 * @returns {boolean} return.shouldTake 是否应该吃药
 * @returns {string|null} return.medicineType 药品种类，可能的值：'revival'（复活药）、'heal'（回血药）、null（不需要吃药）
 */
async function shouldTakeMedicine(useRevivalMedicine = false, useHealMedicine = false) {
    // 检测复活药逻辑
    if (useRevivalMedicine) {
        let res2 = (await getGameRegion()).find(revivalMedicineRo);
        if (!res2.isEmpty()) {
            return {
                shouldTake: true,
                medicineType: 'revival'
            };
        }
    }

    // 检测回血药逻辑
    if (useHealMedicine) {
        //识别血条类型
        const { x, y, width, height } = HEALTH_BAR_SAMPLE_REGION;
        let toCheckRegion = (await getGameRegion()).DeriveCrop(x, y, width, height);
        let toCheckMat = toCheckRegion.SrcMat;
        let ro = RecognitionObject.TemplateMatch(toCheckMat);
        ro.use3Channels = true;
        ro.Threshold = 0.4;
        ro.InitTemplate();
        try {
            let res = img.find(ro);
            if (!res.isEmpty()) {
                let color;
                if (res.x > HEALTH_BAR_YELLOW_THRESHOLD) {
                    color = "黄";
                }
                else if (res.x > HEALTH_BAR_GREEN_THRESHOLD) {
                    color = "绿";
                }
                else {
                    color = "红";
                }
                //log.info(`识别到血条颜色${color}`);
                if (color === "红") {
                    return {
                        shouldTake: true,
                        medicineType: 'heal'
                    };
                }
            }
        } catch (error) {
            log.error(`识别血条时出现错误${error.message}`);
        } finally {
            toCheckRegion.dispose();
        }
    }
    return {
        shouldTake: false,
        medicineType: null
    };
}

/* ========================= ⑤ 批量调度与数据持久化 =========================
 * 负责：按组依次执行路线、刷新时间(CD)判断、坐标偏差校验、运行耗时记录
 * 把本次运行结果写回 records/{账户}.json 与黑名单文件
 * ======================================================================= */

/**
 * 批量调度与持久化主入口
 * 1. 按用户选择的“路径组X”筛选路线，输出组内总计精英/小怪/收益/时长
 * 2. 循环执行组内每条路线：CD未到则跳过；否则runPath()并记录真实耗时
 * 3. 坐标偏差校验，失败≥1次且未禁用检查时放弃写入运行数据
 * 4. 计算下次刷新时间（CD）并写回 records/{accountName}.json
 * 依赖：settings、pathings、runPath、updateRecords、isTimeRestricted 等
 */
async function processPathingsByGroup(pathings, accountName) {
    let lastX = 0;
    let lastY = 0;

    // 定义路径组名称到组号的映射（10 个）
    const groupMapping = {
        "路径组一": 1,
        "路径组二": 2,
        "路径组三": 3,
        "路径组四": 4,
        "路径组五": 5,
        "路径组六": 6,
        "路径组七": 7,
        "路径组八": 8,
        "路径组九": 9,
        "路径组十": 10
    };

    // 从全局 settings 中获取用户选择的路径组名称
    const selectedGroupName = settings.groupIndex || "路径组一"; // 默认值为 "路径组一"

    // 将路径组名称映射到组号
    const targetGroup = groupMapping[selectedGroupName];

    // 初始化变量，用于标记当前路径是该组的第几个
    let groupPathCount = 0;

    // 获取该组的总路径数
    const totalPathsInGroup = pathings.filter(pathing => pathing.group === targetGroup).length;

    if (pickup_Mode === "bgi原版拾取") {
        dispatcher.AddTrigger(new RealtimeTimer("AutoPick"));
        rollingDelay = 160;
    }

    // 初始化统计变量
    let totalElites = 0; // 总精英怪数量
    let totalMonsters = 0; // 总小怪数量
    let totalGain = 0; // 总收益
    let totalEstimatedTime = 0; // 预计总时间

    // 遍历 pathings 数组，计算当前组的总计精英怪数量、小怪数量、总计收益和预计总时间
    for (const pathing of pathings) {
        if (pathing.group === targetGroup) {
            totalElites += pathing.e || 0; // 精英怪数量
            totalMonsters += pathing.m || 0; // 小怪数量
            totalGain += pathing.mora_e + pathing.mora_m || 0; // 收益
            totalEstimatedTime += pathing.t || 0; // 预计时间
        }
    }
    // 将预计总时间转换为时、分、秒表示
    const hours = Math.floor(totalEstimatedTime / 3600);
    const minutes = Math.floor((totalEstimatedTime % 3600) / 60);
    const seconds = totalEstimatedTime % 60;


    // 输出当前组的总计信息
    log.info(`当前组 ${selectedGroupName} 的总计信息：`);
    log.info(`精英怪数量: ${totalElites.toFixed(0)}`);
    log.info(`小怪数量: ${totalMonsters.toFixed(0)}`);
    if (settings.operationMode != "启用仅指定怪物模式") {
        log.info(`预计收益: ${totalGain.toFixed(0)} 摩拉`);
    }
    log.info(`预计用时: ${hours} 时 ${minutes} 分 ${seconds.toFixed(0)} 秒`);

    const groupStartTime = new Date();
    let remainingEstimatedTime = totalEstimatedTime;
    let skippedTime = 0;

    // 遍历 pathings 数组
    for (const pathing of pathings) {
        // 检查路径是否属于指定的组
        if (pathing.group === targetGroup) {
            // 增加路径计数
            groupPathCount++;

            if (await isTimeRestricted(settings.timeRule, Math.ceil(pathing.t / 40))) {
                break;
            }

            // 输出当前路径的序号信息
            log.info(`开始处理第 ${targetGroup} 组第 ${groupPathCount}/${totalPathsInGroup} 个${pathing.fileName}`);

            // 获取当前时间
            const now = new Date();

            // 检查 cdTime 是否晚于当前时间
            const cdTime = new Date(pathing.cdTime);
            if (cdTime > now) {
                log.info(`该路线未刷新，跳过。`);
                skippedTime += pathing.t;
                remainingEstimatedTime -= pathing.t;
                continue;
            }

            // 输出路径已刷新并开始处理的信息
            log.info(`该路线已刷新，开始处理。`);

            // 获取当前坐标作为起点参考
            if (settings.enableCoordCheck) {
                try {
                    await genshin.returnMainUi();
                    needRefreshCoord = true;
                    const miniMapPosition = await getCachedPosition(pathing.map_name, pathing.map_match_method);
                    if (miniMapPosition) {
                        lastX = miniMapPosition.X;
                        lastY = miniMapPosition.Y;
                    }
                } catch (error) {
                    log.error(`获取坐标时发生错误：${error.message}`);
                }
            }

            // 调用 runPath 函数处理路径
            const attempt = await runPath(pathing.fullPath, pathing.map_name, pathing.m, pathing.e);
            try {
                await sleep(1);
            } catch (error) {
                break;
            }
            // 旧版宿主正常执行也可能返回 undefined，必须先确认地图追踪调用已正常返回。
            if (!attempt?.returned) {
                log.error(`路线 ${pathing.fileName} 的地图追踪未正常返回，不记录运行数据`);
                remainingEstimatedTime -= pathing.t;
                continue;
            }
            const pathRes = attempt.result;
            const hasHostResult = typeof pathRes?.success === "boolean";
            const skippedByHost = hasHostResult && !pathRes.success &&
                /^(地图追踪被手动取消|地图追踪(?:文件不存在|文件读取失败| JSON 解析失败)[:：])/.test(String(pathRes.message || ""));
            const trackOutcome = (pathRes == null || hasHostResult) && !skippedByHost;
            const pathTime = new Date() - now;
            remainingEstimatedTime -= pathing.t;
            const actualUsedTime = (new Date() - groupStartTime) / 1000;
            const predictRemainingTime = remainingEstimatedTime * actualUsedTime / (totalEstimatedTime - remainingEstimatedTime - skippedTime);
            // 将预计剩余时间转换为时、分、秒表示
            const remaininghours = Math.floor(predictRemainingTime / 3600);
            const remainingminutes = Math.floor((predictRemainingTime % 3600) / 60);
            const remainingseconds = predictRemainingTime % 60;
            log.info(`当前进度：第 ${targetGroup} 组第 ${groupPathCount}/${totalPathsInGroup} 个  ${pathing.fileName}已完成，该组预计剩余: ${remaininghours} 时 ${remainingminutes} 分 ${remainingseconds.toFixed(0)} 秒`);

            let fileEndX = 0, fileEndY = 0;
            let coordAbnormal = false;
            if (hasHostResult) {
                // 新版本BGI：直接使用返回值判定路线是否成功
                if (pathRes.success) {
                    log.info("路线运行成功");
                } else {
                    if (trackOutcome) recordRouteOutcome(pathing.fullPath, false);
                    log.error(`路线运行失败：${pathRes.message}`);
                    notification.send(`路线${pathing.fileName}:路线未正常完成，不记录运行数据`);
                    continue;
                }
            } else if (settings.enableCoordCheck) {
                // 旧版本BGI：静默回退到坐标校验
                try {
                    const raw = file.readTextSync(pathing.fullPath);
                    const json = JSON.parse(raw);
                    if (Array.isArray(json.positions)) {
                        for (let i = json.positions.length - 1; i >= 0; i--) {
                            const p = json.positions[i];
                            if (p.type !== 'orientation' &&
                                typeof p.x === 'number' &&
                                typeof p.y === 'number') {
                                fileEndX = p.x;
                                fileEndY = p.y;
                                break;
                            }
                        }
                    }
                } catch (e) { /* 读文件失败就留 0,0 继续走后面逻辑 */ }
                try {
                    await genshin.returnMainUi();
                    const miniMapPosition = await getCachedPosition(pathing.map_name, pathing.map_match_method);
                    if (miniMapPosition) {
                        const diffX = Math.abs(lastX - miniMapPosition.X);
                        const diffY = Math.abs(lastY - miniMapPosition.Y);
                        const endDiffX = Math.abs(fileEndX - miniMapPosition.X);
                        const endDiffY = Math.abs(fileEndY - miniMapPosition.Y);

                        if ((diffX + diffY) < ROUTE_COORD_SAME_THRESHOLD ||
                            (endDiffX + endDiffY) > ROUTE_COORD_END_THRESHOLD) {
                            coordAbnormal = true;
                        }
                    }
                } catch (error) {
                    log.error(`获取坐标时发生错误：${error.message}`);
                    coordAbnormal = true;
                }
            }
            await genshin.returnMainUi();
            let mainUiRes = await isMainUI(ROUTE_COMPLETION_UI_TIMEOUT_MS);
            let reconnectRes = await findAndClick(["assets/确认.png", "assets/重新连接服务器.png"], true, RECONNECT_CHECK_TIMEOUT_MS);
            if ((coordAbnormal && settings.enableCoordCheck) || !mainUiRes || reconnectRes) {
                if (trackOutcome) recordRouteOutcome(pathing.fullPath, false);
                log.error("路线未正常完成、坐标获取异常或不处于主界面，不记录运行数据");
                notification.send(`路线${pathing.fileName}:路线未正常完成、坐标获取异常或不处于主界面，不记录运行数据`);
                continue;
            }

            if (trackOutcome) recordRouteOutcome(pathing.fullPath, true);
            // 所有成功条件通过后，才将本次运行时长写入历史记录
            pathing.records = [...pathing.records, pathTime / 1000].slice(-RUN_RECORD_LIMIT);

            // 计算下一个 UTC 时间的晚上 8 点（即北京时间凌晨四点）
            let newCDTime = new Date(now);
            newCDTime.setUTCHours(20, 0, 0, 0); // 设置为 UTC 时间的 20:00
            if (newCDTime <= now) {
                // 如果设置的时间小于等于当前时间，说明需要取下一个晚上 8 点
                newCDTime.setUTCHours(20 + 24, 0, 0, 0); // 设置为下一个 UTC 时间的 20:00
            }
            if (pathing.m !== 0 && !pathing.tags.includes("传奇")) {
                const nowPlus12h = new Date(now.getTime() + 12 * 3600 * 1000); // now + 12h
                if (newCDTime < nowPlus12h) {
                    newCDTime = nowPlus12h;
                }
            }
            // 更新路径的 cdTime
            pathing.cdTime = newCDTime.toLocaleString();
            if (!localeTimeSupported) pathing.cdTime = newCDTime.toISOString();

            await updateRecords(pathings, accountName);
        }
    }
}

/**
 * 初始化或更新路线CD与运行记录
 * 读取 records/{accountName}.json：
 *   - 为每条路线赋予 cdTime（本地或UTC）与最近7次运行时长
 *   - 拾取历史仅保留最后20个不重复项
 * 若记录文件缺失则初始化为7条-1
 * 依赖：file、accountName、localeTimeSupported
 */
async function initializeCdTime(pathings, accountName) {
    const records = await readRouteRecords(accountName);
    const recordMap = new Map(records.map(record => [record.fileName, record]));
    pathings.forEach(pathing => {
        const entry = recordMap.get(pathing.fileName);
        const date = new Date(entry?.cdTime ?? 0);
        if (Number.isNaN(date.getTime())) {
            log.warn(`路线 ${pathing.fileName} 的 CD 时间无效，仅重置该路线的 CD`);
            pathing.cdTime = defaultHoeingCdTime();
        } else {
            pathing.cdTime = localeTimeSupported ? date.toLocaleString() : date.toISOString();
        }
        // 磁盘记录最新在前，内存记录最新在后。
        const loaded = (entry?.records || []).slice(0, RUN_RECORD_LIMIT).reverse();
        pathing.records = [...new Array(RUN_RECORD_LIMIT - loaded.length).fill(-1), ...loaded];
        pathing.items = [...new Set(entry?.items || [])].slice(-PICKUP_HISTORY_LIMIT);
    });
    return records;
}

/**
 * 回写运行记录
 * 把当前 pathings 数组中的 cdTime、records、items、标签、预计用时
 * 按文件名为主键写入 records/{accountName}.json（倒序，仅保留>0的时长）
 * 供下次启动时 initializeCdTime() 加载
 * 依赖：file、accountName
 */
async function updateRecords(pathings, accountName) {
    if (!pathings.length) {
        log.warn("没有有效路线，跳过运行记录写入");
        return;
    }
    try {
        const filePath = `records/${accountName}.json`;

        const cdTimeData = pathings.map(pathing => ({
            fileName: pathing.fileName,
            标签: pathing.tags,
            预计用时: pathing.t.toFixed(2),
            cdTime: pathing.cdTime,
            records: [...pathing.records]
                .reverse()
                .filter(v => v > 0)
                .map(v => Number(v.toFixed(2))),
            items: pathing.items
        }));
        cdTimeData.push(...unloadedRouteRecords);
        await writeTextChecked(filePath, JSON.stringify(cdTimeData, null, 2));
        lastFileErrors.saveRecords = null;
    } catch (error) {
        if (shouldLogFileError("saveRecords", accountName, error.message)) {
            log.error(`更新运行记录失败，断点续跑可能受影响：${error.message}`);
        }
    }
}

// 加载时只更新内存。未能完整读取旧名单时，本轮新增项也仅在内存中生效。
async function loadBlacklist() {
    blacklistWritable = false;
    try {
        const items = await readAccountArray(`blacklists/${accountName}.json`);
        if (items.some(item => typeof item !== "string")) throw new Error("物品黑名单应为字符串数组");
        blacklistSet = new Set(items);
        blacklist = [...blacklistSet];
        blacklistWritable = true;
    } catch (error) {
        log.error(`读取物品黑名单失败，本轮禁止覆盖原文件：${error.message}`);
    }
}

async function saveBlacklist() {
    if (!blacklistWritable) return;
    try {
        await writeTextChecked(`blacklists/${accountName}.json`, JSON.stringify(blacklist, null, 2));
        lastFileErrors.saveBlacklist = null;
    } catch (error) {
        if (shouldLogFileError("saveBlacklist", accountName, error.message)) {
            log.error(`保存物品黑名单失败，新增项暂时仅在内存中生效：${error.message}`);
        }
    }
}

/* ========================= ⑥ 底层工具 =========================
 * 负责：队伍切换、时间规则判断、模板匹配点击、OCR、日志伪造、目录递归读取等
 * 供以上各模块随时调用
 * =========================================================== */

/**
 * 获取缓存的坐标，避免重复调用 getPositionFromMap
 * 仅当 needRefreshCoord 为 true 时重新获取
 */
async function getCachedPosition(map_name, map_match_method) {
    const cacheMapName = map_name || "Teyvat";
    const cacheMatchMethod = map_match_method || "";
    const cacheContextChanged = coordCacheMapName !== cacheMapName ||
        coordCacheMatchMethod !== cacheMatchMethod;

    if (needRefreshCoord || cacheContextChanged) {
        try {
            const pos = map_match_method && map_match_method !== ""
                ? await genshin.getPositionFromMapWithMatchingMethod(map_name, map_match_method)
                : await genshin.getPositionFromMap(map_name);
            if (pos && typeof pos.X === 'number' && typeof pos.Y === 'number'
                && !isNaN(pos.X) && !isNaN(pos.Y) && !(pos.X === 0 && pos.Y === 0)) {
                coordCache = pos;
            } else {
                coordCache = { X: 0, Y: 0 };
            }
            log.info(`更新当前坐标为 ${coordCache.X},${coordCache.Y}`);
            coordCacheMapName = cacheMapName;
            coordCacheMatchMethod = cacheMatchMethod;
            needRefreshCoord = false;
        } catch (e) {
            coordCache = { X: 0, Y: 0 };
            log.info(`更新当前坐标为 ${coordCache.X},${coordCache.Y}`);
            coordCacheMapName = cacheMapName;
            coordCacheMatchMethod = cacheMatchMethod;
            needRefreshCoord = false;
        }
    }
    return coordCache;
}

/**
 * 解析数值类型配置项
 * @param {*} value    配置原始值（可能是字符串、数字、undefined、null）
 * @param {number} defaultVal 默认值
 * @returns {number} 若 value 为空字符串/undefined/null 或转换后为 NaN，返回 defaultVal；否则返回转换后的数值（包含 0）
 */
function parseNumericSetting(value, defaultVal) {
    if (value === undefined || value === null || value === '') return defaultVal;
    const n = Number(value);
    return isNaN(n) ? defaultVal : n;
}

/**
 * 解析非负整数配置项
 * @param {*} value 配置原始值
 * @returns {number} 有效的非负整数，否则返回 0
 */
function parseNonNegativeIntegerSetting(value) {
    const n = Number(value);
    return Number.isInteger(n) && n >= 0 ? n : 0;
}

/**
 * 切换队伍
 * @param {string} partyName 目标队伍名称，若为空则仅返回主界面
 * @returns {Promise<boolean>} true 表示成功，false 表示失败
 */
async function switchPartyIfNeeded(partyName) {
    if (!partyName || !partyName.trim()) {
        await genshin.returnMainUi();
        return true;
    }

    const checkMembers = validateTeamMembers && validateTeamMembers.length > 0;
    const maxRetries = checkMembers ? 3 : 1;
    let lastValidationResult = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            log.info(`正在尝试切换至${partyName}（第${attempt}次）`);
            if (!await genshin.switchParty(partyName)) {
                log.info("切换队伍失败，前往七天神像重试");
                await genshin.tpToStatueOfTheSeven();
                if (!await genshin.switchParty(partyName)) {
                    log.warn("神像处切换队伍失败，1 秒后进行最后一次重试");
                    await sleep(1000);
                    if (!await genshin.switchParty(partyName)) {
                        throw new Error("在七天神像重试两次后仍未切换成功");
                    }
                }
            }
        } catch (error) {
            const message = `切换队伍「${partyName}」失败，脚本终止：${error.message}`;
            log.error(message);
            notification.error(message);
            await genshin.returnMainUi();
            return false;
        }

        if (!checkMembers) return true;
        try {
            // 只有切队成功后才校验成员，不能用旧队伍的成员抵消切队失败。
            const validationResult = await validateTeamMembersInParty(validateTeamMembers);
            lastValidationResult = validationResult;
            if (validationResult.success) {
                log.info("队伍校验通过：" + validationResult.currentTeam.join("、"));
                return true;
            } else {
                const expectedStr = validateTeamMembers.join("、");
                const actualStr = validationResult.currentTeam.join("、");
                log.warn(`队伍${partyName}预期包含角色${expectedStr}，实际包含角色${actualStr}，与预期不符（第${attempt}次）`);
                if (attempt < maxRetries) {
                    log.warn("将重新尝试切换队伍...");
                    await sleep(1000);
                }
            }
        } catch (error) {
            log.error(`队伍校验异常（第${attempt}次）：${error.message}`);
            if (attempt < maxRetries) {
                await sleep(1000);
            }
        }
    }

    // 3次重试后仍失败
    const expectedStr = validateTeamMembers.join("、");
    const actualStr = lastValidationResult?.currentTeam?.join("、") || "未知";
    const errorMsg = `队伍${partyName}预期包含角色${expectedStr}，实际包含角色${actualStr}，与预期不符（已重试${maxRetries}次）`;
    log.error(errorMsg);
    notification.error(errorMsg);
    return false;
}

/**
 * 校验队伍成员是否都在当前队伍中
 * @param {string[]} requiredMembers 需要校验的角色列表
 * @returns {Promise<{success: boolean, currentTeam: string[], missing: string[]}>}
 */
async function validateTeamMembersInParty(requiredMembers) {
    const avatars = Array.from(getAvatars?.() || []);
    const missing = requiredMembers.filter(name => !avatars.includes(name));

    return {
        success: missing.length === 0,
        currentTeam: avatars,
        missing: missing
    };
}

/**
 * 判断当前是否位于主界面
 * @param {number} [maxDuration=10] 最大允许耗时（毫秒）
 * @returns {Promise<boolean>} 是否在主界面
 */
async function isMainUI(maxDuration = MAIN_UI_CHECK_TIMEOUT_MS) {
    const start = Date.now();
    while (Date.now() - start < maxDuration) {
        try {
            const result = (await getGameRegion()).find(mainUIRo);
            if (result.isExist()) return true;
        } catch (error) {
            log.error(`识别图像时发生异常: ${error.message}`);
            return false;          // 一旦出现异常直接退出，不再重试
        }
        await sleep(checkDelay);   // 识别间隔
    }
    /* 超时仍未识别到，返回失败 */
    return false;
}

/**
 * 判断当前是否存在拾取滚轮图标
 * @param {number} [maxDuration=10] 最大允许耗时（毫秒）
 * @returns {Promise<boolean>} 是否存在滚轮图标
 */
async function hasScroll(maxDuration = MAIN_UI_CHECK_TIMEOUT_MS) {
    const start = Date.now();
    while (Date.now() - start < maxDuration) {
        try {
            const result = (await getGameRegion()).find(scrollRo);
            if (result.isExist()) return true;
        } catch (error) {
            log.error(`识别图像时发生异常: ${error.message}`);
            return false;          // 一旦出现异常直接退出，不再重试
        }
        await sleep(checkDelay);   // 识别间隔
    }
    /* 超时仍未识别到，返回失败 */
    return false;
}

/**
 * 加载拾取物模板图片
 * 根据 pickup_Mode 决定加载的目录：完整狗粮+材料 / 仅狗粮 / 其他
 * @returns {Promise<Object[]|null>} 初始化成功的模板数组，非模板拾取模式返回 null
 */
async function loadTargetItems() {
    let targetItemPath;
    if (pickup_Mode === "模板匹配拾取，拾取狗粮和怪物材料") {
        targetItemPath = "assets/targetItems/";
    } else if (pickup_Mode === "模板匹配拾取，只拾取狗粮") {
        targetItemPath = "assets/targetItems/其他/";
    } else {
        return null;
    }
    log.info("开始加载模板图片");
    const items = await readFolder(targetItemPath, "png");
    const validItems = [];

    // 统一预加载模板
    for (const it of items) {
        try {
            it.template = file.ReadImageMatSync(it.fullPath);
            if (!it.template || it.template.empty()) throw new Error("图片为空或无法解码");
            it.itemName = it.fileName.replace(/\.png$/i, '');
            it.roi = RecognitionObject.TemplateMatch(it.template);
            it.enabled = true;
            it.isMonsterMaterial = it.fullPath.includes('怪物掉落材料');

            // 新增：解析括号中的阈值
            const match = it.fullPath.match(/[（(](.*?)[)）]/); // 匹配英文或中文括号
            let itsThreshold;
            if (match) {
                const val = parseFloat(match[1]);
                itsThreshold = (!isNaN(val) && val >= 0 && val <= 1) ? val : 0.9;
            } else {
                itsThreshold = 0.9;
            }
            it.roi.Threshold = itsThreshold;
            it.roi.InitTemplate();
            validItems.push(it);
        } catch (error) {
            it.template?.dispose();
            log.warn(`跳过无效拾取模板 ${it.fullPath}：${error.message}`);
        }
    }
    log.info("模板图片加载完成");
    return validItems;
}

/**
 * OCR 识别指定区域文本
 * @param {number} centerYF 屏幕 Y 中心坐标（像素）
 * @returns {Promise<string|null>} 识别到的最长文本，失败返回 null
 */
async function performOcr(centerYF) {
    const { x: textX, yOffset, width: textWidth, height: textHeight } = ITEM_OCR_REGION;
    const textY = centerYF + yOffset;

    try {
        const resList = (await getGameRegion()).findMulti(
            RecognitionObject.ocr(textX, textY, textWidth, textHeight)
        );
        if (!resList.count) return null;

        // 取最长串
        let longest = resList[0];
        for (let i = 1; i < resList.count; i++) {
            if (resList[i].text.length > longest.text.length) longest = resList[i];
        }
        // 只要中文
        return longest.text.replace(/[^\u4e00-\u9fa5]/g, '');
    } catch (e) {
        log.error(`OCR异常: ${e.message}`);
        return null;
    }
}

/**
 * 递归读取目录下所有文件
 * @param {string} folderPath 起始目录
 * @param {string} [ext='']   需要的文件后缀，空字符串表示不限制；例如 'json' 或 '.json' 均可
 * @returns {Array<{fullPath:string, fileName:string, folderPathArray:string[]}>}
 */
async function readFolder(folderPath, ext = '') {
    // 统一后缀格式：确保前面有一个点，且全小写
    const targetExt = ext ? (ext.startsWith('.') ? ext : `.${ext}`).toLowerCase() : '';

    const folderStack = [folderPath];
    const files = [];

    while (folderStack.length > 0) {
        const currentPath = folderStack.pop();
        const filesInSubFolder = file.ReadPathSync(currentPath); // 同步读取当前目录
        const subFolders = [];

        for (const filePath of filesInSubFolder) {
            if (file.IsFolder(filePath)) {
                subFolders.push(filePath);          // 子目录稍后处理
            } else {
                // 后缀过滤
                if (targetExt) {
                    const fileExt = filePath.toLowerCase().slice(filePath.lastIndexOf('.'));
                    if (fileExt !== targetExt) continue;
                }

                const fileName = filePath.split('\\').pop();
                const folderPathArray = filePath.split('\\').slice(0, -1);
                files.push({ fullPath: filePath, fileName, folderPathArray });
            }
        }

        // 保持同层顺序，reverse 后仍按原顺序入栈
        folderStack.push(...subFolders.reverse());
    }

    return files;
}

/**
 * 伪造 BetterGenshinImpact 的js/地图追踪日志
 * 1. 执行地图追踪等任务时，输出日志来让日志分析可以看到地图追踪的信息。
 * 2. 支持两种任务类型：JS 脚本 与 地图追踪任务（通过 isJs 切换）。
 * 3. 支持可选耗时统计，仅在“结束”时拼接到日志中。
 *
 * 参数：
 * @param {string}  name      任务名称，会原样输出到日志里
 * @param {boolean} isStart   true → 开始日志；false → 结束日志
 * @param {number}  [duration=0]  耗时（毫秒），仅在结束日志中用到；为 0 时不显示耗时
 * @param {boolean} [isJs=false]  任务类型：true 为 JS 脚本，false 为地图追踪任务
 *
 * 示例：
 *   // 地图追踪开始
 *   await fakeLog('采集路线', true);
 *
 *   // JS 脚本结束，耗时 12.5 秒
 *   await fakeLog('自动钓鱼', false, 12500, true);
 */
async function fakeLog(name, isStart, duration = 0, isJs = false) {
    await sleep(1);
    const currentTime = Date.now();

    /* ---------------- 时间格式化 ---------------- */
    const t = new Date(currentTime);
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    const ss = String(t.getSeconds()).padStart(2, '0');
    const msec = String(t.getMilliseconds()).padStart(3, '0');
    const formattedTime = `${hh}:${mm}:${ss}.${msec}`;

    /* ---------------- 耗时格式化（仅结束用） ---------------- */
    const totalSec = duration / 1000;
    const durationMinutes = Math.floor(totalSec / 60);
    const durationSeconds = (totalSec % 60).toFixed(3);

    /* ---------------- 四分支，输出与旧版完全一致 ---------------- */
    if (isJs && isStart) {
        const logMessage = `正在伪造js开始的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 开始执行JS脚本: "${name}"`;
        log.debug(logMessage);
    }
    if (isJs && !isStart) {
        const logMessage = `正在伪造js结束的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 脚本执行结束: "${name}", 耗时: ${durationMinutes}分${durationSeconds}秒\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------`;
        log.debug(logMessage);
    }
    if (!isJs && isStart) {
        const logMessage = `正在伪造地图追踪开始的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 开始执行地图追踪任务: "${name}"`;
        log.debug(logMessage);
    }
    if (!isJs && !isStart) {
        const logMessage = `正在伪造地图追踪结束的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 脚本执行结束: "${name}", 耗时: ${durationMinutes}分${durationSeconds}秒\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------`;
        log.debug(logMessage);
    }
}

/**
 * 检查当前时间是否处于限制时间内或即将进入限制时间
 * @param {string} timeRule - 时间规则字符串，格式如 "8, 8-11, 23:11-23:55"
 * @param {number} [threshold=5] - 接近限制时间的阈值（分钟）
 * @returns {Promise<boolean>} - 如果处于限制时间内或即将进入限制时间，则返回 true，否则返回 false
 */
async function isTimeRestricted(timeRule, threshold = 5) {
    if (!timeRule) return false;

    // 兼容中英文逗号、冒号
    const ruleClean = timeRule
        .replace(/，/g, ',')
        .replace(/：/g, ':');

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTotal = currentHour * 60 + currentMinute;

    for (const seg of ruleClean.split(',').map(s => s.trim())) {
        if (!seg) continue;

        let startStr, endStr;
        if (seg.includes('-')) {
            [startStr, endStr] = seg.split('-').map(s => s.trim());
        } else {
            startStr = endStr = seg.trim();
        }

        const parseTime = (str, isEnd) => {
            if (str.includes(':')) {
                const [h, m] = str.split(':').map(Number);
                return { h, m };
            }
            // 单独小时：start 8→8:00，end 8→次日边界前（即 8:59:59）
            const h = Number(str);
            return { h: isEnd ? h + 1 : h, m: 0 };
        };

        const start = parseTime(startStr, false);
        const end = parseTime(endStr, true);

        const startTotal = start.h * 60 + start.m;
        const endTotal = end.h * 60 + end.m;

        const effectiveEnd = endTotal >= startTotal ? endTotal : endTotal + 24 * 60;

        if (
            (currentTotal >= startTotal && currentTotal < effectiveEnd) ||
            (currentTotal + 24 * 60 >= startTotal && currentTotal + 24 * 60 < effectiveEnd)
        ) {
            log.warn("处于限制时间内");
            return true;
        }

        let nextStartTotal = startTotal;
        if (nextStartTotal <= currentTotal) nextStartTotal += 24 * 60;
        const waitMin = nextStartTotal - currentTotal;
        if (waitMin > 0 && waitMin <= threshold) {
            log.warn(`接近限制时间，等待 ${waitMin} 分钟`);
            await genshin.tpToStatueOfTheSeven();
            await sleep(waitMin * 60 * 1000);
            return true;
        }
    }

    log.info("不处于限制时间");
    return false;
}

/**
 * 通用找图/找RO并可选点击（支持单图片文件路径、单RO、图片文件路径数组、RO数组）
 * @param {string|string[]|RecognitionObject|RecognitionObject[]} target
 * @param {boolean}  [doClick=true]                是否点击
 * @param {number}   [timeout=3000]                识别时间上限（ms）
 * @param {number}   [interval=50]                 识别间隔（ms）
 * @param {number}   [retType=0]                   0-返回布尔；1-返回 Region 结果
 * @param {number}   [preClickDelay=50]            点击前等待
 * @param {number}   [postClickDelay=50]           点击后等待
 * @returns {boolean|Region}  根据 retType 返回是否成功或最终 Region
 */
async function findAndClick(target,
    doClick = true,
    timeout = 3000,
    interval = 50,
    retType = 0,
    preClickDelay = 50,
    postClickDelay = 50) {
    try {
        // 1. 统一转成 RecognitionObject 数组
        let ros = [];
        if (Array.isArray(target)) {
            ros = target.map(t =>
                (typeof t === 'string')
                    ? RecognitionObject.TemplateMatch(file.ReadImageMatSync(t))
                    : t
            );
        } else {
            ros = [(typeof target === 'string')
                ? RecognitionObject.TemplateMatch(file.ReadImageMatSync(target))
                : target];
        }

        const start = Date.now();
        let found = null;

        while (Date.now() - start <= timeout) {
            try { await sleep(1); } catch (error) { break; }
            // 依次尝试每一个 ro
            for (const ro of ros) {
                const res = (await getGameRegion()).find(ro);
                if (!res.isEmpty()) {          // 找到
                    found = res;
                    if (doClick) {
                        await sleep(preClickDelay);
                        res.click();
                        await sleep(postClickDelay);
                    }
                    break;                     // 成功即跳出 for
                }
            }
            if (found) break;                  // 成功即跳出 while
            await sleep(interval);                 // 没找到时等待
        }

        // 3. 按需返回
        return retType === 0 ? !!found : (found || null);

    } catch (error) {
        log.error(`执行通用识图时出现错误：${error.message}`);
        return retType === 0 ? false : null;
    }
}

/**
 * 获取游戏区域截图，根据时间间隔决定是否重新捕获
 * 
 * @param {number} [minInterval=17] - 最小截图间隔（毫秒），默认17ms（约60fps）
 * @param {boolean} [asyncDispose=false] - 是否异步释放旧截图，默认false
 * @returns {Promise<Object>} 游戏区域截图对象
 * 
 * @description
 * 使用 gameRegionManager 对象管理以下属性：
 * - cache: 缓存队列，保存近5张截图
 * - lastCapture: 上一次捕获游戏区域的时间戳
 * - isDisposing: 标记是否正在释放旧截图，用于安全锁
 * - isCapturing: 标记是否正在执行截图操作，用于全局锁
 */
async function getGameRegion(minInterval = 17, asyncDispose = false) {
    async function disposeOldGameRegion() {
        gameRegionManager.isDisposing = true;
        try {
            // 当缓存队列超过GAME_REGION_CACHE_SIZE个时，销毁最旧的截图
            while (gameRegionManager.cache.length > GAME_REGION_CACHE_SIZE) {
                const oldestRegion = gameRegionManager.cache.shift();
                if (oldestRegion) {
                    oldestRegion.dispose();
                }
            }
        } catch (error) {
            log.error(`释放旧游戏区域截图失败: ${error.message}`);
        } finally {
            gameRegionManager.isDisposing = false;
        }
    }

    // 等待其他任务完成截图
    while (gameRegionManager.isCapturing) {
        await sleep(1);
    }

    gameRegionManager.isCapturing = true;
    try {
        if (new Date() - gameRegionManager.lastCapture >= minInterval || gameRegionManager.cache.length === 0) {
            while (gameRegionManager.isDisposing) {
                await sleep(1);
            }
            gameRegionManager.lastCapture = new Date();
            const newRegion = captureGameRegion();
            gameRegionManager.cache.push(newRegion);

            // 根据参数决定是否等待释放完成
            if (asyncDispose) {
                disposeOldGameRegion();
            } else {
                await disposeOldGameRegion();
            }
        }
    } catch (error) {
        log.error(`获取游戏区域截图失败: ${error.message}`);
    } finally {
        gameRegionManager.isCapturing = false;
        // 返回最新的截图
        return gameRegionManager.cache[gameRegionManager.cache.length - 1];
    }
}
