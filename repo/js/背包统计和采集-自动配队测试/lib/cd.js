/**
 * CD 管理：按「原神官方刷新机制」推算每条路线下一次可用的时间。
 * 每日重置点为服务器时间 04:00（国服 = 北京时间 04:00），
 * 服务器时区通过 BetterGI 的 ServerTime.getServerTimeZoneOffset() 获取。
 */
var CDUtil = (function () {
    var HOUR = 3600000;
    var DAY = 86400000;

    // ---- 物品级刷新规则（来自游戏实际刷新机制，可自行增删） ----
    var H12 = ["「冷鲜肉」", "冷鲜肉", "发光髓", "蝴蝶翅膀", "晶蝶", "晶核", "鳗肉", "螃蟹", "禽肉", "青蛙",
        "鳅鳅宝玉", "神秘的肉", "兽肉", "蜥蜴尾巴", "鱼肉"];
    var H46 = ["便携轴承", "苍晶螺", "赤念果", "初露之源", "悼灵花", "冬凌草", "嘟嘟莲",
        "绯樱绣球", "风车菊", "钩钩果", "鬼兜虫", "海灵芝", "海露花", "虹彩蔷薇", "湖光铃兰", "劫波莲",
        "晶化骨髓", "绝云椒椒", "空羽蛾", "枯叶紫英", "浪沫羽鳃", "琉璃百合", "琉璃袋",
        "琉鳞石", "落落莓", "鸣草", "慕风蘑菇", "霓裳花", "凝月泪滴", "霜仙花", "植绒草", "金蕨",
        "帕蒂沙兰", "蒲公英籽", "奇异的「牙齿」", "青蜜莓", "清水玉", "清心", "柔灯铃", "肉龙掌",
        "塞西莉亚花", "沙脂蛹", "珊瑚真珠", "圣金虫", "石珀", "树王圣体菇", "霜盏花", "松珀香",
        "天云草实", "万相石", "微光角菌", "析晶褶伞", "小灯草", "星螺", "血斛", "妖精绿艾", "夜泊石",
        "幽灯蕈", "幽光星星", "月莲", "月落银", "云岩裂叶", "灼灼彩菊", "子探测单元"];
    var DAILY = ["白灵果", "白萝卜", "薄荷", "澄晶实", "墩墩桃", "海草", "寒涌石", "红果果菇", "胡萝卜",
        "金鱼草", "堇瓜", "烬芯花", "久雨莲", "颗粒果", "苦种", "莲蓬", "马尾", "蘑菇", "茉洁草",
        "鸟蛋", "树莓", "松果", "松茸", "宿影花", "甜甜花", "铁块", "汐藻", "夏槲果", "香辛果",
        "须弥蔷薇", "枣椰", "竹笋", "红甜菜", "冰星果", "雪球花", "冰醋栗", "笼酸浆", "幽光萤石",
        "泡泡桔", "苹果", "日落果", "星蕈", "烛伞蘑菇"];
    var H24 = ["沉玉仙茗", "风息花"];
    var H48 = ["冰雾花花朵", "烈焰花花蕊", "电气水晶"];
    var D2 = ["白铁块", "星银矿石"];
    var D3 = ["萃凝晶", "虹滴晶", "水晶块", "紫晶块", "毗波耶"];
    var DAILY6 = ["魔晶矿"];

    var ITEM_CD = {};
    function put(list, rule) {
        for (var i = 0; i < list.length; i++) ITEM_CD[list[i]] = rule;
    }
    put(H12, { kind: "hours", h: 12 });
    put(H46, { kind: "hours", h: 46 });
    put(H24, { kind: "hours", h: 24 });
    put(H48, { kind: "hours", h: 48 });
    put(DAILY, { kind: "days", days: 1, hour: 0 });
    put(D2, { kind: "days", days: 2 });
    put(D3, { kind: "days", days: 3 });
    put(DAILY6, { kind: "days", days: 1, hour: 6 });
    put(["爱可菲"], { kind: "hours", h: 168 });

    /** 服务器时区偏移（毫秒） */
    function serverOffset() {
        try {
            if (ServerTime && typeof ServerTime.GetServerTimeZoneOffset === "function") {
                return ServerTime.GetServerTimeZoneOffset();
            }
            if (ServerTime && typeof ServerTime.getServerTimeZoneOffset === "function") {
                return ServerTime.getServerTimeZoneOffset();
            }
        } catch (e) { }
        return 8 * HOUR; // 兜底：按国服 +8 处理
    }

    /** 最近一次「服务器时间 hour:00」的时间戳（用 UTC 字段换算，避免本机时区再偏一次） */
    function resetBoundary(nowMs, offset, hour) {
        var d = new Date(nowMs + offset);
        var t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour, 0, 0, 0) - offset;
        if (nowMs < t) t -= DAY;
        return t;
    }

    /** 从路线路径推断属于哪一类刷新 */
    function ruleFromPath(path) {
        var s = String(path).replace(/\\/g, "/");
        var m = /(\d+)次0点刷新/.exec(s);
        if (m) return { kind: "days", days: parseInt(m[1], 10), label: "每" + m[1] + "天（0点档）" };
        if (s.indexOf("12小时刷新") >= 0) return { kind: "hours", h: 12, label: "12小时" };
        if (s.indexOf("24小时刷新") >= 0) return { kind: "hours", h: 24, label: "24小时" };
        if (s.indexOf("46小时刷新") >= 0) return { kind: "hours", h: 46, label: "46小时" };
        if (s.indexOf("锄地专区") >= 0 || s.indexOf("敌人与魔物") >= 0) {
            return { kind: "days", days: 1, hour: 4, label: "每日04:00" };
        }
        if (s.indexOf("地方特产") >= 0) return { kind: "hours", h: 46, label: "46小时" };
        // 没有刷新前缀的老目录结构：按大类给一个兜底规则（物品级规则会优先覆盖）
        if (s.indexOf("矿物") >= 0) return { kind: "hours", h: 48, label: "48小时(兜底)" };
        if (s.indexOf("食材") >= 0 || s.indexOf("食物") >= 0) return { kind: "days", days: 1, hour: 0, label: "每日00:00(兜底)" };
        return null;
    }

    /** 物品级规则覆盖（路径里点名了具体物品时，用更准确的规则） */
    function ruleFromItems(path, itemNames) {
        if (!itemNames || !itemNames.length) return null;
        var s = String(path);
        for (var i = 0; i < itemNames.length; i++) {
            var n = itemNames[i];
            if (ITEM_CD[n] && s.indexOf(n) >= 0) return ITEM_CD[n];
        }
        return null;
    }

    /** 合并：物品规则优先，其次目录规则 */
    function resolveRule(path, itemNames) {
        var byItem = ruleFromItems(path, itemNames);
        if (byItem) {
            var r = { kind: byItem.kind, h: byItem.h, days: byItem.days, hour: byItem.hour };
            if (byItem.kind === "hours") {
                r.label = byItem.h + "小时";
            } else if (byItem.days <= 1) {
                var hh = byItem.hour === undefined ? 4 : byItem.hour;
                r.label = "每日" + (hh < 10 ? "0" : "") + hh + ":00";
            } else {
                r.label = byItem.days + "天（" + (byItem.days * 24) + "小时）";
            }
            return r;
        }
        return ruleFromPath(path);
    }

    /** 依据规则 + 上次运行时间，算下次可用时间戳（毫秒） */
    function nextAvailable(rule, lastMs, nowMs, offset) {
        if (!rule) return 0;          // 没有规则 = 不限
        if (!lastMs) return 0;        // 从没跑过 = 马上可跑
        if (rule.kind === "hours") return lastMs + rule.h * HOUR;
        var hour = (rule.hour === undefined) ? 4 : rule.hour;
        if (rule.days <= 1) {
            // 每日全局重置类（食材、怪物、锄地）：对齐服务器 hour:00，跨过一次重置即可跑
            var b = resetBoundary(nowMs, offset, hour);
            if (lastMs < b) return 0;
            return b + DAY;
        }
        // 每 N 天类（矿石等）：按小时硬算，48/72 小时
        return lastMs + rule.days * DAY;
    }

    function fmtLeft(ms) {
        if (ms <= 0) return "可跑";
        var m = Math.floor(ms / 60000);
        if (m < 60) return m + " 分钟后";
        var h = Math.floor(m / 60);
        if (h < 48) return h + " 小时" + (m % 60) + " 分钟后";
        return Math.floor(h / 24) + " 天 " + (h % 24) + " 小时后";
    }

    // ---- 状态持久化 ----
    function loadState(path) {
        var st = { routes: {}, items: {}, updatedAt: null };
        try {
            if (typeof file.isExists === "function" && !file.isExists(path)) return st;
            var txt = file.readTextSync(path);
            var o = JSON.parse(txt);
            if (o && typeof o === "object") {
                st.routes = o.routes || {};
                st.items = o.items || {};
                st.updatedAt = o.updatedAt || null;
            }
        } catch (e) {
            log.debug("读取状态文件失败（忽略）：{0}", String(e));
        }
        return st;
    }

    function saveState(path, st) {
        st.updatedAt = new Date().toISOString();
        try {
            file.writeTextSync(path, JSON.stringify(st, null, 2));
        } catch (e) {
            log.warn("保存状态文件失败：{0}", String(e));
        }
    }

    // ---- 多世界（按 UID / 世界）状态 ----
    // state.json 结构：
    // { version:2, worlds: { "self:123456789": {routes:{}, items:{}}, "guest:987654321": {...} } }
    function loadWorlds(path) {
        var store = { version: 2, worlds: {}, updatedAt: null };
        try {
            if (typeof file.isExists === "function" && !file.isExists(path)) return store;
            var txt = file.readTextSync(path);
            var o = JSON.parse(txt);
            if (o && o.worlds && typeof o.worlds === "object") {
                store.worlds = o.worlds;
                store.updatedAt = o.updatedAt || null;
            } else if (o && (o.routes || o.items)) {
                // 旧版单世界 state.json：先留作 legacy，由主程序在「自己世界」时接管
                store.worlds.legacy = {
                    routes: o.routes || {},
                    items: o.items || {},
                    updatedAt: o.updatedAt || null
                };
            }
        } catch (e) {
            log.debug("读取世界CD文件失败（忽略）：{0}", String(e));
        }
        return store;
    }

    function worldState(store, key) {
        if (!store.worlds) store.worlds = {};
        var k = String(key || "self:0");
        if (!store.worlds[k]) store.worlds[k] = { routes: {}, items: {}, updatedAt: null };
        var w = store.worlds[k];
        if (!w.routes) w.routes = {};
        if (!w.items) w.items = {};
        return w;
    }

    function saveWorlds(path, store) {
        store.version = 2;
        store.updatedAt = new Date().toISOString();
        try {
            file.writeTextSync(path, JSON.stringify(store, null, 2));
        } catch (e) {
            log.warn("保存世界CD文件失败：{0}", String(e));
        }
    }

    /** 每个世界有多少条路线记录、最近一次更新时间（给启动日志用） */
    function worldStats(store) {
        var out = [];
        var keys = Object.keys((store && store.worlds) || {});
        for (var i = 0; i < keys.length; i++) {
            var w = store.worlds[keys[i]] || {};
            var n = Object.keys(w.routes || {}).length;
            if (!n) continue;
            out.push({ key: keys[i], routes: n, updatedAt: w.updatedAt || null });
        }
        return out;
    }

    return {
        serverOffset: serverOffset,
        resetBoundary: resetBoundary,
        resolveRule: resolveRule,
        nextAvailable: nextAvailable,
        fmtLeft: fmtLeft,
        loadState: loadState,
        saveState: saveState,
        loadWorlds: loadWorlds,
        worldState: worldState,
        saveWorlds: saveWorlds,
        worldStats: worldStats,
        itemCd: ITEM_CD
    };
})();
