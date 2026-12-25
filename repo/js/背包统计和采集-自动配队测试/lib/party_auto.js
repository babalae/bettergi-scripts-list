/**
 * 自动配队（测试版，单队伍换人方案）
 *
 * 思路：
 *  1. 从路线相对路径（文件夹名 + 文件名）里解析角色名/别名；
 *  2. 只保留一个固定队伍（设置里填队伍名；留空则用当前队伍），不再扫描/切换 10 个预设；
 *  3. 每条路线要的角色按 data/role_priority.json 的优先级找账号里有的角色；
 *  4. 在固定队伍里点击槽位、打开角色列表、按头像模板选中目标角色并「更换/加入」；
 *  5. 所有候选角色都找不到时跳过这条路径；同材料都跑不了时由 main.js 汇总通知。
 */
var PartyAuto = (function () {
    var CHAR_FILE = "data/characters.json";
    var CACHE_FILE = "data/party_teams.json";
    var PRIORITY_FILE = "data/role_priority.json";
    var MATERIAL_FILE = "data/material_roles.json";
    var TEAM_PLAN_FILE = "data/team_plans.json";
    var OWNED_FILE = "data/owned_characters.json";
    var MAX_TEAMS = 10;
    var SCAN_VERSION = 3;
    // 元素需求用 "@雷" 这种前缀表示，和角色名区分开
    var ELEMENT_SET = { "雷": 1, "火": 1, "水": 1, "冰": 1, "风": 1, "岩": 1, "草": 1, "水冰": 1, "火雷": 1 };

    // 换人界面（1920x1080）：四个角色槽位 + 角色头像模板目录
    var SLOT_POS = [
        { x: 460, y: 538 },
        { x: 792, y: 538 },
        { x: 1130, y: 538 },
        { x: 1462, y: 538 }
    ];
    var SELECT_DIR = "assets/party_select";
    var CHARACTER_DIR = "assets/characterimage";

    // 1920x1080 下的固定区域（参考 AcceleratedEditionSwitchParty 的坐标）
    var ARROW_LEFT = { x: 42, y: 540 };
    var ARROW_RIGHT = { x: 1878, y: 540 };
    // 角色名字在角色头顶，尽量从屏幕上方开始截；以前只从 y=90 开始，名字经常被切掉
    var NAME_REGION = { x: 120, y: 40, w: 1680, h: 680 };
    var TEAM_REGION = { x: 40, y: 900, w: 480, h: 160 };

    // ESC（派蒙菜单）左侧是方块网格：商城/队伍配置/好友/成就、千星商城/人气奇域/角色/提升指南、
    // 背包/任务/地图/活动、冒险之证/祈愿/纪行/多人游戏、图鉴/角色图鉴。
    // 「角色」在第 2 行第 3 列，但版本不同会挪位置，所以不写死坐标：OCR 找到方块文字再点它上方的方块。
    var MENU_PANEL = { x: 100, y: 260, w: 520, h: 800 };
    // 方块文字在按钮下方约 45px，点的时候要往上挪回方块中心
    var MENU_LABEL_OFFSET_Y = 45;
    // 角色页左侧卡片网格（名字在卡片底部，OCR 整块读再按词典过滤）
    var CHAR_GRID_REGION = { x: 60, y: 100, w: 720, h: 880 };

    // 太泛的别名不参与路线匹配，避免“白萝卜”命中瑶瑶的“萝卜”、“鱼肉”命中心海的“鱼”
    var BAD_ALIAS = {
        "将军": 1, "天帝": 1, "叶天帝": 1, "书记": 1, "偶像": 1, "鱼": 1,
        "萝卜": 1, "茄子": 1, "忍": 1, "影": 1, "主": 1, "爷": 1,
        "军师": 1, "水母": 1, "美人鱼": 1, "加湿器": 1, "内鬼": 1,
        "羽毛球": 1, "小吉祥": 1, "大吉祥": 1, "智慧主": 1, "智慧之神": 1,
        "奶香一刀": 1, "无想一刀": 1, "煮饭婆": 1, "宅女": 1,
        "未来可期": 1, "拒收病婿": 1, "点赞": 1, "倒霉": 1, "倒霉蛋": 1,
        "班神": 1, "班爷": 1, "六星真神": 1, "蒙德火神": 1, "叶": 1,
        "巴尔": 1, "阿影": 1, "雷军": 1, "天动万象": 1, "龙王": 1,
        "狐狸": 1, "屑狐狸": 1, "骚狐狸": 1, "少女": 1, "月之少女": 1,
        "珊瑚宫": 1, "九条": 1, "公子": 1, "仆人": 1, "主角": 1, "女主": 1, "男主": 1
    };

    // 核心角色权重：同命中数时优先这些
    var ROLE_WEIGHT = {
        "纳西妲": 6, "砂糖": 5, "芙宁娜": 5, "枫原万叶": 5, "钟离": 5,
        "早柚": 6, "珊瑚宫心海": 4, "夜兰": 4, "行秋": 3, "班尼特": 3,
        "迪希雅": 4, "芭芭拉": 3, "瑶瑶": 4, "久岐忍": 3, "玛薇卡": 4,
        "爱可菲": 4, "伊涅芙": 4, "那维莱特": 4, "雷电将军": 3
    };

    // characters.json 缺失时的兜底词典
    var FALLBACK_CHARS = [
        { name: "纳西妲", alias: ["草神", "小草神", "小吉祥草王", "布耶尔"] },
        { name: "芙宁娜", alias: ["水神", "芙卡洛斯", "芙芙"] },
        { name: "雷电将军", alias: ["雷神", "阿影", "巴尔泽布"] },
        { name: "枫原万叶", alias: ["万叶", "叶天帝"] },
        { name: "砂糖", alias: [] },
        { name: "钟离", alias: ["岩神", "帝君", "岩王帝君", "摩拉克斯"] },
        { name: "早柚", alias: ["小狸猫"] },
        { name: "珊瑚宫心海", alias: ["心海"] },
        { name: "夜兰", alias: ["夜天后"] },
        { name: "行秋", alias: [] },
        { name: "班尼特", alias: [] },
        { name: "迪希雅", alias: [] },
        { name: "芭芭拉", alias: [] },
        { name: "瑶瑶", alias: [] },
        { name: "久岐忍", alias: [] },
        { name: "玛薇卡", alias: ["火神"] },
        { name: "爱可菲", alias: [] },
        { name: "伊涅芙", alias: [] },
        { name: "那维莱特", alias: ["水龙", "龙王"] }
    ];

    var exactMap = {};
    var aliasList = [];
    var teams = [];
    var current = "";
    var opts = { debug: true, saveShots: false, combatPartyName: "", walkFirst: true };
    // 上一次真的切到过打怪队：下次跑采集路线时先切回固定队伍
    var combatActive = false;
    var combatWarned = false;
    var lastCombatParty = "";
    var templates = null;
    var selectTemplates = null;
    var scanAttempted = false;
    var lastScan = { ok: false, at: 0, error: "未扫描" };
    var priorityChains = {};
    var overrideChains = {};
    var pathRules = [];
    var elementChains = {};
    var materialReqs = {};
    var materialKeys = [];
    var teamPlans = { roam: {}, elements: {}, materials: {}, keywords: [] };
    var optionalDone = {};
    var partyFailCount = 0;
    var uiFailCount = 0;
    // 当前队伍是不是真的读到了（getAvatars 成功）。false 时不能相信“角色已在队伍”
    var teamKnown = false;
    // getAvatars 读到的队伍和实际操作对不上时置 true，本次运行改成盲换
    var avatarSourceBad = false;
    // 队伍界面里“亲眼看到”的四个槽位角色。这是唯一可信的队伍状态：
    // getAvatars 会读错（把所有角色/预设当成当前队伍），屏幕上点开的角色不会错。
    var slotCache = ["", "", "", ""];

    function resetSlotCache() { slotCache = ["", "", "", ""]; }

    function knownTeam() {
        var out = [];
        for (var i = 0; i < slotCache.length; i++) { if (slotCache[i]) out.push(slotCache[i]); }
        return out;
    }
    var partyDisabled = false;
    // 本次运行是否已经试过识别角色：识别不出来时不要每条路线都重开一次角色页
    var ownedScanTried = false;
    var materialPathRules = [];
    var baseName = "";
    var currentAvatars = [];
    var ownedCache = {};
    // 缓存里明确“这个账号没有”的角色。有了它就不用每次再开队伍界面翻一遍。
    var ownedNo = {};
    // 缓存对应的 UID 和是否做过一次完整识别
    var ownedUid = "";
    var ownedFull = false;
    var ownedAt = "";
    var lastPlanSig = "";
    var missingThisRun = {};
    var charMatCache = {};
    // 同一组角色需求只判定一次：材料下面几十条路线需求完全相同，
    // 一条条重新开队伍界面失败，就会刷屏“跳过”，这就是老毛病。
    var failNeedCache = {};

    function debugOn() { return !!opts.debug; }
    function dlog(msg) {
        if (debugOn() && typeof log !== "undefined" && log.info) log.info("[自动配队] " + msg);
    }
    function elog(msg) {
        if (typeof log !== "undefined" && log.error) log.error("[自动配队] " + msg);
    }
    function wlog(msg) {
        if (typeof log !== "undefined" && log.warn) log.warn("[自动配队] " + msg);
    }

    function stripBom(s) {
        return String(s == null ? "" : s).replace(/^\uFEFF/, "");
    }

    var ELEM_CN = {
        Anemo: "风", Electro: "雷", Pyro: "火", Hydro: "水",
        Cryo: "冰", Geo: "岩", Dendro: "草"
    };
    var elementMap = {};

    /** 角色是什么元素（中文单字），认不出来返回空串 */
    function roleElement(role) {
        var c = canonicalOf(role) || String(role == null ? "" : role).trim();
        return elementMap[c] || "";
    }

    function addAlias(alias, name) {
        var a = String(alias == null ? "" : alias).trim();
        var n = String(name == null ? "" : name).trim();
        if (!a || !n) return;
        if (!BAD_ALIAS[a] && !exactMap[a]) exactMap[a] = n;
        var lower = a.toLowerCase();
        if (lower !== a && !BAD_ALIAS[a] && !exactMap[lower]) exactMap[lower] = n;
        if (a.length >= 2 && !BAD_ALIAS[a]) {
            aliasList.push({ text: a, name: n });
        }
    }

    function buildFromArray(arr) {
        exactMap = {};
        aliasList = [];
        elementMap = {};
        var seen = {};
        for (var i = 0; i < arr.length; i++) {
            var c = arr[i] || {};
            var name = String(c.name || c.Name || "").trim();
            if (!name || seen[name]) continue;
            seen[name] = true;
            addAlias(name, name);
            var et = String(c.elementalType || c.ElementalType || "");
            if (et) elementMap[name] = ELEM_CN[et] || et;
            var aliases = c.alias || c.Alias || [];
            if (!aliases || typeof aliases.length !== "number") aliases = [];
            for (var j = 0; j < aliases.length; j++) addAlias(aliases[j], name);
        }
        // 长别名优先，避免“万叶”先于“枫原万叶”命中
        aliasList.sort(function (a, b) { return b.text.length - a.text.length; });
        dlog("角色词典：" + Object.keys(seen).length + " 个角色，可用别名 " + aliasList.length + " 个");
    }

    function loadCharacters() {
        var loaded = false;
        try {
            if (typeof file.isExists === "function" && !file.isExists(CHAR_FILE)) throw new Error("data/characters.json 不存在");
            var raw = stripBom(file.readTextSync(CHAR_FILE));
            var arr = JSON.parse(raw);
            if (arr && typeof arr.length === "number" && arr.length > 0) {
                buildFromArray(arr);
                loaded = true;
            }
        } catch (e) {
            wlog("读取角色词典失败：" + String(e));
        }
        if (!loaded) {
            wlog("使用内置角色词典（只有常用角色）");
            buildFromArray(FALLBACK_CHARS);
        }
    }

    function normalizeText(s) {
        return String(s == null ? "" : s)
            .replace(/[\u3000\s]+/g, "")
            .replace(/[·•]/g, "");
    }

    function cleanOcrName(s) {
        var t = normalizeText(s)
            .replace(/Lv\.?\s*\d+/ig, "")
            .replace(/[0-9]/g, "")
            .replace(/[：:，,。.、；;！!？?()（）\[\]【】<>《》]/g, "")
            .replace(/级$/g, "");
        return t;
    }

    function canonicalOf(text) {
        var t = cleanOcrName(text);
        if (!t) return "";
        if (exactMap[t]) return exactMap[t];
        var lower = t.toLowerCase();
        if (exactMap[lower]) return exactMap[lower];
        var best = "";
        for (var i = 0; i < aliasList.length; i++) {
            var a = aliasList[i].text;
            if (a.length > best.length && t.indexOf(a) >= 0) best = a;
        }
        return best ? exactMap[best] || "" : "";
    }

    /** 从一段文字里抽出所有角色（长名优先，抽到后挖掉，避免重叠） */
    function collectRoles(text, mode) {
        var t = normalizeText(text);
        var out = [];
        if (!t) return out;

        function negatedAt(txt, idx) {
            var pre = txt.substring(Math.max(0, idx - 5), idx);
            return /(无|不带|不需要|没有|不用|非)$/.test(pre);
        }
        function placeLike(txt, idx, alias) {
            var after = txt.substring(idx + alias.length, idx + alias.length + 4);
            // 九条阵屋、珊瑚宫北、散兵本、千风神殿这类地名，不是配队需求
            return /^(阵屋|宫|本|神殿|城|村|镇|山|崖|谷|滩|港|岛|屋|殿|家|北|南|东|西|上|下|左|右|前|后|内|外|旁|侧)/.test(after);
        }
        function hintAround(txt, idx, alias) {
            var around = txt.substring(Math.max(0, idx - 12), Math.min(txt.length, idx + alias.length + 12));
            return /(带|用|需|推荐|收集|采集|收|版|队|位|上|换|拿|跑|打|末尾|有|禽肉|兽肉|鱼肉|鸟蛋|水晶|矿石|矿物|紫晶|星银|萃凝|虹滴|铁块|白铁|怪物|魔物|食材|特产|材料|掉落)/.test(around);
        }
        function inUsefulBrackets(txt, idx, alias) {
            var open1 = txt.lastIndexOf("（", idx);
            var open2 = txt.lastIndexOf("(", idx);
            var open3 = txt.lastIndexOf("[", idx);
            var open4 = txt.lastIndexOf("【", idx);
            var open = Math.max(open1, open2, open3, open4);
            if (open < 0) return false;
            var close1 = txt.indexOf("）", idx + alias.length);
            var close2 = txt.indexOf(")", idx + alias.length);
            var close3 = txt.indexOf("]", idx + alias.length);
            var close4 = txt.indexOf("】", idx + alias.length);
            var close = -1;
            if (close1 >= 0) close = close1;
            if (close2 >= 0 && (close < 0 || close2 < close)) close = close2;
            if (close3 >= 0 && (close < 0 || close3 < close)) close = close3;
            if (close4 >= 0 && (close < 0 || close4 < close)) close = close4;
            if (close < 0) return false;
            var inside = txt.substring(open + 1, close);
            // （要过钟离传说任务…）这种是任务说明，不是队伍要求
            if (/任务|传说|剧情|活动|副本|世界/.test(inside)) return false;
            return inside.length <= 24;
        }
        // 「禽肉砂糖」「鸟蛋纳西妲」这种把角色名直接挂在文件名末尾的写法
        function atFileNameTail(txt, idx, alias) {
            return idx + alias.length === txt.length;
        }
        // 「怪多推荐钟离」「建议带万叶」不是硬需求，不能因为没这个角色就跳过路线
        function optionalAt(txt, idx, alias) {
            var from = Math.max(0, idx - 10);
            var to = Math.min(txt.length, idx + alias.length + 10);
            return /推荐|建议|可选|最好|非必须|不强制|没有也行/.test(txt.substring(from, to));
        }
        // 文件夹名整个就是「砂糖」「水神」「玛薇卡」这种角色名，也算角色分组
        function exactAliasOnly(txt, alias) {
            return normalizeText(txt) === normalizeText(alias);
        }
        // 「石珀钟离」「鸟蛋纳西妲」这种文件夹名：前缀是材料，末尾是正式角色名。
        // 只认正式名，不认「蒲公英海的狐狸」里的别名“狐狸”，避免把成就名当配队需求。
        function canonicalFolderTail(txt, idx, alias, canonicalName) {
            return idx > 0 && idx + alias.length === txt.length &&
                normalizeText(alias) === normalizeText(canonicalName);
        }

        for (var i = 0; i < aliasList.length; i++) {
            var a = aliasList[i].text;
            if (!a || t.indexOf(a) < 0) continue;
            var from = 0;
            var hit = false;
            while (true) {
                var idx = t.indexOf(a, from);
                if (idx < 0) break;
                var ok = !negatedAt(t, idx) && !placeLike(t, idx, a);
                if (ok && optionalAt(t, idx, a)) ok = false;
                if (mode === "file" && ok) ok = hintAround(t, idx, a) || inUsefulBrackets(t, idx, a) || atFileNameTail(t, idx, a);
                // 目录名只在“有/带/需/版/队”等明确提示或括号里认角色，
                // 避免「蒲公英海的狐狸」这种成就/地名把“狐狸”当成八重神子。
                if (mode === "folder" && ok) ok = hintAround(t, idx, a) || inUsefulBrackets(t, idx, a) || exactAliasOnly(t, a) || canonicalFolderTail(t, idx, a, aliasList[i].name);
                if (ok) {
                    var n = aliasList[i].name;
                    if (out.indexOf(n) < 0) out.push(n);
                    hit = true;
                }
                from = idx + a.length;
            }
            if (hit || mode !== "team") {
                // 把已处理过的别名挖掉，防止“枫原万叶”之后又命中“万叶”
                t = t.split(a).join("\u3000");
            }
        }
        return out;
    }

    function rolesFromText(text) {
        return collectRoles(text, "team");
    }

    /**
     * 目录名里的「无草神」「不需要万叶」表示这条路线专门给没有该角色的人用，
     * 不能反过来把它判成需要该角色（旧版就把「无草神@…」整组误判成要纳西妲）。
     */
    function isNegatedAt(text, idx, alias) {
        var before = String(text || "").substring(0, Math.max(0, idx)).replace(/[\s\-—_]+$/, "");
        // 只看紧邻角色名前的那几个字，避免把地名里的「无」（无妄坡）当成否定
        if (/(无|不需要|无需|没有|不带|不用|非)$/.test(before)) return true;
        var afterStart = idx + String(alias || "").length;
        var after = String(text || "").substring(afterStart, afterStart + 4);
        if (/^(不需要|不用|可省|省去|不要)/.test(after)) return true;
        return false;
    }

    function rolesOfPath(relPath) {
        var s = String(relPath == null ? "" : relPath).replace(/\\/g, "/").replace(/\.json$/ig, "");
        var parts = s.split("/");
        var out = [];
        for (var i = 0; i < parts.length; i++) {
            var raw = String(parts[i] || "");
            // 作者名在 @ 后面，不参与需求判断
            var contentRaw = raw.split("@")[0];
            var content = contentRaw
                .replace(/\[[^\]]*\]/g, " ")
                .replace(/【[^】]*】/g, " ")
                .replace(/\([^)]*\)/g, " ")
                // 路线作者常用的简称：少女=珐露珊，鹿=鹿野院平藏
                .replace(/少女/g, "珐露珊")
                .replace(/(或|和|、|与|加)鹿(?!野)/g, "$1鹿野院平藏");
            var mode = (i < parts.length - 1) ? "folder" : "file";
            var hit = collectRoles(content, mode);
            for (var j = 0; j < hit.length; j++) {
                if (out.indexOf(hit[j]) < 0 && !roleNegatedIn(contentRaw, hit[j])) out.push(hit[j]);
            }
            // 目录名里的 [钟离版] 也要认；文件夹和文件名都保留括号内容再判一次
            var hit2 = collectRoles(contentRaw, mode);
            for (var k = 0; k < hit2.length; k++) {
                if (out.indexOf(hit2[k]) < 0 && !roleNegatedIn(contentRaw, hit2[k])) out.push(hit2[k]);
            }
        }
        return out;
    }

    /** 这段文字里是不是「无<角色>」的写法 */
    function roleNegatedIn(text, roleName) {
        var t = String(text || "");
        var names = [roleName];
        for (var a = 0; a < aliasList.length; a++) {
            if (aliasList[a].name === roleName) names.push(aliasList[a].text);
        }
        for (var i = 0; i < names.length; i++) {
            var nm = String(names[i] || "");
            if (!nm) continue;
            var idx = t.indexOf(nm);
            while (idx >= 0) {
                if (isNegatedAt(t, idx, nm)) return true;
                idx = t.indexOf(nm, idx + nm.length);
            }
        }
        return false;
    }

    function weightOf(name) {
        return ROLE_WEIGHT[name] || 2;
    }

    function loadCache() {
        try {
            if (typeof file.isExists === "function" && !file.isExists(CACHE_FILE)) return false;
            var raw = stripBom(file.readTextSync(CACHE_FILE));
            var obj = JSON.parse(raw);
            if (!obj || !obj.teams || typeof obj.teams.length !== "number") return false;
            // 旧版缓存（旧识别区域/旧扫描逻辑）直接作废，避免拿错误队伍表去切队
            if (obj.version !== SCAN_VERSION) return false;
            var arr = [];
            for (var i = 0; i < obj.teams.length; i++) {
                var t = obj.teams[i] || {};
                var name = String(t.name || "").trim();
                if (!name) continue;
                var members = [];
                if (t.members && typeof t.members.length === "number") {
                    for (var j = 0; j < t.members.length; j++) {
                        var m = String(t.members[j] || "").trim();
                        if (m && members.indexOf(m) < 0) members.push(m);
                    }
                }
                arr.push({ name: name, members: members, raw: t.raw || [] });
            }
            if (arr.length > 0) {
                teams = arr;
                lastScan = { ok: true, at: obj.scannedAt || 0, error: "来自缓存" };
                dlog("读取队伍缓存：" + teams.length + " 支");
                return true;
            }
        } catch (e) {
            // 没有缓存是正常情况
        }
        return false;
    }

    function saveCache() {
        try {
            var obj = {
                version: SCAN_VERSION,
                scannedAt: new Date().toISOString(),
                resolution: "1920x1080",
                teams: teams
            };
            file.writeTextSync(CACHE_FILE, JSON.stringify(obj, null, 2));
            return true;
        } catch (e) {
            wlog("保存队伍缓存失败：" + String(e));
            return false;
        }
    }

    /** 当前登录账号的 UID。缓存跟着 UID 走，换号或借别人号不会误用。 */
    function currentUid() {
        try {
            if (typeof genshin !== "undefined" && genshin && genshin.uid != null) {
                var u = String(genshin.uid).replace(/\D/g, "");
                if (u) return u;
            }
        } catch (e) { }
        return "";
    }

    function nowStamp() {
        try {
            var d = new Date();
            function p(n) { return (n < 10 ? "0" : "") + n; }
            return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
        } catch (e) { return ""; }
    }

    function loadOwned() {
        ownedCache = {};
        ownedNo = {};
        ownedUid = "";
        ownedFull = false;
        ownedAt = "";
        var raw = "";
        try {
            if (typeof file.isExists === "function" && !file.isExists(OWNED_FILE)) return;
            raw = file.readTextSync(OWNED_FILE);
        } catch (e) {
            return;
        }
        var data = null;
        try { data = JSON.parse(stripBom(raw)); } catch (e2) { return; }
        if (Array.isArray(data)) {
            // 老版本只存“有哪几个”，当作不完整缓存，下次运行再补一次全量识别
            for (var i = 0; i < data.length; i++) {
                var n0 = canonicalOf(data[i]);
                if (n0) ownedCache[n0] = true;
            }
        } else if (data && typeof data === "object") {
            ownedUid = String(data.uid || "");
            ownedAt = String(data.at || "");
            ownedFull = data.full === true;
            var own = Array.isArray(data.owned) ? data.owned : [];
            for (var j = 0; j < own.length; j++) {
                var n1 = canonicalOf(own[j]);
                if (n1) ownedCache[n1] = true;
            }
            var none = Array.isArray(data.none) ? data.none : [];
            for (var k = 0; k < none.length; k++) {
                var n2 = canonicalOf(none[k]);
                if (n2) ownedNo[n2] = true;
            }
        }
        var uid = currentUid();
        if (ownedUid && uid && ownedUid !== uid) {
            dlog("角色缓存属于 UID " + ownedUid + "，当前登录 " + uid + "，本次重新识别");
            ownedCache = {};
            ownedNo = {};
            ownedFull = false;
            ownedUid = "";
        }
        dlog("角色缓存：" + Object.keys(ownedCache).length + " 个已有"
            + (ownedFull ? "（完整识别，不再重复翻列表）" : "（还没完整识别过）"));
    }

    function saveOwned() {
        try {
            try { file.createDirectory("data"); } catch (e0) { }
            var data = {
                version: 2,
                uid: ownedUid || currentUid(),
                at: ownedAt || nowStamp(),
                full: !!ownedFull,
                owned: Object.keys(ownedCache).sort(),
                none: Object.keys(ownedNo).sort()
            };
            file.writeTextSync(OWNED_FILE, JSON.stringify(data, null, 2));
        } catch (e) {
            wlog("保存角色缓存失败：" + String(e));
        }
    }

    function markOwned(name) {
        var n = canonicalOf(name);
        if (!n) return;
        if (!ownedCache[n]) {
            ownedCache[n] = true;
            if (ownedNo[n]) delete ownedNo[n];
            saveOwned();
        }
    }

    /** 确认账号没有这个角色，写进缓存，下次直接跳过 */
    function markMissing(name) {
        var n = canonicalOf(name);
        if (!n) return;
        if (!ownedNo[n]) {
            ownedNo[n] = true;
            missingThisRun[n] = true;
            saveOwned();
        }
    }

    /** 用户点了「重新识别角色」：清空缓存，下次进游戏重扫一遍 */
    function resetOwned() {
        ownedCache = {};
        ownedNo = {};
        ownedFull = false;
        ownedUid = "";
        ownedAt = "";
        try { file.writeTextSync(OWNED_FILE, JSON.stringify({ version: 2, uid: "", at: "", full: false, owned: [], none: [] }, null, 2)); } catch (e) { }
        dlog("已清空角色缓存，下次会重新识别一遍角色列表");
    }

    function ownedSummary() {
        return {
            count: Object.keys(ownedCache).length,
            noneCount: Object.keys(ownedNo).length,
            full: !!ownedFull,
            uid: ownedUid,
            at: ownedAt
        };
    }

    function applyPriorityText(text) {
        overrideChains = {};
        var parts = String(text || "").split(/[;；\n]+/);
        for (var i = 0; i < parts.length; i++) {
            var seg = String(parts[i] || "").trim();
            if (!seg) continue;
            var eq = seg.indexOf("=");
            if (eq <= 0) continue;
            var key = canonicalOf(seg.substring(0, eq));
            var rhs = seg.substring(eq + 1).trim();
            if (!key || !rhs) continue;
            var arr = rhs.split(/[>|,，、]+/);
            var out = [];
            for (var j = 0; j < arr.length; j++) {
                var c = canonicalOf(arr[j]);
                if (c && out.indexOf(c) < 0) out.push(c);
            }
            if (out.length) overrideChains[key] = out;
        }
    }

    function loadPriorities() {
        priorityChains = {};
        pathRules = [];
        elementChains = {};
        try {
            if (!(typeof file.isExists === "function" && !file.isExists(PRIORITY_FILE))) {
                var obj = JSON.parse(stripBom(file.readTextSync(PRIORITY_FILE)));
                if (obj && obj.chains) {
                    for (var k in obj.chains) {
                        if (!obj.chains.hasOwnProperty(k)) continue;
                        var key = canonicalOf(k) || String(k).trim();
                        var arr = obj.chains[k] || [];
                        var out = [];
                        for (var i = 0; i < arr.length; i++) {
                            var c = canonicalOf(arr[i]);
                            if (c && out.indexOf(c) < 0) out.push(c);
                        }
                        if (key && out.length) priorityChains[key] = out;
                    }
                }
                if (obj && obj.pathRules && typeof obj.pathRules.length === "number") {
                    for (var p = 0; p < obj.pathRules.length; p++) {
                        var r = obj.pathRules[p] || {};
                        var match = String(r.match || "").trim();
                        var role = canonicalOf(r.role);
                        var cands = [];
                        var raw = r.candidates || [];
                        for (var q = 0; q < raw.length; q++) {
                            var rc = canonicalOf(raw[q]);
                            if (rc && cands.indexOf(rc) < 0) cands.push(rc);
                        }
                        if (match && role && cands.length) pathRules.push({ match: match, role: role, candidates: cands });
                    }
                }
                // 元素候选链：材料本身需要某种元素时用
                if (obj && obj.elements) {
                    for (var ek in obj.elements) {
                        if (!obj.elements.hasOwnProperty(ek)) continue;
                        var elName = String(ek).trim();
                        if (!ELEMENT_SET[elName]) continue;
                        var eArr = obj.elements[ek] || [];
                        var eOut = [];
                        for (var ei = 0; ei < eArr.length; ei++) {
                            var ec = canonicalOf(eArr[ei]);
                            if (ec && eOut.indexOf(ec) < 0) eOut.push(ec);
                        }
                        if (eOut.length) elementChains[elName] = eOut;
                    }
                }
            }
        } catch (e) {
            wlog("读取角色优先级失败，使用路线角色本身：" + String(e));
        }
    }

    function isElementTag(role) {
        var s = String(role == null ? "" : role).trim();
        return s.charAt(0) === "@" && Object.prototype.hasOwnProperty.call(ELEMENT_SET, s.substring(1));
    }
    function elementOf(role) { return String(role == null ? "" : role).replace(/^@/, "").trim(); }
    function roleLabel(role) {
        if (isElementTag(role)) {
            var el = elementOf(role);
            // "水冰" 表示水或冰都行，显示成「水/冰元素」
            if (el.length > 1) return el.split("").join("/") + "元素";
            return el + "元素";
        }
        return String(role == null ? "" : role);
    }

    /**
     * 读取材料需求表 data/material_roles.json。
     * materials: 材料名 → { element, optional, roles, pinFirst }
     * pathRules: 路径/文件名包含 match → { element, optional, roles }
     */
    function loadMaterialReqs() {
        materialReqs = {};
        materialPathRules = [];
        materialKeys = [];
        try {
            if (typeof file.isExists === "function" && !file.isExists(MATERIAL_FILE)) return;
            var obj = JSON.parse(stripBom(file.readTextSync(MATERIAL_FILE)));
            if (obj && obj.materials) {
                for (var k in obj.materials) {
                    if (!obj.materials.hasOwnProperty(k)) continue;
                    var name = String(k).trim();
                    var r = normalizeReq(obj.materials[k]);
                    if (name && r) materialReqs[name] = r;
                }
            }
            if (obj && obj.pathRules && typeof obj.pathRules.length === "number") {
                for (var i = 0; i < obj.pathRules.length; i++) {
                    var pr = obj.pathRules[i] || {};
                    var match = String(pr.match || "").trim();
                    var rr = normalizeReq(pr);
                    if (match && rr) materialPathRules.push({ match: match, req: rr });
                }
            }
            // 长名优先，避免「铁块」抢在白铁块前面、「水晶」抢在水晶块前面
            materialKeys = Object.keys(materialReqs).sort(function (a, b) { return b.length - a.length; });
            dlog("材料需求表：" + materialKeys.length + " 个材料，" + materialPathRules.length + " 条路径规则");
        } catch (e) {
            wlog("读取材料需求表失败（按没有材料需求处理）：" + String(e));
        }
    }

    /** 读取四槽位队伍计划 data\team_plans.json */
    function loadTeamPlans() {
        teamPlans = { roam: {}, elements: {}, materials: {}, keywords: [] };
        try {
            if (typeof file.isExists === "function" && !file.isExists(TEAM_PLAN_FILE)) return;
            var obj = JSON.parse(stripBom(file.readTextSync(TEAM_PLAN_FILE)));
            if (!obj) return;
            var groups = ["roam", "elements", "materials"];
            for (var g = 0; g < groups.length; g++) {
                var src = obj[groups[g]] || {};
                var dst = teamPlans[groups[g]];
                for (var k in src) {
                    if (src.hasOwnProperty(k)) dst[String(k).trim()] = src[k];
                }
            }
            if (obj.keywords && typeof obj.keywords.length === "number") teamPlans.keywords = obj.keywords;
            teamPlans.combat = obj.combat || null;
            var matN = Object.keys(teamPlans.materials).length;
            dlog("队伍计划：材料 " + matN + " 个，跑图链 " + Object.keys(teamPlans.roam).join("/") + "，元素链 " + Object.keys(teamPlans.elements).join("/"));
        } catch (e) {
            wlog("读取 data\\team_plans.json 失败（改用自动拼队伍）：" + String(e));
        }
    }

    function normalizeReq(raw) {
        if (!raw) return null;
        var out = { element: "", optional: !!raw.optional, roles: [], pinFirst: raw.pinFirst === true };
        var el = String(raw.element || "").trim();
        if (el && ELEMENT_SET[el]) out.element = el;
        var arr = raw.roles || [];
        for (var i = 0; i < arr.length; i++) {
            var c = canonicalOf(arr[i]);
            if (c && out.roles.indexOf(c) < 0) out.roles.push(c);
        }
        if (!out.element && !out.roles.length) return null;
        return out;
    }

    /**
     * 路线对应的材料需求。
     * 优先级：路线所在目录名 → 路径规则 → 物品名/路线名 → 路径里包含的材料名。
     * 目录优先很重要：`地方特产/璃月/石珀/02-...-绝云椒椒-3个.json`
     * 主材料是石珀（要岩/大剑），顺手采的绝云椒椒不该把需求改写成纳西妲。
     */
    function materialNeedOf(relPath, item, name) {
        var path = String(relPath || "").replace(/\\/g, "/");
        var itemName = String(item || "").trim();
        var routeName = String(name || "").trim();

        var segs = path.split("/");
        for (var d = segs.length - 2; d >= 0; d--) {
            var seg = String(segs[d] || "").trim();
            if (!seg) continue;
            if (materialReqs[seg]) return materialReqs[seg];
            // 目录名带后缀，例如「绯樱绣球一图流」
            for (var mk = 0; mk < materialKeys.length; mk++) {
                if (seg.indexOf(materialKeys[mk]) >= 0) return materialReqs[materialKeys[mk]];
            }
        }

        for (var i = 0; i < materialPathRules.length; i++) {
            var rule = materialPathRules[i];
            if (path.indexOf(rule.match) >= 0 || (routeName && routeName.indexOf(rule.match) >= 0)) {
                return rule.req;
            }
        }
        if (itemName && materialReqs[itemName]) return materialReqs[itemName];
        if (routeName && materialReqs[routeName]) return materialReqs[routeName];
        for (var k = 0; k < materialKeys.length; k++) {
            if (path.indexOf(materialKeys[k]) >= 0) return materialReqs[materialKeys[k]];
        }
        if (routeName) {
            for (var k2 = 0; k2 < materialKeys.length; k2++) {
                if (routeName.indexOf(materialKeys[k2]) >= 0) return materialReqs[materialKeys[k2]];
            }
        }
        return null;
    }

    /**
     * 一条路线全部的角色/元素需求：
     *  - 路径名里出现的角色（禽肉砂糖、[钟离版]）；
     *  - 材料本身需要的元素（绯樱绣球 → @雷）。
     * 元素用 "@雷" 表示，优先级见 role_priority.json 的 elements。
     */
    function rolesOfRoute(relPath, item, name) {
        var out = rolesOfPath(relPath).map(function (x) { return canonicalOf(x); }).filter(Boolean);
        var req = materialNeedOf(relPath, item, name);
        if (req) {
            if (req.element && elementChains[req.element] && elementChains[req.element].length) {
                var tag = "@" + req.element;
                if (out.indexOf(tag) < 0) out.push(tag);
            }
            for (var i = 0; i < req.roles.length; i++) {
                if (out.indexOf(req.roles[i]) < 0) out.push(req.roles[i]);
            }
        }
        return out;
    }

    /** 这条路线的材料需求是否“换不到也照跑” */
    function isOptionalRoute(relPath, item, name) {
        var req = materialNeedOf(relPath, item, name);
        return !!(req && req.optional);
    }

    function priorityFor(relPath, role) {
        if (isElementTag(role)) {
            var el = elementOf(role);
            var eList = elementChains[el];
            return (eList && eList.length) ? eList.slice() : [];
        }
        var r = canonicalOf(role) || String(role || "");
        if (overrideChains[r] && overrideChains[r].length) return overrideChains[r].slice();
        var path = String(relPath || "").replace(/\\/g, "/");
        for (var i = 0; i < pathRules.length; i++) {
            var rule = pathRules[i];
            if (path.indexOf(rule.match) >= 0 && canonicalOf(rule.role) === r) {
                return rule.candidates.slice();
            }
        }
        var chain = priorityChains[r];
        return chain && chain.length ? chain.slice() : [r];
    }

    function syncAvatars() {
        if (avatarSourceBad) { teamKnown = false; return false; }
        var arr = null;
        try {
            if (typeof getAvatars === "function") arr = getAvatars();
            else if (typeof genshin !== "undefined" && genshin && typeof genshin.getAvatars === "function") arr = genshin.getAvatars();
        } catch (e) {
            wlog("读取当前队伍角色失败：" + String(e));
        }
        if (!arr || typeof arr.length !== "number") return false;
        var names = [];
        for (var i = 0; i < arr.length; i++) {
            var v = arr[i];
            var n = canonicalOf(v && typeof v === "object" ? (v.name || v.Name || "") : v);
            if (n && names.indexOf(n) < 0) names.push(n);
        }
        // 当前队伍最多 4 人。返回超过 4 个说明拿到的是“全部角色/所有预设”，
        // 不是当前队伍；这时绝不能取前 4 个当队伍，否则会把没上场的角色当成已在队伍。
        if (names.length > 4) {
            wlog("读取当前队伍返回 " + names.length + " 个角色（超过 4 人），按读不到处理，改用盲换：" + names.slice(0, 6).join("、") + "…");
            teamKnown = false;
            return false;
        }
        if (names.length) {
            currentAvatars = names.slice(0, 4);
            teamKnown = true;
            return true;
        }
        // 读到了但一个都对不上角色名：当成“队伍未知”，不能拿旧值当准
        teamKnown = false;
        return false;
    }

    function currentTeamText() {
        var lines = [];
        lines.push("【自动配队·当前队伍】");
        lines.push("固定队伍：" + (baseName || "未设置（使用当前队伍）"));
        if (String(opts.combatPartyName || "").trim()) {
            lines.push("打怪队（敌人与魔物）：" + opts.combatPartyName + (combatActive ? "｜当前正在用这个队" : ""));
        }
        var team = knownTeam();
        if (team.length) {
            lines.push("队伍界面确认过的槽位：" + slotCache.map(function (x, i) { return (i + 1) + "号" + (x || "未确认"); }).join("｜"));
        } else {
            lines.push("队伍界面确认过的槽位：还没有（下条需要换人的路线会点开确认）");
        }
        lines.push("getAvatars 参考值：" + (currentAvatars.length ? currentAvatars.join("、") : "未读到") +
            (teamKnown ? "" : "（读不到/不可信，仅参考，不参与判断）"));
        lines.push("说明：判断“角色在不在队伍”只看队伍界面里亲眼确认的槽位，不看 getAvatars。");
        return lines.join("\n");
    }

    async function ensureBase() {
        syncAvatars();
        if (baseName) {
            // 固定队伍由 BGI 切一次；之后都在这个队伍里换人，不再每路径切队。
            current = "";
            var ok = await switchTo(baseName);
            if (!ok) wlog("固定队伍切换失败，继续用当前队伍换人");
            // 切过队伍，之前记下的槽位角色全部作废，重新在队伍界面确认
            resetSlotCache();
            await sleep(900);
            syncAvatars();
        }
        // 读不到当前队伍不影响任何事：换人时点开槽位现读。
        // 这里只是把 getAvatars 的结果写进日志/记录，方便对照。
        return { ok: true, name: baseName || current, avatars: currentAvatars.slice(), slotTeam: knownTeam() };
    }

    function planForPath(relPath, item, name) {
        var need = rolesOfRoute(relPath, item, name);
        if (!need.length) {
            return { need: [], priorities: {}, chosen: {}, missing: [], unknown: [], impossible: false, allInTeam: true, reason: "no-role" };
        }
        if (need.length > 4) {
            // 四人队伍最多带 4 个需求，多出来的由 team_plans 的跑图位顶掉，不再整条跳过
            need = need.slice(0, 4);
        }
        // 计划只用“亲眼确认过的槽位”当队伍；没确认过就标成待换，
        // 不能拿 getAvatars 的结果判断“已经在队伍”。
        var team = knownTeam();
        var priorities = {};
        var chosen = {};
        var missing = [];
        var unknown = [];
        var impossible = false;
        var allInTeam = true;
        var usedCandidates = {};
        for (var i = 0; i < need.length; i++) {
            var role = need[i];
            var cands = priorityFor(relPath, role);
            priorities[role] = cands;
            var chosenName = "";
            var chosenKind = "";
            for (var a = 0; a < cands.length; a++) {
                var cd = cands[a];
                if (usedCandidates[cd]) continue;
                if (missingThisRun[cd]) continue;
                if (team.indexOf(cd) >= 0) { chosenName = cd; chosenKind = "team"; break; }
                if (!missingThisRun[cd]) { chosenName = cd; chosenKind = "unknown"; break; }
            }
            if (chosenName) {
                chosen[role] = chosenName;
                usedCandidates[chosenName] = true;
                if (chosenKind !== "team") allInTeam = false;
                if (chosenKind === "unknown") unknown.push(role);
            } else {
                missing.push(role);
                impossible = true;
                allInTeam = false;
            }
        }
        return {
            need: need, priorities: priorities, chosen: chosen, missing: missing,
            unknown: unknown, impossible: impossible, allInTeam: allInTeam,
            reason: impossible ? "missing" : (unknown.length ? "unknown" : "ready")
        };
    }


    function ensureTemplates() {
        if (templates) return templates;
        templates = {};
        try {
            templates.quick = RecognitionObject.TemplateMatch(
                file.ReadImageMatSync("assets/party_scan/Quick Setup Button.png"),
                900, 850, 1020, 230
            );
        } catch (e1) {
            wlog("读取「快速编队」图标模板失败：" + String(e1));
        }
        try {
            templates.configure = RecognitionObject.TemplateMatch(
                file.ReadImageMatSync("assets/party_scan/Configure Team Button.png"),
                0, 900, 220, 180
            );
        } catch (e2) {
            wlog("读取「配置队伍」图标模板失败：" + String(e2));
        }
        try {
            // AutoSwitchRoles 用的全屏“队伍配置”标题图标；旧版只有底部两个图标，
            // 图标被特效挡住时容易误判“没进去”。
            templates.teamconfig = RecognitionObject.TemplateMatch(
                file.ReadImageMatSync("assets/party_scan/队伍配置.png"),
                0, 0, 1920, 1080
            );
        } catch (e3) {
            wlog("读取「队伍配置」标题模板失败：" + String(e3));
        }
        return templates;
    }

    function ocrRegion(x, y, w, h) {
        var out = [];
        var region = null;
        try {
            region = captureGameRegion();
            if (!region) return out;
            var list = region.findMulti(RecognitionObject.ocr(x, y, w, h));
            if (list && typeof list.count === "number") {
                for (var i = 0; i < list.count; i++) {
                    var r = list[i];
                    if (r && r.text) out.push({ text: String(r.text), x: r.x, y: r.y, w: r.Width, h: r.Height });
                }
            }
        } catch (e) {
            wlog("OCR失败(" + x + "," + y + "," + w + "," + h + ")：" + String(e));
        } finally {
            if (region) { try { region.dispose(); } catch (e2) { } }
        }
        return out;
    }

    function findTemplate(name, ro) {
        if (!ro) return false;
        var region = null;
        try {
            region = captureGameRegion();
            if (!region) return false;
            var r = region.find(ro);
            return !!(r && r.isExist && r.isExist());
        } catch (e) {
            wlog("模板匹配失败（" + name + "）：" + String(e));
            return false;
        } finally {
            if (region) { try { region.dispose(); } catch (e2) { } }
        }
    }

    /**
     * 判断是否已经在队伍配置界面。
     * 不能只靠一个图标：旧版只匹配右下角「快速编队」，图标被特效挡住就误判成没进去。
     * 这里做四重判断：快速编队图标 / 配置队伍图标 / 左下角队伍名区域 /
     * 底部「快速编队」「出战」文字。
     */
    function atPartySetup(deep) {
        var t = ensureTemplates();
        if (findTemplate("队伍配置标题", t.teamconfig)) return true;
        if (findTemplate("快速编队图标", t.quick)) return true;
        if (findTemplate("配置队伍图标", t.configure)) return true;
        // 模板没命中时才做 OCR；openPartySetup 每 2 秒才做一次，避免一直抢 OCR 卡住
        if (deep === false) return false;

        var bottom = ocrRegion(0, 880, 1920, 200);
        for (var b = 0; b < bottom.length; b++) {
            var bt = String(bottom[b].text || "");
            if (/快速编队|队伍预设|队伍配置|当前队伍|配置队伍/.test(bt)) return true;
        }
        // 标题在左上角的版本（不同语言/UI 布局）
        var title = ocrRegion(0, 0, 760, 180);
        for (var i = 0; i < title.length; i++) {
            if (/队伍配置|队伍预设|编队/.test(String(title[i].text || ""))) return true;
        }
        return false;
    }

    /**
     * 是不是「角色」页（ESC → 角色），不是队伍配置里的角色选择弹层。
     * 特征：左上角有「角色」标题；底部没有队伍配置 / 加入·更换·换下 这一套按钮。
     */
    function atCharacterScreen() {
        var top = ocrRegion(0, 0, 900, 140);
        var t = "";
        for (var i = 0; i < top.length; i++) t += String(top[i].text || "");
        if (!/角色/.test(t)) return false;
        var bottom = ocrRegion(0, 880, 1920, 200);
        var b = "";
        for (var j = 0; j < bottom.length; j++) b += String(bottom[j].text || "");
        if (/快速编队|队伍配置|队伍预设|出战/.test(b)) return false;
        if (/加入|更换|换下|确认/.test(b)) return false;
        return true;
    }

    /**
     * 在 ESC 菜单的方块网格里找一个按钮，返回应该点的坐标（文字上方的方块中心）。
     * 精确匹配优先：「角色」不能命中「角色图鉴」。
     */
    function findMenuButton(label) {
        var arr = ocrRegion(MENU_PANEL.x, MENU_PANEL.y, MENU_PANEL.w, MENU_PANEL.h);
        var best = null;
        for (var i = 0; i < arr.length; i++) {
            var t = String(arr[i].text || "").replace(/[\s\u3000:：·]/g, "");
            if (!t) continue;
            if (t === label) { best = arr[i]; break; }
            // 「角色图鉴」不是「角色」：包含匹配时把图鉴类排掉
            if (!best && t.indexOf(label) >= 0 && t.indexOf("图鉴") < 0) best = arr[i];
        }
        if (!best) return null;
        return {
            x: Math.round(best.x + best.w / 2),
            y: Math.round(best.y - MENU_LABEL_OFFSET_Y)
        };
    }

    /**
     * 打开 ESC 菜单里的「角色」页。
     * 这条路不依赖固定队伍，开局第一次识别角色走它；走不通再退回去用队伍配置那条老路。
     */
    async function openCharacterScreen() {
        if (atCharacterScreen()) return true;
        // 可能叠着队伍界面/背包：先统一回主界面，否则按 ESC 只会退一层
        try { await genshin.returnMainUi(); } catch (e0) { }
        await sleep(1200);
        for (var attempt = 0; attempt < 3; attempt++) {
            try { keyPress("VK_ESCAPE"); } catch (e1) { }
            await sleep(1000);
            var hit = findMenuButton("角色");
            if (hit) {
                try { click(hit.x, hit.y); } catch (e2) { }
                await sleep(1200);
                if (atCharacterScreen()) {
                    dlog("已打开角色页（ESC 菜单「角色」按钮 " + hit.x + "," + hit.y + "）");
                    return true;
                }
                dlog("点了 ESC 菜单的「角色」但没进角色页（" + hit.x + "," + hit.y + "），第 " + (attempt + 1) + " 次");
            } else {
                dlog("ESC 菜单里没 OCR 到「角色」按钮（第 " + (attempt + 1) + " 次），稍后重试");
            }
            // 没进去：退出重来
            try { keyPress("VK_ESCAPE"); } catch (e3) { }
            await sleep(1000);
        }
        dlog("ESC 菜单里没打开「角色」页");
        return false;
    }

    function saveOpenFailShot() {
        try { file.createDirectory("record"); } catch (eDir) { }
        try {
            var region = captureGameRegion();
            if (region) {
                region.saveImage("record/party_open_fail.png");
                region.dispose();
            }
        } catch (eShot) { }
    }

    async function openPartySetup() {
        // 队伍界面本身要加载 1~3 秒；这里每次按 L 后最多等 12 秒，期间反复检测；三次都失败才放弃。
        for (var attempt = 1; attempt <= 3; attempt++) {
            try { await genshin.returnMainUi(); } catch (e) { }
            // 主界面加载/关闭弹窗需要一点时间，太急按键会被游戏吞掉
            await sleep(attempt === 1 ? 1800 : 2400);
            // AutoSwitchRoles 用的是小写 l；BGI 的 keyPress 不接受 VK_L 这种写法，
            // 旧版按 VK_L 实际没按出队伍界面，这是“进不去”的主要原因之一。
            // 第 3 次改用 ESC 菜单里的「队伍配置」方块：新版菜单把它放进了网格，
            // L 键万一被别的界面吃掉，这条路还能进去。
            if (attempt === 3) {
                try { keyPress("VK_ESCAPE"); } catch (eEsc0) { }
                await sleep(1100);
                var pHit = findMenuButton("队伍配置");
                if (pHit) {
                    dlog("改用 ESC 菜单的「队伍配置」按钮（" + pHit.x + "," + pHit.y + "）");
                    try { click(pHit.x, pHit.y); } catch (eEsc1) { }
                    await sleep(1200);
                } else {
                    wlog("ESC 菜单里也没找到「队伍配置」按钮，这次按 L 再试");
                    try { keyPress("l"); } catch (e2) { wlog("按 l 失败：" + String(e2)); }
                }
            } else {
                try { keyPress("l"); } catch (e2) { wlog("按 l 失败：" + String(e2)); }
            }

            // 第一次等久一点（游戏可能还在加载），后两次缩短，避免反复卡 12 秒
            var maxWait = (attempt === 1) ? 24 : 16;
            for (var wait = 0; wait < maxWait; wait++) {
                await sleep(500);
                // 每 2 秒做一次完整 OCR；其余只做图标匹配，避免检测本身拖慢按键
                if (atPartySetup(wait % 4 === 3)) {
                    dlog("已进入队伍配置界面（第 " + attempt + " 次按键，等了 " + ((wait + 1) * 500) + "ms）");
                    await sleep(400); // 等界面稳定再 OCR
                    return true;
                }
            }

            // 最后一次失败时先截图再按 ESC：万一是界面已打开但检测没认出来，截图能看到真实画面
            if (attempt === 3) saveOpenFailShot();

            // 这次没进去：按 ESC 清掉可能卡住的弹窗，再回主界面重试
            try { keyPress("VK_ESCAPE"); } catch (eEsc) { }
            await sleep(800);
            if (attempt < 3) dlog("第 " + attempt + " 次按 L 没有进入队伍配置界面，马上重试");
        }

        elog("三次尝试都没有进入队伍配置界面（含 L 键和 ESC 菜单入口，已保存 record/party_open_fail.png）");
        return false;
    }

    async function closePartySetup() {
        try { keyPress("VK_ESCAPE"); } catch (e) { }
        await sleep(500);
        try { await genshin.returnMainUi(); } catch (e2) { }
        await sleep(500);
    }

    // ---------------- 单队伍换人 ----------------
    function ensureSelectTemplates() {
        if (selectTemplates) return selectTemplates;
        selectTemplates = {};
        var names = {
            replace: "更换.png",
            join: "加入.png",
            filter: "筛选.png"
        };
        for (var k in names) {
            if (!names.hasOwnProperty(k)) continue;
            try {
                selectTemplates[k] = RecognitionObject.TemplateMatch(
                    file.ReadImageMatSync(SELECT_DIR + "/" + names[k]),
                    0, 0, 1920, 1080
                );
            } catch (e) {
                wlog("读取换人模板失败（" + names[k] + "）：" + String(e));
            }
        }
        return selectTemplates;
    }

    function findTemplateResult(ro) {
        if (!ro) return null;
        var region = null;
        try {
            region = captureGameRegion();
            if (!region) return null;
            var r = region.find(ro);
            if (!r || (r.isExist && !r.isExist())) return null;
            return {
                x: r.x, y: r.y,
                w: (typeof r.Width === "number" ? r.Width : (r.width || 0)),
                h: (typeof r.Height === "number" ? r.Height : (r.height || 0))
            };
        } catch (e) {
            return null;
        } finally {
            if (region) { try { region.dispose(); } catch (e2) { } }
        }
    }

    function clickTemplate(ro) {
        var r = findTemplateResult(ro);
        if (!r) return false;
        try {
            click(r.x + Math.max(1, r.w / 2), r.y + Math.max(1, r.h / 2));
            return true;
        } catch (e) {
            return false;
        }
    }

    function atRoster() {
        // 队伍配置主界面（底部有「快速编队/出战/队伍配置」）肯定不是角色列表。
        // 必须先判这个：主界面的「出战」曾经被当成列表页的「确认」，
        // 脚本就以为自己在角色列表里，点右上角返回把整个队伍界面关掉，
        // 表现出来就是“换一个角色就切出去一次”。
        if (atPartyMain()) return false;
        // 最强特征：详情页/列表页底部一定有「加入」「更换」「换下」或「确认」
        var b = readRosterBottom();
        if (b.join || b.replace || b.remove || b.confirm) return true;
        var t = ensureSelectTemplates();
        if (findTemplate("筛选按钮", t.filter)) return true;
        var top = ocrRegion(0, 0, 960, 220);
        for (var i = 0; i < top.length; i++) {
            if (/筛选|元素|武器|角色一览|角色选择/.test(String(top[i].text || ""))) return true;
        }
        return false;
    }

    /**
     * 是否回到了队伍配置主界面（不是角色详情/角色列表）。
     * 主界面底部有「快速编队 / 出战 / 队伍配置 / 队伍预设」，详情页底部只有「更换 / 换下」。
     * 换人是否真的成功只认这个，避免 OCR 没读到按钮就当成换好了。
     */
    function atPartyMain() {
        var arr = ocrRegion(0, 860, 1920, 220);
        for (var i = 0; i < arr.length; i++) {
            var t = String(arr[i].text || "").replace(/[\s\u3000]/g, "");
            if (!t) continue;
            if (/快速编队|出战|队伍配置|队伍预设|队伍名称|删除队伍|保存队伍/.test(t)) return true;
        }
        return false;
    }

    async function closeRoster() {
        // 只点右上角返回，不按 ESC。
        // ESC 连按两次会把整个队伍配置界面关掉，下次点槽位就点空了，
        // 表现出来就是“换一个角色就要重新进一次队伍”。
        for (var i = 0; i < 2; i++) {
            if (!atRoster()) return;
            try { click(1848, 46); } catch (e) { }
            await sleep(700);
        }
        if (atRoster()) {
            try { keyPress("VK_ESCAPE"); } catch (e2) { }
            await sleep(600);
        }
    }

    async function openRosterAtSlot(slot) {
        if (slot < 0 || slot >= SLOT_POS.length) return false;
        // 还停在角色列表里：先退回队伍主界面。退不出去就别乱点，
        // 否则会点在列表上，把别的位置点乱。
        if (atRoster()) {
            await closeRoster();
            await sleep(550);
            if (atRoster()) {
                dlog("角色列表退不出去，本次跳过槽位 " + (slot + 1));
                return false;
            }
        }
        for (var attempt = 0; attempt < 2; attempt++) {
            try { click(SLOT_POS[slot].x, SLOT_POS[slot].y); } catch (e) { }
            await sleep(attempt === 0 ? 1000 : 700);
            if (atRoster()) return true;
            // 队伍界面里点角色卡通常先弹出「更换/加入」按钮，点它才进角色列表
            if (await clickReplaceOrJoin()) {
                await sleep(1000);
                if (atRoster()) return true;
            }
            // 少数版本点角色卡后要再点一次顶部角色区才展开列表
            try { click(800, 123); } catch (e2) { }
            await sleep(800);
            if (atRoster()) return true;
        }
        return false;
    }

    function saveSelectFailShot() {
        if (!opts.saveShots) return;
        try { file.createDirectory("record"); } catch (e0) { }
        try {
            var region = captureGameRegion();
            if (region) {
                region.saveImage("record/party_select_fail.png");
                region.dispose();
            }
        } catch (e) { }
    }

    async function scrollRosterPage() {
        try {
            moveMouseTo(400, 750);
            await sleep(80);
            leftButtonDown();
            for (var i = 0; i < 10; i++) {
                moveMouseBy(0, -72);
                await sleep(25);
            }
            leftButtonUp();
            await sleep(700);
        } catch (e) {
            wlog("角色列表滚动失败：" + String(e));
        }
    }

    function characterMats(name) {
        if (charMatCache[name]) return charMatCache[name];
        var mats = [];
        for (var v = 1; v <= 4; v++) {
            var path = CHARACTER_DIR + "/" + name + (v < 10 ? ("0" + v) : String(v)) + ".png";
            try {
                if (typeof file.isExists === "function" && !file.isExists(path)) continue;
                mats.push(file.ReadImageMatSync(path));
            } catch (e) {
                break;
            }
        }
        charMatCache[name] = mats;
        return mats;
    }

    /**
     * 在左侧角色列表里找角色头像。
     * 只搜左半边：右边是角色大立绘，全屏找容易误匹配，也更慢。
     */
    function findCharacterPortrait(name, regionBox) {
        var mats = characterMats(name);
        if (!mats.length) return null;
        var box = regionBox || { x: 0, y: 80, w: 800, h: 940 };
        var region = null;
        try {
            region = captureGameRegion();
            if (!region) return null;
            for (var i = 0; i < mats.length; i++) {
                try {
                    var ro = RecognitionObject.TemplateMatch(mats[i], box.x, box.y, box.w, box.h);
                    ro.threshold = 0.66;
                    var r = region.find(ro);
                    if (r && (!r.isExist || r.isExist())) {
                        return {
                            x: r.x, y: r.y,
                            w: (typeof r.Width === "number" ? r.Width : (r.width || 0)),
                            h: (typeof r.Height === "number" ? r.Height : (r.height || 0))
                        };
                    }
                } catch (e) { }
            }
        } catch (e) {
            wlog("查找角色头像失败（" + name + "）：" + String(e));
        } finally {
            if (region) { try { region.dispose(); } catch (e2) { } }
        }
        return null;
    }

    /**
     * 模板没命中时的兜底：OCR 认左侧列表里的角色名，返回名字那一行的位置。
     * 新角色还没截立绘、立绘文件名对不上时模板永远找不到，加这层就不会漏换。
     */
    function findCharacterByNameOcr(name) {
        var target = canonicalOf(name) || String(name == null ? "" : name).trim();
        if (!target) return null;
        var arr = ocrRegion(105, 120, 600, 830);
        for (var i = 0; i < arr.length; i++) {
            var t = String(arr[i].text || "").replace(/[\s\u3000:：·]/g, "");
            if (!t) continue;
            if ((canonicalOf(t) || t) !== target) continue;
            // 名字在头像右边，往左挪回头像那一列再点
            var h = Math.max(40, Number(arr[i].h) || 40);
            return { x: 112, y: Math.max(80, Number(arr[i].y) - 6), w: 92, h: h };
        }
        return null;
    }

    async function clickReplaceOrJoin() {
        var t = ensureSelectTemplates();
        for (var attempt = 0; attempt < 3; attempt++) {
            if (clickTemplate(t.replace)) return true;
            if (clickTemplate(t.join)) return true;
            // 模板被按钮动效挡住时，用底部 OCR 兜底（只认这一小块，避免点到角色列表）
            var bottom = ocrRegion(200, 850, 1520, 230);
            for (var i = 0; i < bottom.length; i++) {
                if (/更换|替换|加入/.test(String(bottom[i].text || ""))) {
                    try { click(bottom[i].x + 20, bottom[i].y + 20); } catch (e) { }
                    return true;
                }
            }
            await sleep(350);
        }
        return false;
    }

    /**
     * 读换人界面底部的按钮。
     * 左侧列表点角色、右侧出立绘时，底部按钮在屏幕中下部（约 x 300–800, y 960–1030）：
     *  - 「更换」= 选中的是没上场的角色，点它才真正替换；
     *  - 「换下」= 选中的是当前槽位角色，点了会把角色撤下，绝对不能点。
     */
    function readRosterBottom() {
        var out = { replace: null, join: null, remove: null, confirm: null, texts: [] };
        var arr = ocrRegion(0, 880, 1400, 200);
        for (var i = 0; i < arr.length; i++) {
            var t = String(arr[i].text || "").replace(/[\s\u3000]/g, "");
            if (!t) continue;
            if (out.texts.indexOf(t) < 0) out.texts.push(t);
            var pt = { x: arr[i].x + 30, y: arr[i].y + 25 };
            if (/加入|添加/.test(t)) { out.join = pt; continue; }
            if (/换下/.test(t)) { out.remove = pt; continue; }
            if (/更换|替换/.test(t)) { out.replace = pt; continue; }
            if (/^(确认|确定|选择)$/.test(t)) { out.confirm = pt; }
        }
        return out;
    }

    async function clickConfirmInRoster() {
        for (var attempt = 0; attempt < 3; attempt++) {
            // 已经回到队伍配置主界面 = 加入/更换已经生效，别再找按钮了
            if (!atRoster() && atPartyMain()) return true;
            var b = readRosterBottom();
            // 只点「加入/更换/确认」，永远不点「换下」
            var pt = b.join || b.replace || b.confirm;
            if (pt) {
                try { click(pt.x, pt.y); } catch (e) { }
                await sleep(700);
                if (!atRoster()) return true;
            }
            if (attempt === 0) {
                var arr = ocrRegion(0, 880, 1400, 200);
                for (var i = 0; i < arr.length; i++) {
                    var txt = String(arr[i].text || "").replace(/[\s\u3000]/g, "");
                    if (/^(加入|添加|更换|替换|确认|确定|选择|出战)$/.test(txt)) {
                        try { click(arr[i].x + 30, arr[i].y + 25); } catch (e2) { }
                        await sleep(700);
                        if (!atRoster()) return true;
                        break;
                    }
                }
            }
            await sleep(300);
        }
        return false;
    }

    /**
     * 读角色详情页右下角的角色名。
     * 这是“这个槽位到底是谁”的唯一可靠依据：getAvatars 读不准时，
     * 屏幕上点开的这个人不会骗人。
     */
    function ocrDetailName() {
        var arr = ocrRegion(1250, 840, 670, 140);
        for (var i = 0; i < arr.length; i++) {
            var t = String(arr[i].text || "").replace(/[\s\u3000]/g, "");
            if (!t) continue;
            if (/^[★☆\d\s]+$/.test(t)) continue;
            if (/详情|等级|命座|命之座|天赋|属性|圣遗物|武器|突破|好感/.test(t)) continue;
            var c = canonicalOf(t);
            if (c) return c;
            // 不在词典里的新角色：长度合理也认，避免“读到了却被丢掉”
            if (t.length >= 2 && t.length <= 6) return t;
        }
        return "";
    }

    /** 点开一个槽位，并读出这个槽位当前是谁 */
    async function openSlotAndRead(slot) {
        if (!(await openRosterAtSlot(slot))) return { ok: false, name: "" };
        await sleep(650);
        var name = ocrDetailName();
        dlog("槽位 " + (slot + 1) + " 当前角色：" + (name || "没读到"));
        return { ok: true, name: name };
    }

    /**
     * 已经站在角色详情页里：点左侧列表里的目标角色，再点底部「加入 / 更换」。
     *
     * 这里只负责“点中并按下按钮”，换没换成由调用方点开槽位复核——
     * 以前靠底部按钮文字判断，空槽是「加入」、点在当前角色上是「换下」，
     * 一读错就把“没选中”当成“已经在队伍”，结果一个都不换。
     */
    async function pickCharacterInRoster(name) {
        for (var page = 0; page < 16; page++) {
            var hit = findCharacterPortrait(name) || findCharacterByNameOcr(name);
            if (hit) {
                var clicked = false;
                for (var tryN = 0; tryN < 3 && !clicked; tryN++) {
                    if (tryN > 0) {
                        await sleep(450);
                        hit = findCharacterPortrait(name) || findCharacterByNameOcr(name);
                        if (!hit) break;
                    }
                    var cx = hit.x + Math.max(1, Math.floor(hit.w / 2));
                    var cy = hit.y + Math.max(1, Math.floor(hit.h / 2));
                    try { moveMouseTo(cx, cy); } catch (e0) { }
                    await sleep(90);
                    try { click(cx, cy); } catch (e) { }
                    await sleep(tryN === 0 ? 1100 : 900);
                    var nm = ocrDetailName();
                    dlog("点 " + name + " 后右侧角色名：" + (nm || "没读到"));
                    if (nm === name) { clicked = true; break; }
                    if (!nm) {
                        // 名字没读到（空槽位常常这样）：先按点中处理，外层会点开槽位复核
                        clicked = true;
                        break;
                    }
                }
                if (clicked) {
                    var b = readRosterBottom();
                    dlog("点 " + name + " 后底部按钮：" + (b.texts.join("/") || "没读到"));
                    var pt = b.join || b.replace || b.confirm;
                    if (!pt) {
                        await sleep(600);
                        b = readRosterBottom();
                        pt = b.join || b.replace || b.confirm;
                    }
                    if (pt) {
                        try { moveMouseTo(pt.x, pt.y); } catch (e4) { }
                        await sleep(80);
                        try { click(pt.x, pt.y); } catch (e2) { }
                        await sleep(1400);
                    } else if (b.remove) {
                        // 底部只有「换下」：选中的就是当前槽位角色
                        dlog(name + " 本来就是当前槽位角色");
                        await closeRoster();
                        return { ok: true, name: name, already: true };
                    } else {
                        // 按钮没读到：按角色选择页底部按钮的固定位置兜底点一次
                        try { click(420, 998); } catch (e3) { }
                        await sleep(1400);
                    }
                    if (!(await clickConfirmInRoster())) {
                        saveSelectFailShot();
                        wlog("点完 " + name + " 的「加入/更换」后没有回到队伍界面（底部：" + (readRosterBottom().texts.join("/") || "空") + "）");
                        await closeRoster();
                        return { ok: false, reason: "ui" };
                    }
                    markOwned(name);
                    dlog("已点下按钮：→ " + name);
                    return { ok: true, name: name };
                }
                // 没点中：可能列表还在滚动，继续翻
            }
            if (page < 15) await scrollRosterPage();
        }
        await closeRoster();
        dlog("角色列表里没有找到：" + name + "（按没有该角色处理）");
        return { ok: false, reason: "not-owned" };
    }

    /**
     * 在一个队伍槽位里选择角色（兼容旧调用）：先点开槽位，再选人。
     */
    async function selectCharacterForSlot(slot, name) {
        var opened = await openSlotAndRead(slot);
        if (!opened.ok) {
            saveSelectFailShot();
            return { ok: false, reason: "ui" };
        }
        if (opened.name && opened.name === name) return { ok: true, slot: slot, name: name, already: true };
        var res = await pickCharacterInRoster(name);
        return res.ok ? { ok: true, slot: slot, name: name, already: !!res.already } : res;
    }

    /**
     * 找一个可以换人的槽位。
     * preferFirst=true 时强制用 1 号位（元素采集类需要主控角色在场）。
     */
    function chooseFreeSlot(working, protectedNames, preferFirst) {
        if (preferFirst) {
            var firstCur = canonicalOf(working[0]);
            if (!firstCur || !protectedNames[firstCur]) return 0;
            // 1 号位被别的必需角色占着，仍然覆盖：元素角色必须在场
            return 0;
        }
        for (var i = 3; i >= 1; i--) {
            var cur = canonicalOf(working[i]);
            if (!cur || !protectedNames[cur]) return i;
        }
        var first = canonicalOf(working[0]);
        if (!first || !protectedNames[first]) return 0;
        return -1;
    }

    /**
     * 读不到当前队伍时的兜底：不再依赖 getAvatars，
     * 直接把四个槽位当成未知，逐个点开角色列表换人。
     */
    async function ensureCharactersBlind(relPath, need) {
        if (!(await openPartySetup())) return { ok: false, reason: "party-open", need: need };
        var working = ["", "", "", ""];
        var protectedNames = {};
        var usedCandidates = {};
        for (var i = 0; i < need.length; i++) {
            var role = need[i];
            var cands = priorityFor(relPath, role);
            var selected = "";
            for (var c = 0; c < cands.length; c++) {
                var cand = cands[c];
                if (missingThisRun[cand]) continue;
                if (usedCandidates[cand]) continue;
                var slot = chooseFreeSlot(working, protectedNames, isElementTag(role));
                if (slot < 0) break;
                var res = await selectCharacterForSlot(slot, cand);
                if (res.ok) {
                    working[slot] = cand;
                    selected = cand;
                    protectedNames[cand] = true;
                    usedCandidates[cand] = true;
                    break;
                }
                if (res.reason === "not-owned") {
                    missingThisRun[cand] = true;
                    continue;
                }
                await closePartySetup();
                return { ok: false, reason: res.reason || "ui", need: need, role: role };
            }
            if (!selected) {
                await closePartySetup();
                return { ok: false, reason: "missing", need: need, role: role, missing: [role] };
            }
        }
        await closePartySetup();
        await sleep(900);
        syncAvatars();
        dlog("读不到当前队伍，已按盲换模式换人：" + working.join("、"));
        return { ok: true, need: need, team: working, changed: true, blind: true };
    }

    // ---------------- 四人队伍：每个槽位一条候选链 ----------------
    var scriptRoleCache = {};

    /**
     * 路线 JSON 里「简易策略 / combat_script」点位的角色需求。
     * 格式： "枫原万叶 wait(5),e(hold),attack" 或 "钟离/纳西妲 keypress(e)"
     * 第一段不是指令时当角色名，BGI 执行到该点位会检查队伍里有没有这个人。
     */
    function scriptRolesOf(relPath) {
        var key = String(relPath == null ? "" : relPath).replace(/\\/g, "/");
        if (key.indexOf("pathing/") === 0) key = key.substring(8);
        if (scriptRoleCache[key] !== undefined) return scriptRoleCache[key];
        var out = [];
        try {
            // 路线库不一定在脚本目录下（可能是 ../../AutoPathing），按 init 里找到的根目录读
            var root = opts.pathingRoot || "pathing";
            var raw = file.readTextSync(root === "pathing" ? ("pathing/" + key) : (root + "/" + key));
            var obj = JSON.parse(stripBom(raw));
            var pos = (obj && obj.positions) || [];
            for (var i = 0; i < pos.length; i++) {
                var p = pos[i] || {};
                if (String(p.action || "") !== "combat_script") continue;
                var ap = String(p.action_params || "").trim();
                if (!ap) continue;
                var head = ap.split(/\s+/)[0] || "";
                if (!head) continue;
                var segs = head.split(/[\/;；,，、]/);
                for (var j = 0; j < segs.length; j++) {
                    var nm = canonicalOf(segs[j]);
                    if (nm && out.indexOf(nm) < 0) out.push(nm);
                }
            }
        } catch (e) {
            // 读不到就当这条路线没有写死角色
        }
        scriptRoleCache[key] = out;
        return out;
    }

    /** 敌人与魔物下的路线：这类路线是去打怪的，不套采集跑图队 */
    function isCombatRoute(relPath) {
        return /敌人与魔物/.test(String(relPath || "").replace(/\\/g, "/"));
    }

    function primaryMaterialOf(relPath, item, name) {
        var path = String(relPath || "").replace(/\\/g, "/");
        var segs = path.split("/");
        for (var d = segs.length - 2; d >= 0; d--) {
            var seg = String(segs[d] || "").trim();
            if (!seg) continue;
            if (materialReqs[seg]) return seg;
            for (var i = 0; i < materialKeys.length; i++) {
                if (seg.indexOf(materialKeys[i]) >= 0) return materialKeys[i];
            }
        }
        var it = String(item || "").trim();
        if (it && materialReqs[it]) return it;
        return "";
    }

    /** 把 ["@风"] / ["丽莎","雷泽"] 展开成完整候选链 */
    function expandSlotSpec(spec) {
        var out = [];
        if (!spec) return out;
        if (typeof spec === "string") spec = [spec];
        for (var i = 0; i < spec.length; i++) {
            var s = String(spec[i] == null ? "" : spec[i]).trim();
            if (!s) continue;
            if (s.charAt(0) === "@") {
                var key = s.substring(1);
                var arr = null;
                if (teamPlans.roam[key]) arr = teamPlans.roam[key];
                else if (teamPlans.elements[key]) arr = teamPlans.elements[key];
                else if (elementChains[key]) arr = elementChains[key];
                if (!arr) continue;
                for (var j = 0; j < arr.length; j++) {
                    var cn = canonicalOf(arr[j]) || String(arr[j] || "");
                    if (cn && out.indexOf(cn) < 0) out.push(cn);
                }
            } else {
                var c = canonicalOf(s) || s;
                if (c && out.indexOf(c) < 0) out.push(c);
            }
        }
        return out;
    }

    /**
     * 一条路线的四人队伍计划：4 个槽位，每槽一条候选链。
     * data\team_plans.json 里为这个材料写了就用它，否则自动拼：
     * 1 号位放材料/路线必须的角色或元素，其余位置补双风、冲刺、跑图角色。
     */
    function teamPlanFor(relPath, item, name) {
        var mat = primaryMaterialOf(relPath, item, name);
        var spec = null;
        var specPinFirst = false;
        var kwHit = false;
        var kwHard = false;
        // 关键词比材料通用规则更具体，先匹配（禽肉砂糖、万叶少女或鹿、兽肉-丝柯克 这种点名版）
        for (var k = 0; k < teamPlans.keywords.length; k++) {
            var kw = teamPlans.keywords[k];
            if (!kw || !kw.match) continue;
            if (String(relPath || "").indexOf(kw.match) >= 0 || String(name || "").indexOf(kw.match) >= 0) {
                spec = kw.slots;
                specPinFirst = kw.pinFirst === true;
                kwHit = true;
                kwHard = kw.hard === true;
                break;
            }
        }
        if (!spec && mat && teamPlans.materials[mat]) spec = teamPlans.materials[mat];
        var out = [];
        var need = rolesOfRoute(relPath, item, name);
        // 路径名里点名的角色（兽肉-万叶少女…、[钟离版]）是硬性要求：
        // 只认他本人，账号没有就跳过这条路线，不再拿琴/砂糖顶替。
        // 材料表里的 roles（例如兽肉→丝柯克）不算点名，只作为 1 号位首选。
        var named = [];
        // 关键词规则已经点名了这套阵容（例如「万叶少女或鹿」里不是鹿野院平藏，
        // 而是菈乌玛/哥伦比娅），就不再按目录名硬解析角色，免得认错人。
        if (!kwHit) {
            var pathRoles = rolesOfPath(relPath);
            for (var n0 = 0; n0 < pathRoles.length; n0++) {
                var pn = canonicalOf(pathRoles[n0]);
                if (pn && named.indexOf(pn) < 0) named.push(pn);
            }
        }
        // spec 里已经写到的人不用再单独占一个槽：
        // 「冷鲜肉[迪希雅]」的迪希雅在方案里已经排在 1 号位，再塞一次就重复占两个槽。
        if (named.length && spec) {
            var keepNamed = [];
            for (var kn = 0; kn < named.length; kn++) {
                var inSpec = false;
                for (var si2 = 0; si2 < spec.length; si2++) {
                    if (expandSlotSpec(spec[si2]).indexOf(named[kn]) >= 0) { inSpec = true; break; }
                }
                if (!inSpec) keepNamed.push(named[kn]);
            }
            named = keepNamed;
        }
        // 路线名写「万叶少女或鹿」这种并列，是任一都行，不是三个都要：
        // 合成一个槽的候选链，有其中一个就能跑。
        if (named.length > 1 && /或/.test(String(relPath || ""))) {
            out.push({
                label: named.join("/"),
                chain: named.slice(),
                spec: named.join("/"),
                specKey: named.join("/"),
                strict: true
            });
        } else {
            for (var n1 = 0; n1 < named.length && out.length < 4; n1++) {
                out.push({ label: roleLabel(named[n1]), chain: [named[n1]], spec: named[n1], strict: true });
            }
        }
        if (spec && spec.length) {
            for (var s = 0; s < spec.length && out.length < 4; s++) {
                var slotChain = expandSlotSpec(spec[s]);
                if (!slotChain.length) continue;
                // 只有"同一个槽位写法重复"才跳过。
                // 不能拿 chain[0] 比：跑图链和风链的首选经常都是早柚/砂糖，
                // 一比就会把跑图槽吞掉，最后被 fill 补成第二个风。
                var specKey = Array.isArray(spec[s]) ? spec[s].join("/") : String(spec[s] || "");
                var covered = false;
                for (var oi = 0; oi < out.length; oi++) {
                    if (String(out[oi].specKey || out[oi].spec || "") === specKey) { covered = true; break; }
                }
                if (covered) continue;
                out.push({
                    label: specKey.replace(/@/g, ""),
                    chain: slotChain,
                    spec: spec[s],
                    specKey: specKey,
                    fromSpec: true,
                    // 关键词写 hard:true 的（禽肉砂糖、兽肉-丝柯克、万叶少女或鹿），
                    // 里面的具名角色槽算刚需，换不到就跳过这条路线
                    forceHard: kwHit && kwHard && specKey.charAt(0) !== "@"
                });
            }
        } else {
            for (var n = 0; n < need.length && out.length < 4; n++) {
                var role = need[n];
                if (!isElementTag(role)) continue;
                out.push({ label: roleLabel(role), chain: expandSlotSpec(["@" + elementOf(role)]), spec: role });
            }
        }
        if (out.length < 4) {
            var fill = ["@风", "@保命", "@冲刺", "@跑图"];
            for (var f = 0; f < fill.length && out.length < 4; f++) {
                var fillKey = fill[f];
                var dup = false;
                for (var fi = 0; fi < out.length; fi++) {
                    if (String(out[fi].specKey || out[fi].spec || "") === fillKey) { dup = true; break; }
                }
                if (dup) continue;
                out.push({ label: fillKey.substring(1), chain: expandSlotSpec([fillKey]), spec: fillKey, specKey: fillKey });
            }
        }
        // 兜底补满 4 槽：优先补"首选还没出现在别的槽"的链，
        // 都用过了就从跑图/冲刺/风里挑剩下的人，别留下空槽。
        var guard = 0;
        while (out.length < 4 && guard++ < 8) {
            var usedFirst = {};
            for (var u = 0; u < out.length; u++) if (out[u].chain && out[u].chain[0]) usedFirst[out[u].chain[0]] = 1;
            var order = ["@跑图", "@冲刺", "@风"];
            var added = false;
            for (var q = 0; q < order.length && !added; q++) {
                var raws = expandSlotSpec([order[q]]);
                var remain = [];
                for (var r = 0; r < raws.length; r++) if (!usedFirst[raws[r]]) remain.push(raws[r]);
                if (remain.length) {
                    out.push({ label: "补位", chain: remain, spec: order[q], specKey: order[q] + "#" + out.length });
                    added = true;
                }
            }
            if (!added) break;
        }
        while (out.length < 4) out.push({ label: "", chain: [], spec: "" });
        var optional = isOptionalRoute(relPath, item, name);
        // 只有"这个槽承载了材料本身的需求"才算刚需：
        // 元素需求（绯樱绣球→雷）或 material_roles 里写死的人（禽肉/兽肉→绮良良/埃洛伊）。
        // 双风、冲刺、跑图这些补位槽永远不硬，换不到人也不该跳过路线。
        var matDef = materialReqs[mat] || {};
        var matRoles = matDef.roles || [];
        var matElem = matDef.element || "";
        for (var h = 0; h < out.length; h++) {
            if (out[h].strict) {
                // 路径名点名的角色：找不到就跳过这条路线，跟材料 optional 无关
                out[h].hard = true;
                continue;
            }
            if (out[h].forceHard) {
                // 关键词规则里点名的具名角色（禽肉砂糖→砂糖、兽肉-丝柯克→丝柯克）
                out[h].hard = true;
                continue;
            }
            var isNeedSlot = false;
            // @风/@冲刺/@跑图 这种通用补位槽永远不算需求槽，
            // 哪怕链里正好有个雷泽也不能因此把「绯樱绣球」判成刚需雷。
            var isRoamSlot = /^@/.test(String(out[h].specKey || ""));
            for (var ci = 0; ci < out[h].chain.length && !isRoamSlot; ci++) {
                var cn2 = out[h].chain[ci];
                if (matElem && roleElement(cn2) && matElem.indexOf(roleElement(cn2)) >= 0) { isNeedSlot = true; break; }
                if (matRoles.length && matRoles.indexOf(cn2) >= 0) { isNeedSlot = true; break; }
            }
            out[h].hard = !!(isNeedSlot && !optional && out[h].chain.length > 0);
        }
        // 路线 JSON 里 combat_script（简易策略）第一段写死的角色：
        // 作者经常只写一个人（整组叫「万叶少女或鹿」，脚本里却只写枫原万叶），
        // BGI 跑到那个点位会检查队伍，缺人就报「简易策略脚本要求的角色不存在」，那几下关键动作直接没了。
        // 所以这些角色是这条路线能不能跑的前提：账号没有就跳过整条路线，有就必须真的换进队伍。
        var sRoles = scriptRolesOf(relPath);
        if (sRoles.length) {
            var alreadyFirst = false;
            for (var q0 = 0; q0 < out.length; q0++) {
                if (out[q0].chain.length && sRoles.indexOf(out[q0].chain[0]) >= 0) { alreadyFirst = true; break; }
            }
            if (!alreadyFirst) {
                // 先从普通槽里摘掉，避免"1 号位用了替代角色、4 号位又没本人"这种漏配
                for (var q1 = 0; q1 < out.length; q1++) {
                    if (out[q1].strict) continue;
                    var keep = [];
                    for (var q2 = 0; q2 < out[q1].chain.length; q2++) {
                        if (sRoles.indexOf(out[q1].chain[q2]) < 0) keep.push(out[q1].chain[q2]);
                    }
                    out[q1].chain = keep;
                }
                var tgt = -1;
                for (var q3 = out.length - 1; q3 >= 0; q3--) {
                    if (!out[q3].strict) { tgt = q3; break; }
                }
                if (tgt < 0) tgt = out.length - 1;
                out[tgt].chain = sRoles.concat(out[tgt].chain.filter(function (x) { return sRoles.indexOf(x) < 0; }));
                out[tgt].label = sRoles.join("/") + (out[tgt].label ? ("+" + out[tgt].label) : "");
                out[tgt].hard = true;
                out[tgt].scriptHard = true;
            }
        }
        // 1 号位固定保命位：游戏底层 1 号位下不掉，干脆放血厚/能扛的角色常驻，
        // 材料需求顺延到 2~4 号位。跑图速度不靠 1 号位，靠后面的双风 + 跑图角色。
        // 例外：路线/材料点名「1 号位必须是某个人」时不动它——
        // 魔晶块要靠莉奈娅自动破矿、禽肉砂糖版要求砂糖亲自跑，这些人不在 1 号位就没效果。
        var pinFirst = specPinFirst || !!(materialReqs[mat] && materialReqs[mat].pinFirst);
        if (opts.walkFirst && !pinFirst) {
            out = placeGuardSlot(out);
        }
        return out;
    }

    /** 把保命链放到 1 号位：已经有保命槽就整条挪到最前，没有就挤掉最后一条通用补位槽 */
    function placeGuardSlot(plan) {
        var guardChain = expandSlotSpec(["@保命"]);
        if (!guardChain.length) return plan;
        // 材料表里本来就写了 @保命 槽：直接挪到 1 号位，既不重复也不丢槽
        // 但「点名角色 + @保命」这种组合槽不能整条挪过来——点名角色会顶掉保命角色，
        // 1 号位就成了血薄的材料角色。这种按「没有保命槽」处理，单独插一条纯保命链。
        for (var g = 0; g < plan.length; g++) {
            if (String(plan[g].specKey || "") === "@保命") {
                var gHead = String(((plan[g] && plan[g].chain) || [])[0] || "");
                if (guardChain.indexOf(gHead) < 0) continue;
                var moved = plan.splice(g, 1)[0];
                plan.unshift(moved);
                return plan.slice(0, 4);
            }
        }
        var isGeneric = function (slot) {
            return /^@/.test(String((slot && (slot.specKey || slot.spec)) || ""));
        };
        // 从后往前找一条「通用补位、又不是刚需」的槽，把它让出来
        var drop = -1;
        for (var d = plan.length - 1; d >= 1; d--) {
            if (isGeneric(plan[d]) && !plan[d].hard) { drop = d; break; }
        }
        if (drop < 0) {
            // 材料表把 4 个槽都写成了角色链：优先丢和前面完全重复的那条
            for (var i = plan.length - 1; i >= 1 && drop < 0; i--) {
                for (var j = 0; j < i; j++) {
                    var a = (plan[i].chain || []).join(">");
                    var b = (plan[j].chain || []).join(">");
                    if (a && a === b && !plan[i].hard) { drop = i; break; }
                }
            }
        }
        if (drop < 0) {
            // 最后兜底：丢最后一个不是刚需的槽（刚需槽要留着采材料）
            for (var k = plan.length - 1; k >= 1; k--) {
                if (!plan[k].hard) { drop = k; break; }
            }
        }
        if (drop < 0) {
            // 全是要用的槽，就别硬塞保命位，保持原计划
            return plan;
        }
        plan.splice(drop, 1);
        plan.unshift({ label: "保命", chain: guardChain, spec: "@保命", specKey: "@保命" });
        return plan.slice(0, 4);
    }

    function planLabels(plan) {
        var out = [];
        for (var i = 0; i < plan.length; i++) if (plan[i] && plan[i].label) out.push(plan[i].label);
        return out;
    }

    /** 这个角色到底有没有：yes / no / unknown（只看本次亲眼确认过的 + 账号缓存） */
    function roleKnown(name) {
        var c = canonicalOf(name) || String(name == null ? "" : name).trim();
        if (!c) return "unknown";
        if (slotCache.indexOf(c) >= 0) return "yes";
        if (ownedCache[c]) return "yes";
        if (missingThisRun[c] || ownedNo[c]) return "no";
        // 完整识别过一次：不在名单里就是没有，不用再开界面确认
        if (ownedFull) return "no";
        return "unknown";
    }

    /**
     * 从角色详情页/角色列表退回队伍配置主界面（只退一层，不退出队伍界面）。
     */
    async function leaveRosterToMain() {
        // 点右上角返回，不按 ESC：ESC 会把整个队伍配置界面一起关掉
        for (var i = 0; i < 2; i++) {
            if (!atRoster()) return true;
            try { click(1848, 46); } catch (e) { }
            await sleep(700);
        }
        if (atRoster()) {
            try { keyPress("VK_ESCAPE"); } catch (e2) { }
            await sleep(650);
        }
        return !atRoster();
    }

    /**
     * 把一个槽位里的角色下掉。
     * 返回 { ok, name }：name 是下掉之前的角色名，空槽返回 ""。
     */
    async function removeSlotCharacter(slot) {
        if (!(await openRosterAtSlot(slot))) return { ok: false, name: "" };
        await sleep(550);
        var nm = ocrDetailName();
        var b = readRosterBottom();
        if (!b.remove) {
            // 空槽位点开底部是「加入」：本来就没角色，退回去
            await leaveRosterToMain();
            return { ok: true, name: "" };
        }
        try { moveMouseTo(b.remove.x, b.remove.y); } catch (e0) { }
        await sleep(80);
        try { click(b.remove.x, b.remove.y); } catch (e) { }
        await sleep(1300);
        // 注意：这里绝对不能调 clickConfirmInRoster——
        // 换下之后底部会变成「加入」，再点一次就把刚下掉的人加回来了。
        var b2 = readRosterBottom();
        var nm2 = ocrDetailName();
        var stillThere = !!(b2.remove && (!nm || nm2 === nm));
        await leaveRosterToMain();
        if (stillThere) {
            // 队伍至少要留一个人：1 号位通常下不掉，那就原地直接「更换」
            dlog("槽位 " + (slot + 1) + " 下不掉（队伍至少留 1 人），稍后在原位直接更换");
            return { ok: true, name: nm || "", kept: true };
        }
        dlog("下掉槽位 " + (slot + 1) + "：" + (nm || "（名字没读到）"));
        return { ok: true, name: nm || "" };
    }

    /**
     * 失败时的保险：把已经下掉、还没填回去的槽位填回原角色，别把队伍清空了。
     */
    async function restoreSlots(origin, pending) {
        for (var ri = 0; ri < 4; ri++) {
            if (pending.indexOf(ri) < 0) continue;
            if (!origin[ri]) continue;
            if (slotCache[ri]) continue;
            if (!atRoster()) {
                var ro = await openSlotAndRead(ri);
                if (!ro.ok) continue;
            }
            var rr = await pickCharacterInRoster(origin[ri]);
            if (rr.ok) {
                slotCache[ri] = origin[ri];
                dlog("槽位 " + (ri + 1) + " 空着，已填回原角色 " + origin[ri]);
            }
        }
    }
    /**
     * 把队伍换成这条路线计划的四人。
     *
     * 流程（全程在队伍配置界面里完成，不来回切出去）：
     *   1. 要动的槽位先全部下掉——同一角色不能同时占两个槽，砂糖在 2 号槽时 1 号槽是选不到她的；
     *   2. 按计划的优先链，1~4 号依次填人；
     *   3. 界面内把 1~4 号点开读名字复核，全都对得上才退出去；
     *   4. 复核不对的槽再补一次，实在补不上就把原来的角色填回去，绝不留空队伍。
     */
    async function ensureCharactersOnce(relPath, item, name) {
        var plan = teamPlanFor(relPath, item, name);
        var hasAny = false;
        for (var a0 = 0; a0 < plan.length; a0++) if (plan[a0].chain.length) hasAny = true;
        if (!hasAny) return { ok: true, need: [], team: knownTeam(), changed: false, slots: slotCache.slice() };

        var pending = [];
        for (var i = 0; i < plan.length; i++) {
            if (!plan[i].chain.length) continue;
            var cur = slotCache[i];
            if (cur && plan[i].chain.indexOf(cur) >= 0) continue;
            pending.push(i);
        }
        if (!pending.length) {
            return { ok: true, need: planLabels(plan), team: knownTeam(), changed: false, slots: slotCache.slice() };
        }

        if (!(await openPartySetup())) return { ok: false, reason: "party-open", need: planLabels(plan) };

        // ---------- 阶段 1：从 4 号位往 2 号位下角色（4 → 3 → 2）----------
        var origin = {};
        var clearOrder = [3, 2, 1];
        for (var oi = 0; oi < clearOrder.length; oi++) {
            var ci0 = clearOrder[oi];
            if (pending.indexOf(ci0) < 0) continue;
            var rm = await removeSlotCharacter(ci0);
            if (!rm.ok) {
                try { await restoreSlots(origin, pending); } catch (eR1) { }
                await closePartySetup();
                return { ok: false, reason: "ui", need: planLabels(plan) };
            }
            origin[ci0] = rm.name || "";
            slotCache[ci0] = "";
            dlog("槽位 " + (ci0 + 1) + "：" + (rm.name ? ("已下掉 " + rm.name) : "本来就是空的"));
        }

        // ---------- 阶段 1b：1 号位不下 ----------
        // 游戏队伍必须留一个人，1 号位永远下不掉，去点「换下」只会白点一次再失败。
        // 所以这里完全不动 1 号位，留到阶段 2 最后在原地用「更换」直接换掉。

        // 动完槽位可能还停在角色列表页：先退回队伍主界面，别在这里再按一次 L
        if (atRoster()) await leaveRosterToMain();
        // 已经在队伍界面里就别再按 L：按了没反应，只会白等几十秒
        if (!atPartySetup(false) && !atPartyMain()) {
            if (!(await openPartySetup())) return { ok: false, reason: "party-open", need: planLabels(plan) };
        }

        // ---------- 阶段 2：按计划依次填人（1 → 2 → 3 → 4）----------
        // 游戏补位规则：下人以后剩下的角色往前顶，新加入的角色进「最前面的空位」。
        // 所以上人顺序必须和空位顺序一致，从 1 号位开始按槽位往下走；
        // 反过来先填 4 号位，人会落在最前面的空位，后面的槽位全部错位。
        // 1 号位不会为空（队伍至少留一人），第一个处理它正好是「更换」。
        var fillOrder = [0, 1, 2, 3];
        var used = {};
        var failedHard = "";
        var failedStrict = false;
        for (var fi = 0; fi < fillOrder.length; fi++) {
            var pi = fillOrder[fi];
            if (pending.indexOf(pi) < 0) continue;
            var chain = [];
            for (var c0 = 0; c0 < plan[pi].chain.length; c0++) {
                var nm = plan[pi].chain[c0];
                if (missingThisRun[nm]) continue;
                if (used[nm] !== undefined && used[nm] !== pi) continue;
                chain.push(nm);
            }
            if (!chain.length) {
                if (plan[pi].hard) {
                    failedHard = plan[pi].label;
                    failedStrict = !!plan[pi].strict;
                    break;
                }
                continue;
            }
            var picked = "";
            for (var c = 0; c < chain.length; c++) {
                if (!atRoster()) {
                    var op = await openSlotAndRead(pi);
                    if (!op.ok) {
                        try { await restoreSlots(origin, pending); } catch (eR2) { }
                        await closePartySetup();
                        return { ok: false, reason: "ui", need: planLabels(plan) };
                    }
                }
                var res = await pickCharacterInRoster(chain[c]);
                if (res.ok) { picked = chain[c]; break; }
                if (res.reason === "not-owned") { missingThisRun[chain[c]] = true; continue; }
                try { await restoreSlots(origin, pending); } catch (eR3) { }
                await closePartySetup();
                return { ok: false, reason: res.reason || "ui", need: planLabels(plan) };
            }
            if (picked) {
                used[picked] = pi;
                slotCache[pi] = picked;
                dlog("填入槽位 " + (pi + 1) + "：→ " + picked);
            } else if (plan[pi].hard) {
                failedHard = plan[pi].label;
                failedStrict = !!plan[pi].strict;
                break;
            }
        }

        // ---------- 阶段 3：界面内复核 1~4 号槽 ----------
        var bad = [];
        for (var vi = 0; vi < 4 && !failedHard; vi++) {
            if (pending.indexOf(vi) < 0) continue;
            var cc = await openSlotAndRead(vi);
            if (cc.ok && !cc.name) {
                await sleep(700);
                cc = { ok: true, name: ocrDetailName() };
            }
            slotCache[vi] = (cc && cc.name) || "";
            var good = cc.ok && plan[vi].chain.indexOf(cc.name) >= 0;
            dlog("复核槽位 " + (vi + 1) + "：" + (slotCache[vi] || "空") + (good ? " ✔" : " ✘"));
            if (!good) bad.push(vi);
        }

        // 有不对的：每个槽再补一次（只补这一槽，不重开界面）
        if (bad.length && !failedHard) {
            for (var bi = 0; bi < bad.length; bi++) {
                var s = bad[bi];
                var chain2 = [];
                for (var c2 = 0; c2 < plan[s].chain.length; c2++) {
                    var n2 = plan[s].chain[c2];
                    if (missingThisRun[n2]) continue;
                    if (used[n2] !== undefined && used[n2] !== s) continue;
                    chain2.push(n2);
                }
                for (var k = 0; k < chain2.length; k++) {
                    if (!atRoster()) {
                        var o2 = await openSlotAndRead(s);
                        if (!o2.ok) break;
                    }
                    var r2 = await pickCharacterInRoster(chain2[k]);
                    if (!r2.ok) {
                        if (r2.reason === "not-owned") { missingThisRun[chain2[k]] = true; continue; }
                        break;
                    }
                    var o3 = await openSlotAndRead(s);
                    if (o3.ok && o3.name === chain2[k]) {
                        slotCache[s] = chain2[k];
                        used[chain2[k]] = s;
                        break;
                    }
                }
            }
            bad = [];
            for (var vj = 0; vj < 4; vj++) {
                if (pending.indexOf(vj) < 0) continue;
                var cj = await openSlotAndRead(vj);
                if (cj.ok && !cj.name) { await sleep(700); cj = { ok: true, name: ocrDetailName() }; }
                slotCache[vj] = (cj && cj.name) || "";
                if (!(cj.ok && plan[vj].chain.indexOf(cj.name) >= 0)) bad.push(vj);
            }
        }

        // 还有空槽：把原来的角色填回去，别把队伍清空了
        var restored = false;
        for (var ri = 0; ri < 4; ri++) {
            if (pending.indexOf(ri) < 0) continue;
            if (slotCache[ri]) continue;
            if (!origin[ri]) continue;
            if (!atRoster()) {
                var ro = await openSlotAndRead(ri);
                if (!ro.ok) break;
            }
            var rr = await pickCharacterInRoster(origin[ri]);
            if (rr.ok) {
                slotCache[ri] = origin[ri];
                restored = true;
                dlog("槽位 " + (ri + 1) + " 空着，已填回原角色 " + origin[ri]);
            }
        }

        await closePartySetup();
        await sleep(600);

        if (failedHard || bad.length) {
            return {
                ok: false,
                reason: failedHard ? "missing" : "verify",
                need: planLabels(plan),
                missing: failedHard ? [failedHard] : [],
                strict: failedStrict,
                restored: restored
            };
        }
        return { ok: true, need: planLabels(plan), team: knownTeam(), changed: true, slots: slotCache.slice() };
    }

    /**
     * 只在角色列表里找，不点、不换。
     * 用来判断账号到底有没有某个角色（例如有没有纳西妲，决定跑草神版还是无草神版）。
     */
    async function probeRoleInRoster(name) {
        if (!(await openRosterAtSlot(0))) return "unknown";
        for (var page = 0; page < 16; page++) {
            if (findCharacterPortrait(name) || findCharacterByNameOcr(name)) {
                await closeRoster();
                return "yes";
            }
            if (page < 15) await scrollRosterPage();
        }
        await closeRoster();
        return "no";
    }

    async function probeRole(name) {
        var c = canonicalOf(name) || String(name == null ? "" : name).trim();
        if (!c) return "unknown";
        if (slotCache.indexOf(c) >= 0 || ownedCache[c]) return "yes";
        if (missingThisRun[c] || ownedNo[c]) return "no";
        // 已经完整识别过一次角色列表：缓存就是准的，不再为每个角色开一次队伍界面
        if (ownedFull) return "no";
        if (partyDisabled) return "unknown";
        if (!(await openPartySetup())) return "unknown";
        var r = "unknown";
        try {
            r = await probeRoleInRoster(c);
        } catch (e) {
            r = "unknown";
        }
        await closePartySetup();
        if (r === "yes") markOwned(c);
        else if (r === "no") markMissing(c);
        return r;
    }

    /**
     * 读角色列表左侧这一竖排的名字。
     * 只认 characters.json 词典里的角色，底部按钮、属性、等级这些字都会被过滤掉。
     */
    function readRosterNames() {
        var out = [];
        var arr = ocrRegion(105, 120, 600, 830);
        for (var i = 0; i < arr.length; i++) {
            var t = String(arr[i].text || "").replace(/[\s\u3000:：·]/g, "");
            if (!t || t.length < 2) continue;
            var c = canonicalOf(t);
            if (c && out.indexOf(c) < 0) out.push(c);
        }
        return out;
    }

    /** 读「角色」页左侧卡片网格里的名字（网格是多列，一次读整块再按词典过滤）。 */
    function readCharacterGridNames() {
        var out = [];
        var arr = ocrRegion(CHAR_GRID_REGION.x, CHAR_GRID_REGION.y, CHAR_GRID_REGION.w, CHAR_GRID_REGION.h);
        for (var i = 0; i < arr.length; i++) {
            var t = String(arr[i].text || "").replace(/[\s\u3000:：·]/g, "");
            if (!t || t.length < 2) continue;
            var c = canonicalOf(t);
            if (c && out.indexOf(c) < 0) out.push(c);
        }
        return out;
    }

    /** 角色页滚动：在卡片网格上按住往上拖。 */
    async function scrollCharacterGrid() {
        try {
            moveMouseTo(360, 720);
            await sleep(80);
            leftButtonDown();
            for (var i = 0; i < 10; i++) {
                moveMouseBy(0, -72);
                await sleep(25);
            }
            leftButtonUp();
            await sleep(700);
        } catch (e) {
            wlog("角色页滚动失败：" + String(e));
        }
    }

    /**
     * 路径 A：ESC →「角色」页，把整本角色列表翻一遍。
     * 这条路不依赖固定队伍，开局第一次识别走它。
     */
    async function scanOwnedFromCharacterScreen() {
        var opened = false;
        try { opened = await openCharacterScreen(); } catch (eOp) { opened = false; }
        if (!opened) {
            try { await genshin.returnMainUi(); } catch (e0) { }
            return { ok: false, reason: "no-character-screen", found: null, count: 0 };
        }
        var found = {};
        var idle = 0;
        for (var page = 0; page < 24; page++) {
            var before = Object.keys(found).length;
            var names = readCharacterGridNames();
            for (var i = 0; i < names.length; i++) found[names[i]] = true;
            if (Object.keys(found).length === before) idle++; else idle = 0;
            if (idle >= 2) break;
            if (page < 23) await scrollCharacterGrid();
        }
        try { await genshin.returnMainUi(); } catch (e1) { }
        await sleep(600);
        return { ok: true, found: found, count: Object.keys(found).length };
    }

    /**
     * 路径 B（兜底）：固定队伍 → 点 1 号位 → 角色选择弹层，单列翻完。
     * 角色页打不开、或者只认出很少几个角色时才走这里。
     */
    async function scanOwnedFromRosterList() {
        if (!(await openPartySetup())) return { ok: false, reason: "no-party-ui", found: null, count: 0 };
        var opened = false;
        try { opened = await openRosterAtSlot(0); } catch (e) { opened = false; }
        if (!opened) {
            await closePartySetup();
            return { ok: false, reason: "no-roster", found: null, count: 0 };
        }
        var found = {};
        var idle = 0;
        for (var page = 0; page < 20; page++) {
            var before = Object.keys(found).length;
            var names = readRosterNames();
            for (var i = 0; i < names.length; i++) found[names[i]] = true;
            if (Object.keys(found).length === before) idle++; else idle = 0;
            if (idle >= 2) break;
            if (page < 19) await scrollRosterPage();
        }
        await closeRoster();
        await closePartySetup();
        return { ok: true, found: found, count: Object.keys(found).length };
    }

    /**
     * 开局第一次识别角色：先走 ESC →「角色」页（不依赖队伍），
     * 不行再退回「固定队伍 → 角色选择弹层」那条老路。
     * 结果写进缓存（按 UID），之后 probeRole 直接查缓存，不再反复开界面判断。
     * force=true 时忽略已有缓存强制重扫（设置里的「重新识别角色」）。
     */
    async function scanOwnedAll(force) {
        var uid = currentUid();
        if (!force && ownedFull && (!ownedUid || !uid || ownedUid === uid) && Object.keys(ownedCache).length > 0) {
            dlog("角色缓存已经完整（" + Object.keys(ownedCache).length + " 个），跳过识别");
            return { ok: true, cached: true, count: Object.keys(ownedCache).length };
        }
        dlog("第一次运行：识别一遍角色列表（以后直接读缓存）…");

        var found = null;
        var src = "";

        // 路径 A：ESC → 角色页。这条路跟队伍无关，队伍界面坏了也能用。
        try {
            var a = await scanOwnedFromCharacterScreen();
            if (a.ok && a.count >= 5) {
                found = a.found;
                src = "角色页";
            } else if (a.ok) {
                wlog("角色页只识别到 " + a.count + " 个角色，改用队伍配置再试一次");
            } else {
                dlog("角色页没打开（" + a.reason + "），改用队伍配置");
            }
        } catch (eA) {
            wlog("角色页识别失败：" + String(eA));
        }

        // 路径 B：队伍配置 → 角色选择弹层
        if (!found && !partyDisabled) {
            try {
                var b = await scanOwnedFromRosterList();
                if (b.ok && b.count >= 5) {
                    found = b.found;
                    src = "队伍配置";
                } else if (b.ok) {
                    wlog("队伍配置只识别到 " + b.count + " 个角色");
                }
            } catch (eB) {
                wlog("队伍配置识别失败：" + String(eB));
            }
        }

        if (!found) {
            wlog("这次没能识别角色（角色页和队伍配置都没读出来），下次启动再试");
            return { ok: false, reason: "no-screen" };
        }

        var count = Object.keys(found).length;

        // 当前队伍里的角色是「确定拥有」的：扫描结果里少了它们，说明这一轮没读全
        // （OCR 阈值不对、列表没滚动到、界面没加载完），这种半份名单不能写进缓存，
        // 否则本来有的角色会被当成「没有」，整条路线白跳过。
        var mustHave = [];
        for (var qi = 0; qi < currentAvatars.length; qi++) if (currentAvatars[qi]) mustHave.push(currentAvatars[qi]);
        for (var si = 0; si < slotCache.length; si++) if (slotCache[si]) mustHave.push(slotCache[si]);
        var lost = [];
        for (var li = 0; li < mustHave.length; li++) {
            if (mustHave[li] && !found[mustHave[li]] && lost.indexOf(mustHave[li]) < 0) lost.push(mustHave[li]);
        }
        if (lost.length) {
            wlog("角色识别结果里少了当前队伍的角色（" + lost.join("、") + "），这次不写入缓存，下次再试");
            return { ok: false, reason: "incomplete", count: count, missingInScan: lost };
        }

        ownedCache = found;
        ownedNo = {};
        ownedFull = true;
        ownedUid = uid || "";
        ownedAt = nowStamp();
        saveOwned();
        elog("角色识别完成：" + count + " 个角色（来源：" + src + "），已按 UID " + (ownedUid || "未知") + " 存到本地，之后不再重复识别");
        return { ok: true, cached: false, count: count, source: src };
    }

    /**
     * 这条路线自带的简易策略角色，账号里到底有没有。
     * BGI 的规则是「一个或多个」，所以这几个角色有一个就算过。
     */
    async function ensureRouteScriptRoles(relPath) {
        var roles = scriptRolesOf(relPath);
        if (!roles.length) return { ok: true, roles: [] };
        for (var i = 0; i < roles.length; i++) {
            if (roleKnown(roles[i]) === "yes") return { ok: true, roles: roles, hit: roles[i] };
        }
        // 队伍界面已经停用了就别再去开，按“查不到”放过，避免整轮路线全被跳
        if (partyDisabled) return { ok: true, roles: roles, unknown: true };
        for (var j = 0; j < roles.length; j++) {
            if (roleKnown(roles[j]) === "no") continue;
            var r = "unknown";
            try { r = await probeRole(roles[j]); } catch (e) { r = "unknown"; }
            if (r === "yes") return { ok: true, roles: roles, hit: roles[j] };
            // 界面没打开/没确认，不能当成“没有”
            if (r === "unknown") return { ok: true, roles: roles, unknown: true };
        }
        return { ok: false, roles: roles };
    }

    async function ensureCharacters(relPath, item, name) {
        // 敌人与魔物：这些路线是去打怪的，不套采集那套跑图配队。
        // 打怪队伍名称是必填项：没填就整条打怪路线跳过，不自动配、不改队伍。
        if (isCombatRoute(relPath)) {
            var cName = String(opts.combatPartyName || "").trim();
            if (!cName) {
                if (!combatWarned) {
                    combatWarned = true;
                    elog("「打怪队伍名称」没填，敌人与魔物 的路线全部跳过。请在设置里填上你在游戏里组好的战斗队名称");
                }
                return { ok: false, reason: "no-combat-party", combat: true };
            }
            if (!baseName) {
                if (!combatWarned) {
                    combatWarned = true;
                    elog("「打怪队伍名称」填了「" + cName + "」，但「固定队伍名称」没填，切过去以后切不回采集队，打怪路线全部跳过；两个都要填");
                }
                return { ok: false, reason: "no-combat-party", combat: true };
            }
            if (lastCombatParty === cName && !combatActive) {
                return { ok: true, reason: "combat-same", combat: true };
            }
            var okCombat = await switchTo(cName);
            if (okCombat) {
                lastCombatParty = cName;
                combatActive = true;
                // 队伍已经不是采集队了，槽位缓存全部作废，下次采集路线重头确认
                resetSlotCache();
                lastPlanSig = "";
                try { syncAvatars(); } catch (eCA) { }
                return { ok: true, reason: "combat", combat: true };
            }
            // 切不到（联机/被占用）就用当前队伍继续打，不跳过整条路线
            return { ok: true, reason: "combat-fail", combat: true, optional: true };
        }
        // 上次切到了打怪队：跑采集路线前先切回固定队伍，不然会在战斗队里换人，把玩家的战斗队改坏
        if (combatActive && baseName) {
            var okBack = await switchTo(baseName);
            if (okBack) {
                combatActive = false;
                lastCombatParty = "";
                resetSlotCache();
                lastPlanSig = "";
                try { syncAvatars(); } catch (eCB) { }
            }
        }

        // 第一次运行（或换了 UID、点了重新识别）：完整翻一遍角色列表，之后全部走缓存。
        // 以前是每次要用到才一个个判断，一个角色开一次队伍界面，路线一多就来回折腾。
        // 这里不再看 partyDisabled：角色页（ESC → 角色）跟队伍界面无关，队伍换不了也能识别。
        if (!ownedFull && !ownedScanTried) {
            ownedScanTried = true;
            try {
                await scanOwnedAll(false);
            } catch (eScan) {
                wlog("角色识别失败：" + String(eScan));
            }
        }

        // 路线 JSON 里 combat_script（简易策略）点名的角色，是这条路线能不能跑的前提：
        // BGI 走到那个点位会检查队伍，缺人就报 ERR 并把技能跳过，这条路线的关键动作就没了。
        // 所以账号里一个都没有就整条跳过，不传送、不换队、不白跑。
        var scriptRes = await ensureRouteScriptRoles(relPath);
        if (!scriptRes.ok) {
            return {
                ok: false,
                reason: "missing",
                need: scriptRes.roles,
                missing: scriptRes.roles,
                script: true
            };
        }

        var need = rolesOfRoute(relPath, item, name);
        var optional = isOptionalRoute(relPath, item, name);
        if (!need.length) return { ok: true, need: [], chosen: {}, reason: "no-role" };

        // 同一套四人计划只配一次：同材料的几十条路线需求完全一样，
        // 配好之后后面的路线直接跑，不再一条条开队伍界面。
        var planSig = "";
        try { planSig = planLabels(teamPlanFor(relPath, item, name)).join(">"); } catch (eSig) { }
        if (planSig && planSig === lastPlanSig) {
            return { ok: true, need: need, reason: "same-plan", cached: true, slots: slotCache.slice() };
        }

        // 不再按“换过一次就永远跳过”缓存：四人队伍会随材料变化，
        // 每次都由 ensureCharactersOnce 用 slotCache 对照计划判断，槽位对得上就不开界面。
        var optKey = need.join("|");
        // 队伍界面连续打不开时停止换人：继续硬换只会让所有路线都跳过，不如按原样跑
        if (partyDisabled) {
            return { ok: true, need: need, reason: "party-disabled", optional: true };
        }

        // 这组角色需求已经判定过“账号里换不到”：同材料的后续路线不再重复开界面
        var failKey = need.join("|");
        if (failNeedCache[failKey]) {
            return { ok: false, reason: "missing", need: need, missing: need, cached: true };
        }

        var finalRes = null;
        for (var attempt = 1; attempt <= 2; attempt++) {
            if (attempt > 1) {
                try { await backToMainForRetry(); } catch (e0) { }
                syncAvatars();
                await sleep(800);
            }
            var res = await ensureCharactersOnce(relPath, item, name);
            if (res.ok) {
                if (optional) optionalDone[optKey] = true;
                if (planSig) lastPlanSig = planSig;
                return res;
            }
            finalRes = res;
            if (res.reason === "party-open") {
                partyFailCount++;
                if (partyFailCount >= 2) {
                    partyDisabled = true;
                    elog("队伍界面连续打不开（" + partyFailCount + " 次），本次运行停止换人，路线按原样继续跑；请检查是否被弹窗/联机/过场动画挡住");
                }
            } else if (res.reason === "ui" || res.reason === "verify" || res.reason === "select") {
                // 界面能打开但点不动按钮：连续几次就停，不然每条路线都要耗一分多钟
                uiFailCount++;
                if (uiFailCount >= 3) {
                    partyDisabled = true;
                    elog("自动换人连续 " + uiFailCount + " 次界面操作失败（按钮点不到），本次运行停止换人，路线按原样继续跑；失败截图见 record/party_select_fail.png");
                }
            }
            if (res.reason === "missing" || res.reason === "too-many" || res.reason === "no-team") break;
            if (res.reason === "capacity") break;
            wlog("自动换人第 " + attempt + " 次失败（" + res.reason + "），准备重试");
            if (attempt === 1 && (res.reason === "ui" || res.reason === "verify" || res.reason === "party-open")) {
                await sleep(1000);
                continue;
            }
            break;
        }
        // 硬需求且本次真的换不到（不是界面失败）：记下来，同需求路线不再开界面
        if (finalRes && (finalRes.reason === "missing" || finalRes.reason === "capacity")) {
            failNeedCache[failKey] = true;
        }
        // 路径名点名的角色找不到：这条路线必须跳过，不能被 optional 兜成“照跑”
        if (finalRes && finalRes.strict) {
            return finalRes;
        }
        // 材料需求标了 optional（例如矿物只要求“优先大剑”）：换不到也照跑
        if (optional && finalRes && (finalRes.reason === "missing" || finalRes.reason === "capacity" || finalRes.reason === "no-team")) {
            return { ok: true, need: need, reason: "optional", optional: true, missing: finalRes.missing || [] };
        }
        return finalRes || { ok: false, reason: "ui", need: need };
    }

    async function backToMainForRetry() {
        try { await closePartySetup(); } catch (e) { }
        try { await genshin.returnMainUi(); } catch (e2) { }
        await sleep(600);
    }

    function teamNameFromOcr(s) {
        var t = String(s == null ? "" : s)
            .replace(/[\u3000\s]+/g, "")
            .replace(/^当前队伍[:：]?/, "")
            .replace(/^队伍名称[:：]?/, "")
            .replace(/^[:：]+/, "")
            .trim();
        if (!t) return "";
        if (/^(快速编队|出战|已出战|出战中|元素共鸣|队伍配置|队伍预设|配置队伍|删除|确定|取消|返回)$/.test(t)) return "";
        if (/(快速编队|配置队伍|队伍预设|已出战|出战中)/.test(t)) return "";
        if (t.length > 20) t = t.substring(0, 20);
        return t;
    }

    function saveShot(index) {
        if (!opts.saveShots) return;
        var region = null;
        try {
            try { file.createDirectory("record/party_scan"); } catch (e0) { }
            region = captureGameRegion();
            if (!region) return;
            region.saveImage("record/party_scan/team" + (index + 1) + ".png");
        } catch (e) {
            wlog("保存队伍截图失败：" + String(e));
        } finally {
            if (region) { try { region.dispose(); } catch (e2) { } }
        }
    }

    function readTeamMeta() {
        var nameResults = ocrRegion(NAME_REGION.x, NAME_REGION.y, NAME_REGION.w, NAME_REGION.h);
        var members = [];
        var rawNames = [];
        for (var i = 0; i < nameResults.length; i++) {
            var text = nameResults[i].text;
            rawNames.push(text);
            var c = canonicalOf(text);
            if (c && members.indexOf(c) < 0) members.push(c);
            // OCR 有时会把相邻两个名字合成一条
            var multi = rolesFromText(text);
            for (var mi = 0; mi < multi.length; mi++) {
                if (members.indexOf(multi[mi]) < 0) members.push(multi[mi]);
            }
        }

        var teamResults = ocrRegion(TEAM_REGION.x, TEAM_REGION.y, TEAM_REGION.w, TEAM_REGION.h);
        var names = [];
        var rawTeam = [];
        for (var j = 0; j < teamResults.length; j++) {
            var tt = teamResults[j].text;
            rawTeam.push(tt);
            var n = teamNameFromOcr(tt);
            if (n && names.indexOf(n) < 0) names.push(n);
        }
        names.sort(function (a, b) { return b.length - a.length; });

        return {
            name: names.length ? names[0] : "",
            members: members,
            rawNames: rawNames,
            rawTeam: rawTeam
        };
    }

    async function scanTeams(force) {
        var ok = false;
        var started = Date.now();
        try {
            if (!force && scanAttempted) return lastScan.ok;
            scanAttempted = true;
            dlog("开始扫描队伍界面（最多 " + MAX_TEAMS + " 个预设）");

            if (!(await openPartySetup())) {
                lastScan = { ok: false, at: Date.now(), error: "打不开队伍配置界面" };
                return false;
            }

            // 记下扫描前的当前队伍，扫完要回到它，避免测试结束把游戏停在最后一个预设
            var initialMeta = readTeamMeta();
            var initialName = initialMeta.name || "";

            // 先连续点左箭头回到第一个预设；第一个位置的箭头通常是禁用状态，点了不会动
            for (var k = 0; k < 12; k++) {
                try { click(ARROW_LEFT.x, ARROW_LEFT.y); } catch (e1) { }
                await sleep(320);
            }

            var arr = [];
            var seen = {};
            for (var i = 0; i < MAX_TEAMS; i++) {
                await sleep(550);
                saveShot(i);
                var meta = readTeamMeta();
                var name = meta.name;
                dlog("扫描 " + (i + 1) + "/" + MAX_TEAMS + "：队伍名「" + (name || "未识别") +
                    "」｜成员 " + (meta.members.length ? meta.members.join("、") : "未识别"));
                if (debugOn()) {
                    dlog("  OCR原文：名字[" + meta.rawNames.join(" / ") + "]｜队伍[" + meta.rawTeam.join(" / ") + "]");
                }

                if (name && seen[name]) {
                    // 只有一支队伍时，点右箭头不会动；第二次读到同名就结束
                    if (i > 0) break;
                }
                if (name) seen[name] = true;
                arr.push({
                    name: name,
                    members: meta.members,
                    raw: { names: meta.rawNames, team: meta.rawTeam }
                });

                if (i < MAX_TEAMS - 1) {
                    try { click(ARROW_RIGHT.x, ARROW_RIGHT.y); } catch (e2) { }
                    await sleep(760);
                }
            }

            var valid = [];
            for (var v = 0; v < arr.length; v++) {
                if (arr[v].name) valid.push(arr[v]);
            }

            // 回到扫描前的队伍
            if (arr.length > 0) {
                var backIdx = -1;
                if (initialName) {
                    for (var bi = 0; bi < arr.length; bi++) {
                        if (arr[bi].name === initialName) { backIdx = bi; break; }
                    }
                }
                if (backIdx >= 0) {
                    var backSteps = arr.length - 1 - backIdx;
                    for (var bs = 0; bs < backSteps; bs++) {
                        try { click(ARROW_LEFT.x, ARROW_LEFT.y); } catch (eBS) { }
                        await sleep(500);
                    }
                    dlog("扫描结束，已回到原队伍：" + initialName + "（左退 " + backSteps + " 步）");
                    current = initialName;
                } else {
                    // 连原队伍名都没读到，至少退回第一个预设，不要把游戏停在最后一个
                    for (var bf = 0; bf < 12; bf++) {
                        try { click(ARROW_LEFT.x, ARROW_LEFT.y); } catch (eBF) { }
                        await sleep(350);
                    }
                    dlog("扫描结束，未读到原队伍名，已退回第一个预设");
                }
            }

            if (valid.length === 0) {
                lastScan = { ok: false, at: Date.now(), error: "一个队伍名都没识别到" };
                elog("队伍扫描失败：一个队伍名都没识别到，检查队伍界面是否打开、分辨率是否 1920x1080");
                return false;
            }
            teams = valid;
            saveCache();
            try {
                // 队伍可能被用户改名，清一次 BGI 的切队缓存，保证 switchParty 重新 OCR
                if (genshin && typeof genshin.clearPartyCache === "function") genshin.clearPartyCache();
            } catch (eClear) { }
            ok = true;
            lastScan = { ok: true, at: Date.now(), error: "" };
            var ms = Date.now() - started;
            dlog("队伍扫描完成：" + teams.length + " 支，用时 " + ms + "ms");
            return true;
        } catch (e) {
            lastScan = { ok: false, at: Date.now(), error: String(e) };
            elog("队伍扫描异常：" + String(e));
            return false;
        } finally {
            if (!ok) {
                // 失败也要把游戏退回主界面，不能把用户卡在队伍界面
                try { await closePartySetup(); } catch (e3) { }
            } else {
                try { await closePartySetup(); } catch (e4) { }
            }
        }
    }

    function pickTeam(need) {
        if (!need || need.length === 0) return null;
        var best = null;
        var bestScore = -999999;
        for (var i = 0; i < teams.length; i++) {
            var t = teams[i];
            var members = t.members || [];
            var nameRoles = rolesFromText(t.name || "");
            var hits = [];
            var nameHits = [];
            for (var j = 0; j < need.length; j++) {
                var n = need[j];
                if (members.indexOf(n) >= 0) hits.push(n);
                else if (nameRoles.indexOf(n) >= 0) nameHits.push(n);
            }
            if (hits.length === 0 && nameHits.length === 0) continue;

            var weight = 0;
            for (var h = 0; h < hits.length; h++) weight += weightOf(hits[h]);
            for (var nh = 0; nh < nameHits.length; nh++) weight += weightOf(nameHits[nh]) * 0.6;
            var extra = 0;
            for (var m = 0; m < members.length; m++) {
                if (need.indexOf(members[m]) < 0) extra++;
            }
            var full = (hits.length === need.length) ? 1 : 0;
            var score = full * 1000 + hits.length * 50 + weight * 8 + nameHits.length * 6 - extra * 1;

            if (debugOn()) {
                dlog("候选队伍「" + t.name + "」：成员[" + members.join("、") + "] 命中[" +
                    hits.concat(nameHits).join("、") + "] 分数 " + score);
            }
            if (score > bestScore) {
                bestScore = score;
                best = { name: t.name, members: members, hits: hits, nameHits: nameHits, score: score, full: !!full };
            }
        }
        return best;
    }

    async function switchTo(teamName) {
        var name = String(teamName || "").trim();
        if (!name) return false;
        if (name === current) {
            dlog("当前已经是「" + name + "」，跳过切队");
            return true;
        }
        var ok = false;
        try {
            dlog("切换队伍：" + name);
            try { ok = await genshin.switchParty(name); } catch (e1) { ok = false; }
            if (!ok) {
                dlog("切队失败，传七天神像后重试：" + name);
                try { await genshin.tpToStatueOfTheSeven(); } catch (e2) { }
                try { ok = await genshin.switchParty(name); } catch (e3) { ok = false; }
            }
            if (ok) {
                current = name;
                dlog("已切换到队伍：" + name);
            } else {
                elog("切换队伍失败：" + name + "（联机或角色占用？）继续用当前队伍");
            }
        } catch (e4) {
            elog("切换队伍异常：" + String(e4));
            ok = false;
        }
        return ok;
    }

    /**
     * 严格检查一条路线的角色要求。
     * 只认队伍表里真实读到的成员，不认队伍名/OCR 猜测：
     * - 某个角色在所有队伍里都找不到 = missing
     * - 角色都存在，但没有一支队能同时放下所有要求 = no-single-team
     */
    function roleStatus(need) {
        var list = need || [];
        if (!list.length) return { ok: true, team: null, missing: [], reason: "no-role" };
        var missing = [];
        for (var i = 0; i < list.length; i++) {
            var role = canonicalOf(list[i]);
            var any = false;
            for (var t = 0; t < teams.length; t++) {
                var members = teams[t].members || [];
                for (var m = 0; m < members.length; m++) {
                    if (canonicalOf(members[m]) === role) { any = true; break; }
                }
                if (any) break;
            }
            if (!any) missing.push(role);
        }
        if (missing.length) {
            return { ok: false, team: null, missing: missing, reason: "missing" };
        }

        var best = null, bestExtra = 9999;
        for (var ti = 0; ti < teams.length; ti++) {
            var team = teams[ti];
            var mem = team.members || [];
            var all = true;
            for (var r = 0; r < list.length; r++) {
                var needRole = canonicalOf(list[r]);
                var hit = false;
                for (var mi = 0; mi < mem.length; mi++) {
                    if (canonicalOf(mem[mi]) === needRole) { hit = true; break; }
                }
                if (!hit) { all = false; break; }
            }
            if (!all) continue;
            var extra = 0;
            for (var ei = 0; ei < mem.length; ei++) {
                if (list.indexOf(canonicalOf(mem[ei])) < 0) extra++;
            }
            if (extra < bestExtra) {
                bestExtra = extra;
                best = team;
            }
        }
        if (best) return { ok: true, team: best, missing: [], reason: "matched" };
        return { ok: false, team: null, missing: [], reason: "no-single-team" };
    }

    function tableText(okFlag) {
        var lines = [];
        lines.push("【自动配队·队伍扫描】");
        lines.push("识别结果：" + (teams.length ? (teams.length + " 支队伍") : "没有识别到队伍"));
        if (!teams.length) {
            lines.push("原因：" + (lastScan.error || "未知"));
            lines.push("请确认：1920x1080 分辨率、队伍配置界面能正常按 L 打开、队伍名不是空白。");
            return lines.join("\n");
        }
        for (var i = 0; i < teams.length; i++) {
            var t = teams[i];
            lines.push((i + 1) + "）" + t.name);
            lines.push("   成员：" + (t.members.length ? t.members.join("、") : "未识别到角色名"));
        }
        return lines.join("\n");
    }

    function init(options) {
        options = options || {};
        opts.debug = options.debug === true;
        opts.saveShots = !!options.saveShots;
        opts.pathingRoot = String(options.pathingRoot || "pathing").replace(/\\/g, "/").replace(/\/+$/, "");
        opts.combatPartyName = String(options.combatPartyName || "").trim();
        opts.walkFirst = options.walkFirst !== false;
        // 设置里点了「重新识别角色」：先清掉旧缓存，进游戏后自动重扫一次
        opts.refreshCharacters = options.refreshCharacters === true;
        current = String(options.current || "");
        baseName = String(options.baseName || "").trim();
        loadCharacters();
        loadCache();
        loadPriorities();
        applyPriorityText(options.priorityText || "");
        loadMaterialReqs();
        loadTeamPlans();
        loadOwned();
        ownedScanTried = false;
        if (opts.refreshCharacters) {
            // 设置里勾了「重新识别角色」：清空旧名单，进游戏后重扫一次，并顺手把勾去掉
            resetOwned();
            try {
                if (typeof settings !== "undefined" && settings && settings.refreshCharacters !== undefined) {
                    settings.refreshCharacters = false;
                }
            } catch (eRst) { }
        }
        syncAvatars();
        if (debugOn() && typeof genshin !== "undefined" && genshin) {
            var probeNames = ["switchParty", "clearPartyCache", "getAvatars", "getPartyList", "getPartyNames", "getPartyMembers", "getCharacters", "SwitchCharacter", "switchCharacter"];
            var probeOut = [];
            for (var pi = 0; pi < probeNames.length; pi++) {
                try {
                    probeOut.push(probeNames[pi] + "=" + typeof genshin[probeNames[pi]]);
                } catch (eProbe) {
                    probeOut.push(probeNames[pi] + "=err");
                }
            }
            dlog("genshin API 探测：" + probeOut.join("｜"));
            dlog("当前队伍：" + (currentAvatars.length ? currentAvatars.join("、") : "未读到"));
        }
    }

    return {
        init: init,
        scan: scanTeams,
        ensureBase: ensureBase,
        ensureCharacters: ensureCharacters,
        planForPath: planForPath,
        currentTeamText: currentTeamText,
        syncAvatars: syncAvatars,
        priorityFor: priorityFor,
        pickTeam: pickTeam,
        rolesOfPath: rolesOfPath,
        rolesOfRoute: rolesOfRoute,
        roleLabel: roleLabel,
        roleKnown: roleKnown,
        probeRole: probeRole,
        scanOwnedAll: scanOwnedAll,
        ownedSummary: ownedSummary,
        resetOwned: resetOwned,
        teamPlanFor: teamPlanFor,
        planLabels: planLabels,
        scriptRolesOf: scriptRolesOf,
        primaryMaterialOf: primaryMaterialOf,
        isElementTag: isElementTag,
        isOptionalRoute: isOptionalRoute,
        elementChain: function (el) { return (elementChains[String(el || "")] || []).slice(); },
        materialNeedOf: materialNeedOf,
        roleStatus: roleStatus,
        tableText: tableText,
        teamCount: function () { return teams.length; },
        currentTeam: function () { return current; },
        priorityFor: priorityFor,
    };
})();
