/**
 * 背包整页图标扫描 + OCR 读数（思路来自「背包材料统计」v2.5 的 lib/backStats.js）
 * 用途：BGI 的 CountInventoryItem 认不出新素材时，用本地图标模板在背包里找格子，
 *      再 OCR 格子右下角的数量。不需要搜索框，不受物品多页分布影响。
 *
 * 图标库：assets/item_icons/<分类>/<物品名>.png （716 张，取自「背包材料统计」）
 * 数字兜底模板：assets/digits/*.png
 */
var BagScan = (function () {
    // 背包网格几何（1920x1080 逻辑坐标，与「背包材料统计」一致）
    var GEO = {
        startX: 117, startY: 121,
        gridW: 1150, gridH: 710,        // 8 列 × 可见行
        countDX: -1, countDY: 97,       // 数量文字相对图标左上角偏移
        countW: 68, countH: 24,
        pageFlip: 711,                  // 一页滚动距离（作者实测值）
        maxPages: 22
    };

    // 允许在设置里改翻页距离（不同 UI 缩放下 711 可能偏大/偏小）
    try {
        if (typeof settings !== "undefined" && Number(settings.bagPageFlip)) {
            GEO.pageFlip = Math.max(200, Math.min(1000, Number(settings.bagPageFlip)));
        }
    } catch (e0) { }

    // 页签点击位置（作者用模板图标定位，这里直接取图标中心）
    var TABS = {
        Materials: { x: 960, y: 48 },                 // 材料
        CharacterDevelopmentItems: { x: 768, y: 48 }, // 养成道具
        Food: { x: 864, y: 48 }                       // 食物
    };

    // 分类 -> 页签
    var CAT_TAB = {
        "锻造素材": "Materials", "一般素材": "Materials", "烹饪食材": "Materials",
        "木材": "Materials", "鱼饵鱼类": "Materials",
        "怪物掉落素材": "CharacterDevelopmentItems", "周本素材": "CharacterDevelopmentItems",
        "角色突破素材": "CharacterDevelopmentItems", "宝石": "CharacterDevelopmentItems",
        "角色天赋素材": "CharacterDevelopmentItems", "武器突破素材": "CharacterDevelopmentItems",
        "采集食物": "Food", "料理": "Food"
    };

    // OCR 数字纠错表（同「背包材料统计」）
    var NUM_FIX = {
        "O": "0", "o": "0", "Q": "0", "０": "0",
        "I": "1", "l": "1", "i": "1", "１": "1", "一": "1",
        "Z": "2", "z": "2", "２": "2", "二": "2",
        "E": "3", "e": "3", "３": "3", "三": "3",
        "A": "4", "a": "4", "４": "4",
        "S": "5", "s": "5", "５": "5",
        "G": "6", "b": "6", "６": "6",
        "T": "7", "t": "7", "７": "7",
        "B": "8", "θ": "8", "８": "8",
        "g": "9", "q": "9", "９": "9"
    };

    var index = null;   // { 物品名: {cat, tab, path} }
    var matCache = {};  // path -> Mat
    var digits = null;  // 数字模板缓存

    function toArray(list) {
        if (!list) return [];
        try { return Array.from(list); } catch (e) { }
        var a = [];
        try { for (var i = 0; i < list.length; i++) a.push(list[i]); } catch (e2) { }
        return a;
    }

    function baseName(p) {
        var s = String(p);
        var k = Math.max(s.lastIndexOf("/"), s.lastIndexOf("\\"));
        var n = k >= 0 ? s.slice(k + 1) : s;
        return n.replace(/\.png$/i, "");
    }

    function buildIndex() {
        if (index) return index;
        index = {};
        for (var cat in CAT_TAB) {
            if (!CAT_TAB.hasOwnProperty(cat)) continue;
            var list = [];
            try { list = file.ReadPathSync("assets/item_icons/" + cat); } catch (e) { continue; }
            for (var i = 0; i < list.length; i++) {
                var nm = baseName(list[i]);
                index[nm] = { cat: cat, tab: CAT_TAB[cat], path: list[i] };
            }
        }
        log.info("图标库载入：{0} 种物品", Object.keys(index).length);
        return index;
    }

    function matOf(path) {
        if (matCache[path]) return matCache[path];
        try {
            var m = file.readImageMatSync(path);
            if (!m || m.empty()) return null;
            matCache[path] = m;
            return m;
        } catch (e) {
            return null;
        }
    }

    function iconOf(name) {
        var idx = buildIndex();
        if (idx[name]) return idx[name];
        // 少量别名
        var alias = { "晶蝶": "晶核", "冷鲜肉": "冷鲜肉" };
        var a = alias[name];
        if (a && idx[a]) return idx[a];
        return null;
    }

    // ---------- 图库自动补充 ----------
    // 从机器上其它原神脚本的图标目录里找同名 png，找到就复制进自己的图库并永久保存
    var ICON_SOURCES = [
        "../AutoHoeingOneDragon/assets/targetItems/怪物掉落材料",
        "../采集cd管理/assets/targetItems/其余材料图-实用版",
        "../采集cd管理/assets/targetItems/保留",
        "../CD-Aware-AutoGather/assets/images/CustomScan"
    ];

    function targetFolder(tab) {
        if (tab === "Food") return "采集食物";
        if (tab === "CharacterDevelopmentItems") return "怪物掉落素材";
        return "一般素材";
    }

    /** 给缺失图标的物品自动补图，返回 { imported: [], missing: [] } */
    function ensureIcons(items, hintTab) {
        var idx = buildIndex();
        var imported = [], missing = [];
        for (var i = 0; i < items.length; i++) {
            var name = items[i];
            if (iconOf(name)) continue;
            var done = false;
            for (var s = 0; s < ICON_SOURCES.length && !done; s++) {
                var src = ICON_SOURCES[s] + "/" + name + ".png";
                try {
                    var m = file.readImageMatSync(src);
                    if (!m || m.empty()) continue;
                    var tab = (hintTab && hintTab(name)) || "CharacterDevelopmentItems";
                    var folder = targetFolder(tab);
                    var dst = "assets/item_icons/" + folder + "/" + name + ".png";
                    try {
                        if (typeof file.WriteImageSync === "function") file.WriteImageSync(dst, m);
                        else if (typeof file.writeImageSync === "function") file.writeImageSync(dst, m);
                    } catch (eW) { }
                    idx[name] = { cat: folder, tab: tab, path: dst };
                    imported.push(name);
                    log.info("图库自动补充：{0}（来自 {1}）", name, ICON_SOURCES[s]);
                    done = true;
                } catch (e) { }
            }
            if (!done) missing.push(name);
        }
        return { imported: imported, missing: missing };
    }

    // ---------- OCR 读数 ----------
    function normNumber(text) {
        var s = String(text || "");
        var out = "";
        for (var i = 0; i < s.length; i++) {
            var ch = s[i];
            out += (NUM_FIX[ch] !== undefined ? NUM_FIX[ch] : ch);
        }
        out = out.replace(/[^\d]/g, "");
        return out;
    }

    function loadDigits() {
        if (digits) return digits;
        digits = [];
        try {
            var files = file.ReadPathSync("assets/digits");
            for (var i = 0; i < files.length; i++) {
                var num = parseInt(baseName(files[i]), 10);
                if (isNaN(num)) continue;
                var m = matOf(files[i]);
                if (!m) continue;
                digits.push({ num: num, mat: m, w: m.cols });
            }
            digits.sort(function (a, b) { return b.w - a.w; });
        } catch (e) { }
        return digits;
    }

    function readNumber(frame, region) {
        var votes = {};
        var lastText = null;
        for (var attempt = 0; attempt < 3; attempt++) {
            try {
                var ro = RecognitionObject.Ocr(region.x, region.y, region.width, region.height);
                ro.threshold = 0.85;
                var list = toArray(frame.findMulti(ro));
                for (var i = 0; i < list.length; i++) {
                    var t = normNumber(list[i].text);
                    if (!t) continue;
                    lastText = t;
                    votes[t] = (votes[t] || 0) + 1;
                    if (votes[t] >= 2) return parseInt(t, 10);
                }
            } catch (e) { }
            try { sleep(10); } catch (e2) { }
        }
        // 只读到一次也先用（小字号数字常常凑不出两次一致）
        if (lastText !== null) return parseInt(lastText, 10);

        // OCR 全失败 → 用数字模板兜底
        var ds = loadDigits();
        for (var d = 0; d < ds.length; d++) {
            try {
                var mro = RecognitionObject.TemplateMatch(ds[d].mat,
                    region.x - 4, region.y - 5, region.width + 8, region.height + 10);
                mro.threshold = 0.8;
                var r = frame.find(mro);
                if (r.isExist()) return ds[d].num;
            } catch (e3) { }
        }
        return -1;
    }

    // ---------- 背包操作 ----------
    var uiCache = {};
    function uiMat(name) {
        if (uiCache[name]) return uiCache[name];
        try {
            var m = file.readImageMatSync("assets/ui/" + name + ".png");
            if (!m || m.empty()) return null;
            uiCache[name] = m;
            return m;
        } catch (e) { return null; }
    }

    function isBagOpen(frame) {
        var m = uiMat("Bagpack");
        if (!m) return true; // 没模板就不卡这一步
        try {
            var ro = RecognitionObject.TemplateMatch(m, 58, 31, 38, 38);
            ro.threshold = 0.85;
            var r = frame.find(ro);
            return !!(r && r.isExist());
        } catch (e) { return true; }
    }

    async function openBag() {
        await genshin.returnMainUi();
        await sleep(450);
        for (var i = 0; i < 3; i++) {
            keyPress("B");
            await sleep(1100);
            var f = captureGameRegion();
            var okOpen = isBagOpen(f);
            disposeFrame(f);
            if (okOpen) return true;
            log.warn("没识别到背包界面，重试第 {0} 次", i + 1);
        }
        return false;
    }

    async function closeBag() {
        try { keyPress("ESCAPE"); } catch (e) { }
        await sleep(600);
        try { await genshin.returnMainUi(); } catch (e2) { }
    }

    async function clickTab(tab) {
        var t = TABS[tab];
        if (!t) return;
        var iconName = tab === "Materials" ? "Materials" : (tab === "Food" ? "Food" : "CultivationItems");
        var m = uiMat(iconName);
        var clicked = false;
        if (m) {
            try {
                var f = captureGameRegion();
                var ro = RecognitionObject.TemplateMatch(m, t.x - 28, t.y - 28, 56, 56);
                ro.threshold = 0.85;
                var r = f.find(ro);
                if (r && r.isExist()) {
                    click(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2));
                    clicked = true;
                }
                disposeFrame(f);
            } catch (e) { }
        }
        if (!clicked) click(t.x, t.y);
        await sleep(750);
    }

    async function resetSlider() {
        try {
            moveMouseTo(1288, 124);
            await sleep(180);
            leftButtonDown();
            await sleep(280);
            leftButtonUp();
            await sleep(350);
        } catch (e) { }
    }

    async function scrollPageUp() {
        var holdX = 1050, holdY = 750;
        try {
            moveMouseTo(holdX, holdY);
            await sleep(80);
            leftButtonDown();
            await sleep(80);
            var step = 10;
            for (var d = 0; d < GEO.pageFlip; d += step) {
                moveMouseBy(0, -step);
                await sleep(5);
            }
            leftButtonUp();
            await sleep(600);
        } catch (e) {
            try { leftButtonUp(); } catch (e2) { }
            log.warn("翻页失败：{0}", String(e));
        }
    }

    function disposeFrame(f) {
        try { if (f && typeof f.Dispose === "function") f.Dispose(); } catch (e) { }
        try { if (f && typeof f.dispose === "function") f.dispose(); } catch (e2) { }
    }

    /** 在某个页签里从顶翻到底扫一遍，返回 {物品:数量} */
    async function scanTab(tab, wanted) {
        var out = {};
        var bad = [];
        if (!wanted || wanted.length === 0) return { counts: out, bad: bad, ok: true };
        await clickTab(tab);
        await resetSlider();
        await sleep(350);

        for (var page = 0; page < GEO.maxPages; page++) {
            var frame = captureGameRegion();
            var hits = 0;

            for (var i = 0; i < wanted.length; i++) {
                var name = wanted[i];
                if (out.hasOwnProperty(name)) continue;
                var info = iconOf(name);
                if (!info) continue;
                var m = matOf(info.path);
                if (!m) continue;
                var found = -1;
                try {
                    var ro = RecognitionObject.TemplateMatch(m, GEO.startX, GEO.startY, GEO.gridW, GEO.gridH);
                    ro.threshold = 0.8;
                    var r = frame.find(ro);
                    if (r && r.isExist() && r.x > 0 && r.y > 0) {
                        var reg = {
                            x: r.x + GEO.countDX, y: r.y + GEO.countDY,
                            width: GEO.countW, height: GEO.countH
                        };
                        found = readNumber(frame, reg);
                    }
                } catch (e) {
                    log.warn("匹配 {0} 失败：{1}", name, String(e));
                }
                if (found >= 0) {
                    out[name] = found;
                    hits++;
                } else if (!bad.hasOwnProperty(name)) {
                    // 图标对上了，但数字没读出来：算「没读出」
                    bad[name] = true;
                }
            }

            if (hits > 0) log.info("  [{0}] 第 {1} 页识别到 {2} 种（累计 {3}/{4}）",
                tab, page + 1, hits, Object.keys(out).length, wanted.length);

            var allDone = true;
            for (var w = 0; w < wanted.length; w++) {
                if (!out.hasOwnProperty(wanted[w])) { allDone = false; break; }
            }
            if (allDone) { disposeFrame(frame); log.info("  [{0}] 全部找到，共 {1} 页", tab, page + 1); break; }

            // 翻页前留两块画面，翻完比对：两块都没变才判「到底」
            var crops = [];
            try {
                crops.push({ mat: frame.DeriveCrop(200, 150, 500, 80).SrcMat, x: 200, y: 150, w: 500, h: 80 });
                crops.push({ mat: frame.DeriveCrop(700, 700, 500, 80).SrcMat, x: 700, y: 700, w: 500, h: 80 });
            } catch (e4) { crops = []; }

            await scrollPageUp();
            await sleep(350);

            var sameCount = 0;
            var f2 = null;
            try {
                f2 = captureGameRegion();
                for (var c = 0; c < crops.length; c++) {
                    try {
                        var mro = RecognitionObject.TemplateMatch(crops[c].mat,
                            crops[c].x - 1, crops[c].y - 1, crops[c].w + 2, crops[c].h + 2);
                        mro.threshold = 0.97;
                        var cmp = f2.find(mro);
                        if (cmp && cmp.isExist()) sameCount++;
                    } catch (e6) { }
                }
            } catch (e5) {
            } finally { disposeFrame(f2); }

            disposeFrame(frame);
            if (crops.length > 0 && sameCount >= crops.length) {
                log.info("  [{0}] 已到背包末页（共 {1} 页）", tab, page + 1);
                break;
            }
        }
        var badList = [];
        for (var bk in bad) if (bad.hasOwnProperty(bk)) badList.push(bk);
        return { counts: out, bad: badList, ok: true };
    }

    /**
     * @param {string[]} items 需要读数的物品
     * @param {function(string):string} hintTab 返回首选页签
     */
    async function countMissing(items, hintTab) {
        var result = {};
        var bad = [];
        var badSet = {};
        function markBad(n) { if (!badSet[n]) { badSet[n] = true; bad.push(n); } }
        if (!items || items.length === 0) return { counts: result, bad: bad, ok: true };

        // 先按页签分组（优先按图标库里的分类页签，其次用调用方提示）
        var groups = { Materials: [], CharacterDevelopmentItems: [], Food: [] };
        for (var i = 0; i < items.length; i++) {
            var nm = items[i];
            var info = iconOf(nm);
            if (!info) {
                log.info("图标库里没有「{0}」（数量读不出，相关路线不跑）", nm);
                markBad(nm);
                continue;
            }
            var tab = info.tab || (hintTab && hintTab(nm)) || "Materials";
            if (!groups[tab]) tab = "Materials";
            groups[tab].push(nm);
        }

        var opened = false;
        try { opened = await openBag(); }
        catch (e) { log.warn("打开背包失败：{0}", String(e)); for (var b0 = 0; b0 < items.length; b0++) markBad(items[b0]); return { counts: result, bad: bad, ok: false }; }
        if (!opened) {
            log.warn("连续 3 次没打开背包，本次跳过图标扫描");
            for (var b1 = 0; b1 < items.length; b1++) markBad(items[b1]);
            return { counts: result, bad: bad, ok: false };
        }

        var okAll = true;
        for (var t = 0; t < 3; t++) {
            var key = ["Materials", "CharacterDevelopmentItems", "Food"][t];
            var wanted = groups[key];
            if (!wanted.length) continue;
            try {
                var scan = await scanTab(key, wanted);
                for (var g in scan.counts) {
                    if (!scan.counts.hasOwnProperty(g)) continue;
                    if (scan.counts[g] >= 0) result[g] = scan.counts[g];
                }
                for (var bidx = 0; bidx < scan.bad.length; bidx++) markBad(scan.bad[bidx]);
                // 整页扫完了都没见到 = 背包里没有，记 0
                for (var wi = 0; wi < wanted.length; wi++) {
                    var wn = wanted[wi];
                    if (!result.hasOwnProperty(wn) && !badSet[wn]) result[wn] = 0;
                }
            } catch (e2) {
                if (String(e2).indexOf("cancel") >= 0 || String(e2).indexOf("Cancel") >= 0) throw e2;
                log.warn("扫描 {0} 失败：{1}", key, String(e2));
                okAll = false;
                for (var w2 = 0; w2 < wanted.length; w2++) markBad(wanted[w2]);
            }
        }

        await closeBag();
        return { counts: result, bad: bad, ok: okAll };
    }

    /** 图标库里全部物品名（用于生成整包清单） */
    function allNames() {
        var idx = buildIndex();
        var out = [];
        for (var k in idx) if (idx.hasOwnProperty(k)) out.push(k);
        return out;
    }

    return { countMissing: countMissing, ensureIcons: ensureIcons, allNames: allNames, geo: GEO, tabs: TABS };
})();
