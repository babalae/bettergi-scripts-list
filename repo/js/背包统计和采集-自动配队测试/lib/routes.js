/**
 * 路线扫描与筛选。
 * 扫描 BetterGI 的 User\AutoPathing（脚本内虚拟根目录 "pathing"），
 * 识别路线对应的材料，并在 JS 内部分类：地方特产 / 矿物 / 食材与炼金。
 *
 * 关键点：不再要求路线必须放在「地方特产 / 矿物 / 食材与炼金」这三个
 * 一级文件夹里。用户自己按刷新时间整理的「01-12小时刷新」「03-46小时
 * 刷新」等目录，也会根据目录名、文件名里的材料名自动归类；不会移动或
 * 改名用户的任何路线文件夹。
 */
var Routes = (function () {
    var BAD_TAGS = ["不刷", "不跑", "暂不可用", "未修正", "低效", "失效", "废弃"];

    // 地区名（在推断物品名时要跳过）
    var REGIONS = ["蒙德", "璃月", "稻妻", "须弥", "枫丹", "纳塔", "至冬", "挪德卡莱",
        "层岩巨渊", "渊下宫", "沉玉谷", "旧日之海", "提瓦特", "千星奇域", "地下矿区", "枫丹廷"];

    // 地方特产 → 地区。和「地方特产」地区文件夹保持同步，同时作为离线兜底；
    // 这样即使路线被用户移到「01-46小时刷新」等目录，也能按材料识别地区和特产。
    var SPECIALTY_BY_REGION = {
        "蒙德": ["嘟嘟莲", "风车菊", "钩钩果", "空羽蛾", "落落莓", "慕风蘑菇", "蒲公英籽", "塞西莉亚花", "小灯草"],
        "璃月": ["绝云椒椒", "琉璃百合", "琉璃袋", "霓裳花", "清水玉", "清心", "石珀", "星螺", "夜泊石"],
        "稻妻": ["绯樱绣球", "鬼兜虫", "海灵芝", "晶化骨髓", "鸣草", "珊瑚真珠", "天云草实", "血斛", "幽灯蕈"],
        "须弥": ["赤念果", "悼灵花", "劫波莲", "帕蒂沙兰", "沙脂蛹", "圣金虫", "树王圣体菇", "万相石", "月莲"],
        "枫丹": ["苍晶螺", "初露之源", "海露花", "虹彩蔷薇", "湖光铃兰", "柔灯铃", "幽光星星", "子探测单元"],
        "纳塔": ["枯叶紫英", "浪沫羽鳃", "琉鳞石", "青蜜莓", "肉龙掌", "微光角菌", "云岩裂叶", "灼灼彩菊"],
        "挪德卡莱": ["便携轴承", "冬凌草", "凝月泪滴", "霜盏花", "松珀香", "月落银"],
        "至冬": ["金蕨", "霜仙花", "析晶褶伞", "妖精绿艾", "植绒草"]
    };

    // 矿物（不包含地方特产里的石珀/夜泊石/晶化骨髓等，它们按特产归类）
    var MINERALS = ["铁块", "白铁块", "水晶块", "星银矿石", "紫晶块", "萃凝晶", "虹滴晶", "魔晶矿"];

    // 食材/炼金材料。静态表保证路线库只剩刷新目录时也不会把 46 小时的
    // 冰雾花、电气水晶等误归成地方特产。
    var FOOD_ITEMS = [
        "「冷鲜肉」", "白灵果", "白萝卜", "薄荷", "冰醋栗", "冰雾花花朵", "冰星果", "澄晶实",
        "电气水晶", "墩墩桃", "发光髓", "风息花", "海草", "寒涌石", "红果果菇", "红甜菜",
        "胡萝卜", "金鱼草", "堇瓜", "烬芯花", "久雨莲", "颗粒果", "苦种", "莲蓬", "烈焰花花蕊",
        "笼酸浆", "马尾", "鳗肉", "蘑菇", "茉洁草", "鸟蛋", "螃蟹", "泡泡桔", "毗波耶", "苹果",
        "奇异的「牙齿」", "禽肉", "青蛙", "鳅鳅宝玉", "日落果", "神秘的肉", "兽肉", "树莓",
        "松果", "松茸", "宿影花", "甜甜花", "汐藻", "蜥蜴尾巴", "夏槲果", "香辛果", "须弥蔷薇",
        "雪球花", "幽光萤石", "鱼肉", "枣椰", "竹笋", "烛伞蘑菇", "晶蝶", "沉玉仙茗"
    ];

    // 合集类路线（无法对应单个背包物品）
    var BUNDLE_TAGS = ["一条龙", "全收集", "合集", "套餐", "食材", "果园"];

    // 文件名常见简称
    var ALIASES = {
        "蒲公英": "蒲公英籽",
        "烈焰花": "烈焰花花蕊",
        "冰雾花": "冰雾花花朵",
        "奇异牙齿": "奇异的「牙齿」"
    };

    function scanRoot(root) {
        var out = [];
        var stack = [root];
        var guard = 0;
        while (stack.length > 0 && guard++ < 20000) {
            var cur = stack.pop();
            var entries;
            try {
                entries = Array.from(file.ReadPathSync(cur));
            } catch (e) {
                continue;
            }
            var folders = [];
            for (var i = 0; i < entries.length; i++) {
                var p = String(entries[i]);
                if (file.IsFolder(p)) {
                    folders.push(p);
                } else if (/\.json$/i.test(p)) {
                    out.push(p.replace(/\\/g, "/"));
                }
            }
            for (var j = folders.length - 1; j >= 0; j--) stack.push(folders[j]);
        }
        out.sort();
        return out;
    }

    function isBad(path) {
        for (var i = 0; i < BAD_TAGS.length; i++) {
            if (path.indexOf(BAD_TAGS[i]) >= 0) return true;
        }
        return false;
    }

    /** 去掉 "pathing/" 前缀后的目录段 */
    function segsOf(path) {
        var s = String(path).replace(/\\/g, "/");
        if (s.indexOf("pathing/") === 0) s = s.substring(8);
        var segs = s.split("/");
        segs.pop(); // 去掉文件名
        return segs;
    }

    function topClass(path) {
        var segs = segsOf(path);
        return segs.length > 0 ? segs[0] : path;
    }

    function shortName(path) {
        var segs = String(path).replace(/\\/g, "/").split("/");
        var last = segs[segs.length - 1] || path;
        return last.replace(/\.json$/i, "");
    }

    function isRegion(s) {
        for (var i = 0; i < REGIONS.length; i++) {
            if (s === REGIONS[i]) return true;
        }
        return false;
    }

    function isBundle(s) {
        for (var i = 0; i < BUNDLE_TAGS.length; i++) {
            if (String(s).indexOf(BUNDLE_TAGS[i]) >= 0) return true;
        }
        return false;
    }

    function cleanText(s) {
        return String(s || "")
            .replace(/\.json$/i, "")
            .replace(/@.*$/, "")
            .replace(/^\s*\d+\s*[-_.、 ]*/, "")
            .replace(/\s+/g, "");
    }

    function canonicalName(s) {
        var name = cleanText(s).replace(/@.*$/, "").trim();
        if (!name) return "";
        if (ALIASES[name]) return ALIASES[name];
        return name;
    }

    /** 不依赖任何分类表的目录名兜底：取大类之后第一个像物品名的目录 */
    function rawItem(path) {
        var segs = segsOf(path);
        for (var i = 1; i < segs.length; i++) {
            var s = segs[i];
            if (isRegion(s)) continue;
            if (s.indexOf("@") >= 0) continue;
            if (/^\d+$/.test(s)) continue;
            var n = canonicalName(s);
            if (!n) continue;
            return n;
        }
        // 没有物品目录时，从文件名里取第一段（如 01-发光髓-纳塔...）
        var f = canonicalName(shortName(path));
        if (f) {
            var parts = f.split(/[-_—]/);
            for (var j = 0; j < parts.length; j++) {
                var p = canonicalName(parts[j]);
                if (!p || /^\d+$/.test(p) || isRegion(p)) continue;
                return p;
            }
            return f;
        }
        return "";
    }

    function buildStaticSpecialtyIndex() {
        var out = {};
        for (var region in SPECIALTY_BY_REGION) {
            if (!SPECIALTY_BY_REGION.hasOwnProperty(region)) continue;
            var items = SPECIALTY_BY_REGION[region];
            for (var i = 0; i < items.length; i++) out[items[i]] = region;
        }
        return out;
    }

    /**
     * 建立内部材料索引：
     * - 静态特产/矿物表：即使官方分类文件夹被移走也能识别
     * - 动态官方分类文件夹：补充以后新增的材料
     * - 所有路线里出现过的材料名：用于目录名/文件名匹配
     */
    function collectLookup(paths) {
        var specialty = buildStaticSpecialtyIndex();
        var mineral = {};
        var food = {};
        var names = {};
        var sortedNames = [];

        for (var mi = 0; mi < MINERALS.length; mi++) {
            mineral[MINERALS[mi]] = true;
            names[MINERALS[mi]] = true;
        }
        for (var fi = 0; fi < FOOD_ITEMS.length; fi++) {
            food[FOOD_ITEMS[fi]] = true;
            names[FOOD_ITEMS[fi]] = true;
        }
        for (var ni in specialty) {
            if (specialty.hasOwnProperty(ni)) names[ni] = true;
        }
        for (var ai in ALIASES) {
            if (ALIASES.hasOwnProperty(ai)) names[ai] = true;
        }

        for (var pi = 0; pi < paths.length; pi++) {
            var s = segsOf(paths[pi]);
            var item = rawItem(paths[pi]);
            if (!item) continue;
            names[item] = true;
            if (s[0] === "地方特产" && s.length >= 3) {
                // 官方分类文件夹优先，补充静态表里没有的新特产
                if (!specialty[item] && s[1] && isRegion(s[1])) specialty[item] = s[1];
            } else if (s[0] === "矿物") {
                mineral[item] = true;
            } else if (s[0] === "食材与炼金") {
                food[item] = true;
            }
        }

        for (var n in names) {
            if (names.hasOwnProperty(n)) sortedNames.push(n);
        }
        sortedNames.sort(function (a, b) { return b.length - a.length; });

        return {
            specialty: specialty,
            mineral: mineral,
            food: food,
            names: names,
            sortedNames: sortedNames
        };
    }

    function regionInPath(path) {
        var segs = segsOf(path);
        for (var i = 0; i < segs.length; i++) {
            if (isRegion(segs[i])) return segs[i];
        }
        return "";
    }

    /**
     * 从完整路径（目录段 + 文件名）里识别材料。
     * 先精确匹配，再按最长材料名做包含匹配；最后才使用目录名兜底。
     */
    function findItem(path, lookup) {
        var segs = segsOf(path);
        var texts = [];
        for (var i = segs.length - 1; i >= 0; i--) texts.push(segs[i]);
        texts.push(shortName(path));

        for (var ti = 0; ti < texts.length; ti++) {
            var t = cleanText(texts[ti]);
            if (!t) continue;
            if (lookup.specialty[t] || lookup.mineral[t] || lookup.food[t]) return t;
            var sn = lookup.sortedNames;
            for (var ni = 0; ni < sn.length; ni++) {
                if (t.indexOf(sn[ni]) >= 0) return ALIASES[sn[ni]] || sn[ni];
            }
            for (var ai in ALIASES) {
                if (!ALIASES.hasOwnProperty(ai)) continue;
                if (t.indexOf(ai) >= 0) return ALIASES[ai];
            }
        }
        return rawItem(path);
    }

    /** 怪物家族名：敌人与魔物 的下级目录（支持它被放在刷新目录里面） */
    function familyOf(path) {
        var segs = segsOf(path);
        for (var i = 0; i < segs.length - 1; i++) {
            if (segs[i] === "敌人与魔物") return segs[i + 1] || "";
        }
        return "";
    }

    /** 用掉落表匹配家族（先精确，再最长包含） */
    function lookupDrops(dropTable, family) {
        if (!dropTable || !family) return null;
        if (dropTable[family]) return { key: family, drops: dropTable[family] };
        var bestKey = "";
        for (var k in dropTable) {
            if (k.charAt(0) === "_") continue;
            if (family.indexOf(k) >= 0 && k.length > bestKey.length) bestKey = k;
            else if (k.indexOf(family) >= 0 && family.length > 2 && k.length > bestKey.length) bestKey = k;
        }
        if (bestKey) return { key: bestKey, drops: dropTable[bestKey] };
        return null;
    }

    function matchAny(path, list) {
        if (!list || list.length === 0) return true;
        for (var i = 0; i < list.length; i++) {
            if (path.indexOf(list[i]) >= 0) return true;
        }
        return false;
    }

    function firstMatch(path, list) {
        if (!list || list.length === 0) return "";
        for (var i = 0; i < list.length; i++) {
            if (path.indexOf(list[i]) >= 0) return list[i];
        }
        return "";
    }

    /**
     * 路线分类：
     * 1) 敌人/锄地直接按怪物路线
     * 2) 官方分类文件夹作为强提示
     * 3) 其他目录按材料名映射
     * 4) 未知材料按刷新目录兜底，不把用户的刷新目录当大类
     */
    function classify(path, lookup, item) {
        var s = segsOf(path);
        for (var mi = 0; mi < s.length; mi++) {
            if (s[mi] === "敌人与魔物") return { cls: "敌人与魔物", region: "" };
            if (s[mi] === "锄地专区") return { cls: "锄地专区", region: "" };
        }
        if (s[0] === "地方特产") {
            return { cls: "地方特产", region: item && lookup.specialty[item] ? lookup.specialty[item] : (s[1] || regionInPath(path)) };
        }
        if (s[0] === "矿物") return { cls: "矿物", region: "" };
        if (s[0] === "食材与炼金") return { cls: "食材与炼金", region: "" };

        if (item && lookup.specialty[item]) {
            return { cls: "地方特产", region: lookup.specialty[item] };
        }
        if (item && lookup.mineral[item]) {
            return { cls: "矿物", region: "" };
        }
        if (item && lookup.food[item]) {
            return { cls: "食材与炼金", region: "" };
        }

        var top = s[0] || "";
        // 用户自定义的刷新目录兜底：
        // 46 小时目录通常是地方特产；03- 其余按矿物；01/02 按食材。
        if (/46小时/.test(top)) return { cls: "地方特产", region: regionInPath(path) };
        if (/^03-/.test(top)) return { cls: "矿物", region: "" };
        if (/^0[12]-/.test(top) || top.indexOf("食材") >= 0) return { cls: "食材与炼金", region: "" };
        return { cls: "食材与炼金", region: "" };
    }

    /**
     * @param {string[]} paths
     * @param {Object} opt { keywords, monsterKeywords, scope, includeMonsters, dropTable }
     */
    function build(paths, opt) {
        var list = [];
        var seen = {};
        var lookup = collectLookup(paths);

        for (var i = 0; i < paths.length; i++) {
            var path = paths[i];
            if (seen[path]) continue;
            if (isBad(path)) continue;
            // 「其他」是钓鱼/木材/成就之类的杂项路线，不属于采集打怪，直接不参与
            if (segsOf(path)[0] === "其他") continue;

            // 关键词只匹配目录段，不匹配文件名，避免"塞西莉亚苗圃"这种地名误命中
            var segPath = segsOf(path).join("/");
            var item = findItem(path, lookup);
            var clsInfo = classify(path, lookup, item);

            // 锄地专区：混合怪物的长路线，能跑但没有可对应的掉落物
            var isMonsterRoute = path.indexOf("敌人与魔物") >= 0;
            var isHoeing = path.indexOf("锄地专区") >= 0;
            if (isMonsterRoute || isHoeing) {
                if (!opt.includeMonsters) continue;
                var family = isMonsterRoute ? familyOf(path) : "";
                if (!isMonsterRoute) {
                    // 锄地专区没有家族信息：只按关键词过滤路径
                    if (!matchAny(segPath, opt.monsterKeywords)) continue;
                    seen[path] = true;
                    list.push({
                        path: path,
                        name: shortName(path),
                        cls: clsInfo.cls,
                        region: clsInfo.region,
                        kind: "monster",
                        family: "锄地专区",
                        dropsKey: "",
                        item: "锄地专区",
                        keyword: firstMatch(segPath, opt.monsterKeywords),
                        items: [],
                        packed: true
                    });
                    continue;
                }
                if (!matchAny(segPath, opt.monsterKeywords)) continue;
                var found = lookupDrops(opt.dropTable, family);
                var drops = found ? found.drops : [];
                seen[path] = true;
                list.push({
                    path: path,
                    name: shortName(path),
                    cls: clsInfo.cls,
                    region: clsInfo.region,
                    kind: "monster",
                    family: family,
                    dropsKey: found ? found.key : "",
                    item: family,
                    keyword: firstMatch(segPath, opt.monsterKeywords),
                    items: drops.slice(),
                    packed: drops.length === 0
                });
                continue;
            }

            // 采集 / 食材 / 矿物路线
            if (!matchAny(segPath, opt.keywords)) continue;
            if (!item) continue;
            // 一条龙/合集默认跳过；只有在上限模式里明确勾了对应特殊项才放行
            if (isBundle(item) && (!opt.allowBundles || opt.allowBundles.indexOf(item) < 0)) continue;
            seen[path] = true;
            list.push({
                path: path,
                name: shortName(path),
                cls: clsInfo.cls,
                region: clsInfo.region,
                kind: "collect",
                family: "",
                item: item,
                keyword: firstMatch(segPath, opt.keywords),
                items: isBundle(item) ? [] : [item],
                packed: isBundle(item)
            });
        }
        return list;
    }

    /** 由掉落表生成 物品→星级档 映射（第1个=2星，第2个=3星，第3个=4星） */
    function buildTierMap(dropTable) {
        var map = {};
        if (!dropTable) return map;
        for (var family in dropTable) {
            if (family.charAt(0) === "_") continue;
            var drops = dropTable[family];
            if (!drops || !drops.length) continue;
            map[drops[0]] = 2;
            if (drops[1]) map[drops[1]] = 3;
            if (drops[2]) map[drops[2]] = 4;
        }
        return map;
    }

    /** 去掉 "pathing/" 前缀，得到相对 User\AutoPathing 的路径（给 runFileFromUser 用） */
    function relOf(path) {
        var s = String(path).replace(/\\/g, "/");
        if (s.indexOf("pathing/") === 0) return s.substring(8);
        return s;
    }

    /** 离线索引（data/route_index.json），脚本目录下没有 pathing 目录时兜底 */
    function loadIndex(path) {
        var txt = file.readTextSync(path);
        var arr = JSON.parse(txt);
        if (!arr || !arr.length) return [];
        var out = [];
        for (var i = 0; i < arr.length; i++) {
            var p = String(arr[i]).replace(/\\/g, "/");
            if (!/^pathing\//.test(p)) p = "pathing/" + p;
            out.push(p);
        }
        return out;
    }

    return {
        scanRoot: scanRoot,
        build: build,
        loadIndex: loadIndex,
        relOf: relOf,
        itemOf: function (path) {
            var name = rawItem(path);
            return { name: name, bundle: isBundle(name) };
        },
        familyOf: familyOf,
        topClass: topClass,
        shortName: shortName,
        buildTierMap: buildTierMap,
        isBad: isBad
    };
})();
