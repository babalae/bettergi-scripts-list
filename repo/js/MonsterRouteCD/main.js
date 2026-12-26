eval(file.readTextSync("lib/core.js"));

const ROUTE_ROOTS = ["敌人与魔物", "锄地专区"];
const RECORD_DIR = "records";
const SELECTOR_HTML = "assets/monster_selector.html";
const SELECTOR_WINDOW_ID = "monster-route-selector";
const MODE_SELECT = "打开面板";
const MODE_CLEAR = "清除冷却";
const DEFAULT_KEYWORD_BLACKLIST = "暂不可用 不跑 不建议";
function getRouteBlacklist() {
    return String(getScriptSetting("keywordBlacklist", DEFAULT_KEYWORD_BLACKLIST) || "");
}

const routeCatalog = JSON.parse(file.readTextSync("assets/route_catalog.json"));
const refreshAsset = JSON.parse(file.readTextSync("assets/monster_refresh.json"));
const refreshLookup = buildRefreshLookup(refreshAsset);

let knownCategories = [];
for (const [routePath, entry] of Object.entries(routeCatalog.routes || {})) {
    if (routePath.startsWith("敌人与魔物/") && entry.category) knownCategories.push(entry.category);
}
knownCategories = Array.from(new Set(knownCategories));

function getScriptSetting(name, defaultValue) {
    if (settings == null) return defaultValue;
    try {
        const direct = settings[name];
        if (direct !== undefined && direct !== null) return direct;
        const lower = name.toLowerCase();
        for (const key of Object.keys(settings)) {
            if (key.toLowerCase() === lower) {
                const value = settings[key];
                if (value !== undefined && value !== null) return value;
            }
        }
    } catch (_) {
        // 读取失败时使用调用方提供的默认值。
    }
    return defaultValue;
}

function setScriptSetting(name, value) {
    const lower = name.toLowerCase();
    const keys = Object.keys(settings || {});
    const key = keys.find((item) => item.toLowerCase() === lower) || name;
    settings[key] = value;
}

let cachedMonsterSelection = null;

function settingKey(name) {
    const lower = name.toLowerCase();
    return Object.keys(settings || {}).find((item) => item.toLowerCase() === lower) || "";
}

function migrateSelection(newName, legacyName) {
    let values = null;
    const savedKey = settingKey(newName);
    const saved = savedKey ? settings[savedKey] : undefined;
    if (typeof saved === "string") {
        try {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) values = parsed.map(String);
        } catch (_) {}
    }
    const legacyKey = settingKey(legacyName);
    if (values == null && legacyKey) {
        try { values = Array.from(settings[legacyKey]).map(String); } catch (_) { values = []; }
    }
    if (legacyKey) {
        try { delete settings[legacyKey]; } catch (_) { try { settings[legacyKey] = null; } catch (_) {} }
    }
    values = values || [];
    setScriptSetting(newName, JSON.stringify(values));
    return values;
}

function getSelectedMonsterLists() {
    if (!cachedMonsterSelection) {
        cachedMonsterSelection = {
            categories: migrateSelection("monsterCategorySelection", "monsterCategories"),
            types: migrateSelection("monsterTypeSelection", "monsterTypes"),
        };
    }
    return cachedMonsterSelection;
}

function normalizeRunMode(value) {
    const mode = String(value || "");
    if ([MODE_SELECT, "选择怪物（打开面板）", "查看可运行路线（只检查，不执行）", "预览匹配与冷却", "直接跑图", "执行选中的打怪路线"].includes(mode)) return MODE_SELECT;
    if ([MODE_CLEAR, "清除当前 UID 所选路线的冷却"].includes(mode)) return MODE_CLEAR;
    return MODE_SELECT;
}

(async function () {
    setGameMetrics(1920, 1080, 1.25);
    try {
        let mode = normalizeRunMode(getScriptSetting("runMode", MODE_SELECT));
        log.info("模式：{0}", mode);
        if (mode === MODE_CLEAR) {
            const account = await getWorldOwnerUid();
            const record = loadUidRecord(account.uid);
            resetAllCooldowns(record);
            setScriptSetting("runMode", MODE_SELECT);
            return;
        }
        const scanStartedAt = Date.now();
        const routes = scanAvailableRoutes();
        log.info("索引：{0} 条，{1} ms", routes.length, Date.now() - scanStartedAt);
        if (!routes.length) {
            log.error("未找到已安装路线：敌人与魔物 / 锄地专区");
            return;
        }
        if (mode === MODE_SELECT) {
            if (!await openMonsterSelector(routes)) return;
        }
        const selection = getSelectedMonsterLists();
        const selectedCategories = selection.categories;
        const selectedTypes = selection.types;
        log.info("已选：大类 {0}，具体怪物 {1}", selectedCategories.length, selectedTypes.length);
        const explicitSelection = selectedCategories.length > 0 || selectedTypes.length > 0;
        if (!explicitSelection) {
            log.error("请先勾选怪物大类或具体怪物");
            return;
        }
        if (!await switchConfiguredParty()) return;

        const account = await getWorldOwnerUid();
        const record = loadUidRecord(account.uid);
        const now = Date.now();
        const migrated = record._needsMigration === true;
        delete record._needsMigration;
        if (migrated || refreshCooldownFlags(record, now)) saveUidRecord(record);

        const selected = filterRoutes(routes, {
            monsterCategories: selectedCategories,
            monsterTypes: selectedTypes,
            keywordBlacklist: getRouteBlacklist(),
            record,
            now,
        });
        logSelectionSummary(routes.length, selected, now);
        if (!selected.included.length) {
            log.info("无可执行路线");
            return;
        }

        await runSelectedRoutes(account.uid, record, selected.included);
    } catch (error) {
        log.error("执行失败：{0}", error && error.message ? error.message : String(error));
        if (error && error.stack) log.debug(error.stack);
    }
})();

function scanAvailableRoutes() {
    const installedFiles = [];
    for (const root of ROUTE_ROOTS) {
        try {
            if (!pathingScript.IsExists(root)) continue;
            collectJsonFiles(root, installedFiles);
        } catch (error) {
            log.debug("读取目录失败 {0}：{1}", root, String(error));
        }
    }

    const routes = [];
    const installedNormalizedPaths = new Set();
    const catalogByNormalizedPath = new Map();
    for (const [catalogPath, entry] of Object.entries(routeCatalog.routes || {})) {
        catalogByNormalizedPath.set(normalizeRoutePath(catalogPath), entry);
    }
    for (const installedPath of installedFiles) {
        const normalized = normalizeRoutePath(installedPath);
        installedNormalizedPaths.add(normalized);
        const catalogEntry = catalogByNormalizedPath.get(normalized) || null;
        let routeJson = { info: { name: stripJsonExtension(fileNameOf(normalized)) } };
        // 索引已有时不再同步读取每个路线文件；仅未收录的新路线回退解析 JSON。
        if (!catalogEntry) {
            try {
                routeJson = JSON.parse(pathingScript.ReadTextSync(installedPath));
            } catch (error) {
                log.warn("跳过无效路线 {0}：{1}", installedPath, error && error.message ? error.message : String(error));
                continue;
            }
        }
        const route = buildRouteDescriptor(installedPath, routeJson, catalogEntry, knownCategories);
        route.executionMode = "user-file";
        routes.push(route);
    }

    // 完整脚本仓库的锄地专区带“包含以下怪物”描述，快照随插件保存。
    // 用户若也把同名路线安装到 User\AutoPathing，则优先执行用户目录中的版本。
    for (const [catalogPath, catalogEntry] of Object.entries(routeCatalog.routes || {})) {
        const normalized = normalizeRoutePath(catalogPath);
        if (!normalized.startsWith("锄地专区/") || installedNormalizedPaths.has(normalized)) continue;
        const bundledPath = `assets/routes/${normalized}`;
        const route = buildRouteDescriptor(normalized, { info: { name: stripJsonExtension(fileNameOf(normalized)) } }, catalogEntry, knownCategories);
        route.executionMode = "bundled-file";
        route.bundledPath = bundledPath;
        routes.push(route);
    }
    routes.sort((a, b) => a.path.localeCompare(b.path, "zh-Hans-CN", { numeric: true }));
    return routes;
}

function buildMonsterSelectorModel(routes) {
    const keywordBlacklist = getRouteBlacklist();
    const blocked = splitBlacklist(keywordBlacklist);
    const eligibleRoutes = routes.filter((route) => !findBlacklistedKeyword(route, blocked));
    const sortZh = (a, b) => a.localeCompare(b, "zh-Hans-CN", { numeric: true });
    const categoryNames = ["全部打怪路线", ...knownCategories.filter((name) => name !== "全部打怪路线").sort(sortZh)];
    const typeSet = new Set();
    for (const entry of Object.values(routeCatalog.routes || {})) {
        for (const name of Object.keys(entry.monsters || {})) typeSet.add(name);
    }
    const typeNames = Array.from(typeSet).sort(sortZh);
    const makeItems = (names, kind) => names.map((name) => ({
        name,
        routeIndices: eligibleRoutes.reduce((indices, route, index) => {
            const matched = kind === "category"
                ? routeMatchesSelection(route, [name], [])
                : routeMatchesSelection(route, [], [name]);
            if (matched) indices.push(index);
            return indices;
        }, []),
    }));
    const categories = makeItems(categoryNames, "category");
    const types = makeItems(typeNames, "type");
    const validCategories = new Set(categories.map((item) => item.name));
    const validTypes = new Set(types.map((item) => item.name));
    return {
        totalRoutes: eligibleRoutes.length,
        partyName: String(getScriptSetting("partyName", "") || ""),
        keywordBlacklist,
        categories,
        types,
        selectedCategories: getSelectedMonsterLists().categories.filter((name) => validCategories.has(name)),
        selectedTypes: getSelectedMonsterLists().types.filter((name) => validTypes.has(name)),
    };
}

async function openMonsterSelector(routes) {
    if (typeof htmlMask === "undefined") {
        log.error("当前 BetterGI 不支持 HTML 面板");
        return false;
    }
    const model = buildMonsterSelectorModel(routes);
    const validCategories = new Set(model.categories.map((item) => item.name));
    const validTypes = new Set(model.types.map((item) => item.name));
    let windowId = null;
    try {
        await genshin.returnMainUi();
        windowId = htmlMask.show(SELECTOR_HTML, SELECTOR_WINDOW_ID);
        htmlMask.setClickThrough(windowId, false);
        htmlMask.send(windowId, "/init", JSON.stringify(model));
        while (htmlMask.exists(windowId)) {
            const raw = await htmlMask.receive(windowId, 500);
            if (!raw) continue;
            let message;
            try { message = JSON.parse(raw); } catch (_) { continue; }
            if (message.url === "/cancel") {
                htmlMask.respond(windowId, message.requestId, JSON.stringify({ ok: true }));
                htmlMask.close(windowId);
                log.info("已取消选择");
                return false;
            }
            if (message.url !== "/save") continue;
            const payload = typeof message.data === "string" ? JSON.parse(message.data) : (message.data || {});
            const categories = Array.from(payload.categories || []).map(String).filter((name) => validCategories.has(name));
            const types = Array.from(payload.types || []).map(String).filter((name) => validTypes.has(name));
            const partyName = String(payload.partyName || "").trim().slice(0, 50);
            const keywordBlacklist = String(payload.keywordBlacklist ?? getRouteBlacklist()).trim();
            setScriptSetting("monsterCategorySelection", JSON.stringify(categories));
            setScriptSetting("monsterTypeSelection", JSON.stringify(types));
            setScriptSetting("partyName", partyName);
            setScriptSetting("keywordBlacklist", keywordBlacklist);
            cachedMonsterSelection = { categories, types };
            setScriptSetting("runMode", MODE_SELECT);
            htmlMask.respond(windowId, message.requestId, JSON.stringify({ ok: true }));
            log.info("已保存：大类 {0}，具体怪物 {1}，队伍 {2}，跳过 {3}", categories.length, types.length, partyName || "不切换", keywordBlacklist || "无");
            await sleep(80);
            htmlMask.close(windowId);
            return true;
        }
        return false;
    } catch (error) {
        log.error("打开怪物选择面板失败：{0}", error && error.message ? error.message : String(error));
        return false;
    } finally {
        if (windowId && htmlMask.exists(windowId)) {
            try { htmlMask.close(windowId); } catch (_) {}
        }
    }
}

function collectJsonFiles(folder, output) {
    const items = pathingScript.ReadPathSync(folder);
    for (const item of items) {
        if (pathingScript.IsFolder(item)) {
            collectJsonFiles(item, output);
        } else if (/\.json$/i.test(item)) {
            output.push(item);
        }
    }
}

async function switchConfiguredParty() {
    const partyName = String(getScriptSetting("partyName", "") || "").trim();
    if (!partyName) return true;
    try {
        await genshin.returnMainUi();
        if (!await genshin.switchParty(partyName)) {
            log.error("切换队伍失败：{0}", partyName);
            return false;
        }
        log.info("队伍：{0}", partyName);
        return true;
    } catch (error) {
        log.error("切换队伍失败：{0}", partyName);
        log.debug("异常：{0}", error && error.message ? error.message : String(error));
        return false;
    }
}

async function getWorldOwnerUid() {
    await genshin.returnMainUi();
    keyPress("F2");
    await sleep(700);
    let uid = "";
    let coOpMode = false;
    try {
        uid = extractUid(await ocrRegion([1440, 810, 480, 270]));
        const search = await ocrRegion([1638, 90, 87, 63]);
        coOpMode = !search.includes("搜索");
        if (coOpMode) {
            const leaveButton = await ocrRegion([1560, 992, 191, 55]);
            if (leaveButton.includes("离开队伍")) {
                // 客人看到的是房主资料；资源冷却属于房主的世界。
                click(332, 218);
                await sleep(350);
                click(614, 206);
                await sleep(500);
                const hostUid = await ocrRegion([623, 192, 118, 37]);
                const hostDigits = hostUid.replace(/\s+/g, "").match(/\d{6,12}/);
                if (hostDigits) uid = hostDigits[0];
            }
        }
    } finally {
        try {
            await genshin.returnMainUi();
        } catch (_) {
            // 保持原始 UID 识别错误。
        }
    }
    if (!/^\d{6,12}$/.test(uid)) {
        throw new Error("未能从游戏界面识别 UID，请确认已进入游戏主界面后重试");
    }
    log.info("{0} UID：{1}", coOpMode ? "联机" : "单人", maskUid(uid));
    return { uid, coOpMode, source: "ocr" };
}

async function ocrRegion(rect, timeoutMs) {
    const deadline = Date.now() + (timeoutMs || 1600);
    let lastText = "";
    do {
        const region = captureGameRegion();
        try {
            const results = region.findMulti(RecognitionObject.ocr(rect[0], rect[1], rect[2], rect[3]));
            const count = results.count || results.Count || 0;
            const parts = [];
            for (let i = 0; i < count; i++) {
                if (results[i] && results[i].text) parts.push(String(results[i].text));
            }
            lastText = parts.join(" ").replace(/\s+/g, " ").trim();
            if (lastText) return lastText;
        } finally {
            region.dispose();
        }
        await sleep(80);
    } while (Date.now() < deadline);
    return lastText;
}

function extractUid(text) {
    const compact = String(text || "").replace(/\s+/g, "");
    const withLabel = compact.match(/UID[:：]?(\d{6,12})/i);
    if (withLabel) return withLabel[1];
    const digits = compact.match(/\d{6,12}/);
    return digits ? digits[0] : "";
}

function loadUidRecord(uid) {
    const recordPath = `${RECORD_DIR}/${uid}.json`;
    if (!file.IsExists(recordPath)) return createUidRecord(uid);
    try {
        const parsed = JSON.parse(file.readTextSync(recordPath));
        const record = parsed && typeof parsed === "object" ? parsed : createUidRecord(uid);
        const oldSchemaVersion = Number(record.schemaVersion || 0);
        record.schemaVersion = 3;
        record.uid = String(uid);
        // v2 把取消后的 undefined 也写入过冷却，无法证明真的跑完，迁移时一次性清空。
        record.routes = oldSchemaVersion < 3 ? {} : (record.routes || {});
        record.special = oldSchemaVersion < 3 ? {} : (record.special || {});
        if (oldSchemaVersion < 3) record._needsMigration = true;
        delete record.history;
        for (const [routePath, old] of Object.entries(record.routes)) {
            const cooldownUntil = old.cooldownUntil || old.nextAvailableAt || "";
            record.routes[routePath] = {
                inCooldown: typeof old.inCooldown === "boolean" ? old.inCooldown : !!cooldownUntil,
                cooldownUntil,
                lastCompletedAt: old.lastCompletedAt || old.lastSuccessAt || "",
                lastDurationSeconds: old.lastDurationSeconds || 0,
                completionEvidence: old.completionEvidence || "",
            };
        }
        return record;
    } catch (error) {
        log.warn("记录损坏，改用空记录（UID {0}）：{1}", maskUid(uid), String(error));
        return createUidRecord(uid);
    }
}

function saveUidRecord(record) {
    file.writeTextSync(`${RECORD_DIR}/${record.uid}.json`, JSON.stringify(record, null, 2));
}

function logSelectionSummary(total, selected, now) {
    log.info(
        "候选 {0}：可运行 {1}，冷却 {2}，黑名单 {3}，未选 {4}",
        total,
        selected.included.length,
        selected.rejected.cooldown.length,
        selected.rejected.blacklist.length,
        selected.rejected.selection.length
    );
    for (const item of selected.rejected.cooldown.slice(0, 10)) {
        const next = Date.parse(item.cooldownUntil);
        log.info("冷却：{0}，{1} 可运行（剩 {2}）", item.route.path, formatCstDateTime(next), formatDuration(next - now));
    }
    if (selected.rejected.cooldown.length > 10) log.info("其余 {0} 条冷却路线省略", selected.rejected.cooldown.length - 10);
    for (const item of selected.rejected.blacklist.slice(0, 5)) {
        log.debug("黑名单“{0}”：{1}", item.keyword, item.route.path);
    }
}

async function runSelectedRoutes(uid, record, routes) {
    const total = routes.length;
    let attempted = 0;
    // JS 直接调用地图追踪时不会经过 ScriptGroupProject 的原生注册流程，需手动启用拾取触发器。
    dispatcher.AddTrigger(new RealtimeTimer("AutoPick"));
    log.info("已启用自动拾取触发器");
    log.info("开始执行 {0} 条路线（沿用当前配置组）", total);

    for (const route of routes) {
        attempted++;
        log.info("[{0}/{1}] {2}（{3}）", attempted, total, route.path, route.monsters.map((m) => m.name).join("、"));
        const startedAt = Date.now();
        let result = "success";
        let caught = null;
        let returnObserved = "";
        try {
            const returned = route.executionMode === "bundled-file"
                ? await pathingScript.run(file.readTextSync(route.bundledPath))
                : await pathingScript.runFileFromUser(route.installedPath);
            returnObserved = `${typeof returned}:${String(returned)}`;
            if (returned === true) {
                result = "success";
            } else if (returned === false) {
                result = "failed";
            } else {
                // 用户停止任务时宿主可能返回 undefined；这不是完整跑完路径的证据。
                result = "cancelled_or_indeterminate";
                caught = new Error(`地图追踪未返回明确的完成结果（${returnObserved}）`);
            }
        } catch (error) {
            result = "cancelled_or_failed";
            caught = error;
        }
        try {
            await genshin.returnMainUi();
        } catch (_) {
            // 返回主界面的失败不覆盖地图追踪自身的结果。
        }
        const completedAt = Date.now();
        const durationMs = completedAt - startedAt;
        if (result === "success") {
            const schedule = computeNextAvailable(route, completedAt, record, refreshLookup);
            applySuccessfulRun(record, route, completedAt, schedule, durationMs);
            saveUidRecord(record);
            log.info("完成：{0}，耗时 {1}，下次 {2}", route.path, formatDuration(durationMs), formatCstDateTime(schedule.nextAvailableAt));
        } else {
            log.warn("未完成：{0}，耗时 {1}，返回 {2}；不计冷却", route.path, formatDuration(durationMs), returnObserved || "exception");
            if (caught) {
                log.debug("异常：{0}", caught && caught.message ? caught.message : String(caught));
                log.warn("已停止本轮");
                break;
            }
        }
    }
    log.info("本轮：尝试 {0} 条", attempted);
}

function resetAllCooldowns(record) {
    const changed = Object.keys(record.routes || {}).length;
    record.routes = {};
    record.special = {};
    saveUidRecord(record);
    log.info("已清除冷却：{0} 条", changed);
}
