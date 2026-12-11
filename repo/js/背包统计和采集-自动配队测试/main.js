/**
 * 背包统计和采集（自动配队测试）—— BetterGI JS 脚本入口（v2.2.5）
 *
 * 用地图追踪路线采集/打怪，开局和结算时统计背包数量。
 * 数量由 BGI 本体 CountInventoryItem 整页扫描：先查物品在哪一页，只开需要的页。
 *
 * 自动配队：一个固定队伍，按路线需要的角色在队内换人（四槽都有候选链，四星优先）。
 * 采集路线在固定队伍里换人；敌人与魔物 路线切到设置里的打怪队伍。
 * 路线 JSON 里 combat_script 写死的角色，账号里没有就跳过整条路线。
 *
 * 路线库位置自动探测，不需要手动建 pathing 链接。
 *
 * 依赖：BetterGI 0.62.0+、简体中文、1920×1080 16:9；需要在调度器配置组里运行。
 */
eval(file.readTextSync("lib/itemnames.js"));
eval(file.readTextSync("lib/cd.js"));
eval(file.readTextSync("lib/world.js"));
eval(file.readTextSync("lib/routes.js"));
eval(file.readTextSync("lib/notify.js"));
eval(file.readTextSync("lib/pickup.js"));
eval(file.readTextSync("lib/inventory.js"));
eval(file.readTextSync("lib/item_page_map.js"));
eval(file.readTextSync("lib/alchemy.js"));
eval(file.readTextSync("lib/party_auto.js"));

var STATE_FILE = "data/state.json";
var LAST_RUN_FILE = "data/last_run.json";
var DROP_FILE = "assets/monster_drops.json";

(async function () {
    var T0 = Date.now();
    var S = (typeof settings !== "undefined" && settings) ? settings : {};
    log.info("背包统计和采集 v2.3.2 自动配队测试版 启动");

    // ---------------- 配置 ----------------
    function txt(key, def) {
        var v = S[key];
        if (v === undefined || v === null) return def;
        return String(v).trim();
    }
    function flag(key, def) {
        var v = S[key];
        if (v === undefined || v === null) return def;
        return !!v;
    }
    function num(key, def) {
        var v = parseFloat(S[key]);
        return isNaN(v) ? def : v;
    }
    function splitList(s) {
        if (!s) return [];
        return String(s).split(/[,，;；\n\r、]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 0; });
    }
    // 兼容 BetterGI 多选框的几种返回形式：
    // 1) 原生数组；2) JSON 字符串（如 '["地方特产"]'）；3) 带 length/Count 的数组式对象；
    // 4) 老式 { "地方特产": true } 布尔映射。之前只处理 1 和 4，BGI 返回 2/3 时会读成
    // 数字键或空值，导致「按指定物品采集」把所有路线都筛掉。
    function multiList(key) {
        var v = S[key];
        if (v === undefined || v === null) return [];
        var out = [];
        function add(x, depth) {
            if (x === undefined || x === null || depth > 3) return;
            if (Array.isArray(x)) {
                for (var ai = 0; ai < x.length; ai++) add(x[ai], depth + 1);
                return;
            }
            if (typeof x === "string") {
                var s = x.trim();
                if (s.charAt(0) === "[" && s.charAt(s.length - 1) === "]") {
                    try {
                        var a = JSON.parse(s);
                        if (Array.isArray(a)) { add(a, depth + 1); return; }
                    } catch (eJson) {
                        // 有些版本返回的是 "[地方特产, 矿物]" 这种非 JSON 的方括号列表
                        s = s.substring(1, s.length - 1).trim();
                    }
                }
                var parts = splitList(s);
                if (parts.length > 1) {
                    for (var pi = 0; pi < parts.length; pi++) add(parts[pi], depth + 1);
                    return;
                }
                s = s.replace(/^["']+|["']+$/g, "").trim();
                if (s) out.push(s);
                return;
            }
            if (typeof x === "object") {
                // 先试 Array.from：能处理 List<string> 这类可迭代宿主对象
                try {
                    var arr = Array.from(x);
                    if (arr.length > 0) {
                        var usable = true;
                        for (var aj = 0; aj < arr.length; aj++) {
                            if (arr[aj] === undefined || arr[aj] === null || typeof arr[aj] === "boolean") { usable = false; break; }
                        }
                        if (usable) { add(arr, depth + 1); return; }
                    }
                } catch (eArr) { }
                var len = null;
                if (typeof x.length === "number") len = x.length;
                else if (typeof x.Count === "number") len = x.Count;
                else if (typeof x.count === "number") len = x.count;
                if (len !== null) {
                    for (var oi = 0; oi < len; oi++) add(x[oi], depth + 1);
                    return;
                }
                var keys = Object.keys(x);
                var numeric = keys.length > 0;
                for (var ki = 0; ki < keys.length; ki++) {
                    if (!/^\d+$/.test(keys[ki])) { numeric = false; break; }
                }
                if (numeric) {
                    keys.sort(function (a, b) { return Number(a) - Number(b); });
                    for (var ni = 0; ni < keys.length; ni++) add(x[keys[ni]], depth + 1);
                } else {
                    // 布尔映射：只取值为 true 的键
                    for (var bi = 0; bi < keys.length; bi++) if (x[keys[bi]]) add(keys[bi], depth + 1);
                }
                return;
            }
            out.push(String(x));
        }
        add(v, 0);
        return out.map(function (x) {
            var s = String(x).replace(/\uFEFF/g, "").trim();
            if (s.charAt(0) === "[" && s.charAt(s.length - 1) === "]") {
                var inner = s.substring(1, s.length - 1).trim();
                try {
                    var arr2 = JSON.parse(s);
                    if (Array.isArray(arr2) && arr2.length === 1) s = String(arr2[0]);
                    else s = inner;
                } catch (e2) {
                    s = inner;
                }
            }
            return s.replace(/^["'“”]+|["'“”]+$/g, "").trim();
        }).filter(function (x) { return x.length > 0; });
    }

    var mode = txt("mode", "按背包上限采集");
    var capMode = mode.indexOf("上限") >= 0;
    var keywordMode = mode.indexOf("关键词") >= 0;
    var pickMode = !capMode && !keywordMode;   // 按指定物品采集
    var collectCap = num("collectCap", 300);
    var starCaps = { 2: num("star2Cap", 500), 3: num("star3Cap", 400), 4: num("star4Cap", 300) };
    var keywords = splitList(txt("keywords", ""));
    var includeMonsters = flag("includeMonsters", false);
    var monsterKeywords = keywords;   // 关键词模式：采集/打怪共用一条关键词
    // 「按指定物品采集」的分类勾选（multi-checkbox）
    var pickCategories = multiList("selectByCategory");
    var pickRegions = multiList("selectLocalSpecialtyByCountry");
    var pickLocalItems = multiList("selectLocalSpecialtyItem");
    var pickOres = multiList("selectForgingOre");
    var pickFoods = multiList("selectFoodAndAlchemy");
    var pickMisc = multiList("selectMiscellaneous");
    // 「瓦蕾莎」是旧面板的错字，路线库里的实际名字是「瓦雷莎」；兼容老配置
    for (var pmi = 0; pmi < pickMisc.length; pmi++) {
        if (pickMisc[pmi] === "瓦蕾莎家的果园") pickMisc[pmi] = "瓦雷莎家的果园";
    }
    var SPECIAL_ITEMS = ["晶蝶", "沉玉仙茗", "瓦雷莎家的果园", "纳塔食材一条龙", "提瓦特食材一条龙"];
    if (pickMode) {
        log.info("勾选读取：大类 {0} 项｜地区 {1} 项｜地方细分 {2} 项｜矿物 {3} 项｜食材 {4} 项｜特殊 {5} 项",
            pickCategories.length, pickRegions.length, pickLocalItems.length, pickOres.length, pickFoods.length, pickMisc.length);
        log.info("勾选内容：大类[{0}]｜地区[{1}]｜地方细分[{2}]",
            pickCategories.slice(0, 8).join("、"), pickRegions.slice(0, 8).join("、"),
            pickLocalItems.slice(0, 12).join("、"));
        log.info("配置原始类型：大类 {0}（数组={1}）", typeof S.selectByCategory, Array.isArray(S.selectByCategory));
        log.info("大类原始值：{0}", String(S.selectByCategory).substring(0, 200));
    }
    var runMinutes = num("runMinutes", 0);
    var runUntil = txt("runUntil", "");
    var forceRun = flag("forceRun", false);
    var autoStale = true;
    var notifyOn = flag("notify", true);
    var countMethod = "BGI 本体 CountInventoryItem（按物品页签整页扫描，未扫到=0）";
    var clearCD = flag("clearCD", false);
    var pickupMode = txt("pickupMode", "模板匹配拾取（自己按F）");
    var pickupBgi = /bgi|BGI|原版/.test(pickupMode);
    var pickupOn = pickupMode.indexOf("不拾取") < 0;
    var fullReport = flag("fullReport", true);
    var perMaterialStats = flag("perMaterialStats", true);
    var alchemyOn = flag("alchemyBalance", false);
    var alchemyLowKeep = Math.min(9999, Math.max(0, Math.floor(num("alchemyLowKeep", 3000))));
    var alchemyMidKeep = Math.min(9999, Math.max(0, Math.floor(num("alchemyMidKeep", 2000))));
    var alchemyHighKeep = Math.min(9999, Math.max(0, Math.floor(num("alchemyHighKeep", 2000))));
    var defaultParty = txt("defaultParty", "");
    // 路线库根目录：以前要在脚本目录建一个指向 User\AutoPathing 的链接，
    // 每个人 BetterGI 装的位置不一样，这一步经常做错。现在自动找。
    var PATHING_ROOT = "pathing";
    (function detectPathingRoot() {
        var cands = ["pathing", "../../AutoPathing", "../AutoPathing", "../../../AutoPathing", "C:/Program Files/BetterGI/User/AutoPathing"];
        for (var i = 0; i < cands.length; i++) {
            try {
                if (!file.IsFolder(cands[i])) continue;
                var probe = Array.from(file.ReadPathSync(cands[i]));
                if (probe && probe.length > 0) {
                    PATHING_ROOT = cands[i].replace(/\\/g, "/").replace(/\/+$/, "");
                    return;
                }
            } catch (e) { }
        }
    })();
    // 自动配队测试开关：默认开启；单队伍换人，不再扫描/切换 10 个预设
    var autoPartyOn = flag("autoParty", true);
    var autoPartyBaseName = txt("basePartyName", "");
    var lastPartyResult = null;
    // 路线内置简易策略点名的角色，缺过的只提示一次
    var scriptRoleWarned = {};
    // 严格角色要求：路线需要的角色在固定队伍里换不到（账号也没有）就跳过这条路线；
    // 同一材料的路线都换不到时，整个材料跳过并发通知。
    var roleStrict = flag("roleStrict", true);
    // 敌人与魔物路线：切到玩家自己组好、在游戏里改好名字的战斗队伍（留空=不切）
    var combatPartyName = txt("combatPartyName", "");
    // 1 号位固定保命位：1 号位下不掉，固定放血厚/能扛的角色，任务角色在 2~4 号位换
    var walkFirst = flag("walkFirst", true);
    // 重新识别角色：勾一次，本次运行清空角色缓存重扫一遍，扫完自动取消
    var refreshCharacters = flag("refreshCharacters", false);
    // 世界识别固定自动；联机固定不切队伍、不调时间（不再在设置面板里开放）
    var worldModeSetting = "自动识别（推荐）";
    var coopSkipParty = true;
    var coopSkipTime = true;
    var partyGroups = [];      // {id,name,folder,party}
    var partyByFolder = {};
    var currentParty = "";

    function parsePartyList(raw) {
        var out = [];
        var parts = String(raw || "").split("|");
        for (var i = 0; i < parts.length; i++) {
            var seg = parts[i].trim();
            if (!seg) continue;
            var eq = seg.indexOf("=");
            var id = (eq >= 0 ? seg.substring(0, eq) : seg).trim();
            var name = (eq >= 0 ? seg.substring(eq + 1) : seg).trim();
            if (!id) continue;
            try { name = decodeURIComponent(name); } catch (e0) { }
            out.push({ id: id, name: name || id, folder: "", party: "" });
        }
        return out;
    }

    function loadPartyGroups() {
        var list = parsePartyList(txt("partyGroupList", ""));
        var groups = [];
        for (var i = 0; i < list.length; i++) {
            var id = list[i].id;
            groups.push({
                id: id,
                name: txt("partyGroup-" + id + "-name", list[i].name),
                folder: txt("partyGroup-" + id + "-folder", ""),
                party: txt("partyGroup-" + id + "-partyName", ""),
                setTimeMode: txt("partyGroup-" + id + "-setTimeMode", "不调节时间")
            });
        }
        if (groups.length === 0) {
            // 兼容旧版「文件夹=队伍」设置
            var parts = String(txt("partyMap", "")).split(/[,，;；\n\r]+/);
            for (var pi = 0; pi < parts.length; pi++) {
                var seg = parts[pi].trim();
                if (!seg) continue;
                var eq = seg.indexOf("=") >= 0 ? seg.indexOf("=") : seg.indexOf("：");
                if (eq <= 0) continue;
                var folder = seg.substring(0, eq).trim();
                var party = seg.substring(eq + 1).trim();
                if (folder && party) groups.push({ id: "legacy" + pi, name: folder, folder: folder, party: party, setTimeMode: "不调节时间" });
            }
        }
        return groups;
    }

    function rebuildPartyMap() {
        partyByFolder = {};
        for (var i = 0; i < partyGroups.length; i++) {
            var f = String(partyGroups[i].folder || "").trim();
            if (f && partyGroups[i].party) partyByFolder[f] = partyGroups[i].party;
        }
    }
    partyGroups = loadPartyGroups();
    rebuildPartyMap();


    Notify.setEnabled(notifyOn);

    // 自动配队初始化。真正切固定队伍放在世界识别之后；这里只加载角色词典、优先级和缓存。
    if (autoPartyOn) {
        try {
            PartyAuto.init({
                current: currentParty, baseName: autoPartyBaseName,
                combatPartyName: combatPartyName, pathingRoot: PATHING_ROOT,
                walkFirst: walkFirst, refreshCharacters: refreshCharacters
            });
        } catch (ePAInit) {
            log.warn("自动配队初始化失败：{0}", String(ePAInit));
        }
        try {
            var ownedSum = PartyAuto.ownedSummary();
            if (ownedSum.full) {
                log.info("角色识别：已缓存 {0} 个角色（UID {1}，{2} 识别），本次不再重复识别",
                    ownedSum.count, ownedSum.uid || "未知", ownedSum.at || "上次");
            } else {
                log.info("角色识别：还没有完整识别过，第一次需要配队时会自动识别一遍并记到本地");
            }
        } catch (eOwn) { }
    }

    // 模式语义：
    //   按背包上限采集 = 统计全库所有材料 + 全部怪物掉落，按上限决定跑不跑（不使用任何勾选/关键词）
    //   按指定物品采集 = 只跑勾选分类/地区/矿物/食材/特殊物品命中的路线，不限数量
    //   只执行关键词采集 = 只跑关键词命中的路线，不限数量
    if (capMode) {
        if (keywords.length > 0 || monsterKeywords.length > 0) {
            log.info("上限模式：关键词不生效，会统计并采集全库所有材料（打怪仍看「同时跑打怪路线」开关）");
        }
        keywords = [];
        monsterKeywords = [];
    } else if (keywordMode) {
        if (keywords.length === 0) {
            log.error("「只执行关键词采集」模式必须填写关键词");
            if (notifyOn) Notify.error("背包统计和采集未启动：只执行关键词模式没有填关键词");
            return;
        }
    } else {
        // 按指定物品采集：大类是总开关；细分项只在大类勾选后生效
        if (pickCategories.length === 0) {
            log.info("未勾选大类：按全部材料运行（打怪仍看「同时跑打怪路线」开关）");
        } else {
            log.info("已勾选大类：只运行 {0}，其他大类即使勾了细项也不跑", pickCategories.join("、"));
        }
        if (keywords.length > 0) log.info("指定物品模式：关键词不生效，只按勾选的材料筛选");
        keywords = [];
        monsterKeywords = [];
    }

    // 指定物品模式：大类为空=全部；勾了敌人与魔物才跑怪
    var runMonsters = pickMode
        ? (pickCategories.length === 0 ? includeMonsters : hasPick(pickCategories, "敌人与魔物"))
        : includeMonsters;

    // ---------------- 怪物掉落表 ----------------
    var dropTable = {};
    try {
        dropTable = JSON.parse(file.readTextSync(DROP_FILE));
    } catch (e) {
        log.warn("读取怪物掉落表失败（打怪路线将不统计收益）：{0}", String(e));
    }
    var tierMap = Routes.buildTierMap(dropTable);
    var tierName = { 2: "二星", 3: "三星", 4: "四星" };

    // 合成台平衡需要读取所有怪物家族的低/中/高三档材料；
    // 这些名字会一起交给 BGI 本体做开局扫描。
    var alchemyNames = [];
    if (alchemyOn) {
        var alchemySeen = {};
        for (var am in dropTable) {
            if (!dropTable.hasOwnProperty(am) || !am || am.charAt(0) === "_") continue;
            var amList = dropTable[am];
            if (!amList || typeof amList.length !== "number" || amList.length < 3) continue;
            for (var ami = 0; ami < 3; ami++) {
                var amn = String(amList[ami] || "").trim();
                if (!amn || alchemySeen[amn]) continue;
                alchemySeen[amn] = true;
                alchemyNames.push(amn);
            }
        }
        log.info("合成台平衡：怪物材料 {0} 种，二星保留 {1}｜三星保留 {2}｜四星目标 {3}",
            alchemyNames.length, alchemyLowKeep, alchemyMidKeep, alchemyHighKeep);
        if (alchemyNames.length === 0) log.warn("合成台平衡：怪物掉落表里没有可用材料，本次不会合成");
    }

    function capOf(item) {
        if (tierMap[item]) return starCaps[tierMap[item]];
        return collectCap;
    }
    function capLabel(item) {
        if (!capMode) return "";
        var cap = capOf(item);
        return (tierMap[item] ? tierName[tierMap[item]] : "采集") + "上限 " + cap;
    }

    log.info("模式：{0}", mode);
    if (capMode) {
        log.info("上限设置：采集物统一 {0}｜二星 {1}｜三星 {2}｜四星 {3}",
            collectCap, starCaps[2], starCaps[3], starCaps[4]);
    }
    if (runMonsters) log.info("提示：打怪路线需要先在「调度器-配置组-战斗配置」配好自动战斗策略");
    if (pickupOn) {
        log.info("拾取方式：{0}", pickupMode);
        if (pickupBgi) log.info("提示：BGI 拾取模式需要 BetterGI 已开启自动拾取触发器（AutoPick），脚本只负责取回拾取记录");
    } else {
        log.info("拾取：已关闭（路线只跑图）");
    }
    if (perMaterialStats) {
        log.info("材料结算：每收集完一种材料扫一次背包并发送通知（BGI 本体扫材料页约 20–50 秒）");
    }

    // ---------------- 截止时间 ----------------
    function computeDeadline(nowMs) {
        var d = Infinity;
        if (runMinutes > 0) d = Math.min(d, nowMs + runMinutes * 60000);
        var m = /^(\d{1,2})[:：](\d{1,2})$/.exec(runUntil || "");
        if (m) {
            var h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
            if (h >= 0 && h <= 24 && mi >= 0 && mi <= 59) {
                var t = new Date();
                t.setHours(h, mi, 0, 0);
                var ts = t.getTime();
                if (ts <= nowMs) ts += 86400000;
                d = Math.min(d, ts);
            }
        }
        return d;
    }
    var deadline = computeDeadline(T0);

    function fmtDuration(ms) {
        var m = Math.max(0, Math.round(ms / 60000));
        if (m < 60) return m + " 分钟";
        return Math.floor(m / 60) + " 小时" + (m % 60) + " 分";
    }
    function mmss(ms) {
        var s = Math.max(0, Math.round(ms / 1000));
        return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
    }
    async function safeSleep(ms) { try { await sleep(ms); } catch (e) { } }
    async function backToMain() { try { await genshin.returnMainUi(); return true; } catch (e) { return false; } }

    /** 按路线所在的一级文件夹切队伍（旧逻辑，自动配队失败时回退） */
    var coopPartySkipped = false;
    async function ensurePartyLegacy(relPath) {
        // 联机状态游戏不允许切队伍：别人世界、或自己世界有人进来时直接跳过
        if (world && world.isCoop && coopSkipParty) {
            if (!coopPartySkipped) {
                coopPartySkipped = true;
                log.info("联机模式：{0}，本次不切队伍，直接用当前队伍跑", world.label);
            }
            await backToMain();
            return;
        }
        var folder = String(relPath).replace(/\\/g, "/").split("/")[0] || "";
        var party = partyByFolder[folder] || defaultParty;
        if (!party) {
            await backToMain();
            return;
        }
        if (party === currentParty) {
            await backToMain();
            return;
        }
        try {
            log.info("切换队伍：{0}（文件夹：{1}）", party, folder);
            var ok = false;
            try { ok = await genshin.switchParty(party); } catch (e1) { ok = false; }
            if (!ok) {
                log.info("切换失败，传送到七天神像后重试");
                try { await genshin.tpToStatueOfTheSeven(); } catch (e2) { }
                try { ok = await genshin.switchParty(party); } catch (e3) { ok = false; }
            }
            if (ok) {
                currentParty = party;
                log.info("已切换到队伍：{0}", party);
            } else {
                log.error("队伍切换失败（联机状态或角色占用？），继续用当前队伍跑");
                if (notifyOn) Notify.error("队伍切换失败：" + party);
            }
        } catch (eParty) {
            log.warn("切换队伍异常：{0}", String(eParty));
        }
        await backToMain();
    }

    /** 自动配队入口：固定一个队伍，按路线需要的角色换人；换不到就跳过 */
    async function ensureParty(relPath, route) {
        var itemName = route ? (route.item || "") : "";
        var routeName = route ? (route.name || "") : "";
        if (!autoPartyOn) {
            await ensurePartyLegacy(relPath);
            lastPartyResult = { ok: true, reason: "legacy" };
            return true;
        }
        if (world && world.isCoop && coopSkipParty) {
            if (!coopPartySkipped) {
                coopPartySkipped = true;
                log.info("联机模式：{0}，本次不换角色，直接用当前队伍跑", world.label);
            }
            await backToMain();
            lastPartyResult = { ok: true, reason: "coop" };
            return true;
        }
        try {
            var res = await PartyAuto.ensureCharacters(relPath, itemName, routeName);
            lastPartyResult = res || { ok: false, reason: "empty" };
            // 每次判断完都把脚本认为的当前队伍写盘，方便和游戏里对照
            try { file.writeTextSync("record/当前队伍.txt", PartyAuto.currentTeamText()); } catch (eTeamW) { }
            if (res && res.ok) {
                if (res.combat) {
                    // 打怪路线：只按名字切玩家自己的战斗队，不做换人
                    if (res.reason === "combat") log.info("打怪路线：切到战斗队「{0}」", combatPartyName);
                    else if (res.reason === "combat-fail") log.warn("打怪路线：切不到战斗队「{0}」，用当前队伍继续打", combatPartyName);
                } else if (res.changed) {
                    log.info("自动配队换人：{0}｜当前队伍 {1}", Routes.shortName(relPath), (res.team || []).join("、"));
                } else if (res.reason && String(res.reason).indexOf("optional") === 0) {
                    log.info("自动配队：{0} 的备选角色没换到，按可选需求继续跑", Routes.shortName(relPath));
                }
                // 路线 JSON 里 combat_script（简易策略）写死的角色，账号确认没有时提示一次：
                // BGI 自己会打「简易策略脚本要求的角色不存在」，这里先说清楚不影响路线执行。
                // 打怪路线用玩家自己的战斗队，不按这条拦。
                if (!res.combat) try {
                    var srs = PartyAuto.scriptRolesOf(Routes.relOf(relPath)) || [];
                    for (var sri = 0; sri < srs.length; sri++) {
                        var srName = srs[sri];
                        if (scriptRoleWarned[srName]) continue;
                        if (PartyAuto.roleKnown(srName) === "no") {
                            scriptRoleWarned[srName] = true;
                            log.info("路线内置简易策略要 {0}，账号里没有；这条路线里那几下技能会跳过，路线本身照常跑完", srName);
                        }
                    }
                } catch (eSr) { }
                return true;
            }
            // 打怪路线没有可用的打怪队伍：直接跳过，和「严格角色」开不开无关
            if (res && res.reason === "no-combat-party") return false;
            var miss = (res && res.missing && res.missing.length) ? res.missing.map(PartyAuto.roleLabel).join("、") : "";
            log.warn("自动配队换不到角色：{0}｜需要 {1}｜原因 {2}{3}",
                Routes.shortName(relPath),
                (res && res.need ? res.need.map(PartyAuto.roleLabel).join("、") : "-"),
                (res && res.reason) || "unknown",
                miss ? ("｜缺 " + miss) : "");
            if (!roleStrict) {
                log.warn("已关闭严格角色要求，这条路线继续用当前队伍跑（可能白跑）");
                return true;
            }
            return false;
        } catch (eAutoParty) {
            // 用户按了停止：必须往上抛，让主循环立刻收尾，
            // 不然会继续把剩下几十条路线一条条“跳过”，看起来就是卡住不动。
            if (isCanceled(eAutoParty)) throw eAutoParty;
            log.warn("自动配队换人异常：{0}", String(eAutoParty));
            lastPartyResult = { ok: false, reason: "exception", need: PartyAuto.rolesOfRoute(relPath, itemName, routeName) };
            if (!roleStrict) return true;
            return false;
        }
    }

    /** 按路径组调节游戏时间（照「采集cd管理」，10 分钟内同一种模式不重复调） */
    var firstSetTime = true;
    var lastSetTimeAt = 0;
    var lastSetTimeMode = "";
    async function adjustGroupTime(relPath) {
        // 联机时不能调游戏时间（时间由房主控制）
        if (world && world.isCoop && coopSkipTime) return;
        var folder = String(relPath).replace(/\\/g, "/").split("/")[0] || "";
        var mode = "";
        for (var gi = 0; gi < partyGroups.length; gi++) {
            if (String(partyGroups[gi].folder || "").trim() === folder) {
                mode = String(partyGroups[gi].setTimeMode || "").trim();
                break;
            }
        }
        if (mode !== "尽量调为白天" && mode !== "尽量调为夜晚") return;
        var now = Date.now();
        if (!firstSetTime && mode === lastSetTimeMode && (now - lastSetTimeAt) < 10 * 60 * 1000) return;
        try {
            log.info("调节游戏时间：{0}（路径组：{1}）", mode, folder);
            await pathingScript.runFile(mode === "尽量调为白天" ? "assets/调为白天.json" : "assets/调为夜晚.json");
            firstSetTime = false;
            lastSetTimeAt = Date.now();
            lastSetTimeMode = mode;
        } catch (eTime) {
            await safeSleep(1000);
            log.warn("调节游戏时间失败，继续执行路线：{0}", String(eTime));
        }
    }

    /** 把已扫描页签的全部物品写成 record/背包清单.txt */
    function writeBagReport() {
        try {
            var all = Object.keys(known).sort();
            var have = [], none = [], unknown = [];
            for (var ni = 0; ni < all.length; ni++) {
                var nn = all[ni];
                if (uncounted[nn]) { unknown.push(nn); continue; }
                var nv = known[nn];
                if (nv > 0) have.push(nn + "：" + nv);
                else none.push(nn);
            }
            for (var uk in uncounted) {
                if (uncounted.hasOwnProperty(uk) && !known.hasOwnProperty(uk) && unknown.indexOf(uk) < 0) unknown.push(uk);
            }
            var now = new Date();
            var pad = function (x) { return (x < 10 ? "0" : "") + x; };
            var lines = [];
            lines.push("原神背包清单 · " + now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()) +
                " " + pad(now.getHours()) + ":" + pad(now.getMinutes()));
            lines.push("扫描方式：BGI 本体 CountInventoryItem（按物品所属页签扫描，已扫描页签的全部物品都会列出；没扫到的按 0）");
            lines.push("共 " + all.length + " 种：有 " + have.length + " 种，没有 " + none.length + " 种，数量没读出 " + unknown.length + " 种");
            lines.push("");
            lines.push("【有】");
            for (var h = 0; h < have.length; h++) lines.push(have[h]);
            lines.push("");
            lines.push("【没有】");
            for (var n2 = 0; n2 < none.length; n2++) lines.push(none[n2] + "：0");
            if (unknown.length > 0) {
                lines.push("");
                lines.push("【数量没读出】");
                for (var u = 0; u < unknown.length; u++) lines.push(unknown[u] + "：?");
            }
            try { file.createDirectory("record"); } catch (eD) { }
            var ok = file.writeTextSync("record/背包清单.txt", lines.join("\r\n"));
            log.info("背包清单已写入 record/背包清单.txt：有 {0} 种，没有 {1} 种，未读出 {2} 种", have.length, none.length, unknown.length);
            if (!ok) log.warn("背包清单写入失败");
        } catch (eRep) {
            log.warn("生成背包清单失败：{0}", String(eRep));
        }
    }

    function isCanceled(e) { return /取消|cancel/i.test(String(e)); }

    // ---------------- 扫描路线 ----------------
    log.info("路线库：{0}", PATHING_ROOT === "pathing" ? "脚本目录下的 pathing" : ("自动找到 " + PATHING_ROOT));
    var allPaths = [];
    try {
        allPaths = Routes.scanRoot(PATHING_ROOT);
        // 内部统一用 "pathing/xxx" 这种写法，真实目录是哪一个都无所谓。
        // 不同 BGI 版本返回的可能是相对路径、绝对路径或带 ../ 的形式，这里都归一化。
        var pre = PATHING_ROOT + "/";
        for (var pr = 0; pr < allPaths.length; pr++) {
            var pp = String(allPaths[pr]).replace(/\\/g, "/");
            if (pp.indexOf("pathing/") === 0) { allPaths[pr] = pp; continue; }
            if (pp.indexOf(pre) === 0) { allPaths[pr] = "pathing/" + pp.substring(pre.length); continue; }
            var iAuto = pp.indexOf("/AutoPathing/");
            if (iAuto >= 0) { allPaths[pr] = "pathing/" + pp.substring(iAuto + 13); continue; }
            allPaths[pr] = pp;
        }
    } catch (e) {
        log.warn("扫描路线库失败（{0}）", String(e));
    }
    if (allPaths.length === 0) {
        log.error("没找到路线库。请确认 BetterGI 本体里有 User\\AutoPathing 目录（里面是各个路线的 .json）");
        if (notifyOn) Notify.error("背包统计和采集未启动：没找到路线库 User\\AutoPathing");
        return;
    }
    log.info("路线库共 {0} 条 .json 路线", allPaths.length);

    var candidates = Routes.build(allPaths, {
        keywords: keywordMode ? keywords : [],
        monsterKeywords: keywordMode ? monsterKeywords : [],
        includeMonsters: runMonsters,
        dropTable: dropTable,
        allowBundles: pickMode ? pickOres.concat(pickFoods).concat(pickMisc) : []
    });
    var clsCount = {};
    for (var ci = 0; ci < candidates.length; ci++) {
        var ck = candidates[ci].cls || "其他";
        clsCount[ck] = (clsCount[ck] || 0) + 1;
    }
    log.info("材料分类：地方特产 {0}｜矿物 {1}｜食材与炼金 {2}｜敌人与魔物 {3}｜锄地专区 {4}",
        clsCount["地方特产"] || 0, clsCount["矿物"] || 0, clsCount["食材与炼金"] || 0,
        clsCount["敌人与魔物"] || 0, clsCount["锄地专区"] || 0);

    // 路径组（配置组）规则：
    //   0 个有效组：全部路线按默认队伍跑；默认队伍空则保持当前队伍
    //   >=1 个有效组：只跑已选一级文件夹；未选文件夹的路线整组跳过
    //   组内队伍空：用默认队伍；默认队伍也空则保持当前队伍
    var activePartyGroups = [];
    for (var ag = 0; ag < partyGroups.length; ag++) {
        if (String(partyGroups[ag].folder || "").trim()) activePartyGroups.push(partyGroups[ag]);
    }
    var hasPartyGroups = activePartyGroups.length > 0;

    function partyOfFolder(folder) {
        if (!hasPartyGroups) return String(defaultParty || "").trim() || "__CURRENT__";
        for (var pg = 0; pg < activePartyGroups.length; pg++) {
            if (String(activePartyGroups[pg].folder || "").trim() === folder) {
                return String(activePartyGroups[pg].party || "").trim() || String(defaultParty || "").trim() || "__CURRENT__";
            }
        }
        return "";
    }

    function hasPick(list, value) {
        var v = String(value || "").trim();
        for (var i = 0; i < list.length; i++) if (String(list[i]).trim() === v) return true;
        return false;
    }

    function anyFinePick() {
        return pickLocalItems.length > 0 || pickRegions.length > 0 ||
            pickOres.length > 0 || pickFoods.length > 0 || pickMisc.length > 0;
    }

    function isSpecialItem(item) {
        var name = String(item || "").trim();
        for (var si = 0; si < SPECIAL_ITEMS.length; si++) {
            if (name === SPECIAL_ITEMS[si]) return true;
        }
        return false;
    }

    // 「按指定物品采集」的勾选筛选：
    // 1) 大类一个都没勾：哪一类有细分项就只跑哪一类；所有细分项都没勾才跑全部。
    // 2) 勾了大类：大类互斥；本类没有细分项就跑本类全部。
    // 3) 特殊物品永远只跑明确勾选项；一个都没勾就完全不跑。
    function pickRouteSelected(route) {
        if (!pickMode) return true;
        var hasFine = anyFinePick();
        var rel = Routes.relOf(route.path).replace(/\\/g, "/");
        var segs = rel.split("/");
        function nameHit(list) {
            if (!list || list.length === 0) return false;
            var item = String(route.item || "").trim();
            for (var ni = 0; ni < list.length; ni++) {
                if (item === list[ni]) return true;
                if (segs.indexOf(list[ni]) >= 0) return true;
            }
            return false;
        }

        if (route.kind === "monster") {
            if (pickCategories.length === 0) return !hasFine;
            return hasPick(pickCategories, "敌人与魔物");
        }

        // 特殊物品是独立白名单：不受大类勾选限制，勾了就运行，一个都没勾就完全不跑
        if (isSpecialItem(route.item)) {
            return pickMisc.length > 0 && hasPick(pickMisc, route.item);
        }

        var cls = String(route.cls || "");
        if (pickCategories.length > 0 && !hasPick(pickCategories, cls)) return false;

        var clsFine = false;
        if (cls === "地方特产") clsFine = pickLocalItems.length > 0 || pickRegions.length > 0;
        else if (cls === "矿物") clsFine = pickOres.length > 0;
        else if (cls === "食材与炼金") clsFine = pickFoods.length > 0 || pickMisc.length > 0;

        // 大类没勾但已经有细分项时，没被细分的类别不再顺带全跑
        if (pickCategories.length === 0 && hasFine && !clsFine) return false;
        // 大类勾了、本类没细分 = 本类全部；大类没勾且完全没细分 = 全部
        if (!clsFine) return true;

        if (cls === "地方特产") {
            if (pickLocalItems.length > 0 && !nameHit(pickLocalItems)) return false;
            if (pickRegions.length === 0) return true;
            if (route.region && hasPick(pickRegions, route.region)) return true;
            // 老索引没有 region 字段时，退回按路径段匹配
            if (!route.region) {
                for (var ri = 1; ri < segs.length; ri++) {
                    if (hasPick(pickRegions, segs[ri])) return true;
                }
            }
            return false;
        }
        if (cls === "矿物") return nameHit(pickOres);
        if (cls === "食材与炼金") return nameHit(pickFoods);
        return true;
    }

    var pickFiltered = [];
    var pickSkipN = 0;
    if (pickMode) {
        for (var cf = 0; cf < candidates.length; cf++) {
            if (pickRouteSelected(candidates[cf])) pickFiltered.push(candidates[cf]);
            else pickSkipN++;
        }
        log.info("指定物品筛选：按勾选保留 {0} 条，跳过 {1} 条", pickFiltered.length, pickSkipN);
        if (pickFiltered.length === 0 && (pickCategories.length > 0 || anyFinePick())) {
            log.warn("勾选没有命中任何路线：大类[{0}]｜地区[{1}]｜地方细分[{2}]｜矿物[{3}]｜食材[{4}]｜特殊[{5}]",
                pickCategories.join("、"), pickRegions.join("、"), pickLocalItems.slice(0, 12).join("、"),
                pickOres.join("、"), pickFoods.slice(0, 12).join("、"), pickMisc.join("、"));
        }
        candidates = pickFiltered;
    }

    var partyReady = [];
    var noGroupN = 0;
    var skippedFolders = {};
    for (var pf = 0; pf < candidates.length; pf++) {
        var pfRoute = candidates[pf];
        var pfFolder = Routes.topClass(pfRoute.path);
        var pfParty = partyOfFolder(pfFolder);
        if (!pfParty) {
            noGroupN++;
            skippedFolders[pfFolder] = (skippedFolders[pfFolder] || 0) + 1;
            continue;
        }
        partyReady.push(pfRoute);
    }
    if (!hasPartyGroups) {
        log.info("路径组：未配置有效路径组，{0} 条路线全部按{1}运行",
            candidates.length, String(defaultParty || "").trim() ? "默认队伍[" + String(defaultParty).trim() + "]" : "当前队伍");
    } else {
        log.info("路径组：已配置 {0} 个有效组，只跑这些一级文件夹的路线", activePartyGroups.length);
        if (partyReady.length !== candidates.length) {
            var folderText = Object.keys(skippedFolders).map(function (f) { return f + "×" + skippedFolders[f]; }).join("、");
            log.info("路径组过滤：跳过未配置一级文件夹的路线 {0} 条：{1}", noGroupN, folderText);
        }
    }
    if (partyReady.length === 0 && candidates.length > 0) {
        log.warn("没有可跑的路线：已配置 {0} 个有效路径组，但候选路线都不在这些一级文件夹里", activePartyGroups.length);
        if (notifyOn) Notify.error("背包统计和采集未启动：候选路线没有落在已配置的路径组文件夹");
        return;
    }
    candidates = partyReady;

    var collectN = 0, monsterN = 0, packedN = 0;
    for (var c0 = 0; c0 < candidates.length; c0++) {
        if (candidates[c0].kind === "monster") monsterN++;
        else if (candidates[c0].items.length === 0) packedN++;
        else collectN++;
    }
    log.info("匹配到路线：采集 {0} 条｜打怪 {1} 条｜合集类（不计数）{2} 条", collectN, monsterN, packedN);
    if (candidates.length === 0) {
        log.warn(pickMode
            ? "没匹配到路线：请检查「按大类/地区/矿物/食材/特殊物品」的勾选"
            : (keywordMode
                ? "没匹配到路线：请检查「关键词」，或确认勾了「同时跑打怪路线」"
                : "没匹配到路线，请确认路线库和路径组配置"));
        if (notifyOn) Notify.error("背包统计和采集未启动：没有匹配到可用路线");
        return;
    }

    // ---------------- 世界识别（自己世界 / 别人世界） ----------------
    try { await backToMain(); } catch (eBm) { }
    var world = null;
    try {
        world = await World.detect({ mode: worldModeSetting });
    } catch (eWorld) {
        log.warn("世界识别失败，按自己世界处理：{0}", String(eWorld));
    }
    if (!world) {
        world = {
            mode: "self", isCoop: false, isHost: true, players: 1,
            ownUid: 0, hostUid: 0, key: "self:0", label: "自己世界（识别失败）", source: "fallback"
        };
    }
    if (world.mode === "guest") {
        log.info("世界：{0}｜联机模式：在别人世界，CD 按这个世界单独记", world.label);
        if (!world.hostUid) {
            log.info("  提示：这次没读到房主UID，所有联机世界先共用 guest:shared；能自动读到时会按房主 UID 分开记");
        }
    } else if (world.isCoop) {
        log.info("世界：{0}｜联机模式：自己的世界，有 {1} 人在线", world.label, world.players);
    } else {
        log.info("世界：{0}｜单人模式", world.label);
    }
    if (!world.ownUid) {
        log.warn("自己的 UID 没读出（genshin.uid 与右下角 OCR 都失败），自己世界的 CD 会统一记到 self:0");
    }

    // 自动配队：只切一次固定队伍；之后在这一个队伍里按路线换角色，不再扫描 10 个预设。
    if (autoPartyOn && !(world && world.isCoop && coopSkipParty)) {
        try {
            var paBase = await PartyAuto.ensureBase();
            if (paBase && paBase.ok) {
                if (paBase.name) currentParty = paBase.name;
                log.info("自动配队：固定队伍「{0}」｜当前成员 {1}", paBase.name || "当前队伍", (paBase.avatars || []).join("、"));
            } else {
                log.warn("自动配队：固定队伍没准备好（{0}），有角色要求的路线可能跳过", paBase && paBase.reason ? paBase.reason : "未知");
            }
            try { file.writeTextSync("record/当前队伍.txt", PartyAuto.currentTeamText()); } catch (ePAWrite2) { }
        } catch (ePABase) {
            log.warn("自动配队固定队伍准备异常：{0}", String(ePABase));
        }
    }

    // ---------------- CD 判定 ----------------
    var offset = CDUtil.serverOffset();
    var now = Date.now();
    var cdStore = CDUtil.loadWorlds(STATE_FILE);
    // 旧版单世界记录：知道自己的 UID 就迁到 self:<UID>；在别人世界也照迁，
    // 这份记录本来就是这个账号自己世界的 CD，和当前在谁的世界无关。
    if (cdStore.worlds.legacy && world.ownUid) {
        var selfKey = "self:" + world.ownUid;
        if (!cdStore.worlds[selfKey]) {
            cdStore.worlds[selfKey] = cdStore.worlds.legacy;
        }
        delete cdStore.worlds.legacy;
        log.info("CD：已把旧版单世界记录迁移到 {0}", World.maskKey(selfKey));
    }
    var state = CDUtil.worldState(cdStore, world.key);
    var worldStats = CDUtil.worldStats(cdStore);
    if (worldStats.length > 0) {
        var wsTxt = [];
        for (var wsi = 0; wsi < worldStats.length && wsi < 6; wsi++) {
            wsTxt.push(World.maskKey(worldStats[wsi].key) + "（" + worldStats[wsi].routes + " 条）");
        }
        log.info("CD 世界记录：{0}{1}", wsTxt.join("、"), worldStats.length > 6 ? " 等" : "");
    }
    if (clearCD) {
        state.routes = {};
        log.info("已按设置清空「{0}」的路线 CD 记录：本次所有路线都当作「没跑过」", world.label);
    }
    var ready = [];
    var skipped = [];

    for (var i = 0; i < candidates.length; i++) {
        var r = candidates[i];
        r.rule = CDUtil.resolveRule(r.path, r.items);
        var rec = state.routes[r.path] || null;
        r.lastRun = rec && rec.lastRun ? rec.lastRun : 0;
        r.next = CDUtil.nextAvailable(r.rule, r.lastRun, now, offset);
        r.stale = !!(rec && rec.stale);

        if (!forceRun && r.stale && autoStale) {
            skipped.push({ route: r, why: "上次零收益，已标记未刷新" });
            continue;
        }
        if (!forceRun && r.next > now) {
            skipped.push({ route: r, why: CDUtil.fmtLeft(r.next - now) });
            continue;
        }
        ready.push(r);
    }

    // ---------------- 自动配队：固定队伍 + 按路线换角色 ----------------
    // 路线名/文件名里写了角色（如「禽肉砂糖」「水晶块[钟离版]」）：
    // 按 data/role_priority.json 的优先级，在固定队伍里换角色。
    // 账号里找不到任何候选角色 → 跳过这条路；同一材料所有可跑路线都换不到 → 跳过材料并通知。
    var roleSkipRoutes = [];
    var roleMissingMaterials = {};
    var roleRunKeys = {};
    var roleNeedList = [];
    var roleGroupMeta = {};
    var roleRuntimeNotified = {};

    function roleKeyOf(route) {
        return (route.kind === "monster")
            ? ("monster:" + String(route.family || route.item || "打怪"))
            : ("item:" + String(route.item || ""));
    }

    // ---------------- 有草神 / 无草神 路线互斥 ----------------
    // 同一种材料同时有「有草神版」和「无草神版」时，只跑其中一套：
    // 账号有纳西妲就跑草神版，没有就跑无草神版，避免同一材料采两遍。
    function matKeyOfRoute(route) {
        var parts = String(route.path || "").replace(/\\/g, "/").split("/");
        for (var pi2 = parts.length - 2; pi2 >= 0; pi2--) {
            var seg2 = String(parts[pi2] || "").trim();
            if (!seg2) continue;
            if (/有草神|无草神|草神收集/.test(seg2)) continue;
            if (seg2 === "地方特产" || seg2 === "食材与炼金" || seg2 === "矿物") continue;
            return seg2;
        }
        return String(route.item || "");
    }
    var matHasGodVersion = {};
    for (var gv = 0; gv < ready.length; gv++) {
        if (/有草神|草神收集/.test(String(ready[gv].name || "") + String(ready[gv].path || ""))) {
            matHasGodVersion[matKeyOfRoute(ready[gv])] = true;
        }
    }
    var godAvailable = "unknown";
    if (autoPartyOn && !(world && world.isCoop && coopSkipParty) && Object.keys(matHasGodVersion).length > 0) {
        try {
            godAvailable = await PartyAuto.probeRole("纳西妲");
        } catch (eGod) {
            godAvailable = "unknown";
        }
        log.info("账号纳西妲：{0}", godAvailable === "yes" ? "有，优先跑「有草神」路线"
            : (godAvailable === "no" ? "没有，只跑「无草神」路线" : "未确认，两种都跑"));
        try { file.writeTextSync("record/当前队伍.txt", PartyAuto.currentTeamText()); } catch (eGodW) { }
    }
    if (godAvailable !== "unknown" && Object.keys(matHasGodVersion).length > 0) {
        var godFiltered = [];
        var godDrop = 0;
        for (var gf = 0; gf < ready.length; gf++) {
            var gfr = ready[gf];
            var gtxt = String(gfr.name || "") + String(gfr.path || "");
            var isGodVer = /有草神|草神收集/.test(gtxt);
            var isNoGod = /无草神/.test(gtxt);
            if (matHasGodVersion[matKeyOfRoute(gfr)]) {
                if (godAvailable === "yes" && isNoGod) { godDrop++; continue; }
                if (godAvailable === "no" && isGodVer) { godDrop++; continue; }
            }
            godFiltered.push(gfr);
        }
        if (godDrop > 0) {
            log.info("按纳西妲取舍路线：去掉 {0} 条重复版本，剩 {1} 条", godDrop, godFiltered.length);
            ready = godFiltered;
        }
    }

    if (autoPartyOn && roleStrict && !(world && world.isCoop && coopSkipParty)) {
        var roleReady = [];
        for (var rr = 0; rr < ready.length; rr++) {
            var rrRoute = ready[rr];
            var rrKey = roleKeyOf(rrRoute);
            // 打怪/锄地路线的名字里出现「仆人」「九条」多半是怪名/地名，不是配队要求；
            // 这类路线不参与角色过滤。
            if (rrRoute.kind === "monster") {
                roleReady.push(rrRoute);
                roleRunKeys[rrKey] = true;
                continue;
            }
            var rrNeed = PartyAuto.rolesOfRoute(rrRoute.path, rrRoute.item, rrRoute.name);
            if (!rrNeed.length) {
                roleRunKeys[rrKey] = true;
                roleReady.push(rrRoute);
                continue;
            }
            var rrPlan = PartyAuto.planForPath(rrRoute.path, rrRoute.item, rrRoute.name);
            var rrOptional = PartyAuto.isOptionalRoute(rrRoute.path, rrRoute.item, rrRoute.name);
            var rrStatus = rrPlan.impossible
                ? (rrOptional ? "optional" : "missing")
                : (rrPlan.allInTeam ? "team" : (rrPlan.unknown.length ? "unknown" : "ready"));
            roleNeedList.push({
                path: rrRoute.path,
                need: rrNeed,
                plan: rrPlan,
                optional: rrOptional,
                status: rrStatus
            });
            rrRoute.autoPartyRoles = rrNeed;
            rrRoute.rolePlan = rrPlan;
            // 可选需求（矿物要岩、抓虫要早柚）换不到也照跑，不参与跳过
            if (!rrPlan.impossible || rrOptional) {
                roleRunKeys[rrKey] = true;
                roleReady.push(rrRoute);
            } else {
                roleSkipRoutes.push({
                    route: rrRoute,
                    key: rrKey,
                    label: (rrRoute.kind === "monster") ? ("怪物：" + (rrRoute.family || "打怪")) : ("材料：" + (rrRoute.item || rrRoute.name)),
                    need: rrNeed,
                    plan: rrPlan
                });
            }
        }
        ready = roleReady;

        // 从最终执行序列建立材料分组，运行时缺角色时用于判断“这个材料是不是全跑不了”
        for (var rg = 0; rg < ready.length; rg++) {
            var rgRoute = ready[rg];
            var rgKey = roleKeyOf(rgRoute);
            if (!roleGroupMeta[rgKey]) {
                roleGroupMeta[rgKey] = {
                    key: rgKey,
                    label: (rgRoute.kind === "monster") ? ("怪物：" + (rgRoute.family || "打怪")) : ("材料：" + (rgRoute.item || rgRoute.name)),
                    total: 0, failed: 0, success: 0, roles: []
                };
            }
            roleGroupMeta[rgKey].total++;
            var rgRoles = rgRoute.autoPartyRoles || [];
            for (var rgr = 0; rgr < rgRoles.length; rgr++) {
                if (roleGroupMeta[rgKey].roles.indexOf(rgRoles[rgr]) < 0) roleGroupMeta[rgKey].roles.push(rgRoles[rgr]);
            }
        }

        // 把本次每条带角色要求的路径写出来，方便核对“这条路到底要谁、优先换谁”
        if (roleNeedList.length > 0) {
            try {
                file.createDirectory("record");
                var roleLines = [
                    "【自动配队·角色需求】",
                    "固定队伍：" + (autoPartyBaseName || "当前队伍") + "｜带角色要求路径：" + roleNeedList.length + " 条",
                    "规则：1 号位固定保命角色（血厚/能扛，只更换不换下），材料/路线必须的角色在 2~4 号位，其余补双风、跑图。",
                    "角色是按 UID 缓存的：第一次运行识别一遍，之后直接读缓存，" + (walkFirst ? "1 号位固定保命位已开启。" : "1 号位固定保命位已关闭。"),
                    "每个槽位都有候选链，账号没有第一个就用下一个；四个位置都不满足才换，换不到关键角色才跳过。",
                    "格式：路径 → 槽1｜槽2｜槽3｜槽4"
                ];
                for (var rnl = 0; rnl < roleNeedList.length; rnl++) {
                    var rn = roleNeedList[rnl];
                    var slotPlan = PartyAuto.teamPlanFor(rn.path, "", "");
                    var slotText = [];
                    for (var sp = 0; sp < slotPlan.length; sp++) {
                        var ch = slotPlan[sp].chain || [];
                        slotText.push((sp + 1) + ":" + (ch.length ? ch.slice(0, 6).join(">") : "空"));
                    }
                    roleLines.push(Routes.relOf(rn.path) + " → " + slotText.join(" ｜ "));
                }
                file.writeTextSync("record/角色需求.txt", roleLines.join("\r\n"));
                log.info("角色需求已写入 record/角色需求.txt：{0} 条", roleNeedList.length);
            } catch (eRoleRep) {
                log.warn("写入 record/角色需求.txt 失败：{0}", String(eRoleRep));
            }
            try {
                file.writeTextSync("record/角色跳过.txt", "【自动配队·本次换不到角色】\r\n本次运行尚未发生换人失败。");
            } catch (eRoleSkipInit) { }
        }

        for (var rs = 0; rs < roleSkipRoutes.length; rs++) {
            var rsk = roleSkipRoutes[rs];
            if (!roleRunKeys[rsk.key]) {
                if (!roleMissingMaterials[rsk.key]) {
                    roleMissingMaterials[rsk.key] = { label: rsk.label, roles: [], reasons: [] };
                }
                var rmm = roleMissingMaterials[rsk.key];
                var rsrc = (rsk.plan && rsk.plan.missing && rsk.plan.missing.length) ? rsk.plan.missing : rsk.need;
                for (var rmi = 0; rmi < rsrc.length; rmi++) {
                    if (rmm.roles.indexOf(rsrc[rmi]) < 0) rmm.roles.push(rsrc[rmi]);
                }
                var rreason = (rsk.plan && rsk.plan.reason === "no-current-team")
                    ? "读不到当前队伍，无法换人"
                    : "账号角色列表里没有可用候选";
                if (rmm.reasons.indexOf(rreason) < 0) rmm.reasons.push(rreason);
            }
        }

        for (var rsl = 0; rsl < roleSkipRoutes.length && rsl < 10; rsl++) {
            var rsr = roleSkipRoutes[rsl];
            log.info("自动配队跳过：{0}｜需要 {1}｜{2}",
                Routes.shortName(rsr.route.path), rsr.need.map(PartyAuto.roleLabel).join("、"),
                (rsr.plan && rsr.plan.reason === "too-many-roles") ? "一条路线要超过 4 个角色" : "没有可用候选角色");
        }
        if (roleSkipRoutes.length > 10) log.info("自动配队严格模式：另有 {0} 条缺角色路线，后面不再逐条列", roleSkipRoutes.length - 10);

        var roleMatKeys = Object.keys(roleMissingMaterials);
        if (roleMatKeys.length > 0) {
            log.info("自动配队严格模式：{0} 种材料的可跑路线全部缺角色，跳过材料", roleMatKeys.length);
            if (notifyOn) {
                var roleMsg = ["【自动配队·跳过材料】", "路线要求的角色在账号里找不到，本次跳过："];
                for (var rmk = 0; rmk < roleMatKeys.length && rmk < 12; rmk++) {
                    var rm = roleMissingMaterials[roleMatKeys[rmk]];
                    roleMsg.push("  - " + rm.label + "：需要 " + rm.roles.map(PartyAuto.roleLabel).join("、") + "（" + rm.reasons.join("；") + "）");
                }
                if (roleMatKeys.length > 12) roleMsg.push("  ……另有 " + (roleMatKeys.length - 12) + " 种材料");
                roleMsg.push("共跳过 " + roleSkipRoutes.length + " 条路径，其他路线继续跑。");
                Notify.sendLong(roleMsg.join("\n"));
            }
        }
    }

    ready.sort(function (a, b) {
        if (a.kind !== b.kind) return a.kind === "collect" ? -1 : 1;
        var ia = keywords.indexOf(a.item);
        var ib = keywords.indexOf(b.item);
        if (ia < 0) ia = 999;
        if (ib < 0) ib = 999;
        if (ia !== ib) return ia - ib;
        return a.path < b.path ? -1 : 1;
    });

    log.info("CD 判定：可跑 {0} 条，跳过 {1} 条", ready.length, skipped.length);
    for (var si = 0; si < skipped.length && si < 10; si++) {
        log.info("  跳过：{0} → {1}", Routes.shortName(skipped[si].route.path), skipped[si].why);
    }
    if (ready.length === 0) {
        if (roleSkipRoutes.length > 0) {
            log.info("自动配队严格模式：本次可跑的路线都缺角色，已跳过并发送通知");
            return;
        }
        log.info("当前没有可跑的路线（都在 CD 内）。可勾选「忽略刷新CD」强制跑");
        if (notifyOn) Notify.send("背包统计和采集结束：路线都在刷新CD中，本次未采集");
        return;
    }

    // ---------------- 数量缓存 ----------------
    var known = {};       // 物品 -> 数量
    var uncounted = {};   // 背包里没有、或识别失败
    var gained = {};      // 本次累计获得
    var capBlind = false; // 上限模式下数量整体没读出来时的兜底：不判上限照常跑
    var lastRefreshFailedAll = false; // 最近一次刷新是否整批没读出（用于材料结算显示“未读出”）

    // 页面名（脚本内） -> BGI CountInventoryItem 的页签名
    var BGI_SCREEN_NAME = {
        "材料": "Materials",
        "养成道具": "CharacterDevelopmentItems",
        "食物": "Food"
    };

    /**
     * 直接调用 BGI 本体 CountInventoryItem：
     * - 先按物品所属页签分组，只扫一次该页
     * - 每页传「该页全部物品」，让本体把扫到的所有物品都返回
     * - 传进来的目标物品如果页签里没有，直接按 0（没有）
     */
    async function runBgiNativeScan(label, names, pages) {
        var tAll = Date.now();
        var out = {};
        var screenSet = {};
        var unknown = [];
        var screenOrder = ["Materials", "CharacterDevelopmentItems", "Food"];
        var fallbackScreen = "";
        if (pages && pages.length === 1) {
            fallbackScreen = BGI_SCREEN_NAME[pages[0]] || "";
        }

        for (var n = 0; n < names.length; n++) {
            var norm = Inv.norm(names[n]);
            var screen = ItemPageMap.screenOf(norm);
            if (!screen) screen = fallbackScreen;
            if (screen) screenSet[screen] = true;
            else unknown.push(names[n]);
        }
        if (unknown.length > 0) {
            log.warn("BGI本体扫描（{0}）：{1} 种物品找不到页签，按没有处理：{2}",
                label, unknown.length, unknown.slice(0, 10).join("、"));
        }

        for (var s = 0; s < screenOrder.length; s++) {
            var screenName = screenOrder[s];
            if (!screenSet[screenName]) continue;
            var pageNames = ItemPageMap.namesForScreen(screenName);
            if (pageNames.length === 0) continue;

            var t0 = Date.now();
            var pageRes = await Inv.counts(pageNames, [screenName]);
            var found = 0, absent = 0, unread = 0;
            for (var p = 0; p < pageNames.length; p++) {
                var pn = pageNames[p];
                var v = pageRes ? pageRes[pn] : -1;
                if (v === -2) { out[pn] = -2; unread++; }
                else if (typeof v === "number" && v > 0) { out[pn] = v; found++; }
                else { out[pn] = 0; absent++; }
            }
            log.info("BGI本体扫描（{0}）：页签 {1}，页内清单 {2} 种，用时 {3}s（有数量 {4}，没有 {5}，数字没读出 {6}）",
                label, ItemPageMap.pageLabel(screenName), pageNames.length,
                Math.round((Date.now() - t0) / 1000), found, absent, unread);
        }

        // 目标物品名如果和页内标准名不同（如 晶蝶 -> 晶核），补一个别名结果给调用方
        for (var r = 0; r < names.length; r++) {
            var rn = names[r];
            var rnorm = Inv.norm(rn);
            if (out.hasOwnProperty(rn)) continue;
            if (out.hasOwnProperty(rnorm)) out[rn] = out[rnorm];
            else out[rn] = -1;
        }

        var totalFound = 0, totalZero = 0, totalUnread = 0;
        for (var k in out) {
            if (!out.hasOwnProperty(k)) continue;
            if (out[k] === -2) totalUnread++;
            else if (out[k] > 0) totalFound++;
            else totalZero++;
        }
        log.info("BGI本体扫描（{0}）完成：共 {1} 种，有数量 {2}，没有 {3}，数字没读出 {4}，用时 {5}s",
            label, Object.keys(out).length, totalFound, totalZero, totalUnread,
            Math.round((Date.now() - tAll) / 1000));
        return out;
    }

    async function refreshCounts(names, label, track, accumulate, forceAfterCancel, pages, preserveOnFail) {
        var tGain = 0, updated = 0, absent = 0;
        var got = {};
        lastRefreshFailedAll = false;
        var oldKnown = {};
        for (var ok0 = 0; ok0 < names.length; ok0++) {
            if (known.hasOwnProperty(names[ok0])) oldKnown[names[ok0]] = known[names[ok0]];
        }

        var ref = null;
        if (names.length > 0) {
            try {
                ref = await runBgiNativeScan(label, names, pages);
            } catch (eScan) {
                if (isCanceled(eScan) && !forceAfterCancel) throw eScan;
                log.warn("BGI本体扫描失败：{0}", String(eScan));
            }
        }

        // 只认这一次 BGI 本体整页扫描的结果：扫到什么就记什么。
        // 清单里没有的 = 背包里没有，直接记 0；不再做二次扫描。
        if (ref) {
            var hitN = 0;
            for (var rn = 0; rn < names.length; rn++) {
                var rnKey = names[rn];
                if (ref.hasOwnProperty(rnKey)) { got[rnKey] = ref[rnKey]; hitN++; }
                else got[rnKey] = 0;
            }
            // BGI 本体扫描是整页返回：把本页扫到的所有物品都写进 known，
            // 不只记录路线需要的几种，背包清单/后续统计就不会漏。
            for (var ek in ref) {
                if (!ref.hasOwnProperty(ek) || names.indexOf(ek) >= 0) continue;
                if (ref[ek] === -2) {
                    uncounted[ek] = true;
                    delete known[ek];
                } else {
                    known[ek] = (ref[ek] > 0) ? ref[ek] : 0;
                    delete uncounted[ek];
                }
            }
            log.info("BGI本体扫描（{0}）：{1} 种目标物品，扫到 {2} 种，清单里没有的 {3} 种记为 0",
                label, names.length, hitN, names.length - hitN);
        } else if (names.length > 0) {
            // 扫描整体失败：保留上次数量，从来没读到的标成未计数，相关路线本次不跑。
            var kept0 = 0, unk0 = 0;
            for (var fk = 0; fk < names.length; fk++) {
                var fkn = names[fk];
                if (oldKnown.hasOwnProperty(fkn)) {
                    known[fkn] = oldKnown[fkn];
                    delete uncounted[fkn];
                    kept0++;
                } else {
                    uncounted[fkn] = true;
                    delete known[fkn];
                    unk0++;
                }
            }
            lastRefreshFailedAll = true;
            log.warn("BGI本体扫描（{0}）没有结果：保留上次数量 {1} 种，未计数 {2} 种（相关路线不跑）",
                label, kept0, unk0);
            return tGain;
        }

        for (var i = 0; i < names.length; i++) {
            var key = names[i];
            var v = got[key];
            if (v === -2 || v === undefined) {
                // 没读出数量：标成未知，相关路线本次不跑（不是当成 0）
                uncounted[key] = true;
                delete known[key];
                absent++;
                continue;
            }
            if (v === -1) v = 0;   // 扫完/查完都没有 = 背包里没有这个物品
            delete uncounted[key];
            var prev = known.hasOwnProperty(key) ? known[key] : v;
            if (accumulate && v > prev) {
                var d = v - prev;
                gained[key] = (gained[key] || 0) + d;
                if (track && track.indexOf(key) >= 0) tGain += d;
            }
            known[key] = v;
            updated++;
        }
        // 扫描失败/取消时，BGI 本体可能一个数量都没返回；这时不要把这些物品
        // 当成 0，否则会把本次收益清零，还会把背包清单写成“全都没有”。
        var missingAll = names.length > 0 && updated === 0 && absent === names.length;
        var zeroAll = names.length > 0 && updated === names.length;
        var hasOldPositive = false;
        for (var hp = 0; hp < names.length; hp++) {
            if (oldKnown.hasOwnProperty(names[hp]) && oldKnown[names[hp]] > 0) hasOldPositive = true;
        }
        if (zeroAll) {
            for (var z0 = 0; z0 < names.length; z0++) {
                var zn = names[z0];
                var zv = got[zn];
                if (!(zv === 0 || zv === -1)) {
                    zeroAll = false;
                    break;
                }
            }
            if (!hasOldPositive) zeroAll = false;
        }
        if (preserveOnFail && (missingAll || (forceAfterCancel && zeroAll))) {
            var kept = 0;
            for (var pk0 = 0; pk0 < names.length; pk0++) {
                var kn0 = names[pk0];
                if (oldKnown.hasOwnProperty(kn0)) {
                    known[kn0] = oldKnown[kn0];
                    delete uncounted[kn0];
                    kept++;
                } else {
                    uncounted[kn0] = true;
                    delete known[kn0];
                }
            }
            log.warn("背包数量刷新（{0}）：扫描全部异常（疑似取消/失败），保留上次数量 {1} 种，未结算 {2} 种",
                label, kept, names.length - kept);
            lastRefreshFailedAll = true;
            return tGain;
        }
        log.info("背包数量刷新（{0}）：{1} 种读到数量，{2} 种没读出（相关路线不跑）", label, updated, absent);
        return tGain;
    }

    /**
     * 合成台平衡：只使用开局 BGI 本体扫描读到的数量。
     * 先压二星，再用三星富余补四星；三个目标分开，避免旧版单一 TargetCount
     * 在“三星已超过目标”时算出 doMed=0、二星完全不消耗的问题。
     */
    async function runAlchemyBalance() {
        if (!alchemyOn) return;
        if (alchemyNames.length === 0) return;
        if (typeof Alchemy === "undefined" || !Alchemy || typeof Alchemy.buildPlan !== "function") {
            log.warn("合成台平衡：lib/alchemy.js 没有加载，跳过");
            return;
        }

        var counts = {};
        var unknown = [];
        for (var ai = 0; ai < alchemyNames.length; ai++) {
            var an = alchemyNames[ai];
            if (uncounted[an] || !known.hasOwnProperty(an)) {
                unknown.push(an);
                continue;
            }
            counts[an] = known[an];
        }
        if (unknown.length > 0) {
            log.warn("合成台平衡：{0} 种材料没有数量，涉及它们的怪物组合跳过：{1}{2}",
                unknown.length, unknown.slice(0, 10).join("、"), unknown.length > 10 ? " 等" : "");
        }

        var plan = Alchemy.buildPlan(dropTable, counts, {
            lowKeep: alchemyLowKeep,
            midKeep: alchemyMidKeep,
            highKeep: alchemyHighKeep
        });
        if (plan.skipped.length > 0) {
            log.info("合成台平衡：{0} 个怪物组合因三档材料未全部读到而跳过", plan.skipped.length);
        }
        var changed = [];
        for (var pi = 0; pi < plan.items.length; pi++) {
            if (plan.items[pi].ops.length > 0) changed.push(plan.items[pi]);
        }
        for (var ci = 0; ci < changed.length; ci++) {
            var it = changed[ci];
            log.info("[合成台] {0}：二星 {1}→{2}｜三星 {3}→{4}｜四星 {5}→{6}",
                it.monster, it.L0, it.L, it.M0, it.M, it.H0, it.H);
        }
        if (plan.totalOps === 0) {
            log.info("[合成台] 二/三/四星材料都不需要合成（或目标已满足）");
            return;
        }

        var result = await Alchemy.execute(plan);
        if (result.executed > 0 && result.failed === 0) {
            // 先按计划投影，保证后续路线上限判断使用合成后的数量；
            // 随后再扫一次实际数量，扫描失败时投影值仍可作为保守结果。
            Alchemy.applyProjection(known, plan);
            try {
                await refreshCounts(alchemyNames, "合成台后", null, false, false, null, true);
            } catch (eAfter) {
                if (isCanceled(eAfter)) throw eAfter;
                log.warn("合成台后复核数量失败，先用合成计划预测值继续：{0}", String(eAfter));
            }
        } else if (result.failed > 0) {
            log.warn("合成台有 {0} 组失败：不按预测值修改数量，继续按开局扫描值跑路线", result.failed);
        }
    }

    // ---------------- 每种材料结算：预计/实际数量、预计/实际时间 ----------------
    var matStat = null;
    // 打怪结算：按怪物家族汇总本次实际拾取到的材料，一个家族只报一条
    var monStat = null;
    var routePointCache = {};

    function parseExpectedCount(name) {
        var s = String(name || "");
        // 文件名里的「3只」「18个」「10只+10莲蓬」「30多只」「12+只」都算
        var m = s.match(/(\d{1,4})\s*多?\s*\+?\s*(个|只|株|朵|枚|条|块|份|处|颗|尾|根|片|张|本|袋|组)(?=[\s+\-【（()）]|$)/);
        if (m) {
            var n = parseInt(m[1], 10);
            if (n > 0 && n <= 500) return n;
        }
        // 没有单位、但文件名最后就是数量，例如「...-18」
        m = s.match(/[-_（(\s](\d{1,4})\s*$/);
        if (m) {
            var n2 = parseInt(m[1], 10);
            if (n2 > 0 && n2 <= 500) return n2;
        }
        return null;
    }

    function routePointCount(path) {
        if (routePointCache.hasOwnProperty(path)) return routePointCache[path];
        var n = 0;
        try {
            var txt = file.readTextSync(path);
            var obj = JSON.parse(txt);
            if (obj && obj.positions && obj.positions.length) n = obj.positions.length;
        } catch (e) { }
        routePointCache[path] = n;
        return n;
    }

    function expectedTimeOf(route) {
        var rec = (state.routes && state.routes[route.path]) ? state.routes[route.path] : null;
        if (rec && typeof rec.avgCostMs === "number" && rec.avgCostMs >= 3000) {
            return { ms: rec.avgCostMs, src: "历史平均" };
        }
        if (rec && typeof rec.costMs === "number" && rec.costMs >= 3000) {
            return { ms: rec.costMs, src: "上次实际" };
        }
        var pts = routePointCount(route.path);
        if (pts > 0) {
            // 按路线点数估算：15 秒起步 + 每点约 2.2 秒
            return { ms: 15000 + pts * 2200, src: "路线点数估算" };
        }
        return { ms: 30000, src: "默认估算" };
    }

    function refPagesForRoute(cls) {
        if (cls === "地方特产" || cls === "矿物") return ["材料"];
        if (cls === "食材与炼金") return ["材料"];
        if (cls === "敌人与魔物" || cls === "锄地专区") return ["养成道具"];
        return null;
    }

    function matKeyOf(route) {
        if (!perMaterialStats || route.kind !== "collect" || !route.items || route.items.length !== 1) return "";
        return String(route.cls || "") + "\u0001" + String(route.items[0] || "");
    }

    function startMatStat(route, key) {
        var item = route.items[0];
        matStat = {
            key: key,
            cls: route.cls,
            item: item,
            items: [item],
            before: {},
            routes: 0,
            lastRoute: route.name,
            expectedCount: 0,
            expectedUnknown: 0,
            expectedMs: 0,
            expectedSrc: "",
            actualMs: 0
        };
        matStat.before[item] = (known.hasOwnProperty(item) && !uncounted[item]) ? known[item] : null;
        log.info("材料结算：开始统计「{0}」", item);
    }

    function addMatStatRoute(route, expInfo, cost) {
        if (!matStat || matStat.key !== matKeyOf(route)) return;
        matStat.routes++;
        matStat.lastRoute = route.name;
        matStat.actualMs += Math.max(0, cost);
        var expCount = parseExpectedCount(route.name);
        if (expCount !== null) matStat.expectedCount += expCount;
        else matStat.expectedUnknown++;
        var tm = expInfo || expectedTimeOf(route);
        matStat.expectedMs += tm.ms;
        if (!matStat.expectedSrc) matStat.expectedSrc = tm.src;
        else if (matStat.expectedSrc !== tm.src) matStat.expectedSrc = "历史/估算混合";
    }

    async function finishMatStat(forceAfterCancel, why) {
        if (!matStat) return;
        var g = matStat;
        matStat = null;
        if (!perMaterialStats || g.routes === 0) return;

        log.info("材料结算（{0}，{1}）：{2} 条路线，开始扫背包…", g.item, why || "完成", g.routes);
        var scanOk = true;
        try {
            await refreshCounts(g.items, "材料结算", g.items, true, !!forceAfterCancel, refPagesForRoute(g.cls), true);
        } catch (eMat) {
            scanOk = false;
            log.warn("材料结算 BGI 本体扫描失败：{0}", String(eMat));
        }

        var actual = null;
        if (scanOk && !lastRefreshFailedAll && g.before[g.item] !== null && known.hasOwnProperty(g.item) && !uncounted[g.item]) {
            actual = Math.max(0, known[g.item] - g.before[g.item]);
        }

        try { await backToMain(); } catch (eMat2) { }
        var expText;
        if (g.expectedUnknown > 0) {
            expText = (g.expectedCount > 0 ? String(g.expectedCount) : "未知") +
                "（另有 " + g.expectedUnknown + " 条路线无数量标注）";
        } else {
            expText = String(g.expectedCount);
        }
        var actText = (actual === null ? "未读出" : ("+" + actual));
        var srcText = g.expectedSrc ? ("（" + g.expectedSrc + "）") : "";
        var lines = [
            "【材料完成】" + g.item,
            "路线：" + (g.routes === 1 ? "1 条（" + g.lastRoute + "）" : (g.routes + " 条")),
            "预计数量（路线标注）：" + expText + "｜实际数量：" + actText,
            "预计时间：" + mmss(g.expectedMs) + srcText + "｜实际时间：" + mmss(g.actualMs)
        ];
        if (actual !== null) lines.push("当前背包：" + g.item + " " + known[g.item]);
        var msg = lines.join("\n");
        log.info("材料结算完成：{0}", msg.replace(/\n/g, "｜"));
        if (notifyOn) Notify.sendLong(msg);
    }

    // ---------------- 打怪结算：按怪物家族汇总拾取 ----------------
    function startMonStat(family, dropItems) {
        monStat = {
            family: String(family || "打怪"),
            routes: 0,
            total: 0,
            tally: {},
            drops: {},
            ms: 0
        };
        for (var di = 0; di < (dropItems || []).length; di++) {
            var dn = String(dropItems[di] || "").trim();
            if (dn) monStat.drops[dn] = true;
        }
    }

    function addMonStat(route, tally, total, costMs) {
        if (!monStat) startMonStat(route.family, route.items);
        for (var di = 0; di < (route.items || []).length; di++) {
            var dn = String(route.items[di] || "").trim();
            if (dn) monStat.drops[dn] = true;
        }
        monStat.routes++;
        monStat.total += Math.max(0, total || 0);
        monStat.ms += Math.max(0, costMs || 0);
        for (var mk in tally) {
            if (tally.hasOwnProperty(mk)) monStat.tally[mk] = (monStat.tally[mk] || 0) + tally[mk];
        }
    }

    async function finishMonStat(why) {
        if (!monStat) return;
        var g = monStat;
        monStat = null;
        if (g.routes === 0) return;

        var dropParts = [];
        var otherParts = [];
        for (var nk in g.tally) {
            if (!g.tally.hasOwnProperty(nk)) continue;
            if (g.drops[nk]) dropParts.push([nk, g.tally[nk]]);
            else otherParts.push([nk, g.tally[nk]]);
        }
        dropParts.sort(function (a, b) { return b[1] - a[1]; });
        otherParts.sort(function (a, b) { return b[1] - a[1]; });
        function fmtPairs(arrList, maxN) {
            var out = [];
            for (var i = 0; i < arrList.length && i < maxN; i++) out.push(arrList[i][0] + "×" + arrList[i][1]);
            if (arrList.length > maxN) out.push("等 " + arrList.length + " 种");
            return out.join("、");
        }

        var totalN = 0;
        var kinds = 0;
        for (var tk in g.tally) if (g.tally.hasOwnProperty(tk)) { totalN += g.tally[tk]; kinds++; }
        var lines = [
            "【打怪完成】" + g.family,
            "路线 " + g.routes + " 条｜用时 " + mmss(g.ms) + "｜共拾取 " + totalN + " 件（" + kinds + " 种）"
        ];
        if (dropParts.length) lines.push("怪物材料：" + fmtPairs(dropParts, 6));
        if (otherParts.length) lines.push("顺手拾取：" + fmtPairs(otherParts, 6));
        if (!dropParts.length && !otherParts.length) lines.push("这次没拾取到东西（可能没刷新或拾取没触发）");

        log.info("打怪结算（{0}，{1}）：{2}", g.family, why || "完成", lines.slice(1).join("｜"));
        if (notifyOn) Notify.sendLong(lines.join("\n"));
    }

    function routeBlocked(route) {
        // 「按指定物品/只执行关键词」不限数量，数量读不出也照常跑；只有上限模式才因未计数跳过
        if (!capMode || capBlind) return false;
        for (var a = 0; a < route.items.length; a++) {
            if (uncounted[route.items[a]]) return true;
        }
        return false;
    }

    function routeFull(route) {
        if (!capMode || capBlind) return false;
        var names = [];
        for (var a = 0; a < route.items.length; a++) {
            if (!uncounted[route.items[a]]) names.push(route.items[a]);
        }
        if (names.length === 0) return false;
        for (var b = 0; b < names.length; b++) {
            var n = names[b];
            if (!known.hasOwnProperty(n)) return false;
            if (known[n] < capOf(n)) return false;
        }
        return true;
    }

    function stateLine(names) {
        var parts = [];
        for (var a = 0; a < names.length; a++) {
            var n = names[a];
            if (uncounted[n]) { parts.push(n + "（未计数）"); continue; }
            if (!known.hasOwnProperty(n)) continue;
            if (capMode) parts.push(n + " " + known[n] + "/" + capOf(n));
            else parts.push(n + " " + known[n]);
        }
        return parts.join("，");
    }

    // ---------------- 开跑前：把本次涉及的所有物品数量读一遍 ----------------
    var allItems = [];
    for (var u = 0; u < candidates.length; u++) {
        for (var ui = 0; ui < candidates[u].items.length; ui++) {
            var un = candidates[u].items[ui];
            if (allItems.indexOf(un) < 0) allItems.push(un);
        }
    }
    if (allItems.length > 0) {
        log.info("开跑前统计背包：本次涉及 {0} 种物品（识别方式：{1}）", allItems.length, countMethod);
        var startScanFailed = false;
        try {
            var scanNames = allItems.slice();
            // 合成台平衡要用的怪物材料也一起扫，数量仍然全部由 BGI 本体提供。
            for (var asn = 0; asn < alchemyNames.length; asn++) {
                if (scanNames.indexOf(alchemyNames[asn]) < 0) scanNames.push(alchemyNames[asn]);
            }
            if (fullReport) {
                log.info("背包清单模式：BGI 本体会列出已扫描页签的全部物品，结束后写 record/背包清单.txt");
            }
            await refreshCounts(scanNames, "开局", null, false);
            startScanFailed = lastRefreshFailedAll;
        } catch (eInit) {
            if (isCanceled(eInit)) {
                log.warn("开局统计被取消，直接退出脚本，不再进入路线流程");
                try { await backToMain(); } catch (eInit3) { }
                return;
            }
            log.warn("开局统计失败：{0}", String(eInit));
            startScanFailed = true;
        }
        try { await backToMain(); } catch (eInit2) { }
        if (startScanFailed) {
            log.error("开局 BGI 本体扫描失败：本次直接停止，不退回旧识别方式");
            if (notifyOn) Notify.error("背包统计和采集未启动：开局 BGI 本体扫描失败，请查看日志");
            return;
        }
        var lineBuf = [];
        var recN = 0, unkN = 0;
        for (var pn = 0; pn < allItems.length; pn++) {
            var pnm = allItems[pn];
            if (uncounted[pnm]) { unkN++; continue; }
            recN++;
            lineBuf.push(pnm + "：" + known[pnm] + (capMode ? "/" + capOf(pnm) : ""));
        }
        log.info("  读到数量 {0} 种，没读出 {1} 种{2}", recN, unkN,
            capMode ? "（没读出的物品，相关路线本次不跑）" : "（指定模式不限数量，照常跑）");
        for (var ls = 0; ls < lineBuf.length; ls += 8) {
            log.info("  " + lineBuf.slice(ls, ls + 8).join("｜"));
        }
        if (unkN > 0) {
            log.info("  没读出的物品：{0}{1}", allItems.filter(function (n) { return uncounted[n]; }).slice(0, 12).join("、"),
                unkN > 12 ? " 等" : "");
        }
        if (alchemyOn) {
            try {
                await runAlchemyBalance();
            } catch (eAlch) {
                if (isCanceled(eAlch)) {
                    log.warn("合成台平衡被取消，本次不进入路线流程");
                    return;
                }
                log.error("合成台平衡失败，按原数量继续跑路线：{0}", String(eAlch));
            }
        }
        if (capMode) {
            var cappedCnt = 0;
            for (var cn = 0; cn < allItems.length; cn++) {
                if (!uncounted[allItems[cn]] && known[allItems[cn]] >= capOf(allItems[cn])) cappedCnt++;
            }
            log.info("  其中 {0} 种已达上限，相关路线会直接跳过", cappedCnt);
            if (recN === 0 && allItems.length > 0) {
                capBlind = true;
                log.error("背包数量一个都没读出来（识别整体失败），本次不做上限判断，照常跑路线；收益可能统计不到");
                if (notifyOn) Notify.error("背包数量整体没读出：本次不判上限，直接跑路线");
            }
        }
        if (fullReport) writeBagReport();
    }

    // ---------------- 开始通知：照「背包材料统计」的执行清单格式 ----------------
    function routeDirParts(route) {
        var rel = Routes.relOf(route.path).replace(/\\/g, "/");
        var slash = rel.lastIndexOf("/");
        var dirRel = slash >= 0 ? rel.substring(0, slash) : rel;
        var name = dirRel.substring(dirRel.lastIndexOf("/") + 1);
        return { rel: dirRel, name: name };
    }

    function pickSelectionText() {
        var parts = [];
        if (pickCategories.length) parts.push("大类:" + pickCategories.join("、"));
        if (pickRegions.length) parts.push("地区:" + pickRegions.join("、"));
        if (pickLocalItems.length) parts.push("地方特产:" + pickLocalItems.join("、"));
        if (pickOres.length) parts.push("矿物:" + pickOres.join("、"));
        if (pickFoods.length) parts.push("食材:" + pickFoods.join("、"));
        if (pickMisc.length) parts.push("特殊:" + pickMisc.join("、"));
        return parts.length ? parts.join(" / ") : "未勾选（全部普通材料；特殊物品不跑）";
    }

    function buildStartNotice() {
        var groupByClass = capMode || pickMode;
        var header;
        if (capMode) header = "【即将执行】按背包上限：全部材料";
        else if (pickMode) header = "【即将执行】选择：" + pickSelectionText();
        else header = "【即将执行】关键词：" + (keywords.length ? keywords.join("、") : "全部");
        var lines = [header];
        lines.push("世界：" + world.label + (world.isCoop ? "（联机）" : ""));
        if (autoPartyOn) {
            lines.push("自动配队：固定队伍「" + (autoPartyBaseName || PartyAuto.currentTeam() || "当前队伍") + "」｜每条路线换满 4 个槽位（关键角色 + 双风/冲刺/跑图）");
        }
        var map = {};
        var order = [];
        var seenRel = {};
        for (var i = 0; i < ready.length; i++) {
            var r = ready[i];
            var part = routeDirParts(r);
            var kw = groupByClass ? (r.cls || "全部") : (r.keyword || "全部");
            var key = kw + "\u0001" + part.rel;
            if (!map[key]) {
                map[key] = { kw: kw, rel: part.rel, name: part.name, count: 0, hasMonster: false, drops: {} };
                order.push(key);
            }
            var g = map[key];
            g.count++;
            if (r.kind === "monster") {
                g.hasMonster = true;
                for (var di = 0; di < r.items.length; di++) g.drops[r.items[di]] = true;
            }
            seenRel[part.rel] = true;
        }
        var classOrder = ["地方特产", "矿物", "食材与炼金", "敌人与魔物", "锄地专区"];
        order.sort(function (a, b) {
            var ga = map[a], gb = map[b];
            var ia = groupByClass ? classOrder.indexOf(ga.kw) : keywords.indexOf(ga.kw);
            var ib = groupByClass ? classOrder.indexOf(gb.kw) : keywords.indexOf(gb.kw);
            if (ia < 0) ia = 999;
            if (ib < 0) ib = 999;
            if (ia !== ib) return ia - ib;
            return ga.rel < gb.rel ? -1 : 1;
        });
        for (var oi = 0; oi < order.length; oi++) {
            var gg = map[order[oi]];
            var drops = Object.keys(gg.drops);
            var tag = gg.hasMonster ? (drops.length ? ("怪物，掉落 " + drops.join("/")) : "怪物") : "材料";
            lines.push("✔ " + gg.kw + " → " + gg.name + "（" + gg.rel + "）" + gg.count + " 条 | " + tag);
        }
        if (keywordMode && keywords.length > 0) {
            for (var ki = 0; ki < keywords.length; ki++) {
                var hit = false;
                for (var oj = 0; oj < order.length; oj++) {
                    if (map[order[oj]].kw === keywords[ki]) { hit = true; break; }
                }
                if (!hit) lines.push("✘ " + keywords[ki] + "：本次没有可执行路径");
            }
        }
        lines.push("合计 " + Object.keys(seenRel).length + " 个文件夹 / " + ready.length + " 条路径");
        lines.push("实际进入执行序列 " + ready.length + " 条路径");
        if (roleSkipRoutes.length > 0) {
            lines.push("自动配队严格模式：跳过 " + roleSkipRoutes.length + " 条缺角色路径" +
                (Object.keys(roleMissingMaterials).length ? ("，跳过材料 " + Object.keys(roleMissingMaterials).length + " 种") : ""));
        }
        return lines.join("\n");
    }

    if (notifyOn) {
        var uList = [];
        for (var u0 = 0; u0 < allItems.length; u0++) {
            if (uncounted[allItems[u0]]) uList.push(allItems[u0]);
        }
        if (uList.length > 0) {
            Notify.send("有 " + uList.length + " 种物品没读出数量" +
                (capMode ? "，相关路线本次不跑：" : "（指定/关键词模式照常跑）：") +
                uList.slice(0, 10).join("、") + (uList.length > 10 ? " 等" : ""));
        }
        Notify.sendLong(buildStartNotice());
    }

    // ---------------- 主循环 ----------------
    var done = 0, failed = 0; var fullSkip = 0, blockedSkip = 0, consecutiveFull = 0;
    var canceledRun = false;
    var routeLogs = [];
    var ranPaths = [];
    var plane = 0;
    var fastRuns = 0;   // 连续「秒退」次数（取消后路径任务会瞬间返回）
    var mainFail = 0;   // 连续回主界面失败次数
    var roleRuntimeSkips = [];

    function maybeNotifyRoleGroup(key) {
        var meta = roleGroupMeta[key];
        if (!meta || meta.total <= 0) return;
        if (meta.success > 0 || meta.failed < meta.total) return;
        if (roleRuntimeNotified[key]) return;
        roleRuntimeNotified[key] = true;
        var roles = meta.roles.slice();
        var details = [];
        for (var i = 0; i < roleRuntimeSkips.length; i++) {
            var s = roleRuntimeSkips[i];
            if (s.key !== key) continue;
            for (var j = 0; j < (s.need || []).length; j++) {
                if (roles.indexOf(s.need[j]) < 0) roles.push(s.need[j]);
            }
        }
        log.info("自动配队严格模式：{0} 的 {1} 条路径都换不到角色，跳过材料", meta.label, meta.total);
        if (!notifyOn) return;
        var lines = [
            "【自动配队·跳过材料】",
            "固定队伍：" + (autoPartyBaseName || "当前队伍"),
            meta.label + " 的 " + meta.total + " 条可跑路线都换不到所需角色，本次跳过这个材料。",
            "需要角色：" + (roles.length ? roles.map(PartyAuto.roleLabel).join("、") : "路线标注的角色"),
            "处理：其他材料继续跑；把角色编进账号或调整 data/role_priority.json 的候选顺序即可。"
        ];
        Notify.sendLong(lines.join("\n"));
    }

    for (var q = 0; q < ready.length; q++) {
        var left = deadline - Date.now();
        if (left <= 120000) {
            log.info("剩余时间不足 2 分钟，停止");
            break;
        }
        if (consecutiveFull >= 25) {
            log.info("连续 25 条路线都因「已达上限」被跳过，停止");
            break;
        }

        var route = ready[q];
        var tStart = Date.now();

        if (routeBlocked(route)) {
            blockedSkip++;
            if (blockedSkip <= 10) log.info("跳过 {0}：{1} 数量没读出，本次不跑", route.name, stateLine(route.items));
            else if (blockedSkip === 11) log.info("还有更多路线因数量没读出被跳过，后面不再逐条提示");
            continue;
        }

        if (routeFull(route)) {
            fullSkip++;
            consecutiveFull++;
            if (fullSkip <= 10) log.info("跳过 {0}：{1} 已达上限", route.name, stateLine(route.items));
            continue;
        }
        consecutiveFull = 0;

        var matKey = matKeyOf(route);
        if (matKey) {
            if (matStat && matStat.key !== matKey) await finishMatStat(false, "换材料");
            if (!matStat) startMatStat(route, matKey);
        } else if (matStat) {
            await finishMatStat(false, "切换路线");
        }

        var monFam = (route.kind === "monster" && pickupOn) ? String(route.family || "打怪") : "";
        if (monFam) {
            if (monStat && monStat.family !== monFam) await finishMonStat("换怪物");
            if (!monStat) startMonStat(monFam, route.items);
        } else if (monStat) {
            await finishMonStat("切换路线");
        }
        var expInfo = expectedTimeOf(route);
        tStart = Date.now();

        plane++;
        log.info("===== [{0}/{1}] {2} =====", plane, ready.length, route.name);
        log.info("   {0}｜{1}｜{2}｜当前 {3}",
            route.kind === "monster" ? ("打怪 " + route.family) : ("采集 " + route.item),
            route.items.length ? route.items.join("/") : "不计数",
            route.rule ? route.rule.label : "刷新规则未识别",
            route.items.length ? stateLine(route.items) : "-");

        var ok = true;
        var canceled = false;
        var runRes = null;
        var pickP = null;
        var pickState = { running: false, picked: [] };
        try {
            await adjustGroupTime(Routes.relOf(route.path));
            var partyOk = await ensureParty(Routes.relOf(route.path), route);
            if (!partyOk) {
                var roleKey = roleKeyOf(route);
                var roleFailReason = (lastPartyResult && lastPartyResult.reason) || "unknown";
                var isRoleMissing = (roleFailReason === "missing" || roleFailReason === "capacity" || roleFailReason === "too-many");
                if (isRoleMissing && roleGroupMeta[roleKey]) roleGroupMeta[roleKey].failed++;
                roleRuntimeSkips.push({
                    route: route,
                    key: roleKey,
                    label: (route.kind === "monster") ? ("怪物：" + (route.family || "打怪")) : ("材料：" + (route.item || route.name)),
                    need: route.autoPartyRoles || [],
                    reason: roleFailReason
                });
                if (matStat && matStat.key === matKey) await finishMatStat(false, "换角色失败");
                if (isRoleMissing) maybeNotifyRoleGroup(roleKey);
                // 同材料的几十条路线需求一样，只提示第一条，后面不再逐条刷
                if (roleRuntimeSkips.length <= 12) {
                    if (lastPartyResult && lastPartyResult.script) {
                        log.info("自动配队：跳过 {0}（路线自带简易策略要 {1}，账号里没有，跑不了）",
                            route.name, (lastPartyResult.need || []).join("、"));
                    } else {
                        log.info("自动配队：跳过 {0}（原因 {1}）", route.name, roleFailReason);
                    }
                } else if (roleRuntimeSkips.length === 13) {
                    log.info("自动配队：后面还有缺角色的路线，不再逐条提示（同材料只提示一次）");
                }
                continue;
            }
            if (pickupOn) {
                pickState = { running: true, picked: [] };
                pickP = pickupBgi ? Pickup.runBgi(pickState) : Pickup.run(pickState, (route.items && route.items.length > 0) ? route.items : allItems);
                if (pickP && pickP.catch) pickP.catch(function (eP) { log.warn("拾取任务异常：{0}", String(eP)); });
            }
            runRes = await pathingScript.runFileFromUser(Routes.relOf(route.path));
            // 路线最后几个物品常在收尾阶段才出现 F，多留一点时间让拾取循环按完再停
            await safeSleep(600);
        } catch (e) {
            if (isCanceled(e)) {
                canceled = true;
                canceledRun = true;
                log.warn("检测到任务被取消（F9 / 手动停止），停止后续路线并收尾");
            } else {
                ok = false;
                log.error("路线执行失败：{0}｜{1}", route.name, String(e));
            }
        } finally {
            pickState.running = false;
            if (pickP) {
                try { await pickP; } catch (ePick) { }
            }
        }
        var pickTally = {};
        for (var pk = 0; pk < pickState.picked.length; pk++) {
            var pkn = pickState.picked[pk];
            pickTally[pkn] = (pickTally[pkn] || 0) + 1;
        }
        var pickTotal = pickState.picked.length;
        if (monFam) {
            // 打怪路线不逐条报，统一进「一种怪」的结算里
            addMonStat(route, pickTally, pickTotal, Date.now() - tStart);
        } else if (pickTotal > 0) {
            var ptxt = [];
            for (var pt in pickTally) if (pickTally.hasOwnProperty(pt)) ptxt.push(pt + "×" + pickTally[pt]);
            log.info("本条路线拾取 {0} 次：{1}", pickTotal, ptxt.join("、"));
        }
        if (canceled) break;
        // 有些版本的取消不会抛异常，只让路径任务立刻返回 false/undefined 空跑
        if (runRes === false) {
            canceled = true;
            canceledRun = true;
            log.warn("路径任务返回失败（可能已被取消），停止后续路线");
            break;
        }
        var cost = Date.now() - tStart;
        if (matStat && matStat.key === matKey) addMatStatRoute(route, expInfo, cost);

        // 连续秒退 = 已经被取消 / 路径没加载，绝不能继续把几千条路线空跑一遍
        if (ok && cost < 3000 && route.kind !== "packed") {
            fastRuns++;
            log.warn("路线 {0} 只用了 {1}ms 就结束，疑似被取消或没加载（连续 {2} 次）", route.name, cost, fastRuns);
            if (fastRuns >= 3) {
                canceledRun = true;
                log.warn("连续 3 条路线秒退，判定为已取消，停止后续路线");
                break;
            }
        } else {
            fastRuns = 0;
        }

        // 每条路线仍不扫背包；材料结算时统一扫（见 finishMatStat）
        var gain = null;
        var postOk = await backToMain();
        if (!postOk) {
            mainFail++;
            if (mainFail >= 3) {
                canceledRun = true;
                log.warn("连续 3 次回不到主界面（可能已被取消），停止后续路线");
                break;
            }
        } else {
            mainFail = 0;
        }
        await safeSleep(150);

        if (ok) {
            done++;
            ranPaths.push(route.path);
            var oldRec = state.routes[route.path] || {};
            var prevAvg = (typeof oldRec.avgCostMs === "number" && oldRec.avgCostMs >= 3000)
                ? oldRec.avgCostMs
                : ((typeof oldRec.costMs === "number" && oldRec.costMs >= 3000) ? oldRec.costMs : 0);
            var prevRuns = oldRec.runCount || 0;
            if (cost >= 3000) {
                prevRuns++;
                prevAvg = prevAvg ? Math.round((prevAvg * (prevRuns - 1) + cost) / prevRuns) : cost;
            }
            state.routes[route.path] = {
                lastRun: Date.now(),
                name: route.name,
                kind: route.kind,
                item: route.item,
                items: route.items,
                gain: gain,
                costMs: cost,
                avgCostMs: prevAvg,
                runCount: prevRuns,
                // 联机（别人世界 / 自己世界有人进来）都不标「未刷新」：
                // 世界里的资源可能刚被别的玩家采过，下次还应该照 CD 正常试一次
                stale: (autoStale && !capMode && gain === 0 && route.items.length > 0 && world.mode !== "guest" && !world.isCoop)
            };
        } else {
            failed++;
            var rec2 = state.routes[route.path] || {};
            rec2.failedAt = Date.now();
            rec2.name = route.name;
            state.routes[route.path] = rec2;
        }
        if (ok && roleGroupMeta[roleKeyOf(route)]) roleGroupMeta[roleKeyOf(route)].success++;
        state.updatedAt = new Date().toISOString();
        CDUtil.saveWorlds(STATE_FILE, cdStore);

        if (ok && gain === 0 && route.items.length > 0 && !capMode) {
            log.warn("这条路线 0 收益，大概率没刷新或有漏采{0}",
                world.mode === "guest" ? "（别人世界不标记未刷新）" : (world.isCoop ? "（联机时不标记未刷新）" : "，已标记"));
        }

        log.info("完成 {0}｜用时 {1}{2}｜{3}", route.name, mmss(cost),
            gain === null ? "｜数量结束时统一统计" : ("｜+" + gain), stateLine(route.items));
        routeLogs.push({
            route: route.name, path: route.path, ok: ok, gain: gain,
            costMs: cost, items: route.items, kind: route.kind,
            at: new Date().toISOString()
        });

    }

    // 运行时因为换不到角色而跳过的路线：统一写记录；材料全失败的通知在最后再补一次
    if (roleRuntimeSkips.length > 0) {
        try {
            file.createDirectory("record");
            var roleSkipLines = [
                "【自动配队·本次换不到角色】",
                "固定队伍：" + (autoPartyBaseName || "当前队伍"),
                "说明：这些路线在账号角色列表里找不到优先级里的任何候选角色，已跳过；其他路线继续跑。",
                ""
            ];
            for (var rsi = 0; rsi < roleRuntimeSkips.length; rsi++) {
                var rskp = roleRuntimeSkips[rsi];
                roleSkipLines.push(Routes.relOf(rskp.route.path) + " → " + (rskp.need || []).join("、") + "｜原因：" + (rskp.reason || "未知"));
            }
            file.writeTextSync("record/角色跳过.txt", roleSkipLines.join("\r\n"));
        } catch (eRoleSkipRep) {
            log.warn("写入 record/角色跳过.txt 失败：{0}", String(eRoleSkipRep));
        }
        for (var rmk2 = 0; rmk2 < roleRuntimeSkips.length; rmk2++) maybeNotifyRoleGroup(roleRuntimeSkips[rmk2].key);
    }

    if (monStat) await finishMonStat(canceledRun ? "中断" : "结束");
    if (matStat) await finishMatStat(canceledRun, "结束");

    // ---------------- 结束：统一识别一次，算出本次总收益 ----------------
    var endScanDone = false;
    if (allItems.length > 0) {
        // 中途取消也要结算：即使一条路线都没完整跑完，只要开过路线，就扫一次背包
        if (done === 0 && !canceledRun) {
            log.info("本次没有实际执行任何路线，结束不再重复扫描背包");
        } else {
            try { await backToMain(); } catch (eBack0) { }
            try {
                await refreshCounts(allItems, canceledRun ? "取消后" : "结束", null, true, canceledRun, null, true);
                endScanDone = true;
            } catch (eEnd) {
                if (isCanceled(eEnd)) {
                    canceledRun = true;
                    log.warn("取消后的背包统计被中断，等待后重试一次");
                    await safeSleep(1200);
                    try {
                        await backToMain();
                        await refreshCounts(allItems, "取消后重试", null, true, true, null, true);
                        endScanDone = true;
                    } catch (eEnd2) {
                        log.warn("取消后重试仍失败，本次无法计算取消时的增量：{0}", String(eEnd2));
                    }
                } else {
                    log.warn("结束时统计数量失败：{0}", String(eEnd));
                }
            }
            if (fullReport && endScanDone && !lastRefreshFailedAll) writeBagReport();
            else if (fullReport && (canceledRun || lastRefreshFailedAll)) log.warn("结束 BGI 本体扫描没有结果，本次不写背包清单");
        }
        try { await backToMain(); } catch (eBack2) { }
    }

    // ---------------- 汇总 ----------------
    if (blockedSkip > 0) log.info("有 {0} 条路线因物品数量没读出被跳过（这些路线本次没跑）", blockedSkip);
    if (fullSkip > 10) log.info("另有 {0} 条路线因已达上限被跳过（共 {1} 条）", fullSkip - 10, fullSkip);
    var summary = [];
    var total = 0;
    for (var g in gained) {
        if (!gained.hasOwnProperty(g)) continue;
        summary.push({
            name: g,
            gain: gained[g],
            now: known[g] || 0,
            cap: capMode ? capOf(g) : null,
            tier: tierMap[g] || 0
        });
        total += gained[g];
    }
    summary.sort(function (a, b) { return b.gain - a.gain; });

    // 总收益 0 不再撤销 CD：路线确实跑过就必须进入冷却，否则冷却中的特产会被反复执行。
    // 只有明确想重跑时才用「忽略刷新CD」。
    if (total === 0 && ranPaths.length > 0) {
        log.info("本次有 {0} 条路线实际执行但总收益为 0（节点已在CD或扫描未读出），CD 保留，下次会正常跳过", ranPaths.length);
    }

    log.info("========== 本次运行统计 ==========");
    log.info("{0}｜完成 {1}｜失败 {2}｜因满跳过 {3}｜因未计数跳过 {4}｜合计 +{5}{6}",
        fmtDuration(Date.now() - T0), done, failed, fullSkip, blockedSkip, total,
        canceledRun ? "｜中途被取消" : "");
    for (var sj = 0; sj < summary.length; sj++) {
        var s2 = summary[sj];
        log.info("  {0}：+{1}{2}", s2.name, s2.gain,
            s2.cap ? ("（现 " + s2.now + "/" + s2.cap + (s2.now >= s2.cap ? " 已满" : "") + "）" +
                (s2.tier ? " " + tierName[s2.tier] : "")) : ("（现 " + s2.now + "）"));
    }
    if (skipped.length > 0) log.info("另有 {0} 条路线因刷新CD被跳过", skipped.length);

    var endLines = [];
    endLines.push(canceledRun ? "收集中断" : "收集完成");
    endLines.push("世界：" + world.label);
    endLines.push("总耗时：" + ((Math.max(0, Date.now() - T0) / 3600000).toFixed(4)) + " 小时");
    endLines.push("累计获取：");
    var gainNames = Object.keys(gained);
    if (gainNames.length === 0) {
        endLines.push("  无");
    } else {
        for (var gn = 0; gn < gainNames.length; gn++) {
            if (gained[gainNames[gn]] > 0) endLines.push("  " + gainNames[gn] + ": " + gained[gainNames[gn]] + "个");
        }
        if (endLines[endLines.length - 1] === "累计获取：") endLines.push("  无");
    }
    endLines.push("");
    endLines.push("物品总数：" + total + "个");
    if (canceledRun && !endScanDone) endLines.push("取消后背包统计失败，本次增量未计算");
    Notify.sendLong(endLines.join("\n"));

    try {
        file.writeTextSync(LAST_RUN_FILE, JSON.stringify({
            startedAt: new Date(T0).toISOString(),
            endedAt: new Date().toISOString(),
            world: {
                mode: world.mode,
                key: world.key,
                label: world.label,
                isCoop: world.isCoop,
                isHost: world.isHost,
                players: world.players,
                ownUid: world.ownUid,
                hostUid: world.hostUid
            },
            mode: mode,
            caps: { collect: collectCap, star2: starCaps[2], star3: starCaps[3], star4: starCaps[4] },
            durationMs: Date.now() - T0,
            routeDone: done,
            routeFailed: failed,
            canceled: canceledRun,
            endScanDone: endScanDone,
            routeFullSkip: fullSkip,
            totalGain: total,
            items: summary,
            skipped: skipped.map(function (x) { return { name: Routes.shortName(x.route.path), why: x.why }; }),
            routes: routeLogs
        }, null, 2));
        log.info("详细记录：{0}", LAST_RUN_FILE);
    } catch (e) {
        log.warn("写入记录失败：{0}", String(e));
    }
})();





