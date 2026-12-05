/**
 * 背包数量识别封装：调用 BetterGI 内置独立任务 CountInventoryItem。
 * 返回 { 物品名: 数量 }，-1 表示背包里没找到，-2 表示找到了但数字没识别出来。
 */
var Inv = (function () {
    // 路线文件夹名与背包物品名不一致的做一次映射
    var RENAME = {
        "晶蝶": "晶核",
        "「冷鲜肉」": "冷鲜肉"
    };

    function norm(name) { return RENAME[name] || name; }

    function toPlain(obj) {
        var o = {};
        if (!obj) return o;
        try {
            var ks = Object.keys(obj);
            for (var i = 0; i < ks.length; i++) o[ks[i]] = obj[ks[i]];
            return o;
        } catch (e) { /* 继续走兜底 */ }
        try {
            for (var k in obj) o[k] = obj[k];
        } catch (e2) { }
        return o;
    }

    async function runScreen(screen, names) {
        var res = await dispatcher.runTask(new SoloTask("CountInventoryItem", {
            gridScreenName: screen,
            itemNames: names
        }));
        return toPlain(res);
    }

    /**
     * 一次性识别多个物品的数量（会自动切换 材料/食物 两个分类）
     * @param {string[]} itemNames
     * @returns {Promise<Object>} { 物品名: 数量 }
     */
    async function counts(itemNames) {
        var result = {};
        if (!itemNames || itemNames.length === 0) return result;

        var raw = {};
        var pending = [];
        var origOf = {};
        for (var i = 0; i < itemNames.length; i++) {
            var nm = norm(itemNames[i]);
            origOf[nm] = itemNames[i];
            pending.push(nm);
        }

        // 背包三个标签页都要扫：材料（采集物/食材）、养成道具（怪物掉落/角色培养）、食物
        var screens = ["Materials", "CharacterDevelopmentItems", "Food"];
        for (var s = 0; s < screens.length && pending.length > 0; s++) {
            var plain = await runScreen(screens[s], pending);
            if (!plain) break;
            var hit = [];
            for (var k in plain) {
                var v = plain[k];
                var nv = (typeof v === "number") ? v : parseInt(v, 10);
                if (isNaN(nv)) nv = -2;
                // 只有真正读到数量（>=0）才算命中；-1=这页没有，留到下一页继续找
                if (nv >= 0) {
                    raw[k] = nv;
                    hit.push(k);
                } else if (!raw.hasOwnProperty(k)) {
                    raw[k] = nv;
                }
            }
            pending = pending.filter(function (n) { return hit.indexOf(n) < 0; });
        }

        for (var j = 0; j < itemNames.length; j++) {
            var key = norm(itemNames[j]);
            result[itemNames[j]] = raw.hasOwnProperty(key) ? raw[key] : -1;
        }
        return result;
    }

    /** 单个物品数量 */
    async function countOne(name) {
        var r = await counts([name]);
        return r[name];
    }

    /** 把 <0 的异常值统一按 0 处理，方便做加减 */
    function safe(v) { return (typeof v === "number" && v > 0) ? v : 0; }

    return {
        counts: counts,
        countOne: countOne,
        safe: safe
    };
})();
