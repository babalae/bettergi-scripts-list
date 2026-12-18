/**
 * 物品 -> 背包页签 映射
 * 来源：assets/page_map/item_page_map.json（预生成，运行时不读取图片模板）
 * 页签名：Materials / CharacterDevelopmentItems / Food
 */
var ItemPageMap = (function () {
    var data = null;

    function load() {
        if (data) return data;
        data = { items: {}, screens: {} };
        try {
            var raw = file.readTextSync("assets/page_map/item_page_map.json");
            var obj = JSON.parse(String(raw || "{}"));
            if (obj && obj.items && typeof obj.items === "object") data.items = obj.items;
            if (obj && obj.screens && typeof obj.screens === "object") data.screens = obj.screens;
        } catch (e) {
            log.warn("物品页签映射读取失败：{0}", String(e));
        }
        return data;
    }

    function screenOf(name) {
        var n = String(name || "").trim();
        if (!n) return "";
        var d = load();
        return d.items[n] || "";
    }

    function namesForScreen(screen) {
        var d = load();
        var list = d.screens[screen];
        return (list && typeof list.length === "number") ? list : [];
    }

    function pageLabel(screen) {
        if (screen === "Materials") return "材料";
        if (screen === "CharacterDevelopmentItems") return "养成道具";
        if (screen === "Food") return "食物";
        return screen;
    }

    return {
        screenOf: screenOf,
        namesForScreen: namesForScreen,
        pageLabel: pageLabel
    };
})();
