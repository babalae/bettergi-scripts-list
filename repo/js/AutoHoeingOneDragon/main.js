// 本轮生效的组内配置不回写 BGI，避免把最后一组的覆盖值变成默认值。
let accountName;
let runSettings;
let pickup_Mode;
let dumpers;
let findFInterval;
let checkDelay;
let rollingDelay;
let pickupDelay;
let timeMove;
let timeMoveUp;
let timeMoveDown;
let validateTeamMembers;
let activeAutoPick;
const templateCache = new Map();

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
let routeCatalog;
let routeIndex;
let routeIndexDirty = false;
const ROUTE_INDEX_PATH = "assets/routeIndex.json";
let progressWindow; // 首次显示时创建，关闭或异常后置空，本次运行不再打开。
const HTML_CONFIG_ID = "auto-hoeing-config";
const HTML_CONFIG_PATH = "assets/config.html";
const FORBIDDEN_ROUTE_KEYWORDS = ['莫酱', '汐酱'];
const NATIVE_GROUPS = ["路径组一", "路径组二", "路径组三", "路径组四", "路径组五", "路径组六", "路径组七", "路径组八", "路径组九", "路径组十"];
const THEMES = ["浅蓝", "粉红", "深灰", "绿色"];
const SORT_MODES = ["原文件顺序", "效率降序", "高收益优先"];
const PICKUP_MODES = ["模板匹配拾取，拾取狗粮和怪物材料", "模板匹配拾取，只拾取狗粮", "bgi原版拾取", "不拾取任何物品"];
const SHARED_DEFAULTS = {
    targetEliteNum: "400", targetMonsterNum: "2000", priorityTags: "", excludeTags: "蕈兽，传奇，狭窄地形",
    efficiencyIndex: "0.25", curiosityFactor: "0", ignoreRate: "-1"
};
const GROUP_DEFAULTS = {
    partyName: "", validateTeamMembers: "", activeDumperMode: "", sortMode: SORT_MODES[2], pickup_Mode: PICKUP_MODES[0],
    timeRule: "", eatBuff: "", detectHealthBar: "0", detectRevival: "0", onlyRelatedItems: false
};
const SCRIPT_DEFAULTS = {
    ...GROUP_DEFAULTS, disableAsync: false, disableSecondCheck: false, findFInterval: "100", pickupDelay: "50",
    rollingDelay: "32", timeMove: "1000", enableCoordCheck: false, logMonsterCount: false,
    useCrystalflyCatcher: "", targetMonsters: ""
};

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
    loadRouteFailures();
    localeTimeSupported = await checkLocaleTimeSupport();
    const debug = settings.operationMode === "调试路线分配";
    const panel = !debug && String(settings.openHtmlConfig).toLowerCase() !== "false";
    const initial = settings.accountName || "默认账户";
    const session = await loadAccount(initial, false, panel);
    if (panel) {
        if (!await openHoeingHtmlConfigPanel(session)) return;
    } else {
        await saveAccount(session, session.profile, false);
    }

    accountName = session.account;
    const profile = session.profile;
    if (!hasScriptSettings() && !debug && profile.mode !== "target") {
        log.warn("请先在 BGI 打开并保存自定义配置，以便保留当前脚本项的设置");
        await sleep(10000);
    }
    await rotateWarnIfAccountEmpty();
    const ids = profile.mode === "target" ? ["rest"] : profile.order.filter(id => profile.enabled.includes(id));
    if (!debug && !ids.length) {
        log.info("当前没有勾选可执行的路径组，本次不跑图");
        return;
    }

    // 本次启动只做一次正式选线。所有组共用路线对象和断点，不随组间历史变化重算。
    const records = await readRouteRecords(accountName);
    const result = await planRoutes(profile, records, false);
    pathings = result.routes;
    const loaded = new Set(pathings.map(p => p.fileName));
    unloadedRouteRecords = records.filter(record => !loaded.has(record.fileName));
    if (debug) {
        await printGroupSummary(result.gain, profile);
        log.info("开始复制并输出地图追踪文件\n请前往js文件夹查看");
        log.info('交互或拾取："调试路线分配"');
        await copyPathingsByGroup(pathings);
        await updateRecords(pathings, accountName);
        return;
    }

    await loadBlacklist();
    await updateRecords(pathings, accountName);
    try {
        for (const id of ids) {
            const routes = pathings.filter(p => p.selected && p.group === id);
            if (!routes.length) continue;
            const prefs = groupPreferences(profile, id);
            if (profile.mode !== "target") sortGroupRoutes(routes, prefs.sortMode);
            const first = await prepareFirstRoute(routes);
            if (!first || await isTimeRestricted(prefs.timeRule, Math.ceil(first.t / 40))) continue;
            if (!await startPathGroup(prefs)) return;
            if (!await processPathingsByGroup(routes, id, profile)) return;
        }
    } finally {
        closeProgressWindow();
    }
})();

/* ========================= ① 启动与配置 ========================= */

function tagList(value) {
    return String(value ?? "").split("，").map(item => item.trim()).filter(Boolean);
}

function groupNumber(id) {
    return id === "rest" ? 1 : Number(id.slice(1));
}

function groupPreferences(profile, id) {
    return profile.mode === "target" ? profile.prefs : { ...profile.prefs, ...profile.overrides[id] };
}

// BGI 的 settings 为宿主对象，只按字段读取，不能直接展开或序列化。
function settingValues(source, defaults) {
    const result = {};
    for (const key of Object.keys(defaults)) {
        const value = source[key] ?? defaults[key];
        result[key] = typeof defaults[key] === "boolean" ? value === true || value === "true" : String(value);
    }
    return result;
}

function nativeSharedConfig(source) {
    const groups = [];
    for (let slot = 2; slot <= 10; slot++) {
        const tags = source[`tagsForGroup${slot}`] ?? "";
        if (typeof tags !== "string") throw new Error(`路径组 ${slot} 标签格式有误`);
        if (tagList(tags).length) groups.push({ id: `g${slot}`, tags });
    }
    return { schemaVersion: 2, htmlShared: false, nextId: 11, groups, ...settingValues(source, SHARED_DEFAULTS) };
}

function validateSharedConfig(config) {
    const invalid = () => { throw new Error("账户选线配置无效，请检查目标、分组标签和分组编号"); };
    if (!config || typeof config !== "object" || Array.isArray(config)) invalid();
    if (config.schemaVersion !== undefined && config.schemaVersion !== 2) throw new Error("不支持的账户配置版本，请检查脚本版本");
    for (const key of Object.keys(SHARED_DEFAULTS)) {
        const value = config[key];
        if (key === "priorityTags" || key === "excludeTags") {
            if (typeof value !== "string") invalid();
        } else if (!["number", "string"].includes(typeof value) || !Number.isFinite(Number(value))) invalid();
    }
    if (config.schemaVersion === undefined) {
        // 旧版只会写入共享字段和九个固定槽位。空对象、残缺文件不能当作默认配置迁移。
        for (let slot = 2; slot <= 10; slot++) if (typeof config[`tagsForGroup${slot}`] !== "string") invalid();
        return;
    }
    if (typeof config.htmlShared !== "boolean" || !Array.isArray(config.groups) ||
        !Number.isSafeInteger(config.nextId) || config.nextId < 11) invalid();
    const ids = new Set();
    for (const group of config.groups) {
        if (!group || typeof group.tags !== "string" || !tagList(group.tags).length ||
            !validGroupId(group.id) || group.id === "rest" || ids.has(group.id) || groupNumber(group.id) >= config.nextId) invalid();
        ids.add(group.id);
    }
}

function validGroupId(id) {
    return typeof id === "string" && (id === "rest" || /^g(?:[2-9]|10)$/.test(id) ||
        (/^u[1-9]\d+$/.test(id) && groupNumber(id) >= 11 && Number.isSafeInteger(groupNumber(id))));
}

function checkKeywords(config) {
    const word = FORBIDDEN_ROUTE_KEYWORDS.find(value => JSON.stringify(config).includes(value));
    if (word) throw new Error(`路线选择与分组配置中包含关键词（${word}），强制终止！`);
}

async function readSharedConfig(account) {
    const path = `settings/${account}.json`;
    const config = await readAccountJson(path);
    if (config === undefined) return;
    validateSharedConfig(config);
    if (config.schemaVersion === 2) return config;
    const migrated = nativeSharedConfig(config);
    checkKeywords(migrated);
    await writeTextChecked(path, JSON.stringify(migrated, null, 2));
    return migrated;
}

function validateRunPlan(run) {
    const invalid = () => { throw new Error("路径组执行安排损坏，已停止以免误跑其他组"); };
    if (!run || !Array.isArray(run.order) || !Array.isArray(run.enabled) || !run.overrides ||
        typeof run.overrides !== "object" || Array.isArray(run.overrides)) invalid();
    const ids = new Set(run.order);
    if (!ids.has("rest") || ids.size !== run.order.length || !run.order.every(validGroupId) ||
        !run.enabled.every(id => ids.has(id)) || new Set(run.enabled).size !== run.enabled.length) invalid();
    for (const [id, values] of Object.entries(run.overrides)) {
        if (!ids.has(id) || !values || typeof values !== "object" || Array.isArray(values)) invalid();
        for (const [key, value] of Object.entries(values)) {
            if (!Object.prototype.hasOwnProperty.call(GROUP_DEFAULTS, key) ||
                typeof value !== typeof GROUP_DEFAULTS[key]) invalid();
        }
        if (values.pickup_Mode !== undefined && !PICKUP_MODES.includes(values.pickup_Mode)) invalid();
        if (values.sortMode !== undefined && !SORT_MODES.includes(values.sortMode)) invalid();
    }
}

// 只为实际编辑过执行安排的账户保存一项。无此项时继续跟随原生 groupIndex。
function readRunPlans() {
    if (!settings.pathGroupRun) return [];
    try {
        const plans = JSON.parse(settings.pathGroupRun);
        if (Array.isArray(plans) && plans.every(item => typeof item?.account === "string" && item.managed === true) &&
            new Set(plans.map(item => item.account.toLowerCase())).size === plans.length) return plans;
    } catch { /* 不用默认值覆盖损坏的执行安排 */ }
    throw new Error("无法读取本脚本项的路径组执行安排，请检查 pathGroupRun");
}

function adaptRunPlan(run, groups, original) {
    // 新组按创建编号追加。分配顺序由 groups 单独维护，不能据此推断用户调整了执行顺序。
    const ids = new Set(["rest", ...groups.map(g => g.id).sort((a, b) => groupNumber(a) - groupNumber(b))]);
    const order = [...new Set([...(run?.order || []).filter(id => ids.has(id)), ...ids])];
    const enabled = (run ? run.enabled : [original]).filter(id => ids.has(id));
    const overrides = Object.fromEntries(Object.entries(run?.overrides || {}).filter(([id]) => ids.has(id)));
    return { order, enabled, overrides };
}

function accountNames(current) {
    const accounts = new Map();
    for (const dir of ["settings", "records", "blacklists"]) {
        if (!file.IsFolder(dir)) continue;
        for (const path of file.ReadPathSync(dir)) {
            if (file.IsFolder(path) || !/\.json$/i.test(path)) continue;
            const name = path.split(/[\\/]/).pop().slice(0, -5);
            if (!htmlConfigAccountError(name)) accounts.set(name.toLowerCase(), name);
        }
    }
    for (const { account } of readRunPlans()) accounts.set(account.toLowerCase(), account);
    accounts.set(current.toLowerCase(), current);
    return [...accounts.values()];
}

async function assertNewAccount(account) {
    if (accountNames(settings.accountName || "默认账户").some(name => name.toLowerCase() === account.toLowerCase())) {
        throw new Error("此账户已存在，请从列表切换");
    }
    // 目录枚举失败与空目录的返回值相同。新增前再逐个核对目标文件，不能用空名单或空记录覆盖旧账户。
    for (const dir of ["settings", "records", "blacklists"]) {
        if (await readAccountJson(`${dir}/${account}.json`) !== undefined) throw new Error("此账户已有数据，请从列表切换");
    }
}

async function loadAccount(account, create, panel) {
    const error = htmlConfigAccountError(account);
    if (error) throw new Error(error);
    if (create) await assertNewAccount(account);
    const saved = create ? undefined : await readSharedConfig(account);
    const index = NATIVE_GROUPS.indexOf(settings.groupIndex || NATIVE_GROUPS[0]);
    if (index < 0) throw new Error("BGI 的原生路径组选择无效");
    const original = index ? `g${index + 1}` : "rest";
    const current = (settings.accountName || "默认账户").toLowerCase() === account.toLowerCase();
    const fromNative = current && settings.groupIndex === NATIVE_GROUPS[0] && !saved?.htmlShared && !create;
    const shared = fromNative ? nativeSharedConfig(settings) : saved || nativeSharedConfig({});
    const stored = readRunPlans().find(item => item.account.toLowerCase() === account.toLowerCase());
    if (stored) validateRunPlan(stored);
    const prefs = { ...settingValues(settings, SCRIPT_DEFAULTS), ...settingValues(shared, SHARED_DEFAULTS),
        routeFailureLimit: String(parseNonNegativeIntegerSetting(settings.routeFailureLimit)) };
    if (!PICKUP_MODES.includes(prefs.pickup_Mode)) prefs.pickup_Mode = PICKUP_MODES[0];
    if (!SORT_MODES.includes(prefs.sortMode)) prefs.sortMode = SORT_MODES[2];
    const profile = {
        // 原生组一只同步选线和固定槽位，不能重置账户已经分配过的组编号。
        prefs, original, groups: shared.groups, nextId: saved?.nextId ?? shared.nextId,
        htmlShared: create || shared.htmlShared, managed: !!stored, ...adaptRunPlan(stored, shared.groups, original),
        theme: THEMES.includes(settings.htmlTheme) ? settings.htmlTheme : "浅蓝",
        mode: settings.operationMode === "启用仅指定怪物模式" ? "target" : "normal",
        missing: !saved && !create && index > 0,
        blocked: [...routeFailures.values()].filter(entry => entry.blocked).map(entry => entry.path),
        itemBlocks: []
    };
    if (panel && !create) {
        try {
            profile.itemBlocks = await readItemBlacklist(account);
        } catch (err) {
            profile.itemError = err.message;
        }
    }
    return { account, saved, create, profile, sharedWritten: false };
}

function sameRunPlan(left, right) {
    const signature = plan => JSON.stringify([plan.order, [...plan.enabled].sort(),
        Object.keys(plan.overrides).sort().map(id => [id, Object.entries(plan.overrides[id]).sort()])]);
    return signature(left) === signature(right);
}

function sameSharedRules(left, right) {
    const signature = plan => JSON.stringify([
        Object.keys(SHARED_DEFAULTS).map(key => key === "priorityTags" || key === "excludeTags"
            ? tagList(plan.prefs[key]) : parseNumericSetting(plan.prefs[key], Number(SHARED_DEFAULTS[key]))),
        plan.groups.map(g => [g.id, tagList(g.tags)])
    ]);
    return signature(left) === signature(right);
}

function validateDraft(session, draft) {
    const base = session.profile;
    validateRunPlan(draft);
    const error = () => { throw new Error("配置不完整，请检查分组和运行参数"); };
    if (!["normal", "target"].includes(draft.mode) || !THEMES.includes(draft.theme) ||
        !Array.isArray(draft.groups) || !draft.prefs || !Array.isArray(draft.blocked) || !Array.isArray(draft.itemBlocks)) error();
    const ids = new Set(draft.order);
    if (draft.groups.length !== ids.size - 1 || !Number.isSafeInteger(draft.nextId) || draft.nextId < base.nextId) error();
    for (const g of draft.groups) {
        if (!g || g.id === "rest" || !ids.delete(g.id) || typeof g.tags !== "string" ||
            (!base.groups.some(old => old.id === g.id) && groupNumber(g.id) < base.nextId) || groupNumber(g.id) >= draft.nextId) error();
    }
    const prefs = draft.prefs;
    for (const key of Object.keys(base.prefs)) {
        if (typeof prefs[key] !== typeof base.prefs[key]) error();
    }
    if (!PICKUP_MODES.includes(prefs.pickup_Mode) || !SORT_MODES.includes(prefs.sortMode)) error();
    if (!draft.blocked.every(path => base.blocked.includes(path)) || !draft.itemBlocks.every(item => typeof item === "string")) error();
    if (draft.mode === "target" && !tagList(prefs.targetMonsters).length) throw new Error("仅指定怪物模式必须填写目标怪物");
    if (!/^\d+$/.test(prefs.routeFailureLimit) || !Number.isSafeInteger(Number(prefs.routeFailureLimit))) {
        throw new Error("连续失败次数必须是非负整数");
    }
    if (draft.order.some(id => groupPreferences(draft, id).pickup_Mode.includes("模板匹配")) &&
        !(Number(prefs.findFInterval) >= 16 && Number(prefs.findFInterval) <= 200)) throw new Error("识别间隔必须在 16 到 200 毫秒之间");
    if (!sameSharedRules(base, draft)) {
        for (const key of ["targetEliteNum", "targetMonsterNum"]) {
            if (!Number.isSafeInteger(Number(prefs[key])) || Number(prefs[key]) < 0) throw new Error("总目标应为非负整数");
        }
        if (Number(prefs.efficiencyIndex) < 0 || Number(prefs.curiosityFactor) < 0 || Number(prefs.curiosityFactor) > 1) {
            throw new Error("请检查高级选线参数");
        }
    }
}

async function saveAccount(session, draft, panel) {
    const { account, profile: base, saved } = session;
    if (panel) validateDraft(session, draft);
    const changed = !sameSharedRules(base, draft);
    const htmlShared = base.htmlShared || changed;
    const nextId = Math.max(changed ? draft.nextId : base.nextId, saved?.nextId || 11);
    const shared = { schemaVersion: 2, htmlShared, nextId,
        groups: draft.groups.map(({ id, tags }) => ({ id, tags })), ...settingValues(draft.prefs, SHARED_DEFAULTS) };
    // 名单写入失败后仍可编辑。即使用户改回打开时的值，也要与已落盘的分组配置比较。
    const saveRules = session.create || changed || session.sharedWritten ||
        (draft.mode !== "target" && settings.groupIndex === NATIVE_GROUPS[0] && !htmlShared);
    if (base.missing && !changed && draft.mode !== "target") {
        throw new Error("同账户没有可用的分组配置，请先运行路径组一，或在面板中配置选线与分组");
    }
    if (saveRules || draft.mode !== "target") {
        validateSharedConfig(shared);
        checkKeywords(shared);
    }
    const initial = adaptRunPlan(base, shared.groups, base.original);
    const localChange = !sameRunPlan(initial, draft);
    const plans = readRunPlans();
    const sameAccount = plan => plan.account.toLowerCase() === account.toLowerCase();
    const was = plans.find(sameAccount);
    const run = { account, managed: true, order: draft.order, enabled: draft.enabled, overrides: draft.overrides };
    const writeRun = (base.managed || localChange) && (!was || !sameRunPlan(was, run));
    const writeItems = JSON.stringify(base.itemBlocks) !== JSON.stringify(draft.itemBlocks);
    const writeShared = saveRules && JSON.stringify(shared) !== JSON.stringify(saved);
    if (session.create) await assertNewAccount(account);
    if (writeItems) {
        if (base.itemError) throw new Error(base.itemError);
        const original = await readItemBlacklist(account);
        if (JSON.stringify(original) !== JSON.stringify(base.itemBlocks)) throw new Error("拾取黑名单已更改，请重新打开面板");
    }
    const sharedPath = `settings/${account}.json`;
    if (panel && (writeShared || session.sharedWritten) &&
        JSON.stringify(await readAccountJson(sharedPath)) !== JSON.stringify(saved)) {
        throw new Error("账户配置已更改，请重新打开面板");
    }
    if (writeShared) {
        await writeTextChecked(sharedPath, JSON.stringify(shared, null, 2));
        session.saved = shared;
        session.sharedWritten = true;
        session.create = false;
    }
    if (writeItems) {
        try {
            await writeTextChecked(`blacklists/${account}.json`, JSON.stringify([...new Set(draft.itemBlocks)], null, 2));
        } catch (error) {
            throw new Error((session.sharedWritten ? "分组配置已保存，但拾取黑名单未保存。" : "") + error.message);
        }
    }
    if (writeRun) settings.pathGroupRun = JSON.stringify([...plans.filter(plan => !sameAccount(plan)), run]);
    if (panel) {
        const switching = account !== (settings.accountName || "默认账户");
        // 切回仍由原生组一管理的账户时恢复它自己的字段，下一次启动不能把上一个账户的规则同步过来。
        if (switching && !htmlShared && base.original === "rest") {
            for (const key of Object.keys(SHARED_DEFAULTS)) settings[key] = shared[key];
            for (let slot = 2; slot <= 10; slot++) {
                settings[`tagsForGroup${slot}`] = shared.groups.find(g => g.id === `g${slot}`)?.tags || "";
            }
        }
        if (switching) settings.accountName = account;
        for (const key of Object.keys(SCRIPT_DEFAULTS)) {
            if (draft.prefs[key] !== base.prefs[key]) settings[key] = draft.prefs[key];
        }
        if (draft.theme !== base.theme) settings.htmlTheme = draft.theme;
        if (draft.mode !== base.mode) settings.operationMode = draft.mode === "target" ? "启用仅指定怪物模式" : "运行锄地路线";
        applyRouteFailureSettings(Number(draft.prefs.routeFailureLimit), base.blocked.filter(path => !draft.blocked.includes(path)));
    }
    session.profile = draft;
}

// 各组的伴随任务已在 runPath 内全部结束。BGI 清空后要重新启动全部所需触发器。
async function startPathGroup(prefs) {
    runSettings = { ...prefs, detectRevival: parseNonNegativeIntegerSetting(prefs.detectRevival),
        detectHealthBar: parseNonNegativeIntegerSetting(prefs.detectHealthBar) };
    validateTeamMembers = tagList(prefs.validateTeamMembers);
    dumpers = tagList(prefs.activeDumperMode).map(item => {
        const num = Number(item);
        return [1, 2, 3, 4].includes(num) ? { type: "number", value: num }
            : isNaN(num) ? { type: "name", value: item } : null;
    }).filter(Boolean);
    pickup_Mode = prefs.pickup_Mode;
    const autoPick = pickup_Mode === "bgi原版拾取";
    findFInterval = Math.max(16, Math.min(200, parseNumericSetting(prefs.findFInterval, 100)));
    checkDelay = Math.round(findFInterval / 2);
    rollingDelay = autoPick ? 160 : parseNumericSetting(prefs.rollingDelay, 32);
    pickupDelay = parseNumericSetting(prefs.pickupDelay, 100);
    timeMove = parseNumericSetting(prefs.timeMove, 1000);
    timeMoveUp = Math.round(timeMove * 0.45);
    timeMoveDown = Math.round(timeMove * 0.55);

    if (activeAutoPick !== undefined && activeAutoPick !== autoPick) {
        dispatcher.ClearAllTriggers();
        activeAutoPick = undefined;
    }
    if (prefs.disableAsync) {
        if (!await switchPartyIfNeeded(prefs.partyName)) return false;
        targetItems = await groupTemplates();
    } else {
        const [team, templates] = await Promise.all([switchPartyIfNeeded(prefs.partyName), groupTemplates()]);
        if (!team) return false;
        targetItems = templates;
    }
    if (activeAutoPick === undefined) {
        dispatcher.AddTrigger(new RealtimeTimer("AutoSkip"));
        if (autoPick) dispatcher.AddTrigger(new RealtimeTimer("AutoPick"));
        activeAutoPick = autoPick;
    }
    return true;
}

async function groupTemplates() {
    if (!pickup_Mode.includes("模板匹配")) return null;
    if (!templateCache.has(pickup_Mode)) templateCache.set(pickup_Mode, await loadTargetItems());
    const templates = templateCache.get(pickup_Mode);
    // 上一组可能只启用了相关怪物材料。恢复后，本组重新按路线筛选。
    for (const item of templates) item.enabled = true;
    return templates;
}

/* ========================= HTML 配置面板 ========================= */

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
                const path = relativeFailureRoutePath(entry.path);
                routeFailures.set(path.toLowerCase(), { path, count: entry.count, blocked: entry.blocked === true });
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
    if (typeof rawAccount !== "string" || !rawAccount.trim()) return "账户名称不能为空";
    const value = rawAccount;
    if (value === "." || value === ".." || /[\\/:*?"<>|\x00-\x1f]/.test(value) || /[. ]$/.test(value) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(value)) {
        return "账户名称不能包含路径符号、控制字符或 Windows 文件名保留名称";
    }
    return "";
}

function appendMonsterDropTags(tags, monster) {
    if (!Array.isArray(monster.item)) return;
    for (const item of monster.item) {
        if (typeof item === "string" && item.trim()) tags.push(item.trim());
    }
}

// BGI 普通读取失败和空文件都返回空串。仅在回调明确报告文件或目录不存在时初始化。
async function readAccountJson(path) {
    let readError;
    const raw = await file.readText(path, error => { readError = error; });
    if (readError) {
        if (/^System\.IO\.(FileNotFoundException|DirectoryNotFoundException):/.test(readError)) return undefined;
        throw new Error(`无法读取 ${path}，请检查文件占用和访问权限`);
    }
    if (!raw || !raw.trim()) throw new Error(`${path} 为空`);
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        throw new Error(`${path} 不是有效的 JSON`);
    }
    return data;
}

async function readAccountArray(path) {
    const data = await readAccountJson(path);
    if (data === undefined) return [];
    if (!Array.isArray(data)) throw new Error(`${path} 的内容应为数组`);
    return data;
}

async function readItemBlacklist(account) {
    const items = await readAccountArray(`blacklists/${account}.json`);
    if (items.some(item => typeof item !== "string")) throw new Error("物品黑名单应为字符串数组");
    return [...new Set(items)];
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

// 未打开过原生配置的脚本项可能只有宿主的临时 settings，结束时不能持久化。
function hasScriptSettings() {
    return ["groupIndex", "operationMode", "accountName", "openHtmlConfig", "pathGroupRun", "htmlTheme",
        "routeFailureLimit", "routeFailureState", ...Object.keys(SHARED_DEFAULTS), ...Object.keys(SCRIPT_DEFAULTS)]
        .some(key => settings[key] != null);
}

async function buildHtmlRoutePreview(profile, records) {
    const { routes, gain, elite, monster } = await planRoutes(profile, records, true);
    if (profile.mode !== "target") {
        const bins = new Map();
        for (const p of routes) {
            if (!p.selected) continue;
            if (!bins.has(p.group)) bins.set(p.group, []);
            bins.get(p.group).push(p);
        }
        for (const [id, items] of bins) {
            sortGroupRoutes(items, groupPreferences(profile, id).sortMode);
            items.forEach((route, rank) => { route.rank = rank; });
        }
    }
    return {
        gain, elite, monster,
        routes: routes.map(p => ({
            group: p.group, rank: p.rank, e: p.e, t: p.t, tags: p.tags, blocked: p.blocked,
            selected: !!p.selected, noSand: p.noSand, excluded: p.excluded
        }))
    };
}

async function accountView(session) {
    const { account, profile } = session;
    const catalog = await getRouteCatalog();
    const records = session.create ? [] : await readHtmlRouteRecords(account);
    session.records = records;
    const byName = new Map(records.map(r => [r.fileName, r]));
    const names = new Set(catalog.map(p => p.fileName));
    const history = catalog.map(p => {
        const record = byName.get(p.fileName);
        const time = new Date(record?.cdTime ?? 0);
        return { raw: (record?.records || []).slice(0, RUN_RECORD_LIMIT).reverse(), items: record?.items || [],
            cd: Number.isFinite(time.getTime()) ? time.toISOString() : "" };
    });
    return {
        account, profile, history, create: session.create,
        stale: records.filter(r => !names.has(r.fileName)).length,
        recordError: lastFileErrors.previewRecords?.account === account ? lastFileErrors.previewRecords.message : "",
        preview: await buildHtmlRoutePreview(profile, records)
    };
}

async function collectHoeingHtmlModel(session) {
    const routes = await getRouteCatalog();
    const templates = await readFolder("assets/targetItems", "png");
    return {
        ...await accountView(session),
        initialized: hasScriptSettings(),
        accounts: accountNames(session.account),
        blockedRoutes: [...routeFailures.values()].filter(entry => entry.blocked),
        routes: routes.map(p => ({ fullPath: p.fullPath.replace(/\\/g, "/"), fileName: p.fileName,
            relativePath: p.relativePath, m: p.m, monsterInfo: p.monsterInfo, description: p.description })),
        keywords: buildHtmlRouteKeywords(routes),
        itemCatalog: templates.map(item => [item.fileName.replace(/\.png$/i, ""),
            item.fullPath.includes("怪物掉落材料") ? "怪物材料" : "其他", item.folderPathArray.slice(2).join("/")])
    };
}

function defaultHoeingCdTime() {
    const date = new Date(0);
    return localeTimeSupported === false ? date.toISOString() : date.toLocaleString();
}

async function refreshHoeingRecords(account, mode) {
    const cached = await getRouteCatalog();
    if (!cached.length) throw new Error("未读取到有效路线，已取消记录操作");
    const existing = await readRouteRecords(account);
    const recordMap = new Map((mode === "clearHistory" ? [] : existing).map(record => [record.fileName, record]));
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

async function openHoeingHtmlConfigPanel(session) {
    if (typeof htmlMask === "undefined") {
        log.error("当前 BetterGI 未提供 HTML 配置面板能力，请升级到 0.62.0 或更高版本");
        return false;
    }
    let windowId;
    try {
        const model = await collectHoeingHtmlModel(session);
        await genshin.returnMainUi();
        windowId = htmlMask.show(HTML_CONFIG_PATH, HTML_CONFIG_ID);
        htmlMask.setClickThrough(windowId, false);
        htmlMask.send(windowId, "/init", JSON.stringify(model));
        while (htmlMask.exists(windowId)) {
            await sleep(1);
            const raw = await htmlMask.receive(windowId, 500);
            if (!raw) continue;
            let message;
            try { message = JSON.parse(raw); } catch { continue; }
            const { url, requestId, data } = message;
            if (url === "/cancel") return false;
            const respond = value => htmlMask.respond(windowId, requestId, JSON.stringify(value));
            try {
                if (url === "/account") {
                    const create = data.create === true;
                    if (!create && !model.accounts.includes(data.account)) throw new Error("请选择已有账户");
                    const next = await loadAccount(data.account, create, true);
                    const view = await accountView(next);
                    Object.assign(session, next);
                    respond({ ok: true, view });
                } else if (data?.account !== session.account) {
                    throw new Error("账户已经切换，请重新操作");
                } else if (url === "/preview") {
                    respond({ ok: true, preview: await buildHtmlRoutePreview(data.profile, session.records) });
                } else if (url === "/refresh-records") {
                    if (session.create) throw new Error("请先保存新增账户");
                    if (!["clearHistory", "resetCd"].includes(data.mode)) throw new Error("未知的记录操作");
                    await refreshHoeingRecords(session.account, data.mode);
                    respond({ ok: true, view: await accountView(session) });
                } else if (url === "/save") {
                    if (!model.initialized && (session.create || session.account !== model.account ||
                        JSON.stringify(data.profile) !== JSON.stringify(session.profile))) {
                        throw new Error("当前脚本项尚未初始化，请取消本次运行，先在 BGI 打开一次自定义配置后再编辑");
                    }
                    await saveAccount(session, data.profile, true);
                    respond({ ok: true });
                    await sleep(80);
                    return true;
                } else {
                    throw new Error("未知面板操作");
                }
            } catch (error) {
                respond({ ok: false, error: error.message });
            }
        }
        return false;
    } catch (error) {
        log.error(`HTML 配置面板运行失败：${error.message}`);
        return false;
    } finally {
        if (windowId && htmlMask.exists(windowId)) htmlMask.close(windowId);
    }
}

/* ========================= 路线进度浮窗 ========================= */

function createGroupProgress(routes, group, theme) {
    if (typeof htmlMask === "undefined" || progressWindow === null) return;
    const plan = routes.map(p => ({
        readyAt: new Date(p.cdTime).getTime(),
        seconds: Number.isFinite(p.t) && p.t > 0 ? p.t : DEFAULT_ROUTE_TIME_SECONDS
    }));
    let planned = 0, actual = 0;
    return {
        start(index, startedAt) {
            const route = routes[index - 1];
            const pace = planned > 0 ? actual / planned : 1;
            // 只在进入新路线时核一次后续冷却。序号和日志一致，估时不含仍在冷却的路线。
            let following = 0;
            for (let i = index; i < plan.length; i++) {
                if (!(plan[i].readyAt > startedAt)) following += plan[i].seconds;
            }
            return {
                visible: false, theme, group, index, total: routes.length, startedAt,
                routeName: route.fileName.replace(/\.json$/i, ""), description: route.description.trim(),
                currentSeconds: plan[index - 1].seconds * pace, followingSeconds: following * pace
            };
        },
        success(index, pathTime) {
            if (pathTime <= 0) return;
            planned += plan[index - 1].seconds;
            actual += pathTime / 1000;
        }
    };
}

function closeProgressWindow() {
    const id = progressWindow;
    progressWindow = null;
    if (!id) return;
    try { htmlMask.close(id); } catch { /* 宿主结束脚本时也会回收窗口。 */ }
}

function updateRouteProgress(progress, frame) {
    if (!progress || progressWindow === null) return;
    try {
        const visible = !!frame && frame.find(mainUIRo).isExist();
        if (visible === progress.visible) return;
        if (!progressWindow) {
            progressWindow = htmlMask.show("assets/progress.html", "auto-hoeing-progress") || null;
            if (!progressWindow) return;
            htmlMask.setClickThrough(progressWindow, true);
        }
        progress.visible = visible;
        htmlMask.send(progressWindow, "/progress", JSON.stringify(visible ? progress : { visible: false }));
    } catch (error) {
        closeProgressWindow();
        log.warn("路线进度浮窗已停用：" + error.message);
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

async function readRouteIndex() {
    let raw, readError;
    try {
        raw = await file.readText(ROUTE_INDEX_PATH, error => { readError = error; });
    } catch (error) {
        readError = error;
    }
    if (readError && !/^System\.IO\.(FileNotFoundException|DirectoryNotFoundException):/.test(readError)) {
        log.warn("无法读取内置路线索引，本次直接读取路线文件并跳过索引更新");
        return null;
    }
    try {
        const index = JSON.parse(raw);
        if (index && typeof index === "object" && !Array.isArray(index)) return index;
    } catch { /* 索引缺失或损坏时从实际读到的路线重建。 */ }
    log.warn("内置路线索引缺失或损坏，将从路线文件重建");
    return {};
}

function isCustomRoute(relativePath) {
    return /^0-保留[\\/]/.test(relativePath);
}

// 只比较原文件中的字段，不把怪物、掉落物或用户分组派生的标签写进索引。
function updateRouteIndex(fullPath, info) {
    const key = relativeFailureRoutePath(fullPath);
    if (!routeIndex || isCustomRoute(key) || Array.isArray(info)) return;
    const description = info.description ?? "";
    const tags = info.tags || [];
    if (typeof description !== "string" || !tags.every(tag => typeof tag === "string")) return;
    const old = routeIndex[key];
    if (old?.description === description && Array.isArray(old.tags) &&
        old.tags.length === tags.length && tags.every((tag, i) => tag === old.tags[i])) return;
    routeIndex[key] = { description, tags };
    routeIndexDirty = true;
}

async function saveRouteIndex() {
    if (!routeIndexDirty) return;
    routeIndexDirty = false;
    try {
        const lines = Object.keys(routeIndex).filter(key => !isCustomRoute(key)).sort()
            .map(key => "    " + JSON.stringify(key) + ": " + JSON.stringify(routeIndex[key]));
        await writeTextChecked(ROUTE_INDEX_PATH, "{\r\n" + lines.join(",\r\n") + "\r\n}\r\n");
    } catch {
        routeIndex = null;
        log.warn("内置路线索引写入失败，本次不再更新索引，路线仍可正常使用");
    }
}

async function readRouteFile(fullPath, content) {
    let route;
    try {
        route = JSON.parse(content ?? await file.readText(fullPath));
    } catch (error) {
        log.error(`读取或解析路线文件失败，跳过 ${fullPath}：${error.message}`);
        return null;
    }
    if (!route?.info || typeof route.info !== "object" || !Array.isArray(route.positions)) {
        log.error(`路线文件结构无效，跳过 ${fullPath}：缺少 info 或 positions`);
        return null;
    }
    if (route.info.tags !== undefined && !Array.isArray(route.info.tags)) {
        log.error(`路线文件标签格式无效，跳过 ${fullPath}：info.tags 必须为数组`);
        return null;
    }
    updateRouteIndex(fullPath, route.info);
    return route;
}

async function readRouteForRun(pathing) {
    if (pathing.source) return pathing.source;
    const route = await readRouteFile(pathing.fullPath);
    if (routeIndexDirty) await saveRouteIndex();
    // 浮窗使用实读说明，已经确定的选线、分组和估时不重算。
    if (route) pathing.description = typeof route.info.description === "string" ? route.info.description : "";
    return route;
}

// 时限判断可能回神像并等待。先确认首条原件可读，再判断时限、切队和启动触发器。
async function prepareFirstRoute(routes) {
    const now = Date.now();
    for (let i = 0; i < routes.length; i++) {
        const route = routes[i];
        if (new Date(route.cdTime).getTime() > now) continue;
        route.source = await readRouteForRun(route);
        if (route.source) return route;
        routes.splice(i--, 1); // 只从本组的局部列表移除，不覆盖完整路线表及历史。
    }
    return null;
}

// 共用一份无账户状态的路线元数据。切换账户、预览或正式选线时单独附加历史和分组标签。
async function getRouteCatalog() {
    if (routeCatalog) return routeCatalog;
    // 读取怪物信息
    const monsterInfoContent = await file.readText("assets/monsterInfo.json");
    monsterInfoObject = JSON.parse(monsterInfoContent);

    // 以实际目录决定路线和遍历顺序。内置索引只提供选线用的描述和标签。
    log.info("开始读取路径文件");
    const pathings = await readFolder("pathing", "json");
    routeIndex = await readRouteIndex();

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
    log.info("开始处理路线详细信息");
    // 遍历每个路径文件并处理
    for (const pathing of pathings) {
        index++;
        pathing.index = index;
        pathing.relativePath = relativeFailureRoutePath(pathing.fullPath);
        let info = isCustomRoute(pathing.relativePath) ? null : routeIndex?.[pathing.relativePath];
        if (typeof info?.description !== "string" ||
            !Array.isArray(info.tags) || !info.tags.every(tag => typeof tag === "string")) {
            // 未收录的路线按原文件解析，跑到这一条时复用读取结果。
            pathing.source = await readRouteFile(pathing.fullPath);
            if (!pathing.source) continue;
            info = pathing.source.info;
        }
        const description = typeof info.description === "string" ? info.description : "";
        pathing.tags = [...(info.tags || [])];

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

        pathing.description = description;
        // 去除重复标签
        pathing.tags = [...new Set(pathing.tags)];
        validPathings.push(pathing);
    }
    await saveRouteIndex(); // 批量补齐缺项，整份索引重建也只写一次。
    routeCatalog = validPathings;
    return routeCatalog;
}

function selectedTags(route) {
    const tags = route.tags.filter(tag => tag !== "小怪");
    if (route.e === 0 && !tags.includes("传奇") && !tags.includes("高危")) tags.push("小怪");
    return tags;
}

function matchingGroup(groups, tags) {
    return groups.find(g => g.tags.some(tag => tags.includes(tag)))?.id || "rest";
}

function sortGroupRoutes(routes, mode) {
    if (mode === "效率降序") {
        routes.sort((a, b) => b.E1 - a.E1 || b.E2 - a.E2);
    } else if (mode === "高收益优先") {
        routes.sort((a, b) => Number(b.tags.includes("高收益")) - Number(a.tags.includes("高收益")) ||
            a.fileName.localeCompare(b.fileName));
    } else {
        routes.sort((a, b) => a.fileName.localeCompare(b.fileName));
    }
}

async function planRoutes(profile, records, preview) {
    const { prefs } = profile;
    const routes = (await getRouteCatalog()).map(route => ({ ...route, tags: [...route.tags] }));
    initializeCdTime(routes, records, preview);
    const groups = profile.groups.map(group => ({ id: group.id, tags: tagList(group.tags) }));
    const allTags = [...new Set(groups.flatMap(g => g.tags))];
    const ignoreRate = parseNumericSetting(prefs.ignoreRate, -1);
    const curiosity = Math.max(0, Math.min(1, parseNumericSetting(prefs.curiosityFactor, 0)));
    const blocked = new Set(profile.blocked.map(path => path.toLowerCase()));
    const targets = tagList(prefs.targetMonsters);
    const priority = tagList(prefs.priorityTags), exclude = tagList(prefs.excludeTags);
    for (const p of routes) {
        const pool = p.records.filter(value => value > 0);
        while (pool.length < RUN_RECORD_LIMIT) pool.push(p.t * (1 - curiosity));
        const min = Math.min(...pool), max = Math.max(...pool);
        pool.splice(pool.indexOf(max), 1);
        pool.splice(pool.indexOf(min), 1);
        p.t = pool.reduce((a, b) => a + b, 0) / pool.length;
        const text = `${p.fullPath} ${p.description}`;
        p.blocked = blocked.has(p.relativePath.toLowerCase());
        if (profile.mode === "target") {
            p.selected = !p.blocked && targets.some(t => text.includes(t));
            if (p.selected) p.group = "rest";
            continue;
        }

        if (ignoreRate >= 0 && p.e > 0 && p.m / p.e > ignoreRate &&
            !["精英高收益", "高危", "传奇"].some(tag => p.tags.includes(tag))) {
            p.e = 0;
            p.mora_e = 0;
        }
        // 自定义标签在忽略比例之后、优先和排除之前补入。小怪标签在入选后重新判定。
        for (const tag of allTags) if (text.includes(tag) && !p.tags.includes(tag)) p.tags.push(tag);
        const names = Object.keys(p.monsterInfo);
        const matches = word => p.fullPath.includes(word) || p.tags.some(t => t.includes(word)) || names.some(n => n.includes(word));
        p.prioritized = priority.some(matches);
        p.excluded = exclude.some(matches);
        if (matches("沙暴")) {
            const id = matchingGroup(groups, selectedTags(p));
            p.noSand = !groupPreferences(profile, id).pickup_Mode.includes("模板匹配");
        }
        p.available = !p.blocked && !p.excluded && !p.noSand;
    }

    const { elite, monster } = routeSelectionTargets(prefs);
    let gain = 0;
    if (profile.mode === "target") {
        if (!preview) log.info(`目标怪物模式：共找到 ${routes.filter(p => p.selected).length} 条相关路线`);
    } else {
        gain = await findBestRouteGroups(routes, parseNumericSetting(prefs.efficiencyIndex, 0.25), elite, monster, preview);
        for (const route of routes) {
            if (route.selected) {
                route.tags = selectedTags(route);
                route.group = matchingGroup(groups, route.tags);
            } else {
                route.tags = route.tags.filter(tag => tag !== "小怪");
            }
        }
    }
    return { routes, gain, elite, monster };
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
async function findBestRouteGroups(pathings, efficiencyIndex, targetEliteNum, targetMonsterNum, preview) {
    if (!preview) log.info("开始根据配置寻找路线组合");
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
    if (preview) return totalGainCombined;
    let totalSelectedElites = 0, totalSelectedMonsters = 0, totalTimeCombined = 0;
    for (const p of pathings) {
        if (!p.selected) continue;
        totalSelectedElites += p.e;
        totalSelectedMonsters += p.m;
        totalTimeCombined += p.t;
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
        await sleep(WARNING_DISPLAY_DELAY_MS);
    }
    return totalGainCombined;
}

/* ========================= ③ 运行前配置与调试输出 =========================
 * 负责：调试路线分配与配置结果输出
 * 调试模式下导出各组统计与路线文件，供人工核对
 * ====================================================================== */

/**
 * 调试-分组汇总打印
 * 只统计已入选的路线，累加精英数、小怪数、总收益与总时长
 * 输出每组的路线条数、精英/小怪数量、预计收益（摩拉）与预计用时（时:分:秒）
 * 用于“调试路线分配”模式快速核对各组工作量
 * 将汇总结果写入 调试结果/路线分配结果.txt 文件
 * 依赖全局：pathings
 */
async function printGroupSummary(estimatedGain, profile) {
    // 创建结果字符串
    let resultText = "路线分配结果汇总\n";
    resultText += "=".repeat(50) + "\n\n";

    // 统计所有选中的路线
    const selectedPathings = pathings.filter(p => p.selected);
    resultText += `总选中路线数: ${selectedPathings.length} 条\n\n`;

    let totalElites = 0, totalMonsters = 0, totalTime = 0, totalIgnoredElites = 0;

    for (const { id, tags } of [{ id: "rest" }, ...profile.groups]) {
        const g = groupNumber(id);
        const groupPath = pathings.filter(p => p.group === id && p.selected);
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
        const tagLine = g === 1 ? "  未能进入其他组的留在路径组一" : `  选择的标签:【${tags}】`;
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
    resultText += `  摩拉/耗时权衡因数: ${profile.prefs.efficiencyIndex ?? ''}\n`;
    resultText += `  好奇系数: ${profile.prefs.curiosityFactor ?? ''}\n`;
    resultText += `  忽略比例: ${profile.prefs.ignoreRate ?? ''}\n`;
    resultText += `  目标精英数: ${profile.prefs.targetEliteNum ?? ''}\n`;
    resultText += `  目标小怪数: ${profile.prefs.targetMonsterNum ?? ''}\n`;
    resultText += `  优先级标签: ${profile.prefs.priorityTags || ''}\n`;
    resultText += `  排除标签: ${profile.prefs.excludeTags || ''}\n\n`;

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
 * 输出结构：调试结果/group{内部编号}/原相对路径/文件名.json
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
            const groupFolder = `调试结果/group${groupNumber(pathing.group)}`;
            const targetPath = `${groupFolder}/${pathing.fullPath}`;
            // 写入文件内容
            if (!content.trim()) {
                log.error(`读取调试路线失败，跳过导出：${pathing.fullPath}`);
                continue;
            }
            await readRouteFile(pathing.fullPath, content); // 复用导出原文校正索引，复制内容保持不变。
            try {
                await writeTextChecked(targetPath, content);
            } catch (error) {
                log.error(`导出调试路线失败：${error.message}`);
            }
        }
    }
    await saveRouteIndex();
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
async function runPath(fullPath, map_name, pm, pe, progress, positions) {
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
    const eatBuff = runSettings.eatBuff;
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
    if (runSettings.onlyRelatedItems && targetItems && currentPathing && currentPathing.monsterInfo) {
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
                const routeStartPosition = readRouteStartPosition(fullPath, positions);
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
        state.progress = progress;
        try {
            runRes = await pathingScript.runFile(fullPath);
            returned = true;
        } catch (error) {
            log.error(`执行地图追踪出现错误${error.message}`);
            runRes = undefined;
        } finally {
            state.progress = null;
            state.progressFrame = null;
            updateRouteProgress(progress, null);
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
        return { result: runRes, returned };
    })().finally(() => {
        // 取消可能打断日志中的等待，也要让所有伴随任务结束后再退出本组。
        state.running = false;
    });

    /* ---------- 伴随任务 ---------- */
    const pickupTask = (async () => {
        if (pickup_Mode.includes("模板匹配")) {
            await recognizeAndInteract();
        }
        // bgi原版拾取：拾取由 BetterGI AutoPick 实时触发器完成（见 startPathGroup 中的 AddTrigger("AutoPick")）。
        // BGI 原版拾取由 AutoPick 实时触发器处理，脚本不维护拾取历史。
    })();

    const eatMedecineTask = (async () => {
        if (runSettings.detectRevival || runSettings.detectHealthBar) {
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
                let shouldTakeMedicineRes = await shouldTakeMedicine(runSettings.detectRevival && runSettings.detectRevival > 0, runSettings.detectHealthBar && runSettings.detectHealthBar > 0);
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
                    if (eatRevivalMedecineCount < runSettings.detectRevival) {
                        keyPress("Z");
                        log.info(`交互或拾取："使用复活料理"`);
                        eatRevivalMedecineCount++;
                    }
                }
                if (eatHealthBarMedecineconfirmCount >= MEDICINE_CONFIRM_THRESHOLD) {
                    eatHealthBarMedecineconfirmCount = 0;
                    if (eatHealthBarMedecineCount < runSettings.detectHealthBar) {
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
                const check = await findAndClick(frozenRo, false, FAST_MATCH_TIMEOUT_MS, FAST_MATCH_INTERVAL_MS, 2);
                // 只复用本条追踪期间成功检测的画面。取消、检测异常或旧缓存均不能唤起窗口。
                if (state.progress) {
                    // 等待期间若拾取任务刚换了新帧，保持现状，下一轮再判断。
                    if (!check || !state.progressFrame) updateRouteProgress(state.progress, null);
                    else if (check.frame === state.progressFrame) updateRouteProgress(state.progress, check.frame);
                }
                if (check?.found) {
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
        dumperTask = dumper(positions, map_name, currentPathing.map_match_method);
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
    if (results[0].status === "rejected") throw results[0].reason;
    return results[0].value;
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
function readRouteStartPosition(pathFilePath, positions) {
    const firstPosition = positions.find(position =>
        Number.isFinite(position?.x ?? position?.X) &&
        Number.isFinite(position?.y ?? position?.Y));
    if (firstPosition) {
        return {
            X: firstPosition.x ?? firstPosition.X,
            Y: firstPosition.y ?? firstPosition.Y
        };
    }
    log.error(`路线文件中未找到有效起点坐标：${pathFilePath}`);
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
async function dumper(positions, map_name, map_match_method) {
    //log.info("开始泥头车");
    let lastDumperTimer = 0;
    const dumperCD = DUMPER_COOLDOWN_MS;
    try {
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
 * 1. 处理当前组的有序路线，输出组内总计精英/小怪/收益/时长
 * 2. 循环执行组内每条路线：CD未到则跳过；否则runPath()并记录真实耗时
 * 3. 坐标偏差校验，失败≥1次且未禁用检查时放弃写入运行数据
 * 4. 计算下次刷新时间（CD）并写回 records/{accountName}.json
 * 依赖：settings、pathings、runPath、updateRecords、isTimeRestricted 等
 */
async function processPathingsByGroup(routes, id, profile) {
    let lastX = 0;
    let lastY = 0;
    const targetGroup = groupNumber(id);
    const selectedGroupName = id === "rest" ? "其余路线" : profile.groups.find(g => g.id === id).tags;
    let groupPathCount = 0;
    const totalPathsInGroup = routes.length;

    // 初始化统计变量
    let totalElites = 0; // 总精英怪数量
    let totalMonsters = 0; // 总小怪数量
    let totalGain = 0; // 总收益
    let totalEstimatedTime = 0; // 预计总时间

    // 统计当前组的精英、小怪、收益和预计用时
    for (const pathing of routes) {
        totalElites += pathing.e || 0; // 精英怪数量
        totalMonsters += pathing.m || 0; // 小怪数量
        totalGain += pathing.mora_e + pathing.mora_m || 0; // 收益
        totalEstimatedTime += pathing.t || 0; // 预计时间
    }
    // 将预计总时间转换为时、分、秒表示
    const hours = Math.floor(totalEstimatedTime / 3600);
    const minutes = Math.floor((totalEstimatedTime % 3600) / 60);
    const seconds = totalEstimatedTime % 60;


    // 输出当前组的总计信息
    log.info(`当前组 ${selectedGroupName} 的总计信息：`);
    log.info(`精英怪数量: ${totalElites.toFixed(0)}`);
    log.info(`小怪数量: ${totalMonsters.toFixed(0)}`);
    if (profile.mode !== "target") {
        log.info(`预计收益: ${totalGain.toFixed(0)} 摩拉`);
    }
    log.info(`预计用时: ${hours} 时 ${minutes} 分 ${seconds.toFixed(0)} 秒`);

    const groupStartTime = new Date();
    const progress = createGroupProgress(routes, profile.mode === "target" ? "仅指定怪物" : selectedGroupName, profile.theme);
    let remainingEstimatedTime = totalEstimatedTime;
    let skippedTime = 0;

    // 只遍历本组，成功时仍用完整路径表写回。
    for (const pathing of routes) {
        // 增加路径计数
        groupPathCount++;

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

        // 地图与节点只在实际执行时需要。坐标校验、晶蝶和泥头车共用本次解析结果。
        const route = await readRouteForRun(pathing);
        if (!route) {
            remainingEstimatedTime -= pathing.t;
            skippedTime += pathing.t;
            continue;
        }
        if (await isTimeRestricted(runSettings.timeRule, Math.ceil(pathing.t / 40))) break;
        pathing.map_name = route.info.map_name || "Teyvat";
        pathing.map_match_method = route.info.map_match_method || "";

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
        const attempt = await runPath(pathing.fullPath, pathing.map_name, pathing.m, pathing.e,
            progress?.start(groupPathCount, now.getTime()), route.positions);
        try {
            await sleep(1);
        } catch (error) {
            return false;
        }
        // 旧版宿主正常执行也可能返回 undefined，必须先确认地图追踪调用已正常返回。
        if (!attempt?.returned) {
            log.error(`路线 ${pathing.fileName} 的地图追踪未正常返回，不记录运行数据`);
            remainingEstimatedTime -= pathing.t;
            continue;
        }
        const pathRes = attempt.result;
        const hasHostResult = typeof pathRes?.success === "boolean";
        if (hasHostResult && !pathRes.success && /^地图追踪被手动取消/.test(String(pathRes.message || ""))) return false;
        const skippedByHost = hasHostResult && !pathRes.success &&
            /^地图追踪(?:文件不存在|文件读取失败| JSON 解析失败)[:：]/.test(String(pathRes.message || ""));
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
            for (let i = route.positions.length - 1; i >= 0; i--) {
                const p = route.positions[i];
                if (p && p.type !== 'orientation' &&
                    typeof p.x === 'number' &&
                    typeof p.y === 'number') {
                    fileEndX = p.x;
                    fileEndY = p.y;
                    break;
                }
            }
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
        progress?.success(groupPathCount, pathTime);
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
    return true;
}

/**
 * 初始化或更新路线CD与运行记录
 * 读取 records/{accountName}.json：
 *   - 为每条路线赋予 cdTime（本地或UTC）与最近7次运行时长
 *   - 拾取历史仅保留最后20个不重复项
 * 若记录文件缺失则初始化为7条-1
 * 依赖：本账户完整记录和本机时间格式支持状态
 */
function initializeCdTime(pathings, records, preview) {
    const recordMap = new Map(records.map(record => [record.fileName, record]));
    pathings.forEach(pathing => {
        const entry = recordMap.get(pathing.fileName);
        const date = new Date(entry?.cdTime ?? 0);
        if (Number.isNaN(date.getTime())) {
            if (!preview) log.warn(`路线 ${pathing.fileName} 的 CD 时间无效，仅重置该路线的 CD`);
            pathing.cdTime = defaultHoeingCdTime();
        } else {
            pathing.cdTime = localeTimeSupported ? date.toLocaleString() : date.toISOString();
        }
        // 磁盘记录最新在前，内存记录最新在后。
        const loaded = (entry?.records || []).slice(0, RUN_RECORD_LIMIT).reverse();
        pathing.records = [...new Array(RUN_RECORD_LIMIT - loaded.length).fill(-1), ...loaded];
        pathing.items = [...new Set(entry?.items || [])].slice(-PICKUP_HISTORY_LIMIT);
    });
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
        blacklist = await readItemBlacklist(accountName);
        blacklistSet = new Set(blacklist);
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

        if (!checkMembers) {
            if (shouldSwitchFurina) {
                try { updateFurinaAfterSwitch(Array.from(getAvatars() || [])); } catch { /* 无法判断时沿用原有形态处理 */ }
            }
            return true;
        }
        try {
            // 只有切队成功后才校验成员，不能用旧队伍的成员抵消切队失败。
            const validationResult = await validateTeamMembersInParty(validateTeamMembers);
            lastValidationResult = validationResult;
            if (validationResult.success) {
                updateFurinaAfterSwitch(validationResult.currentTeam);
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

// 上一组最后一条路线留下的白芙提示只适用于新队伍仍有芙宁娜的情况。
function updateFurinaAfterSwitch(members) {
    if (shouldSwitchFurina && members.length && !members.includes("芙宁娜")) {
        shouldSwitchFurina = false;
        furinaDetectedMap = "";
    }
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

                const parts = filePath.split(/[\\/]/);
                const fileName = parts.pop();
                const folderPathArray = parts;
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
 * @param {number}   [retType=0]                   0-返回布尔；1-返回 Region 结果；2-返回匹配状态和检测帧
 * @param {number}   [preClickDelay=50]            点击前等待
 * @param {number}   [postClickDelay=50]           点击后等待
 * @returns {boolean|Region|Object|null}  模式 2 在取消或检测异常时返回 null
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
        let frame;

        while (Date.now() - start <= timeout) {
            try { await sleep(1); } catch (error) { return retType === 0 ? false : null; }
            // 依次尝试每一个 ro
            for (const ro of ros) {
                frame = await getGameRegion();
                const res = frame.find(ro);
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
        if (retType === 2) return { found: !!found, frame };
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
            if (state?.progress) state.progressFrame = newRegion;

            // 根据参数决定是否等待释放完成
            if (asyncDispose) {
                disposeOldGameRegion();
            } else {
                await disposeOldGameRegion();
            }
        }
    } catch (error) {
        if (state) state.progressFrame = null;
        log.error(`获取游戏区域截图失败: ${error.message}`);
    } finally {
        gameRegionManager.isCapturing = false;
        // 返回最新的截图
        return gameRegionManager.cache[gameRegionManager.cache.length - 1];
    }
}
