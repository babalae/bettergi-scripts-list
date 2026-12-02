import { CURRENCY, tabOf } from "../config.js";
import { readCount } from "./digits.js";

// 只在贵重道具页使用加号定位货币，定位失败保留两项未知。
export function readCurrency(tab, frame, matcher, options = {}) {
    if (tabOf(tab) !== CURRENCY.tab) return { items: [], problems: [], anchor: null };
    const items = [], problems = [];
    const threshold = options.threshold ?? (frame?.colorTol > 0 ? 0.83 : 0.92);
    let anchor = null;
    try {
        const hits = matcher.find(frame, CURRENCY.search, { threshold: 0.85, ids: ["plus"] });
        for (const h of hits) if (h.score >= 0.85 && (!anchor || h.score > anchor.score)) anchor = h;
    } catch (e) {
        problems.push("原石加号读取异常：" + (e.message || String(e)));
    }
    if (!anchor) problems.push("原石/摩拉定位失败");
    for (const [i, name] of CURRENCY.names.entries()) {
        const [left, right] = CURRENCY.offsets[i];
        const result = anchor ? readCount(frame, { x: anchor.x + left, y: 1007, w: right - left + 1, h: 26 },
            matcher, { maxDigits: 12, maxGapPx: 6, ...options, threshold, checkInk: false })
            : { count: null, countOk: false };
        if (anchor && !result.countOk) problems.push(name + " 读取失败：" + result.countReason);
        items.push({ name, ...result, method: "currency" });
    }
    return { items, problems, anchor };
}
