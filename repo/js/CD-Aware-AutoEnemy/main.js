/**
 * CD-Aware-AutoEnemy 2.0.0 —— 带 CD 管理与怪物目标的自动讨伐（可执行版，单文件）
 *
 * 设计目标（刻意做小）：
 *   1. 一个文件，不引入 lib/ 目录、不做多阶段流水线、不做“审核/证据”那套东西。
 *   2. 扫描 = 读订阅目录；执行 = 直接调 pathingScript.runFileFromUser。
 *   3. 成功判定有兜底：宿主返回 success 才算数；旧宿主无返回值时，耗时过短（< 1.5s）
 *      判为“疑似未执行”，不写 CD，连续 3 次直接中止，避免再次出现 742 条 1ms 假成功。
 *   4. 记录目录 record/<账号>/：cooldown.json、progress.json、讨伐目标.csv、reports/。
 *
 * 运行环境：BetterGI 0.66+ 的 ClearScript V8（经典脚本，无 import/export/require/fs）。
 */

const APP = {
    name: "CD-Aware-AutoEnemy",
    version: "2.0.0"
};

const ROOT = "敌人与魔物";
const UNKNOWN_COUNTRY = "未识别地区";
const DEFAULT_ACCOUNT = "默认账户";
const MIN_ROUTE_MS = 1500;        // 低于这个耗时且宿主没给结果 => 疑似没真跑
const MAX_SUSPECT_RUNS = 3;       // 连续多少次疑似未执行就中止
const DEFAULT_CD_HOURS = 12;      // 普通怪物路线：击杀后 12 小时刷新
const ELITE_RESET_HOUR = 4;       // 精英怪物路线：每天凌晨 04:00 刷新

const MODE_SCAN = "扫描路线并更新配置";
const MODE_RUN = "执行自动讨伐";
const MODE_RESET = "重置全部CD";

const FILTER_UNION = "选择并集（命中任意一项就执行）";
const FILTER_INTERSECTION = "选择交集（同时命中才执行）";

const TARGET_UNLIMITED = "不限数量";
const TARGET_UNIFORM = "每种怪物统一数量";
const TARGET_CSV = "CSV独立目标";

const PERIOD_RUN = "单次运行";
const PERIOD_DAY = "每日累计";
const PERIOD_WEEK = "每周累计";
const PERIOD_ALL = "长期累计";

const CATEGORY_NORMAL = "普通";
const CATEGORY_ELITE = "精英";
const CATEGORY_MIXED = "混合";

// 运行期状态。RUNTIME.cancel 预留给“宿主取消后不再继续”的短路。
const RUNTIME = {
    cancel: false,
    runKills: null
};

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

function emit(level, text) {
    const line = "[" + APP.name + "] " + text;
    try {
        if (typeof log !== "undefined" && log && typeof log[level] === "function") {
            log[level](line);
            return;
        }
    } catch (e) {
        // 忽略日志通道异常
    }
    try {
        if (typeof console !== "undefined" && console && typeof console.log === "function") {
            console.log(line);
        }
    } catch (e) {
        // 忽略
    }
}

function info(text) { emit("info", text); }
function warn(text) { emit("warning", text); }
function error(text) { emit("error", text); }
function debug(text) { emit("debug", text); }

function errorMessage(e) {
    if (e === null || e === undefined) return "未知错误";
    if (typeof e === "string") return e;
    if (e.message) return String(e.message);
    if (e.Message) return String(e.Message);
    try { return String(e); } catch (x) { return "未知错误"; }
}

function isCancelText(text) {
    const s = String(text || "");
    return /取消|cancel|TaskCanceled|OperationCanceled/i.test(s);
}

/** 宿主集合（ClearScript）不能 for...of，只能 length + 下标，兜底再试 Array.from。 */
function toArray(value) {
    if (value === null || value === undefined) return [];
    if (Array.isArray(value)) return value.slice();
    if (typeof value === "string") {
        return value.length ? value.split(",") : [];
    }
    if (typeof value.length === "number") {
        const out = [];
        for (let i = 0; i < value.length; i++) {
            try { out.push(value[i]); } catch (e) { /* 忽略单元素异常 */ }
        }
        return out;
    }
    try { return Array.from(value); } catch (e) { return []; }
}

function pad2(n) { return n < 10 ? "0" + n : String(n); }

function dateKey(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function timeKey(d) {
    return pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
}

function stampKey(d) {
    return dateKey(d) + "_" + timeKey(d);
}

function formatDateTime(iso) {
    if (!iso) return "-";
    const t = Date.parse(iso);
    if (isNaN(t)) return String(iso);
    const d = new Date(t);
    return dateKey(d) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
}

/** 本周周一作为“周键”，跨周自然翻页。 */
function weekKey(d) {
    const t = new Date(d.getTime());
    const offset = (t.getDay() + 6) % 7;
    t.setDate(t.getDate() - offset);
    t.setHours(0, 0, 0, 0);
    return dateKey(t);
}

function sanitizeName(name) {
    let s = String(name === null || name === undefined ? "" : name).trim();
    s = s.replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, " ");
    if (!s) s = DEFAULT_ACCOUNT;
    if (s.length > 40) s = s.slice(0, 40);
    return s;
}

function groupBy(list, keyFn) {
    const map = new Map();
    for (let i = 0; i < list.length; i++) {
        const key = keyFn(list[i]);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(list[i]);
    }
    return map;
}

function jsonParse(text) {
    if (text === null || text === undefined) return null;
    try {
        return JSON.parse(String(text).replace(/^\uFEFF/, ""));
    } catch (e) {
        return null;
    }
}

function fnv1a(text) {
    let h = 0x811c9dc5;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = (h * 0x01000193) >>> 0;
    }
    return ("00000000" + h.toString(16)).slice(-8);
}

/* ------------------------------------------------------------------ */
/* 宿主文件访问（只有这一个位置直接摸 file 全局）                       */
/* ------------------------------------------------------------------ */

function hostReady() {
    return typeof file !== "undefined" && typeof pathingScript !== "undefined";
}

/** file.* 作用于脚本目录（record/ 这类），用来判断脚本内的目录 */
function isFolderPath(p) {
    try {
        if (typeof file.IsFolder === "function") return file.IsFolder(p) === true;
        if (typeof file.isFolder === "function") return file.isFolder(p) === true;
        return false;
    } catch (e) {
        return false;
    }
}

/** pathingScript.* 作用于 User\AutoPathing（订阅路线），两者不能混用。
 *  注意：宿主方法必须直接 pathingScript.X(...) 调用，抽成变量再 .call 在 ClearScript 里会拿到空结果。 */
function isRouteFolder(p) {
    try {
        if (typeof pathingScript.IsFolder === "function") return pathingScript.IsFolder(p) === true;
        if (typeof pathingScript.isFolder === "function") return pathingScript.isFolder(p) === true;
        return false;
    } catch (e) {
        return false;
    }
}

function ensureDir(dir) {
    const parts = String(dir).replace(/\\/g, "/").split("/").filter(Boolean);
    let current = "";
    for (let i = 0; i < parts.length; i++) {
        current = current ? current + "/" + parts[i] : parts[i];
        if (isFolderPath(current)) continue;
        try {
            if (typeof file.createDirectory === "function") file.createDirectory(current);
        } catch (e) {
            // 宿主若不允许建目录，交给 writeTextSync 的隐式创建，失败会在写入时报错
        }
    }
    return isFolderPath(dir);
}

function readScriptText(relPath) {
    try {
        if (typeof file.IsExists === "function" && !file.IsExists(relPath)) return null;
        const text = typeof file.readTextSync === "function"
            ? file.readTextSync(relPath)
            : file.ReadTextSync(relPath);
        if (text === null || text === undefined) return null;
        return String(text);
    } catch (e) {
        return null;
    }
}

function writeScriptText(relPath, text, append) {
    try {
        const body = String(text);
        const flag = append === true;
        if (typeof file.writeTextSync === "function") return file.writeTextSync(relPath, body, flag);
        return file.WriteTextSync(relPath, body, flag);
    } catch (e) {
        throw new Error("写入失败：" + relPath + "（" + errorMessage(e) + "）");
    }
}

function readJsonFile(relPath, fallback) {
    const text = readScriptText(relPath);
    if (!text) return fallback;
    const value = jsonParse(text);
    if (value === null) {
        warn("JSON 解析失败，按默认值处理：" + relPath);
        return fallback;
    }
    return value;
}

function writeJsonFile(relPath, value) {
    writeScriptText(relPath, JSON.stringify(value, null, 2));
}

function sleepSafe() {
    try {
        if (typeof sleep !== "function") return true;
        sleep(5);
        return true;
    } catch (e) {
        // 宿主在取消时会让 sleep 抛 TaskCanceledException，这里等价于“用户叫停”
        return false;
    }
}

/* ------------------------------------------------------------------ */
/* 记录目录与账号                                                      */
/* ------------------------------------------------------------------ */

function accountRoot(account) {
    return "record/" + sanitizeName(account);
}

function cooldownPath(account) { return accountRoot(account) + "/cooldown.json"; }
function progressPath(account) { return accountRoot(account) + "/progress.json"; }
function csvTargetPath(account) { return accountRoot(account) + "/讨伐目标.csv"; }
function reportDir(account) { return accountRoot(account) + "/reports"; }
function scanCachePath() { return "record/cache/scan.json"; }

function ensureAccountDirs(account) {
    ensureDir("record");
    ensureDir(accountRoot(account));
    ensureDir(reportDir(account));
    ensureDir("record/cache");
}

function emptyCooldown(account) {
    return {
        schemaVersion: 1,
        account: sanitizeName(account),
        updatedAt: new Date().toISOString(),
        routes: {}
    };
}

function loadCooldown(account) {
    const value = readJsonFile(cooldownPath(account), null);
    if (!value || typeof value !== "object" || !value.routes || typeof value.routes !== "object") {
        return emptyCooldown(account);
    }
    return value;
}

function emptyProgress() {
    return { schemaVersion: 1, total: {}, daily: {}, weekly: {} };
}

function loadProgress(account) {
    const value = readJsonFile(progressPath(account), null);
    if (!value || typeof value !== "object") return emptyProgress();
    if (!value.total || typeof value.total !== "object") value.total = {};
    if (!value.daily || typeof value.daily !== "object") value.daily = {};
    if (!value.weekly || typeof value.weekly !== "object") value.weekly = {};
    return value;
}

function countsFor(progress, period) {
    if (period === PERIOD_DAY) {
        const key = dateKey(new Date());
        if (!progress.daily[key] || typeof progress.daily[key] !== "object") progress.daily[key] = {};
        return progress.daily[key];
    }
    if (period === PERIOD_WEEK) {
        const key = weekKey(new Date());
        if (!progress.weekly[key] || typeof progress.weekly[key] !== "object") progress.weekly[key] = {};
        return progress.weekly[key];
    }
    if (period === PERIOD_ALL) {
        if (!progress.total || typeof progress.total !== "object") progress.total = {};
        return progress.total;
    }
    if (!RUNTIME.runKills) RUNTIME.runKills = {};
    return RUNTIME.runKills;
}

function addKills(counts, familyName, kills) {
    if (!kills || kills <= 0) return;
    const old = Number(counts[familyName]) || 0;
    counts[familyName] = old + kills;
}

/* ------------------------------------------------------------------ */
/* 配置读取（settings 全局 -> config.json 兜底 -> 默认值）              */
/* ------------------------------------------------------------------ */

const CONFIG_KEYS = [
    "runMode", "filterMode", "countries", "categories", "families", "drops", "routeGroups",
    "targetMode", "targetCount", "statPeriod", "partyName",
    "accountName", "cooldownHours"
];

function hostSettings() {
    try {
        if (typeof settings !== "undefined" && settings) return settings;
    } catch (e) {
        // 忽略
    }
    return null;
}

function readConfig() {
    const raw = {};
    const host = hostSettings();
    if (host) {
        for (let i = 0; i < CONFIG_KEYS.length; i++) {
            const key = CONFIG_KEYS[i];
            try {
                const value = host[key];
                if (value !== undefined && value !== null) raw[key] = value;
            } catch (e) {
                // 忽略单个键
            }
        }
        // 每个族的「版本目录」是扫描时动态生成的 ver_<族名> 控件
        try {
            const hostKeys = Object.keys(host);
            for (let k = 0; k < hostKeys.length; k++) {
                if (String(hostKeys[k]).indexOf("ver_") !== 0) continue;
                try {
                    const value = host[hostKeys[k]];
                    if (value !== undefined && value !== null) raw[hostKeys[k]] = value;
                } catch (e2) {
                    // 忽略单个键
                }
            }
        } catch (e3) {
            // 宿主不枚举键时忽略（老配置没有 ver_ 控件）
        }
    } else {
        // 单独运行脚本（不在配置组里）时宿主不注入 settings，退回 config.json
        const text = readScriptText("config.json");
        const parsed = text ? jsonParse(text) : null;
        if (parsed && typeof parsed === "object") {
            for (let i = 0; i < CONFIG_KEYS.length; i++) {
                const key = CONFIG_KEYS[i];
                if (parsed[key] !== undefined) raw[key] = parsed[key];
            }
        }
    }

    const getText = function (key, fallback) {
        const value = raw[key];
        if (value === undefined || value === null) return fallback;
        const s = String(value).trim();
        return s === "" ? fallback : s;
    };
    const getList = function (key) {
        const value = raw[key];
        if (value === undefined || value === null) return [];
        const arr = toArray(value);
        const out = [];
        for (let i = 0; i < arr.length; i++) {
            const s = String(arr[i] === null || arr[i] === undefined ? "" : arr[i]).trim();
            if (s) out.push(s);
        }
        return out;
    };

    const hoursRaw = Number(getText("cooldownHours", String(DEFAULT_CD_HOURS)));
    const hours = isFinite(hoursRaw) && hoursRaw >= 1 ? Math.floor(hoursRaw) : DEFAULT_CD_HOURS;
    const targetRaw = Number(getText("targetCount", "50"));
    const uniform = isFinite(targetRaw) && targetRaw >= 0 ? Math.floor(targetRaw) : 50;

    const getBool = function (key, fallback) {
        const value = raw[key];
        if (value === undefined || value === null) return fallback;
        if (value === true || value === false) return value;
        const s = String(value).trim().toLowerCase();
        if (s === "true" || s === "1" || s === "是") return true;
        if (s === "false" || s === "0" || s === "否" || s === "") return false;
        return fallback;
    };

    const versionGroups = getList("routeGroups");
    (function collectVersionGroups() {
        const keys = Object.keys(raw);
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            if (key.indexOf("ver_") !== 0) continue;
            const family = key.slice(4);
            const list = toArray(raw[key]);
            for (let j = 0; j < list.length; j++) {
                const s = String(list[j] === null || list[j] === undefined ? "" : list[j]).trim();
                if (!s) continue;
                const dir = s === "默认版本（根目录）" ? "(根目录)" : s;
                const label = routeGroupLabel({ familyName: family, versionDir: dir });
                if (versionGroups.indexOf(label) < 0) versionGroups.push(label);
            }
        }
    })();

    return {
        runMode: getText("runMode", MODE_RUN),
        filterMode: getText("filterMode", FILTER_INTERSECTION),
        countries: getList("countries"),
        categories: getList("categories"),
        families: getList("families"),
        drops: getList("drops").map(dropOptionName),
        routeGroups: versionGroups,
        targetMode: getText("targetMode", TARGET_UNLIMITED),
        targetCount: uniform,
        statPeriod: getText("statPeriod", PERIOD_DAY),
        partyName: getText("partyName", ""),
        accountName: sanitizeName(getText("accountName", DEFAULT_ACCOUNT)),
        cooldownHours: hours
    };
}

/* ------------------------------------------------------------------ */
/* 资产加载                                                            */
/* ------------------------------------------------------------------ */

/** 材料系列名 → 成员（tiers）：设置面板显示「系列名（成员/成员）」用。 */
function buildMaterialTiers(dropDoc) {
    const map = {};
    const list = dropDoc && Array.isArray(dropDoc.materials) ? dropDoc.materials : [];
    for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m || !m.name) continue;
        const tiers = Array.isArray(m.tiers) ? m.tiers.map(function (t) { return String(t); }) : [String(m.name)];
        map[String(m.name)] = tiers;
    }
    return map;
}

/** 材料系列名列表（稳定排序）。 */
function buildDropMaterials(dropDoc) {
    const list = dropDoc && Array.isArray(dropDoc.materials) ? dropDoc.materials : [];
    const names = [];
    for (let i = 0; i < list.length; i++) {
        if (list[i] && list[i].name) names.push(String(list[i].name));
    }
    names.sort(function (a, b) { return a.localeCompare(b, "zh"); });
    return names;
}

/** 设置面板里的材料选项文字：多成员系列写成「草史莱姆凝液（凝液/清/原浆）」这类，勾一次=整系列。 */
function dropOptionLabel(name, materialTiers) {
    const tiers = materialTiers && materialTiers[name];
    if (!tiers || tiers.length <= 1) return name;
    return name + "（" + tiers.join("/") + "）";
}

/** 从设置面板选项文字还原系列名（去掉「（成员…）」后缀）。 */
function dropOptionName(optionText) {
    const s = String(optionText === null || optionText === undefined ? "" : optionText).trim();
    const cut = s.indexOf("（");
    return (cut >= 0 ? s.slice(0, cut) : s).trim();
}

/** 族名 → 材料系列名数组（drop_catalog.families）。 */
function buildDropFamilies(dropDoc) {
    const map = {};
    const list = dropDoc && Array.isArray(dropDoc.families) ? dropDoc.families : [];
    for (let i = 0; i < list.length; i++) {
        const f = list[i];
        if (!f || !f.familyName) continue;
        const drops = Array.isArray(f.drops) ? f.drops.map(function (d) { return String(d); }) : [];
        if (drops.length) map[String(f.familyName)] = drops;
    }
    return map;
}

function loadAssets() {
    const familyDoc = readJsonFile("assets/family_catalog.json", null);
    if (!familyDoc || !Array.isArray(familyDoc.families)) {
        throw new Error("资产缺失或损坏：assets/family_catalog.json");
    }
    const countryDoc = readJsonFile("assets/country_catalog.json", { countries: [] });
    const relationDoc = readJsonFile("assets/version_relations.json", { families: {} });
    const gazetteerDoc = readJsonFile("assets/place_gazetteer.json", { entries: {} });
    const dropDoc = readJsonFile("assets/drop_catalog.json", { materials: [], families: [] });

    const families = [];
    const familyByKey = new Map();
    for (let i = 0; i < familyDoc.families.length; i++) {
        const f = familyDoc.families[i];
        if (!f || !f.familyName) continue;
        families.push(f);
        if (f.dirKey) familyByKey.set(String(f.dirKey), f);
        familyByKey.set(String(f.familyName), f);
    }

    const countries = Array.isArray(countryDoc.countries) ? countryDoc.countries : [];
    const gazetteer = [];
    const entries = gazetteerDoc && gazetteerDoc.entries ? gazetteerDoc.entries : {};
    const keys = Object.keys(entries);
    keys.sort(function (a, b) { return b.length - a.length; });
    for (let i = 0; i < keys.length; i++) {
        gazetteer.push({ key: keys[i], country: entries[keys[i]] });
    }

    return {
        families: families,
        familyByKey: familyByKey,
        categories: Array.isArray(familyDoc.categories) ? familyDoc.categories : [CATEGORY_NORMAL, CATEGORY_ELITE],
        countries: countries,
        gazetteer: gazetteer,
        relations: (relationDoc && relationDoc.families) || {},
        dropFamilies: buildDropFamilies(dropDoc),
        dropMaterials: buildDropMaterials(dropDoc),
        materialTiers: buildMaterialTiers(dropDoc)
    };
}

/* ------------------------------------------------------------------ */
/* 订阅扫描                                                            */
/* ------------------------------------------------------------------ */

/** 读一次 AutoPathing 目录；宿主方法必须直接调用（不能抽成变量再 .call）。 */
function readRouteDir(dir) {
    if (typeof pathingScript.ReadPathSync === "function") return toArray(pathingScript.ReadPathSync(dir));
    if (typeof pathingScript.readPathSync === "function") return toArray(pathingScript.readPathSync(dir));
    throw new Error("宿主没有 pathingScript.ReadPathSync");
}

/** 目录/文件的区分失败时（IsFolder 不可用），退化成“没有扩展名就当目录”。 */
function isLikelyFolderEntry(item) {
    const base = String(item).replace(/\\/g, "/").split("/").pop() || "";
    return base.indexOf(".") === -1;
}

function describeHostApi() {
    const names = ["ReadPathSync", "readPathSync", "IsFolder", "isFolder", "isExists", "IsExists",
        "readTextSync", "ReadTextSync", "runFileFromUser", "runFile", "run"];
    const parts = [];
    for (let i = 0; i < names.length; i++) parts.push(names[i] + "=" + (typeof pathingScript[names[i]]));
    return parts.join(", ");
}

/** 扫描为空时把现场写到 record/_diag/walk.txt，方便下一次直接看宿主到底返回了什么。 */
function writeWalkDiag(errors, items, rootUsed) {
    const lines = [];
    lines.push("# 扫描诊断 " + new Date().toISOString());
    lines.push("ROOT 常量 = " + ROOT);
    lines.push("使用的根 = " + rootUsed);
    lines.push("pathingScript 方法：" + describeHostApi());
    lines.push("根目录条目数 = " + items.length);
    for (let i = 0; i < items.length && i < 8; i++) {
        lines.push("  条目[" + i + "] typeof=" + typeof items[i] + " 值=" + JSON.stringify(items[i]));
    }
    for (let i = 0; i < errors.length && i < 10; i++) lines.push("错误：" + errors[i]);
    try {
        ensureDir("record/_diag");
        writeScriptText("record/_diag/walk.txt", lines.join("\n") + "\n");
    } catch (e) {
        // 诊断写不进去不影响主流程
    }
}

/**
 * 递归列出订阅目录下的路线 JSON。宿主把路径返回成带根目录前缀的形式
 * （“敌人与魔物\\骗骗花\\…json”），后续 split 时要先判断一下。
 */
function walkRouteFiles() {
    const files = [];
    const errors = [];
    const roots = [ROOT, ROOT + "\\"];
    let items = [];
    let rootUsed = ROOT;
    let guard = 0;

    for (let i = 0; i < roots.length; i++) {
        try {
            const probe = readRouteDir(roots[i]);
            if (probe.length > 0) {
                items = probe;
                rootUsed = roots[i];
                break;
            }
            if (i === roots.length - 1) items = probe;
        } catch (e) {
            errors.push("读取订阅目录失败：" + roots[i] + "（" + errorMessage(e) + "）");
        }
    }

    const stack = [{ path: rootUsed, items: items }];
    while (stack.length > 0) {
        const entry = stack.pop();
        if (++guard > 8000) {
            errors.push("目录层级过深，停止扫描：" + entry.path);
            break;
        }
        for (let i = 0; i < entry.items.length; i++) {
            const item = String(entry.items[i] === null || entry.items[i] === undefined ? "" : entry.items[i]);
            if (!item) continue;
            if (isRouteFolder(item) || isLikelyFolderEntry(item)) {
                let child = [];
                try {
                    child = readRouteDir(item);
                } catch (e) {
                    // 不是目录（或读不了）就按文件处理，后面用后缀判断
                    child = [];
                }
                if (child.length > 0) {
                    stack.push({ path: item, items: child });
                } else if (/\.json$/i.test(item)) {
                    files.push(item);
                }
            } else if (/\.json$/i.test(item)) {
                files.push(item);
            }
        }
    }

    files.sort(function (a, b) { return a.localeCompare(b, "zh", { numeric: true }); });
    if (!files.length) writeWalkDiag(errors, items, rootUsed);
    return { files: files, errors: errors };
}

function readRouteText(relPath) {
    try {
        // 宿主方法直接调用，别抽变量 .call（ClearScript 里会拿到空值）
        if (typeof pathingScript.readTextSync === "function") {
            const text = pathingScript.readTextSync(relPath);
            if (text !== null && text !== undefined && String(text) !== "") return String(text);
        } else if (typeof pathingScript.ReadTextSync === "function") {
            const text2 = pathingScript.ReadTextSync(relPath);
            if (text2 !== null && text2 !== undefined && String(text2) !== "") return String(text2);
        }
    } catch (e) {
        // 落到 file 兜底
    }
    // 兜底：有些宿主只暴露 file.readTextSync
    return readScriptText(relPath);
}

/** 从文件名/描述里估数量；查不到就记 unknown，绝不编造。 */
function estimateCount(fileName, description) {
    const desc = String(description || "");
    const listMatch = /包含以下怪物[:：]?\s*([\s\S]+)$/.exec(desc);
    if (listMatch) {
        let total = 0;
        const re = /(\d+(?:\.\d+)?)\s*只\s*([^、,，。；;]+)/g;
        let hit = null;
        while ((hit = re.exec(listMatch[1])) !== null) {
            const n = parseFloat(hit[1]);
            if (isFinite(n) && n > 0) total += Math.ceil(n);
        }
        if (total > 0) return { count: total, source: "description" };
    }

    const base = String(fileName || "").replace(/\.json$/i, "");
    const patterns = [
        /[-_ ](\d+)\s*[只个]/,
        /[（(](\d+)\s*[)）]/,
        /(\d+)\s*[只个]/
    ];
    for (let i = 0; i < patterns.length; i++) {
        const m = patterns[i].exec(base);
        if (m) {
            const n = parseInt(m[1], 10);
            if (isFinite(n) && n > 0) return { count: n, source: "filename" };
        }
    }
    return { count: 0, source: "unknown" };
}

function inferCountry(route, env) {
    const hay = [route.fileName, route.description, route.familyDir, route.mapName].join(" ");
    for (let i = 0; i < env.countries.length; i++) {
        const c = env.countries[i];
        const names = [];
        if (Array.isArray(c.keywords)) names.push.apply(names, c.keywords);
        if (Array.isArray(c.mapNames)) names.push.apply(names, c.mapNames);
        for (let k = 0; k < names.length; k++) {
            const kw = String(names[k] || "");
            if (kw && hay.indexOf(kw) >= 0) {
                return { country: c.name, source: "keyword:" + kw };
            }
        }
    }
    for (let i = 0; i < env.gazetteer.length; i++) {
        const g = env.gazetteer[i];
        if (g.key && hay.indexOf(g.key) >= 0) {
            return { country: g.country, source: "gazetteer:" + g.key };
        }
    }
    // 族名级兜底：单一地区族名（family_catalog 的 defaultCountry）没有更细线索时使用
    if (route.familyDefault) {
        return { country: route.familyDefault, source: "family-default" };
    }
    return { country: UNKNOWN_COUNTRY, source: "unknown" };
}

function splitRoutePath(relPath) {
    const parts = String(relPath).replace(/\\/g, "/").split("/").filter(Boolean);
    if (parts.length && parts[0] === ROOT) parts.shift();
    return parts;
}

function parseRoute(relPath, text, env) {
    const data = jsonParse(text);
    if (!data || typeof data !== "object") return { error: "JSON 解析失败" };
    const meta = data.info;
    if (!meta || typeof meta !== "object") return { error: "缺少 info 段" };

    const parts = splitRoutePath(relPath);
    const fileName = parts.length ? parts[parts.length - 1] : String(relPath);
    const familyDir = parts.length > 0 ? parts[0] : "";
    const versionDir = parts.length > 2 ? parts[1] : "(根目录)";
    // 路线版本组的显示名：子目录版本用目录名，族的根目录版本用「族名/(根目录)」
    const routeGroup = versionDir === "(根目录)" ? familyDir + "/(根目录)" : versionDir;

    const family = env.familyByKey.get(familyDir) || null;
    const familyName = family ? String(family.familyName) : familyDir;
    let category = family ? String(family.categoryId || "") : "";
    // 口径：「混合」类路线（同族普通+精英混装）一律按精英算，进入精英大类
    if (category === CATEGORY_MIXED) category = CATEGORY_ELITE;
    const supported = !!(family && family.supported === true && (category === CATEGORY_NORMAL || category === CATEGORY_ELITE));

    const countInfo = estimateCount(fileName, meta.description);
    const route = {
        id: fnv1a(relPath),
        path: relPath,
        fileName: fileName,
        familyDir: familyDir,
        familyName: familyName,
        category: category,
        supported: supported,
        versionDir: versionDir,
        routeGroup: routeGroup,
        drops: env.dropFamilies && env.dropFamilies[familyName]
            ? env.dropFamilies[familyName].slice(0)
            : [],
        author: String(meta.author || ""),
        description: String(meta.description || ""),
        mapName: String(meta.map_name || ""),
        familyDefault: family && family.defaultCountry ? String(family.defaultCountry) : "",
        estimatedCount: countInfo.count,
        countSource: countInfo.source
    };

    const countryInfo = inferCountry(route, env);
    route.country = countryInfo.country;
    route.countrySource = countryInfo.source;
    return { route: route };
}

function scanAll(env) {
    const stats = {
        files: 0,
        parsed: 0,
        parseErrors: 0,
        unsupported: 0,
        countKnown: 0,
        walkErrors: 0,
        byCategory: {},
        byCountry: {}
    };
    const routes = [];
    const sampledErrors = [];

    let walked = null;
    try {
        walked = walkRouteFiles();
    } catch (e) {
        return { fatal: "无法读取订阅目录 " + ROOT + "：" + errorMessage(e) };
    }
    stats.walkErrors = walked.errors.length;
    for (let i = 0; i < walked.errors.length && i < 5; i++) {
        warn(walked.errors[i]);
    }
    stats.files = walked.files.length;
    if (!walked.files.length) {
        return { fatal: "订阅目录 " + ROOT + " 下没有找到路线 JSON。请先在 BetterGI 里订阅「敌人与魔物」路线。" };
    }

    for (let i = 0; i < walked.files.length; i++) {
        const relPath = walked.files[i];
        const text = readRouteText(relPath);
        if (!text) {
            stats.parseErrors++;
            if (sampledErrors.length < 5) sampledErrors.push(relPath + "：读取失败");
            continue;
        }
        const parsed = parseRoute(relPath, text, env);
        if (parsed.error) {
            stats.parseErrors++;
            if (sampledErrors.length < 5) sampledErrors.push(relPath + "：" + parsed.error);
            continue;
        }
        stats.parsed++;
        const route = parsed.route;
        if (route.estimatedCount > 0) stats.countKnown++;
        if (!route.supported) stats.unsupported++;
        stats.byCategory[route.category] = (stats.byCategory[route.category] || 0) + 1;
        stats.byCountry[route.country] = (stats.byCountry[route.country] || 0) + 1;
        routes.push(route);
    }

    for (let i = 0; i < sampledErrors.length; i++) warn(sampledErrors[i]);
    return { routes: routes, stats: stats };
}

/* ------------------------------------------------------------------ */
/* 版本目录选择                                                        */
/* ------------------------------------------------------------------ */

/**
 * 同一族名下若有多个“作者版本/路线版本”目录：
 *   - alternative / mixed / 未登记：只保留路线条数最多的那个目录（其余记日志）；
 *   - complementary / independent：全部保留。
 * mixed 里关系为 disabled / unresolved 的目录先剔除。
 */
function pickVersionRoutes(routes, relations) {
    const kept = [];
    const notes = [];
    const byFamily = groupBy(routes, function (r) { return r.familyName; });

    byFamily.forEach(function (list, familyName) {
        const byDir = groupBy(list, function (r) { return r.versionDir; });
        if (byDir.size <= 1) {
            for (let i = 0; i < list.length; i++) kept.push(list[i]);
            return;
        }

        const rel = relations[familyName] || relations[list[0].familyDir] || null;
        const type = rel && rel.relationType ? String(rel.relationType) : "";
        const disabled = new Set();
        if (rel && rel.dirs) {
            const dirNames = Object.keys(rel.dirs);
            for (let i = 0; i < dirNames.length; i++) {
                const spec = rel.dirs[dirNames[i]];
                if (spec && (spec.relation === "disabled" || spec.relation === "unresolved")) {
                    disabled.add(dirNames[i]);
                }
            }
        }

        let candidates = [];
        byDir.forEach(function (_list, dir) {
            if (!disabled.has(dir)) candidates.push(dir);
        });
        if (!candidates.length) {
            byDir.forEach(function (_list, dir) { candidates.push(dir); });
        }

        const pickOne = type === "alternative" || type === "mixed" || !type;
        if (pickOne) {
            let best = candidates[0];
            let bestCount = -1;
            for (let i = 0; i < candidates.length; i++) {
                const dir = candidates[i];
                const count = byDir.get(dir).length;
                if (count > bestCount || (count === bestCount && String(dir) < String(best))) {
                    best = dir;
                    bestCount = count;
                }
            }
            const chosen = byDir.get(best);
            for (let i = 0; i < chosen.length; i++) kept.push(chosen[i]);
            notes.push("版本选择：" + familyName + " → " + best + "（" + chosen.length + " 条，" + (type || "未登记") + "）");
        } else {
            let total = 0;
            for (let i = 0; i < candidates.length; i++) {
                const chosen = byDir.get(candidates[i]);
                total += chosen.length;
                for (let j = 0; j < chosen.length; j++) kept.push(chosen[j]);
            }
            notes.push("版本合并：" + familyName + " → " + candidates.join(" + ") + "（" + total + " 条，" + type + "）");
        }
    });

    for (let i = 0; i < notes.length; i++) info(notes[i]);
    return kept;
}

/* ------------------------------------------------------------------ */
/* 筛选                                                                */
/* ------------------------------------------------------------------ */

function selectRoutes(routes, cfg) {
    const pool = [];
    for (let i = 0; i < routes.length; i++) {
        if (routes[i].supported) pool.push(routes[i]);
    }

    const countries = cfg.countries;
    const categories = cfg.categories;
    const families = cfg.families;
    const drops = cfg.drops || [];
    const hasCountry = countries.length > 0;
    const matchers = [];
    if (categories.length) {
        matchers.push(function (r) { return categories.indexOf(r.category) >= 0; });
    }
    if (families.length) {
        matchers.push(function (r) { return families.indexOf(r.familyName) >= 0; });
    }
    if (drops.length) {
        // 材料选项是“系列名”（如 史莱姆凝液 = 凝液/清/原浆）；路线侧已归一到系列名
        matchers.push(function (r) {
            const list = r.drops || [];
            for (let i = 0; i < list.length; i++) if (drops.indexOf(list[i]) >= 0) return true;
            return false;
        });
    }
    if (!hasCountry && !matchers.length) return pool;

    const intersection = cfg.filterMode === FILTER_INTERSECTION;
    const selected = [];
    for (let i = 0; i < pool.length; i++) {
        const r = pool[i];
        // 国家是硬约束：选了国家，路线必须落在国家里，和并集/交集无关
        if (hasCountry && countries.indexOf(r.country) < 0) continue;
        if (matchers.length) {
            const ok = intersection
                ? matchers.every(function (fn) { return fn(r); })
                : matchers.some(function (fn) { return fn(r); });
            if (!ok) continue;
        }
        selected.push(r);
    }
    return selected;
}

/* ------------------------------------------------------------------ */
/* 目标与进度                                                          */
/* ------------------------------------------------------------------ */

/**
 * 「族内路线版本」硬筛选，先于版本去重执行：
 * 用户选了具体版本目录时，不能被 pickVersionRoutes 的自动挑选覆盖。
 * 掉落材料不在这里筛：它和大类/族名一样参与“交集/并集”组合（selectRoutes）。
 */
function routeGroupLabel(route) {
    const v = route.versionDir === "(根目录)" ? "默认版本（根目录）" : route.versionDir;
    return String(route.familyName) + "｜" + v;
}

/**
 * 「族内路线版本」硬筛选，先于版本去重执行：
 * 用户选了具体版本目录时，不能被 pickVersionRoutes 的自动挑选覆盖。
 * 匹配同时兼容旧写法（只写版本目录名）和面板生成的「族名｜版本」标签。
 * 掉落材料不在这里筛：它和大类/族名一样参与“交集/并集”组合（selectRoutes）。
 */
function filterRoutesForSelection(routes, cfg) {
    const groups = cfg.routeGroups || [];
    if (!groups.length) return { routes: routes, groupRemoved: 0 };
    const list = routes.filter(function (r) {
        return groups.indexOf(r.routeGroup) >= 0 || groups.indexOf(routeGroupLabel(r)) >= 0;
    });
    return { routes: list, groupRemoved: routes.length - list.length };
}

function parseCsvTargets(text) {
    const map = new Map();
    if (!text) return map;
    const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cells = line.split(",");
        if (cells.length < 2) continue;
        const family = cells[0].trim();
        if (!family || family === "族名") continue;
        const n = parseInt(cells[1].trim(), 10);
        if (!isFinite(n) || n < 0) continue;
        map.set(family, n);
    }
    return map;
}

/**
 * 只有“数量已知”的族名才可设目标；全部数量未知的族名不参与目标判定，
 * 否则目标永远到不了、脚本会一直跑。
 */
function buildTargets(selected, cfg, account) {
    const countable = new Set();
    for (let i = 0; i < selected.length; i++) {
        if (selected[i].estimatedCount > 0) countable.add(selected[i].familyName);
    }

    const targets = new Map();
    if (cfg.targetMode === TARGET_UNLIMITED) {
        return { targets: targets, countable: countable };
    }
    if (cfg.targetMode === TARGET_UNIFORM) {
        countable.forEach(function (family) { targets.set(family, cfg.targetCount); });
        return { targets: targets, countable: countable };
    }

    const csv = parseCsvTargets(readScriptText(csvTargetPath(account)));
    csv.forEach(function (n, family) {
        if (countable.has(family)) targets.set(family, n);
    });
    return { targets: targets, countable: countable };
}

function targetReached(targets, counts, familyName) {
    const target = targets.get(familyName);
    if (target === undefined || target === null) return false;
    return (Number(counts[familyName]) || 0) >= target;
}

function writeCsvTemplate(account, families) {
    if (readScriptText(csvTargetPath(account)) !== null) return;
    const lines = ["族名,数量"];
    for (let i = 0; i < families.length; i++) lines.push(families[i] + ",");
    writeScriptText(csvTargetPath(account), lines.join("\n") + "\n");
    info("已生成讨伐目标模板：" + csvTargetPath(account));
}

/* ------------------------------------------------------------------ */
/* CD                                                                  */
/* ------------------------------------------------------------------ */

function canRun(cd, routeId) {
    const record = cd.routes && cd.routes[routeId];
    if (!record || !record.nextAllowedAt) return true;
    const next = Date.parse(record.nextAllowedAt);
    if (isNaN(next)) return true;
    return next <= Date.now();
}

/** 精英路线：下一次凌晨 04:00（严格晚于 now）的本地时间。 */
function nextEliteReset(nowMs) {
    const d = new Date(nowMs);
    d.setHours(ELITE_RESET_HOUR, 0, 0, 0);
    if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
    return d.getTime();
}

/** 路线 CD 到期时间：普通 = 击杀后 12 小时；精英 = 次日凌晨 04:00。 */
function cooldownEndMs(route, hours, nowMs) {
    if (route && route.category === CATEGORY_ELITE) return nextEliteReset(nowMs);
    return nowMs + hours * 3600000;
}

function markCooldown(cd, route, hours) {
    if (!cd.routes) cd.routes = {};
    const now = Date.now();
    const end = cooldownEndMs(route, hours, now);
    cd.routes[route.id] = {
        nextAllowedAt: new Date(end).toISOString(),
        lastRunAt: new Date(now).toISOString(),
        familyName: route.familyName,
        routePath: route.path,
        lastResult: "completed"
    };
    cd.updatedAt = new Date(now).toISOString();
}

/**
 * CD 与进度是“锦上添花”的账本：写失败也不能让整轮讨伐崩掉，
 * 否则一条记录写不进去就把后面的路线全废了。
 */
function tryWriteJson(relPath, value) {
    try {
        writeJsonFile(relPath, value);
        return true;
    } catch (e) {
        warn("记录写入失败（继续执行）：" + relPath + "（" + errorMessage(e) + "）");
        return false;
    }
}

function saveCooldown(account, cd) {
    tryWriteJson(cooldownPath(account), cd);
}

/* ------------------------------------------------------------------ */
/* 执行                                                                */
/* ------------------------------------------------------------------ */

/**
 * 从宿主返回里判断一次路线执行的真实结果。
 * 0.67 起 pathingScript.runFileFromUser 返回 bool（内置路径追踪的 IsSuccess），
 * 旧版本可能返回对象，两者都要认，不能只看 res.success。
 */
function classifyRun(res, err, elapsed) {
    if (err) {
        const message = errorMessage(err);
        if (isCancelText(message)) return { status: "cancelled", elapsed: elapsed, message: message };
        return { status: "failed", elapsed: elapsed, message: message };
    }

    let hostSuccess = null;
    let hostMessage = "";
    if (typeof res === "boolean") {
        hostSuccess = res;
    } else if (res && typeof res === "object") {
        if (typeof res.success === "boolean") hostSuccess = res.success;
        else if (typeof res.IsSuccess === "boolean") hostSuccess = res.IsSuccess;
        if (res.message !== undefined && res.message !== null) hostMessage = String(res.message);
    }

    if (hostSuccess === true) {
        return { status: "completed", elapsed: elapsed, message: hostMessage, source: "host" };
    }

    if (hostSuccess === false) {
        if (elapsed < MIN_ROUTE_MS) {
            return {
                status: "suspect",
                elapsed: elapsed,
                source: "host",
                message: "宿主在 " + elapsed + "ms 内直接返回失败（截图器未初始化 / 游戏窗口失去焦点 / 运行环境已停止都会这样）"
            };
        }
        const msg = hostMessage || "宿主判定路线没走完";
        if (isCancelText(msg)) return { status: "cancelled", elapsed: elapsed, message: msg };
        return { status: "failed", elapsed: elapsed, message: msg + "（" + elapsed + "ms）", source: "host" };
    }

    if (elapsed < MIN_ROUTE_MS) {
        return {
            status: "suspect",
            elapsed: elapsed,
            message: "耗时仅 " + elapsed + "ms 且宿主没有返回结果，疑似没有真正执行",
            source: "none"
        };
    }

    return { status: "completed", elapsed: elapsed, message: "旧宿主无返回值，按耗时判定", source: "legacy" };
}

async function executeRoute(route) {
    const startedAt = Date.now();
    let res = null;
    let err = null;
    try {
        res = await pathingScript.runFileFromUser(route.path);
    } catch (e) {
        err = e;
    }
    const elapsed = Date.now() - startedAt;

    // 路线跑完后探一次取消状态：宿主被取消时 sleep 会抛异常
    if (!err && !sleepSafe()) {
        return { status: "cancelled", elapsed: elapsed, message: "路线结束后检测到取消" };
    }
    return classifyRun(res, err, elapsed);
}

function buildQueue(selected, cd, progress, targets, cfg) {
    const counts = countsFor(progress, cfg.statPeriod);
    const items = [];
    const skipped = { cooldown: 0, target: 0 };
    const skipInfo = new Map();

    for (let i = 0; i < selected.length; i++) {
        const route = selected[i];
        const target = targets.get(route.familyName);
        const current = Number(counts[route.familyName]) || 0;

        if (!canRun(cd, route.id)) {
            skipped.cooldown++;
            const record = (cd.routes || {})[route.id];
            const when = record && record.nextAllowedAt ? formatDateTime(record.nextAllowedAt) : "时间未知";
            skipInfo.set(route.id, "CD 未到（" + when + " 之后可跑）");
            continue;
        }
        if (targetReached(targets, counts, route.familyName)) {
            skipped.target++;
            skipInfo.set(route.id, "目标已达成（已累计 " + current + " / " + target + "）");
            continue;
        }
        const gap = target === undefined || target === null ? Number.MAX_SAFE_INTEGER : Math.max(0, target - current);
        items.push({ route: route, gap: gap });
    }

    items.sort(function (a, b) {
        if (b.gap !== a.gap) return b.gap - a.gap;
        if (b.route.estimatedCount !== a.route.estimatedCount) return b.route.estimatedCount - a.route.estimatedCount;
        return String(a.route.path).localeCompare(String(b.route.path), "zh", { numeric: true });
    });

    const routes = [];
    for (let i = 0; i < items.length; i++) routes.push(items[i].route);
    return { routes: routes, skipped: skipped, skipInfo: skipInfo };
}

/**
 * 打怪路线只负责打，掉落物要靠 BGI 的「自动拾取」实时触发器去捡。
 * 与 AutoGather 的做法一致：运行期挂上 AutoPick，脚本结束后由宿主清理。
 */
function enableAutoPick() {
    try {
        if (typeof dispatcher !== "undefined" && dispatcher && typeof dispatcher.addTimer === "function" &&
            typeof RealtimeTimer !== "undefined") {
            dispatcher.addTimer(new RealtimeTimer("AutoPick"));
            info("已开启 BGI 自动拾取（AutoPick）实时触发器");
        } else {
            info("当前宿主没有 RealtimeTimer，跳过自动拾取（可到 BetterGI 设置里开全局自动拾取）");
        }
    } catch (e) {
        warn("开启自动拾取失败（继续执行）：" + errorMessage(e));
    }
}

function switchParty(partyName) {
    if (!partyName) return;
    try {
        if (typeof genshin !== "undefined" && genshin && typeof genshin.switchParty === "function") {
            genshin.switchParty(partyName);
            info("已切换队伍：" + partyName);
            return;
        }
    } catch (e) {
        warn("切换队伍失败（继续执行）：" + errorMessage(e));
        return;
    }
    warn("宿主没有 genshin.switchParty，忽略队伍设置：" + partyName);
}

const COUNT_SOURCE_TEXT = { description: "描述", filename: "文件名", unknown: "未知" };

/**
 * 扫描 → 入选 的漏斗计数：把“扫描命中多少条”和“真正能执行多少条”分开讲，
 * 免得用户看到 scan.json 的地区计数和报告的入选数对不上。
 */
function countSelectionLayers(scan, cfg) {
    const hasCountry = cfg.countries.length > 0;
    const inCountry = hasCountry
        ? function (r) { return cfg.countries.indexOf(r.country) >= 0; }
        : function () { return true; };
    const supported = scan.routes.filter(function (r) { return r.supported && inCountry(r); });
    const groups = cfg.routeGroups || [];
    const afterGroups = groups.length
        ? supported.filter(function (r) {
            return groups.indexOf(r.routeGroup) >= 0 || groups.indexOf(routeGroupLabel(r)) >= 0;
        })
        : supported;
    return {
        afterGroups: afterGroups.length,
        groupRemoved: supported.length - afterGroups.length,
        groupFilterActive: groups.length > 0
    };
}

function buildRouteFunnel(scan, cfg, routes, selected, extras) {
    const hasCountry = cfg.countries.length > 0;
    const inCountry = hasCountry
        ? function (r) { return cfg.countries.indexOf(r.country) >= 0; }
        : function () { return true; };
    const countryHit = scan.routes.filter(inCountry).length;
    const unsupported = scan.routes.filter(function (r) { return !r.supported && inCountry(r); }).length;
    const supportedHit = scan.routes.filter(function (r) { return r.supported && inCountry(r); }).length;
    const pickedSupported = routes.filter(function (r) { return r.supported && inCountry(r); }).length;
    const ex = extras || {};
    return {
        hasCountry: hasCountry,
        raw: scan.routes.length,
        countryHit: countryHit,
        unsupported: unsupported,
        groupFilterActive: !!ex.groupFilterActive,
        groupRemoved: ex.groupRemoved || 0,
        dedup: (ex.afterGroups !== undefined ? ex.afterGroups : supportedHit) - pickedSupported,
        filtered: pickedSupported - selected.length
    };
}

/** 路线预计击杀数的可读文本（数量是推断值，必须带来源）。 */
function routeCountText(route) {
    if (!route.estimatedCount) return "数量未知";
    const source = COUNT_SOURCE_TEXT[route.countSource] || route.countSource || "未知";
    return "约 " + route.estimatedCount + " 只（来源：" + source + "）";
}

function writeRunReport(cfg, report, scan) {
    const lines = [];
    lines.push("CD-Aware-AutoEnemy 运行报告");
    lines.push("时间：" + formatDateTime(new Date().toISOString()));
    lines.push("账号：" + cfg.accountName + "；运行模式：" + cfg.runMode);
    lines.push("");
    lines.push("【筛选条件】");
    lines.push("组合方式：" + cfg.filterMode);
    lines.push("地区：" + (cfg.countries.length ? cfg.countries.join("、") : "不限"));
    lines.push("大类：" + (cfg.categories.length ? cfg.categories.join("、") : "不限"));
    lines.push("族名：" + (cfg.families.length ? cfg.families.join("、") : "不限（全部族名）"));
    lines.push("材料：" + (cfg.drops.length ? cfg.drops.join("、") : "不限") + (cfg.drops.length ? "（系列名，与大类/族名一起按「" + cfg.filterMode + "」组合）" : ""));
    lines.push("路线版本：" + (cfg.routeGroups.length ? cfg.routeGroups.join("、") : "不限（每族自动选一条版本）"));
    lines.push("目标模式：" + cfg.targetMode +
        (cfg.targetMode === TARGET_UNIFORM ? "（每种 " + cfg.targetCount + " 只）" : ""));
    lines.push("统计周期：" + cfg.statPeriod);
    lines.push("CD：普通怪物路线 " + cfg.cooldownHours + " 小时；精英怪物路线每天 " + pad2(ELITE_RESET_HOUR) + ":00 刷新");
    lines.push("战斗队伍：" + (cfg.partyName ? cfg.partyName : "不切换"));
    if (scan && scan.stats) {
        lines.push("订阅扫描：" + scan.stats.files + " 条 JSON，解析成功 " + scan.stats.parsed + " 条");
        lines.push("按大类：" + CATEGORY_NORMAL + " " + (scan.stats.byCategory[CATEGORY_NORMAL] || 0) +
            " 条 / " + CATEGORY_ELITE + " " + (scan.stats.byCategory[CATEGORY_ELITE] || 0) + " 条");
    }
    lines.push("");
    lines.push("【筛选结果】");
    const funnel = report.funnel;
    if (funnel) {
        lines.push("订阅路线：" + funnel.raw + " 条");
        if (funnel.hasCountry) {
            lines.push("地区命中「" + cfg.countries.join("、") + "」：" + funnel.countryHit + " 条");
        }
        lines.push("不可执行（首领/待核/混合/未登记族名）：" + funnel.unsupported + " 条");
        if (funnel.groupRemoved > 0) {
            lines.push("路线版本筛选：" + funnel.groupRemoved + " 条（未勾选「" + cfg.routeGroups.join("、") + "」的版本目录）");
        }
        lines.push("同族名多版本去重：" + funnel.dedup + " 条（一个族名只留路线最多的作者版本，详见日志「版本选择」）");
        if (funnel.filtered > 0) lines.push("其它筛选（大类/族名/材料，" + cfg.filterMode + "）：" + funnel.filtered + " 条");
    }
    lines.push("入选路线：" + report.selected + " 条");
    lines.push("自动拾取：运行路线期间开启（BGI AutoPick 实时触发器）");
    lines.push("进入执行队列：" + report.queued + " 条（CD 跳过 " + report.skippedCooldown + " 条，目标已达成跳过 " + report.skippedTarget + " 条）");
    lines.push("实际尝试：" + report.attempted + " 条");
    lines.push("");
    lines.push("【执行清单】（按实际执行顺序）");
    if (report.attemptLines.length) {
        for (let i = 0; i < report.attemptLines.length; i++) lines.push(report.attemptLines[i]);
    } else {
        lines.push("无");
    }
    lines.push("");
    lines.push("【跳过清单】");
    if (report.skipLines.length) {
        for (let i = 0; i < report.skipLines.length; i++) lines.push(report.skipLines[i]);
    } else {
        lines.push("无");
    }
    lines.push("");
    lines.push("【统计】");
    lines.push("完成：" + report.completed + "；失败：" + report.failed + "；疑似未执行：" + report.suspect + "；取消：" + report.cancelled);
    lines.push("累计击杀（估算）：" + report.kills);
    if (report.stopReason) lines.push("中止原因：" + report.stopReason);
    return lines.join("\n") + "\n";
}

function writeRunReportSafe(cfg, report, scan) {
    const fileName = "run_" + stampKey(new Date()) + ".txt";
    let text = "";
    try {
        text = writeRunReport(cfg, report, scan);
        writeScriptText(reportDir(cfg.accountName) + "/" + fileName, text);
        info("运行报告：" + reportDir(cfg.accountName) + "/" + fileName);
    } catch (e) {
        warn("报告写入失败：" + errorMessage(e));
    }
    return text;
}

async function runExecute(cfg, env, scan) {
    const preselected = filterRoutesForSelection(scan.routes, cfg);
    const funnelExtras = countSelectionLayers(scan, cfg);
    const routes = pickVersionRoutes(preselected.routes, env.relations);
    const selected = selectRoutes(routes, cfg);

    const report = {
        funnel: buildRouteFunnel(scan, cfg, routes, selected, funnelExtras),
        selected: selected.length,
        queued: 0,
        skippedCooldown: 0,
        skippedTarget: 0,
        attempted: 0,
        completed: 0,
        failed: 0,
        suspect: 0,
        cancelled: 0,
        kills: 0,
        stopReason: "",
        attemptLines: [],
        skipLines: []
    };

    info("扫描 " + scan.stats.files + " 条 JSON，解析成功 " + scan.stats.parsed + " 条，可执行候选 " + selected.length + " 条");

    if (!selected.length) {
        report.stopReason = "筛选后没有可执行路线（检查运行模式 / 筛选条件 / 订阅目录 " + ROOT + "）";
        warn(report.stopReason);
        writeRunReportSafe(cfg, report, scan);
        return { status: "EMPTY", report: report };
    }

    ensureAccountDirs(cfg.accountName);
    writeCsvTemplate(cfg.accountName, collectSupportedFamilyNames(scan.routes));

    const cd = loadCooldown(cfg.accountName);
    const progress = loadProgress(cfg.accountName);
    RUNTIME.runKills = {};

    const targetInfo = buildTargets(selected, cfg, cfg.accountName);
    const queueInfo = buildQueue(selected, cd, progress, targetInfo.targets, cfg);
    report.queued = queueInfo.routes.length;
    report.skippedCooldown = queueInfo.skipped.cooldown;
    report.skippedTarget = queueInfo.skipped.target;

    info("队列 " + queueInfo.routes.length + " 条（CD 跳过 " + queueInfo.skipped.cooldown + "，目标已达成跳过 " + queueInfo.skipped.target + "）");
    for (let s = 0; s < selected.length; s++) {
        const why = queueInfo.skipInfo.get(selected[s].id);
        if (why) report.skipLines.push(selected[s].familyName + "｜" + selected[s].fileName + " → " + why);
    }
    if (cfg.targetMode !== TARGET_UNLIMITED) {
        const missing = [];
        targetInfo.countable.forEach(function (family) { missing.push(family); });
        info("有数量数据的族名 " + missing.length + " 个；其余族名数量未知，不参与目标判定");
    }

    if (!queueInfo.routes.length) {
        report.stopReason = "没有需要执行的路线（全部在 CD 内或目标已达成）";
        info(report.stopReason);
        writeRunReportSafe(cfg, report, scan);
        return { status: "NOTHING_TO_DO", report: report };
    }

    switchParty(cfg.partyName);
    enableAutoPick();

    let consecutiveSuspect = 0;
    let cursor = -1;
    for (let i = 0; i < queueInfo.routes.length; i++) {
        cursor = i;
        if (RUNTIME.cancel) {
            report.stopReason = "运行被取消";
            break;
        }
        if (!sleepSafe()) {
            report.stopReason = "运行被取消";
            break;
        }

        const route = queueInfo.routes[i];
        const prefix = "[" + (i + 1) + "/" + queueInfo.routes.length + "]";
        const head = route.familyName + "｜" + route.fileName;

        const counts = countsFor(progress, cfg.statPeriod);
        if (targetReached(targetInfo.targets, counts, route.familyName)) {
            report.skippedTarget++;
            const target = targetInfo.targets.get(route.familyName);
            const now = Number(counts[route.familyName]) || 0;
            const why = "目标已达成（已累计 " + now + " / " + target + "）";
            report.skipLines.push(head + " → " + why);
            info(prefix + " 跳过 " + head + "：" + why);
            continue;
        }

        report.attempted++;
        info(prefix + " " + head);

        const result = await executeRoute(route);

        if (result.status === "cancelled") {
            report.cancelled++;
            report.stopReason = "用户取消（" + (result.message || "宿主取消") + "）";
            report.attemptLines.push(prefix + " " + head + " → 取消（" + result.elapsed + "ms）：" + (result.message || "宿主取消"));
            info("检测到取消，停止后续路线；本次不写 CD。");
            break;
        }

        if (result.status === "completed") {
            consecutiveSuspect = 0;
            report.completed++;
            const kills = route.estimatedCount || 0;
            report.kills += kills;
            if (kills > 0) {
                addKills(counts, route.familyName, kills);
                if (cfg.statPeriod !== PERIOD_RUN) tryWriteJson(progressPath(cfg.accountName), progress);
            }
            markCooldown(cd, route, cfg.cooldownHours);
            saveCooldown(cfg.accountName, cd);
            const nextText = formatDateTime(cd.routes[route.id].nextAllowedAt);
            const countText = routeCountText(route);
            const sourceNote = result.source === "legacy" ? "；宿主无返回值，按耗时判定" : "";
            report.attemptLines.push(prefix + " " + head + " → 完成 " + result.elapsed + "ms；" + countText + sourceNote + "；CD → " + nextText);
            info("完成（" + result.elapsed + "ms，" + (result.source || "?") + "），" + countText + "，CD 到 " + nextText);
            continue;
        }

        if (result.status === "suspect") {
            report.suspect++;
            consecutiveSuspect++;
            report.attemptLines.push(prefix + " " + head + " → 疑似未执行（" + result.elapsed + "ms）：" + result.message);
            error(result.message);
            if (consecutiveSuspect >= MAX_SUSPECT_RUNS) {
                report.stopReason = "连续 " + consecutiveSuspect + " 次疑似未真正执行，已中止（不写 CD）";
                error(report.stopReason);
                break;
            }
            continue;
        }

        consecutiveSuspect = 0;
        report.failed++;
        report.attemptLines.push(prefix + " " + head + " → 失败（" + result.elapsed + "ms）：" + result.message);
        warn("失败（" + result.elapsed + "ms）：" + result.message + "；不写 CD，继续下一条");
    }

    for (let k = cursor + 1; k < queueInfo.routes.length; k++) {
        const rest = queueInfo.routes[k];
        report.attemptLines.push("[" + (k + 1) + "/" + queueInfo.routes.length + "] " + rest.familyName + "｜" + rest.fileName + " → 未执行（本轮已中止）");
    }

    saveCooldown(cfg.accountName, cd);
    tryWriteJson(progressPath(cfg.accountName), progress);

    writeRunReportSafe(cfg, report, scan);

    info("本轮结束：完成 " + report.completed + "，失败 " + report.failed + "，疑似 " + report.suspect + "，取消 " + report.cancelled + "，估算击杀 " + report.kills);
    if (report.stopReason) warn("中止原因：" + report.stopReason);

    try {
        if (typeof notification !== "undefined" && notification && typeof notification.send === "function") {
            notification.send(APP.name + "：完成 " + report.completed + " 条，失败 " + report.failed + " 条" +
                (report.stopReason ? "（" + report.stopReason + "）" : ""));
        }
    } catch (e) {
        // 通知失败不影响结果
    }

    return { status: "DONE", report: report };
}

/* ------------------------------------------------------------------ */
/* 扫描模式：生成配置面板与缓存                                        */
/* ------------------------------------------------------------------ */

function collectSupportedFamilyNames(routes) {
    const set = new Set();
    for (let i = 0; i < routes.length; i++) if (routes[i].supported) set.add(routes[i].familyName);
    const names = [];
    set.forEach(function (n) { names.push(n); });
    names.sort(function (a, b) { return String(a).localeCompare(String(b), "zh"); });
    return names;
}

function buildSettingsUi(scan, env) {
    const supportedRoutes = [];
    for (let i = 0; i < scan.routes.length; i++) if (scan.routes[i].supported) supportedRoutes.push(scan.routes[i]);

    // 族内版本组：只给「扫到 2 个及以上版本目录」的族各生成一个多选框（标题=族名，选项=各版本目录）
    const familyVersionMap = new Map();
    const dropSet = new Set();
    for (let i = 0; i < supportedRoutes.length; i++) {
        const r = supportedRoutes[i];
        const family = String(r.familyName || "");
        const dir = String(r.versionDir || "");
        if (family && dir) {
            if (!familyVersionMap.has(family)) familyVersionMap.set(family, new Map());
            const m = familyVersionMap.get(family);
            m.set(dir, (m.get(dir) || 0) + 1);
        }
        const drops = r.drops || [];
        for (let d = 0; d < drops.length; d++) dropSet.add(drops[d]);
    }
    const versionFamilies = [];
    familyVersionMap.forEach(function (dirs, family) {
        if (dirs.size < 2) return;
        const dirNames = [];
        dirs.forEach(function (_n, dir) { dirNames.push(dir); });
        dirNames.sort(function (a, b) { return String(a).localeCompare(String(b), "zh", { numeric: true }); });
        versionFamilies.push({ family: family, dirs: dirNames });
    });
    versionFamilies.sort(function (a, b) { return String(a.family).localeCompare(String(b.family), "zh"); });
    const dropOptions = [];
    dropSet.forEach(function (n) { dropOptions.push(n); });
    dropOptions.sort(function (a, b) { return String(a).localeCompare(String(b), "zh"); });
    // 显示成「系列名（成员/成员/成员）」：同一系列只占一个勾选，勾一次=整个系列
    const dropLabels = dropOptions.map(function (n) { return dropOptionLabel(n, env.materialTiers); });

    const familyStats = new Map();
    for (let i = 0; i < supportedRoutes.length; i++) {
        const r = supportedRoutes[i];
        if (!familyStats.has(r.familyName)) familyStats.set(r.familyName, { count: 0, category: r.category });
        familyStats.get(r.familyName).count++;
    }
    const familyNames = [];
    familyStats.forEach(function (_v, k) { familyNames.push(k); });
    familyNames.sort(function (a, b) { return String(a).localeCompare(String(b), "zh"); });

    // 地区选项：只列订阅里实际出现的地区（外加“未识别地区”）
    const countrySet = new Set();
    for (let i = 0; i < scan.routes.length; i++) countrySet.add(scan.routes[i].country);
    const countryNames = [];
    countrySet.forEach(function (n) { countryNames.push(n); });
    const catalogOrder = ["蒙德", "璃月", "稻妻", "须弥", "枫丹", "纳塔", "挪德卡莱", "至冬"];
    countryNames.sort(function (a, b) {
        if (a === UNKNOWN_COUNTRY) return 1;
        if (b === UNKNOWN_COUNTRY) return -1;
        const ia = catalogOrder.indexOf(a);
        const ib = catalogOrder.indexOf(b);
        if (ia >= 0 && ib >= 0) return ia - ib;
        return String(a).localeCompare(String(b), "zh");
    });

    const eliteCount = scan.stats.byCategory[CATEGORY_ELITE] || 0;
    const normalCount = scan.stats.byCategory[CATEGORY_NORMAL] || 0;

    // separator 控件只支持 {"type":"separator"}（官方文档明确“仅此一种用法”），
    // 所以分组标题写进该组第一个控件的 label，用换行区分。
    const overview = "【订阅概览】扫描时间 " + formatDateTime(new Date().toISOString()) +
        "；订阅 JSON " + scan.stats.files + " 条；可执行 " + supportedRoutes.length + " 条" +
        "（普通 " + normalCount + " / 精英 " + eliteCount + "）；族名 " + familyNames.length + " 个";

    const ui = [];
    ui.push({
        name: "runMode",
        type: "select",
        label: "运行模式",
        options: [MODE_RUN, MODE_SCAN, MODE_RESET],
        default: MODE_RUN
    });
    ui.push({ type: "separator" });
    ui.push({
        name: "filterMode",
        type: "select",
        label: overview + "\n多个筛选条目的组合方式",
        options: [FILTER_INTERSECTION, FILTER_UNION],
        default: FILTER_INTERSECTION
    });

    ui.push({ type: "separator" });
    ui.push({
        name: "countries",
        type: "multi-checkbox",
        label: "【按地区筛选】不选 = 不限；地区和下面两项是“与”的关系\n地区",
        options: countryNames,
        default: []
    });

    ui.push({ type: "separator" });
    ui.push({
        name: "categories",
        type: "multi-checkbox",
        label: "【按怪物大类筛选】不选 = 不限\n大类",
        options: [CATEGORY_NORMAL, CATEGORY_ELITE],
        default: []
    });

    ui.push({ type: "separator" });
    ui.push({
        name: "families",
        type: "multi-checkbox",
        label: "【按怪物族名筛选】共 " + familyNames.length + " 个，不选 = 全部执行\n族名",
        options: familyNames,
        default: []
    });

    ui.push({ type: "separator" });
    ui.push({
        name: "drops",
        type: "multi-checkbox",
        label: "【按掉落材料筛选】一个选项 = 整套材料系列（如「史莱姆凝液（史莱姆凝液/史莱姆清/史莱姆原浆）」只勾一次就整系列命中）；" +
            "与大类、族名一起按上面的“组合方式”参与交集/并集；不选 = 不限\n" +
            "材料（共 " + dropOptions.length + " 个系列）",
        options: dropLabels,
        default: []
    });

    ui.push({ type: "separator" });
    for (let v = 0; v < versionFamilies.length; v++) {
        const vf = versionFamilies[v];
        const opts = [];
        for (let d = 0; d < vf.dirs.length; d++) {
            opts.push(vf.dirs[d] === "(根目录)" ? "默认版本（根目录）" : vf.dirs[d]);
        }
        ui.push({
            name: "ver_" + vf.family,
            type: "multi-checkbox",
            label: "【族内路线版本】" + vf.family + "-{共 " + vf.dirs.length + " 个版本目录}" +
                "（勾哪些跑哪些；一个都不勾 = 自动选路线最多的版本）",
            options: opts,
            default: []
        });
    }

    ui.push({ type: "separator" });
    ui.push({
        name: "targetMode",
        type: "select",
        label: "【讨伐目标】只对文件名/描述里写明数量的路线生效\n" +
            "目标模式（CSV 独立目标：编辑 record/<账号>/讨伐目标.csv，两列：族名,数量）",
        options: [TARGET_UNLIMITED, TARGET_UNIFORM, TARGET_CSV],
        default: TARGET_UNLIMITED
    });
    ui.push({
        name: "targetCount",
        type: "input-text",
        label: "每种怪物统一数量（目标模式=统一数量时生效）",
        default: "50"
    });
    ui.push({
        name: "statPeriod",
        type: "select",
        label: "统计周期（目标按这个周期累计，“单次运行”=不累计）",
        options: [PERIOD_DAY, PERIOD_RUN, PERIOD_WEEK, PERIOD_ALL],
        default: PERIOD_DAY
    });

    ui.push({ type: "separator" });
    ui.push({
        name: "partyName",
        type: "input-text",
        label: "【队伍与账号】\n战斗队伍名称（留空 = 不切换队伍）"
    });
    ui.push({
        name: "accountName",
        type: "input-text",
        label: "记录用账号名（多账号请填不同名字）",
        default: DEFAULT_ACCOUNT
    });

    ui.push({ type: "separator" });
    ui.push({
        name: "cooldownHours",
        type: "input-text",
        label: "【CD】普通怪物路线成功后多少小时内不重复（默认 12 小时）；精英怪物路线固定每天凌晨 04:00 刷新\n普通路线 CD 小时数",
        default: String(DEFAULT_CD_HOURS)
    });

    return ui;
}

function writeScanArtifacts(cfg, env, scan) {
    ensureAccountDirs(cfg.accountName);

    const ui = buildSettingsUi(scan, env);
    writeJsonFile("settings.json", ui);
    info("已更新配置面板：settings.json（族名选项 " + collectSupportedFamilyNames(scan.routes).length + " 个）");

    const familySummary = {};
    const supportedFamilyNames = collectSupportedFamilyNames(scan.routes);
    for (let i = 0; i < supportedFamilyNames.length; i++) {
        familySummary[supportedFamilyNames[i]] = 0;
    }
    for (let i = 0; i < scan.routes.length; i++) {
        const r = scan.routes[i];
        if (!r.supported) continue;
        if (familySummary[r.familyName] === undefined) familySummary[r.familyName] = 0;
        familySummary[r.familyName]++;
    }

    const cache = {
        schemaVersion: 1,
        scannedAt: new Date().toISOString(),
        appVersion: APP.version,
        stats: scan.stats,
        families: familySummary,
        countries: scan.stats.byCountry
    };
    writeJsonFile(scanCachePath(), cache);

    writeCsvTemplate(cfg.accountName, supportedFamilyNames);

    info("扫描完成：普通 " + (scan.stats.byCategory[CATEGORY_NORMAL] || 0) +
        " 条，精英 " + (scan.stats.byCategory[CATEGORY_ELITE] || 0) +
        " 条，不支持 " + scan.stats.unsupported + " 条，数量已知 " + scan.stats.countKnown + " 条");
    info("下一步：把“运行模式”改成「" + MODE_RUN + "」再运行一次即可开始执行。");
    return { status: "SCAN_DONE", stats: scan.stats };
}

/* ------------------------------------------------------------------ */
/* 重置 CD                                                             */
/* ------------------------------------------------------------------ */

function resetAll(cfg) {
    ensureAccountDirs(cfg.accountName);
    const cd = emptyCooldown(cfg.accountName);
    saveCooldown(cfg.accountName, cd);
    const progress = emptyProgress();
    tryWriteJson(progressPath(cfg.accountName), progress);
    info("已清空账号「" + cfg.accountName + "」的全部 CD 与累计进度。");
    return { status: "RESET_DONE" };
}

/* ------------------------------------------------------------------ */
/* 入口                                                                */
/* ------------------------------------------------------------------ */

async function main() {
    info("启动 v" + APP.version);
    if (!hostReady()) {
        error("未检测到 BetterGI 宿主（file / pathingScript 全局不存在），请在 BetterGI 的脚本页运行本脚本。");
        return { status: "NO_HOST" };
    }

    const env = loadAssets();
    const cfg = readConfig();
    info("运行模式：" + cfg.runMode + "；筛选方式：" + cfg.filterMode + "；账号：" + cfg.accountName);

    if (cfg.runMode === MODE_RESET) return resetAll(cfg);

    const scan = scanAll(env);
    if (scan.fatal) {
        error(scan.fatal);
        return { status: "SCAN_FATAL", message: scan.fatal };
    }
    info("订阅扫描：JSON " + scan.stats.files + " 条，解析成功 " + scan.stats.parsed +
        " 条，失败 " + scan.stats.parseErrors + " 条，不支持 " + scan.stats.unsupported + " 条");

    if (cfg.runMode === MODE_SCAN) return writeScanArtifacts(cfg, env, scan);
    return runExecute(cfg, env, scan);
}

function boot() {
    if (!hostReady()) return null;
    const promise = (async function () {
        try {
            return await main();
        } catch (e) {
            error("未捕获异常：" + errorMessage(e));
            return { status: "CRASH", message: errorMessage(e) };
        }
    })();
    try {
        if (typeof globalThis !== "undefined") globalThis.__CDAE_LAST__ = promise;
    } catch (e) {
        // 忽略
    }
    return promise;
}

boot();
