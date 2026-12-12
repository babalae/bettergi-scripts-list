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
     * 一次性识别多个物品的数量（材料/养成道具/食物三个页签）
     * @param {string[]} itemNames
     * @param {string[]} [screens] 只扫指定页签；不传则三个页签都扫
     * @returns {Promise<Object>} { 物品名: 数量 }
     */
    async function counts(itemNames, screens) {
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

        // 默认三个页签都扫；调用方知道物品在哪一页时，可以只传一个页签，省时间
        var useScreens = (screens && screens.length > 0)
            ? screens
            : ["Materials", "CharacterDevelopmentItems", "Food"];
        for (var s = 0; s < useScreens.length && pending.length > 0; s++) {
            var plain = await runScreen(useScreens[s], pending);
            if (!plain) break;
            var hit = [];
            for (var k in plain) {
                var v = plain[k];
                var nv = (typeof v === "number") ? v : parseInt(v, 10);
                raw[k] = isNaN(nv) ? -2 : nv;
                hit.push(k);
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
        norm: norm,
        safe: safe
    };
})();
