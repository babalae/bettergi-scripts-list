/**
 * 物品名库（纯文本，不含图片模板）
 * 来源：assets/item_names.json，由原图标库的文件名整理而来。
 * 用途：拾取 OCR 兜底、背包清单；数量识别交给 BGI 本体 CountInventoryItem。
 */
var ItemNames = (function () {
    var cache = null;

    function all() {
        if (cache) return cache;
        cache = [];
        try {
            var raw = file.readTextSync("assets/item_names.json");
            var arr = JSON.parse(String(raw || "[]"));
            if (arr && typeof arr.length === "number") {
                var seen = {};
                for (var i = 0; i < arr.length; i++) {
                    var n = String(arr[i] || "").trim();
                    if (!n || seen[n]) continue;
                    seen[n] = true;
                    cache.push(n);
                }
            }
        } catch (e) {
            log.warn("物品名库读取失败：{0}", String(e));
        }
        return cache;
    }

    return { all: all };
})();
