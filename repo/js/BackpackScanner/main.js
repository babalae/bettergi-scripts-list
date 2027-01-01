import { createBackpackScanner } from "./src/index.js";

// 兼容 ClearScript 传入的 .NET List<string> 与普通 JS 数组。
function readSettingList(value, fallbackWhenEmpty = false) {
    if (value == null) return undefined;
    if (Array.isArray(value)) return fallbackWhenEmpty && !value.length ? undefined : value.map(String);
    const n = value.Count ?? value.count ?? value.Length ?? value.length;
    if (typeof n === "number" && n >= 0) {
        const out = [];
        for (let i = 0; i < n; i++) out.push(String(value[i]));
        return fallbackWhenEmpty && !out.length ? undefined : out;
    }
    const out = Array.from(value, String);
    return fallbackWhenEmpty && !out.length ? undefined : out;
}

(async function main() {
    const config = typeof settings === "undefined" ? {} : settings;
    const scanner = createBackpackScanner({ account: String(config.account ?? "默认账户") });
    try {
        const result = await scanner.scan({
            pages: readSettingList(config.pages, true),
            ownedFoods: readSettingList(config.ownedFoods, false),
            debug: config.debug === true,
            historyLimit: config.historyLimit,
            watchMaterials: String(config.watchMaterials ?? ""),
            writeFiles: true,
            notify: true,
            closeBagOnExit: true
        });
        if (result.problems.length) {
            const unique = [...new Set(result.problems)];
            const summary = unique.slice(0, 3).join("；") + (unique.length > 3 ? ` 等 ${unique.length} 项` : "");
            log.warn("背包扫描提示：" + summary + "（详见 扫描结果.txt）");
        }
        if (!result.ok && !result.pages.length) log.error("背包扫描未启动或未完成");
    } catch (e) {
        log.error("BackpackScanner：" + (e.message || String(e)));
    } finally { await scanner.dispose(); }
})();
