/**
 * 路线执行时的自动拾取（照「采集cd管理」的做法）
 *
 * 原理：路线只负责跑图，交互键 F 要自己按。
 *  - 每 ~90ms 在右侧 F 图标区找一次 F
 *  - 找到后看 F 提示文字：先用「采集cd管理」那套交互名模板（原 127 张，本次补到 170 张）比对，
 *    认出物品名才按 F；认不出再用 OCR 兜底，只有 OCR 文本命中已知物品名才按
 *  - 这样不会把 NPC 对话、机关、宝箱误当成采集物乱按
 */
var Pickup = (function () {
    var loaded = false;
    var fRo = null;
    var scrollRo = null;       // 物品太多时只剩「拾取滚轮」图标
    var lastScrollAt = 0;
    var entries = [];          // {name, cn, ro}
    var lastY = -999, lastName = "", lastAt = 0;
    var PICK_X = 1219;         // F 提示文字左边界
    var PICK_DX = 1102;        // F 图标区
    var SCROLL_SIGN = 2;       // 滚轮方向：与 BGI 原版 AutoPick 一致；实机反了就改 -2
    // 同一材料的交互名变体：路线里写背包物品名，F 提示却可能是生物/植株名。
    // 对照官方图鉴、BetterGI 自带拾取白名单，以及本机「采集cd管理」的
    // Z获得物品与交互名称不一致 模板组补全。
    var PICK_ALIASES = {
        // 螃蟹：黄金蟹、太阳蟹、将军蟹、海蓝蟹、薄红蟹、岩居蟹
        "螃蟹": ["黄金蟹", "黃金蟹", "太阳蟹", "将军蟹", "海蓝蟹", "薄红蟹", "岩居蟹", "蟹"],
        "黄金蟹": ["螃蟹", "黃金蟹"],
        "黃金蟹": ["螃蟹", "黄金蟹"],

        // 蜥蜴尾巴：红/绿/蓝角蜥、赤尾蜥、嗜髓蜥
        "蜥蜴尾巴": ["红角蜥", "绿角蜥", "蓝角蜥", "赤尾蜥", "嗜髓蜥", "蜥蜴", "角蜥", "尾蜥"],

        // 鳅鳅宝玉：晴天鳅鳅、落日鳅鳅、金鳅鳅
        "鳅鳅宝玉": ["晴天鳅鳅", "落日鳅鳅", "金鳅鳅", "鳅鳅"],

        // 鳗肉：赤鳍/流沙/深海/藤纹陆鳗鳗
        "鳗肉": ["赤鳍陆鳗鳗", "流沙鳗鳗", "深海鳗鳗", "藤纹陆鳗鳗", "陆鳗鳗"],

        // 发光髓：萤火虫、吉光虫、冰魄虫、燃素蜜虫、珉光虫
        "发光髓": ["萤火虫", "吉光虫", "冰魄虫", "燃素蜜虫", "珉光虫"],

        // 晶核/晶蝶：各元素晶蝶 + 月萤虫
        "晶蝶": ["风晶蝶", "冰晶蝶", "岩晶蝶", "雷晶蝶", "草晶蝶", "水晶蝶", "火晶蝶", "月萤虫", "晶核"],
        "晶核": ["风晶蝶", "冰晶蝶", "岩晶蝶", "雷晶蝶", "草晶蝶", "水晶蝶", "火晶蝶", "月萤虫", "晶蝶"],

        // 青蛙：青蛙、丛林树蛙、泥蛙、蓝蛙
        "青蛙": ["青蛙", "丛林树蛙", "泥蛙", "蓝蛙"],

        // 鱼肉：黑背鲈鱼、黄金鲈鱼、蓝鳍鲈鱼
        "鱼肉": ["黑背鲈鱼", "黄金鲈鱼", "黃金鲈鱼", "蓝鳍鲈鱼"],
        "蝴蝶翅膀": ["蝴蝶"],

        // 铁块：固晶甲虫、晶矿虫
        "铁块": ["固晶甲虫", "晶矿虫"],

        // 带书名号/引号差异的背包物品
        "冷鲜肉": ["「冷鲜肉」"],
        "「冷鲜肉」": ["冷鲜肉"],
        "奇异的牙齿": ["奇异的「牙齿」"],
        "奇异的「牙齿」": ["奇异的牙齿"],

        // 简繁体、矿名/块名差异
        "虹彩薔薇": ["虹彩蔷薇"],
        "虹彩蔷薇": ["虹彩薔薇"],
        "魔晶块": ["魔晶矿"],
        "魔晶矿": ["魔晶块"],
        "冰雾花": ["冰雾花花朵"],
        "冰雾花花朵": ["冰雾花"],
        "烈焰花": ["烈焰花花蕊"],
        "烈焰花花蕊": ["烈焰花"],
        "蒲公英籽": ["蒲公英"],
        "蒲公英": ["蒲公英籽"],
        "星银矿石": ["星银矿"],
        "星银矿": ["星银矿石"],
        "水晶块": ["水晶矿"],
        "水晶矿": ["水晶块"],
        "紫晶块": ["紫晶矿"],
        "紫晶矿": ["紫晶块"]
    };

    function aliasesOf(name) {
        var out = PICK_ALIASES[name];
        return out || [];
    }

    function baseName(p) {
        var s = String(p).replace(/\\/g, "/");
        s = s.substring(s.lastIndexOf("/") + 1);
        return s.replace(/\.png$/i, "");
    }

    function cnLenOf(name) {
        var m = name.match(/[\u4e00-\u9fff]/g);
        return Math.min(m ? m.length : 0, 5);
    }

    function load() {
        if (loaded) return;
        loaded = true;
        try {
            fRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/ui/F_Dialogue.png"),
                PICK_DX, 335, 34, 400);
            fRo.Threshold = 0.9;
            if (typeof fRo.InitTemplate === "function") fRo.InitTemplate();
        } catch (e) {
            log.warn("拾取：F 图标模板加载失败：{0}", String(e));
            fRo = null;
        }
        try {
            // 照「采集cd管理」「AutoHoeingOneDragon」的现成配置：
            // 物品堆太多时 F 会消失，只剩滚轮图标，识别到就下滑滚轮
            scrollRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/拾取滚轮.png"),
                1017, 496, 512, 85);
            scrollRo.Threshold = 0.85;
            if (typeof scrollRo.InitTemplate === "function") scrollRo.InitTemplate();
        } catch (e5) {
            log.warn("拾取：拾取滚轮模板加载失败，本次不自动滚轮：{0}", String(e5));
            scrollRo = null;
        }
        try {
            var dir = "assets/pickup_names";
            var list = Array.from(file.ReadPathSync(dir));
            for (var i = 0; i < list.length; i++) {
                var fn = String(list[i]);
                if (!/\.png$/i.test(fn)) continue;
                var name = baseName(fn);
                if (!name) continue;
                try {
                    var mat = file.ReadImageMatSync(fn);
                    var ro = RecognitionObject.TemplateMatch(mat);
                    ro.Threshold = 0.9;
                    if (typeof ro.InitTemplate === "function") ro.InitTemplate();
                    entries.push({ name: name, cn: cnLenOf(name), ro: ro });
                } catch (e2) { }
            }
            log.info("拾取：加载交互名模板 {0} 个，别名组 {1} 个", entries.length, Object.keys(PICK_ALIASES).length);
        } catch (e3) {
            log.warn("拾取：交互名模板目录读取失败：{0}", String(e3));
        }
    }

    /** 只保留这条路线可能捡到的名字，减少每次 F 出现时要跑的模板数量 */
    function pickPreferred(knownNames) {
        if (!knownNames || knownNames.length === 0) return entries.slice();
        var set = {};
        var aliasSet = {};
        for (var i = 0; i < knownNames.length; i++) {
            var k = String(knownNames[i] || "").trim();
            if (!k) continue;
            set[k] = true;
            var ka = aliasesOf(k);
            for (var kai = 0; kai < ka.length; kai++) aliasSet[ka[kai]] = true;
        }
        var out = [];
        for (var j = 0; j < entries.length; j++) {
            var n = entries[j].name;
            if (set[n] || aliasSet[n]) { out.push(entries[j]); continue; }
            var al = aliasesOf(n);
            var aliasHit = false;
            for (var ai = 0; ai < al.length; ai++) {
                if (set[al[ai]]) { aliasHit = true; break; }
            }
            if (aliasHit) { out.push(entries[j]); continue; }
            // 路线文件夹名常不带后缀（蒲公英 vs 蒲公英籽），允许前缀互相包含
            for (var s in set) {
                if (!set.hasOwnProperty(s)) continue;
                if (n.indexOf(s) === 0 || s.indexOf(n) === 0) { out.push(entries[j]); break; }
            }
        }
        return out.length > 0 ? out : entries.slice();
    }

    /** 在 F 提示文字处认物品名，认不出返回 "" */
    function matchName(region, y, list) {
        var crops = {};
        function cropFor(cn) {
            if (crops[cn]) return crops[cn];
            var w = 12 + 28 * cn + 2 + 20;
            crops[cn] = region.DeriveCrop(PICK_X, y - 15, w, 30);
            return crops[cn];
        }
        try {
            for (var i = 0; i < list.length; i++) {
                var it = list[i];
                var r = cropFor(it.cn);
                if (!r) continue;
                try {
                    if (r.find(it.ro).isExist()) return it.name;
                } catch (e1) { }
            }
        } catch (e) {
        } finally {
            for (var k in crops) {
                try { crops.hasOwnProperty(k) && crops[k] && crops[k].dispose && crops[k].dispose(); } catch (e4) { }
            }
        }
        return "";
    }

    /** OCR 兜底：只有文本里出现已知物品名才认 */
    function matchByOcr(region, y, knownNames) {
        if (!knownNames || knownNames.length === 0) return "";
        var text = "";
        try {
            var ro = RecognitionObject.Ocr(PICK_X, y - 15, 300, 30);
            var r = region.find(ro);
            if (r && r.isExist()) text = String(r.text || "").replace(/[\s\u00a0]/g, "");
        } catch (e) { }
        if (!text) return "";
        for (var i = 0; i < knownNames.length; i++) {
            var n = String(knownNames[i]).replace(/[\s\u00a0]/g, "");
            if (!n || n.length < 2) continue;
            if (text.indexOf(n) >= 0) return n;
            var al = aliasesOf(n);
            for (var a = 0; a < al.length; a++) {
                if (text.indexOf(al[a]) >= 0) return n;
            }
        }
        return "";
    }

    /**
     * 物品太多时 F 图标会消失，只剩拾取滚轮图标。
     * 识别到就下滑滚轮，把后面的物品滚出来；250ms 内最多滚一次，避免滚过头。
     */
    function tryScroll(region) {
        if (!scrollRo || !region) return false;
        var now = Date.now();
        if (now - lastScrollAt < 250) return false;
        try {
            var sr = region.find(scrollRo);
            if (!sr || !sr.isExist()) return false;
            lastScrollAt = now;
            if (typeof verticalScroll === "function") {
                verticalScroll(SCROLL_SIGN);   // 与 BGI 原版 AutoPick 同方向、同幅度
                log.info("拾取：物品较多，滚轮下滑");
            } else {
                log.warn("拾取：当前 BGI 没有 verticalScroll，无法自动滚轮");
                scrollRo = null;
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    /**
     * OCR 兜底用的全量物品名：路线物品 + 背包图标库全部名字（含怪物掉落 162 种）。
     * 采集兽肉时顺手打死丘丘人，F 提示是「破损的面具」这种不在路线里的名字，也能认出来按 F。
     */
    var ocrVocab = null;
    var ocrSeen = null;
    var ocrLogged = false;
    function ocrVocabulary(knownNames) {
        if (!ocrVocab) { ocrVocab = []; ocrSeen = {}; }
        function add(n) {
            n = String(n || "").trim();
            if (!n || n.length < 2 || ocrSeen[n]) return;
            ocrSeen[n] = true;
            ocrVocab.push(n);
        }
        try {
            if (knownNames) for (var i = 0; i < knownNames.length; i++) add(knownNames[i]);
            if (typeof BagScan !== "undefined" && BagScan && typeof BagScan.allNames === "function") {
                var all = BagScan.allNames() || [];
                for (var j = 0; j < all.length; j++) add(all[j]);
            }
        } catch (e) { }
        if (!ocrLogged && ocrVocab.length > 0) {
            ocrLogged = true;
            log.info("拾取：OCR 物品名库 {0} 个（含怪物掉落，模板认不出时兜底）", ocrVocab.length);
        }
        return ocrVocab;
    }

    /**
     * 与路线并发运行的拾取循环
     * @param {object} state {running:boolean, picked:string[]}
     * @param {string[]} knownNames 允许拾取的物品名（路线物品）
     */
    async function run(state, knownNames) {
        load();
        if (!fRo) return;
        lastY = -999; lastName = ""; lastAt = 0; lastScrollAt = 0;   // 每条路线重新开始，避免上一条路线的记录压掉第一次拾取
        var preferred = pickPreferred(knownNames);
        var vocab = ocrVocabulary(knownNames);
        while (state.running) {
            await sleep(45);
            var region = null;
            try {
                region = captureGameRegion();
                var fr = region.find(fRo);
                if (!fr || !fr.isExist()) {
                    tryScroll(region);
                    continue;
                }
                var y = Math.round(fr.y + fr.height / 2);
                // 先只匹配这条路线可能捡到的那几个名字；对不上再退回全部 170 张模板。
                // 采兽肉时打死丘丘人，丘丘人掉落也能捡，不再只认当前路线物品。
                var name = matchName(region, y, preferred);
                if (!name) name = matchName(region, y, entries);
                if (!name) name = matchByOcr(region, y, vocab);
                if (!name) continue;
                var now = Date.now();
                if (Math.abs(y - lastY) <= 20 && name === lastName && now - lastAt < 600) continue;
                keyPress("F");
                lastY = y; lastName = name; lastAt = now;
                state.picked.push(name);
                log.info("拾取：{0}", name);
                await sleep(120);
            } catch (e) {
                await sleep(40);
            } finally {
                try { region && region.dispose && region.dispose(); } catch (e2) { }
            }
        }
    }

    /**
     * 原版 BGI 拾取：拾取由 BetterGI 的 AutoPick 实时触发器完成，
     * 这里只轮询 dispatcher.getPickRecords() 把拾取记录取回来（照「采集cd管理」）
     * @param {object} state {running:boolean, picked:string[]}
     */
    async function runBgi(state) {
        var supported = (typeof dispatcher !== "undefined" && dispatcher &&
            typeof dispatcher.getPickRecords === "function");
        if (!supported) {
            log.warn("当前 BetterGI 版本没有 getPickRecords，BGI 拾取模式不会逐条打印拾取（收益仍按背包差值统计）");
        } else {
            try { dispatcher.getPickRecords(); } catch (e0) { }   // 先清空上次残留
        }
        function drain() {
            if (!supported) return;
            try {
                var rec = dispatcher.getPickRecords() || [];
                for (var i = 0; i < rec.length; i++) {
                    var nm = rec[i] && (rec[i].Name || rec[i].name);
                    if (nm) state.picked.push(String(nm));
                }
            } catch (e1) {
                supported = false;
                log.warn("读取拾取记录失败（旧版 BGI？）：{0}", String(e1));
            }
        }
        while (state.running) {
            await sleep(150);
            drain();
        }
        drain();   // 收尾再取一次，避免最后几个没取到
    }

    return { run: run, runBgi: runBgi };
})();
