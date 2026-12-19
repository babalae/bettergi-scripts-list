// 纯逻辑工具：路径/怪物解析、筛选以及怪物刷新时间计算。
// 由 main.js 通过 eval(file.readTextSync("lib/core.js")) 载入，也供 Node 测试直接执行。

const CST_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MONSTER_ALIASES = {
    "愚人众先遣队·火统游击兵": "愚人众先遣队·火铳游击兵",
    "愚人众·雷莹术士": "愚人众·雷萤术士",
    "野伏·火伏番": "野伏·火付番",
    "愚人众·霜役人": "愚人众・霜役人",
};

// 老路线没有怪物清单时，只能按仓库目录归类。含“击杀后12小时”成员的大类
// 同时保留次日04:00规则，取两者较晚时间，宁可保守等待也不重复空跑。
const MIXED_12H_CATEGORIES = new Set(["蕈兽", "骗骗花", "飘浮灵", "盗宝团"]);

function normalizeRoutePath(routePath) {
    return String(routePath || "")
        .replace(/\\/g, "/")
        .replace(/^\.\/+/, "")
        .replace(/^pathing\//i, "")
        .replace(/\/+/g, "/");
}

function fileNameOf(routePath) {
    const normalized = normalizeRoutePath(routePath);
    return normalized.slice(normalized.lastIndexOf("/") + 1);
}

function stripJsonExtension(fileName) {
    return String(fileName || "").replace(/\.json$/i, "");
}

function normalizeMonsterName(name) {
    return String(name || "")
        .replace(/[・•‧]/g, "·")
        .replace(/\s+/g, "")
        .trim();
}

function resolveMonsterAlias(name) {
    const normalized = normalizeMonsterName(name);
    const alias = MONSTER_ALIASES[name] || MONSTER_ALIASES[normalized];
    return normalizeMonsterName(alias || normalized);
}

function parseMonsterDescription(description) {
    const text = String(description || "");
    const match = text.match(/包含以下怪物：([^\n。]+)/);
    if (!match) return {};
    const result = {};
    for (const rawItem of match[1].split("、")) {
        const item = rawItem.trim();
        const hit = item.match(/^(\d+(?:\.\d+)?)(?:只|个)(.+)$/);
        if (!hit || /倍率/.test(hit[2])) continue;
        const name = hit[2].trim();
        result[name] = (result[name] || 0) + Number(hit[1]);
    }
    return result;
}

function monsterObjectToList(monsterCounts, kind) {
    return Object.entries(monsterCounts || {})
        .map(([name, count]) => ({ name, count: Number(count) || 1, kind: kind || "specific" }))
        .filter((item) => item.name && !/倍率/.test(item.name));
}

function inferBroadCategory(routePath) {
    const normalized = normalizeRoutePath(routePath);
    const parts = normalized.split("/");
    if ((parts[0] === "敌人与魔物" || parts[0] === "锄地专区") && parts[1]) {
        return parts[1].replace(/@[^@]*$/, "");
    }
    return "";
}

function normalizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    return tags.map((tag) => String(tag).trim()).filter(Boolean);
}

/**
 * 合并仓库索引、路线自身的 info.description 与目录分类，得到稳定的路线描述。
 * catalogEntry 是 assets/route_catalog.json 中与该路线相对路径对应的元素。
 */
function buildRouteDescriptor(installedPath, routeJson, catalogEntry, knownCategories) {
    const relativePath = normalizeRoutePath(installedPath);
    const info = routeJson && routeJson.info ? routeJson.info : {};
    const runtimeMonsters = parseMonsterDescription(info.description);
    const catalogMonsters = catalogEntry && catalogEntry.monsters ? catalogEntry.monsters : {};
    const specificCounts = Object.keys(runtimeMonsters).length ? runtimeMonsters : catalogMonsters;
    const category = inferBroadCategory(relativePath) || (catalogEntry && catalogEntry.category) || "";
    const categories = new Set();
    if (category) categories.add(category);
    for (const rawTag of normalizeTags(catalogEntry && catalogEntry.tags).concat(normalizeTags(info.tags))) {
        for (const known of knownCategories || []) {
            if (rawTag === known || rawTag.includes(`_${known}`) || rawTag.endsWith(known)) categories.add(known);
        }
    }
    let monsters = monsterObjectToList(specificCounts, "specific");
    if (!monsters.length && category) monsters = [{ name: category, count: 1, kind: "broad" }];
    const description = String(info.description || catalogEntry && catalogEntry.description || "");
    const tags = Array.from(new Set(normalizeTags(catalogEntry && catalogEntry.tags).concat(normalizeTags(info.tags))));
    return {
        path: relativePath,
        installedPath: String(installedPath),
        name: String(info.name || stripJsonExtension(fileNameOf(relativePath))),
        category,
        categories: Array.from(categories),
        tags,
        monsters,
        description,
        source: Object.keys(specificCounts).length ? (Object.keys(runtimeMonsters).length ? "route-description" : "repo-catalog") : "path-category",
    };
}

function splitBlacklist(input) {
    return String(input || "").trim().split(/[\s,，;；]+/).map((x) => x.trim()).filter(Boolean);
}

function routeMatchesSelection(route, selectedCategories, selectedTypes) {
    const categories = selectedCategories || [];
    const types = selectedTypes || [];
    if (categories.includes("全部打怪路线")) return true;
    if (!categories.length && !types.length) return false;

    const selectedTypeSet = new Set(types.map(normalizeMonsterName));
    if (route.monsters.some((m) => selectedTypeSet.has(normalizeMonsterName(m.name)))) return true;

    return categories.some((category) => {
        if (route.categories.includes(category) || route.tags.some((tag) => tag.includes(category))) return true;
        return route.monsters.some((m) => {
            if (m.kind !== "specific") return false;
            return normalizeMonsterName(m.name).includes(normalizeMonsterName(category));
        });
    });
}

function findBlacklistedKeyword(route, keywords) {
    const haystack = [
        route.path,
        route.name,
        route.category,
        route.description,
        ...(route.categories || []),
        ...(route.tags || []),
        ...((route.monsters || []).map((m) => m.name)),
    ].join(" ").toLowerCase();
    return (keywords || []).find((keyword) => haystack.includes(String(keyword).toLowerCase())) || "";
}

function filterRoutes(routes, options) {
    const included = [];
    const rejected = { selection: [], blacklist: [], cooldown: [] };
    const keywords = splitBlacklist(options.keywordBlacklist);
    const now = options.now;
    for (const route of routes) {
        if (!routeMatchesSelection(route, options.monsterCategories, options.monsterTypes)) {
            rejected.selection.push(route);
            continue;
        }
        const keyword = findBlacklistedKeyword(route, keywords);
        if (keyword) {
            rejected.blacklist.push({ route, keyword });
            continue;
        }
        const saved = options.record && options.record.routes ? options.record.routes[route.path] : null;
        const cooldownUntil = saved ? (saved.cooldownUntil || saved.nextAvailableAt) : "";
        const nextMs = cooldownUntil ? Date.parse(cooldownUntil) : 0;
        if (saved && saved.inCooldown === true && Number.isFinite(nextMs) && nextMs > now) {
            rejected.cooldown.push({ route, cooldownUntil, saved });
            continue;
        }
        included.push(route);
    }
    return { included, rejected };
}

function classifyRefreshValue(value) {
    const text = String(value || "").trim();
    if (text === "凌晨4:00" || text === "4:00") return { kind: "daily4", sourceValue: text };
    if (text === "周一/4点") return { kind: "weekly_mon_4", sourceValue: text };
    if (/^每天第一次击杀后立马刷新/.test(text)) return { kind: "qiuqiu_special", sourceValue: text };
    let hit = text.match(/^(\d+)秒$/);
    if (hit) return { kind: "interval", seconds: Number(hit[1]), sourceValue: text };
    hit = text.match(/(?:击杀后|击败后)(\d+)小时/);
    if (hit) return { kind: "interval", seconds: Number(hit[1]) * 3600, sourceValue: text };
    hit = text.match(/击败后(\d+)天/);
    if (hit) return { kind: "interval", seconds: Number(hit[1]) * 86400, sourceValue: text };
    return null;
}

function buildRefreshLookup(refreshAsset) {
    const lookup = new Map();
    for (const [name, value] of Object.entries(refreshAsset.values || {})) {
        const parsed = classifyRefreshValue(value);
        if (parsed) lookup.set(normalizeMonsterName(name), parsed);
    }
    return lookup;
}

function resolveRuleForMonster(monster, refreshLookup) {
    const name = normalizeMonsterName(monster.name);
    const exactName = resolveMonsterAlias(monster.name);
    const exact = refreshLookup.get(exactName) || refreshLookup.get(name);
    if (exact) return { ...exact, inferred: false };
    if (monster.kind === "broad") {
        if (monster.name === "奇怪的丘丘人") return { kind: "qiuqiu_special", sourceValue: "大类特殊规则", inferred: true };
        if (MIXED_12H_CATEGORIES.has(monster.name)) {
            return {
                kind: "max",
                rules: [{ kind: "daily4", sourceValue: "大类可能含每日04:00成员" }, { kind: "interval", seconds: 12 * 3600, sourceValue: "大类可能含击杀后12小时成员" }],
                sourceValue: "大类保守合并规则",
                inferred: true,
            };
        }
        return { kind: "daily4", sourceValue: "仓库大类默认04:00", inferred: true };
    }
    // 路线描述里出现但百科尚未收录的新名称，均为大世界可重复敌人，按04:00保守处理。
    return { kind: "daily4", sourceValue: "百科未收录，默认04:00", inferred: true };
}

function cstParts(epochMs) {
    const d = new Date(epochMs + CST_OFFSET_MS);
    return {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth(),
        day: d.getUTCDate(),
        hour: d.getUTCHours(),
        minute: d.getUTCMinutes(),
        second: d.getUTCSeconds(),
        weekday: d.getUTCDay(),
    };
}

function nextDailyAt(now, hour) {
    const p = cstParts(now);
    let result = Date.UTC(p.year, p.month, p.day, hour, 0, 0, 0) - CST_OFFSET_MS;
    if (result <= now) result += DAY_MS;
    return result;
}

function nextWeeklyMondayAt(now, hour) {
    const p = cstParts(now);
    let result = Date.UTC(p.year, p.month, p.day, hour, 0, 0, 0) - CST_OFFSET_MS;
    let days = (1 - p.weekday + 7) % 7;
    if (days === 0 && result <= now) days = 7;
    return result + days * DAY_MS;
}

function gameDayKey(now) {
    const shifted = new Date(now + CST_OFFSET_MS - 4 * 60 * 60 * 1000);
    return shifted.toISOString().slice(0, 10);
}

function nextForRule(rule, now, record, specialState) {
    if (rule.kind === "daily4") return nextDailyAt(now, 4);
    if (rule.kind === "weekly_mon_4") return nextWeeklyMondayAt(now, 4);
    if (rule.kind === "interval") return now + Math.max(0, rule.seconds) * 1000;
    if (rule.kind === "max") return Math.max(...rule.rules.map((item) => nextForRule(item, now, record, specialState)));
    if (rule.kind === "qiuqiu_special") {
        const today = gameDayKey(now);
        const previous = record.special && record.special.qiuqiu ? record.special.qiuqiu : {};
        let kills = previous.day === today ? Number(previous.kills || 0) : 0;
        if (kills >= 2) kills = 0;
        kills += 1;
        specialState.qiuqiu = { day: today, kills };
        return kills === 1 ? now : now + 12 * 60 * 60 * 1000;
    }
    // 无法解析的百科值统一按次日04:00处理，不要求玩家填写刷新参数。
    return nextDailyAt(now, 4);
}

function computeNextAvailable(route, now, record, refreshLookup) {
    const specialState = { ...(record.special || {}) };
    const ruleDetails = [];
    let nextAvailableAt = 0;
    const monsters = route.monsters && route.monsters.length ? route.monsters : [{ name: route.category || "未知怪物", kind: "broad" }];
    for (const monster of monsters) {
        const rule = resolveRuleForMonster(monster, refreshLookup);
        const next = nextForRule(rule, now, record, specialState);
        nextAvailableAt = Math.max(nextAvailableAt, next);
        ruleDetails.push({ monster: monster.name, weight: monster.count || 1, sourceValue: rule.sourceValue || "", inferred: !!rule.inferred, kind: rule.kind });
    }
    return { nextAvailableAt, ruleDetails, specialState };
}

function formatCstDateTime(epochMs) {
    const p = cstParts(epochMs);
    const pad = (n) => String(n).padStart(2, "0");
    return `${p.year}-${pad(p.month + 1)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

function formatDuration(milliseconds) {
    const seconds = Math.max(0, Math.round(milliseconds / 1000));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return h ? `${h}时${m}分${s}秒` : m ? `${m}分${s}秒` : `${s}秒`;
}

function maskUid(uid) {
    const text = String(uid || "");
    if (text.length <= 6) return text;
    return text.slice(0, 2) + "***" + text.slice(-4);
}

function createUidRecord(uid) {
    return { schemaVersion: 3, uid: String(uid), routes: {}, special: {} };
}

/** 到时后把持久化的 inCooldown 改回 false；未运行过的 B、C 根本没有记录。 */
function refreshCooldownFlags(record, now) {
    let changed = false;
    for (const entry of Object.values(record.routes || {})) {
        if (entry.inCooldown === true && (!entry.cooldownUntil || Date.parse(entry.cooldownUntil) <= now)) {
            entry.inCooldown = false;
            changed = true;
        }
    }
    return changed;
}

/** 只有完整跑完的路线才写入冷却；B、C 没有记录，因此仍然可运行。 */
function applySuccessfulRun(record, route, completedAt, schedule, durationMs) {
    const entry = {
        inCooldown: schedule.nextAvailableAt > completedAt,
        cooldownUntil: new Date(schedule.nextAvailableAt).toISOString(),
        lastCompletedAt: new Date(completedAt).toISOString(),
        lastDurationSeconds: Math.round(durationMs / 100) / 10,
        completionEvidence: "pathing_result_true",
    };
    record.routes[route.path] = entry;
    record.special = { ...(record.special || {}), ...(schedule.specialState || {}) };
    return entry;
}
