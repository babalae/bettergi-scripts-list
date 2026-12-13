// 保留旧版行头、空行、缩进、乘号和历史段落格式。
export function formatLocalTime(date = new Date()) {
    const pad = n => String(n).padStart(2, "0");
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate())
        + " " + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
}

function position(previous, next) {
    return (previous ? "「" + previous + "」后" : "最前") + (next ? "，「" + next + "」前" : "，最后");
}

export function toReport(scan, { startedAt = formatLocalTime(), elapsedMs = 0, problems = [] } = {}) {
    const 分类 = {}, 摘要 = [], 异常重复 = [], 未识别 = [];
    for (const p of scan) {
        const visible = p.items.filter(i => p.mode !== "sparse" || i.observed || i.name === "原石" || i.name === "摩拉");
        分类[p.page] = visible.map(i => ({
            材料: i.name, 数量: i.count, 本次识别到: i.observed,
            首次序号: i.observed && i.location ? i.location.screen * 32 + i.location.row * 8 + i.location.col - 1 : Number.MAX_SAFE_INTEGER
        }));
        摘要.push({ page: p.page, count: visible.filter(i => i.observed).length, total: p.items.length });
        for (const d of p.duplicates) 异常重复.push({
            物品: d.name, 出现次数: d.spots.length,
            位置: d.spots.map(s => ({ 页签: p.page, 数量: s.count, 位于: position(s.previous, s.next) }))
        });
        if (p.mode === "full") for (const u of p.unidentified) 未识别.push({
            分类: p.page, 屏: u.screen, 行: u.row, 列: u.col, y0: u.y0, 前一物品: u.previous, 后一物品: u.next,
            数量: u.count, 类型: "不确定", 原因码: u.reason
        });
    }
    return {
        扫描时间: startedAt, 耗时秒: Math.round(elapsedMs / 100) / 10, 摘要, 异常重复, 异常未识别: 未识别,
        分类, 未识别, 问题: [...problems, ...scan.flatMap(p => p.warnings)]
    };
}

const quantity = value => value === null ? "?" : String(value);

export function buildTextReport(out, watched = []) {
    const lines = ["背包扫描结果", "==============", "时间：" + out.扫描时间 + "   耗时：" + out.耗时秒 + "s", ""];
    if (watched.length) {
        lines.push("关注材料：");
        for (const w of watched) lines.push("  " + w.name + " ×" + (w.found ? quantity(w.count) : "未扫到"));
        lines.push("");
    }
    if (out.异常未识别.length) {
        lines.push("这些格子物品未能成功识别，可能是模板库尚未包含它们，请更新脚本或等待作者更新：", "  「未识别」");
        for (const u of out.异常未识别) lines.push("      " + u.分类 + "：" + position(u.前一物品, u.后一物品) + " ×" + quantity(u.数量));
        lines.push("");
    }
    if (out.异常重复.length) {
        lines.push("【异常重复】" + out.异常重复.length + " 组，同一物品在背包内出现多次，可能存在脚本未收录物品导致误识别，请更新脚本或等待作者更新：");
        for (const d of out.异常重复) {
            lines.push("  " + d.物品 + " ×" + d.出现次数);
            for (const s of d.位置) lines.push("      " + s.页签 + "：" + s.位于 + (s.数量 === null ? "" : " ×" + s.数量));
        }
        lines.push("");
    }
    lines.push("统计：");
    for (const s of out.摘要) lines.push("  " + s.page + "  " + s.count + " 种");
    lines.push("");
    if (out.问题.length) {
        lines.push("【问题】" + out.问题.length + " 条");
        for (const reason of out.问题.slice(0, 30)) lines.push("  · " + reason);
        lines.push("");
    }
    for (const [page, items] of Object.entries(out.分类)) {
        const { count, total } = out.摘要.find(s => s.page === page);
        lines.push("【" + page + "】" + count + "/" + total + " 种");
        for (const item of items) lines.push("  " + item.材料 + " ×" + quantity(item.数量));
        lines.push("");
    }
    return lines.join("\n");
}

const HISTORY_HEADER = /^===== 第 (\d+) 次 · (.*) · 耗时 ([\d.]+)s =====$/;
export const DEFAULT_HISTORY_LIMIT = 30;

export function parseHistoryLimit(value) {
    const input = typeof value === "string" ? value.trim() : value;
    if (input == null || input === "") return { limit: DEFAULT_HISTORY_LIMIT, valid: true };
    const limit = typeof input === "string" && /^\d+$/.test(input) ? Number(input) : input;
    const valid = Number.isSafeInteger(limit) && limit >= 1;
    return { limit: valid ? limit : DEFAULT_HISTORY_LIMIT, valid };
}

export function buildHistoryEntry(out) {
    return { time: out.扫描时间, cost: out.耗时秒, body: buildTextReport(out) };
}

export function mergeHistory(oldText, entry, maxEntries = DEFAULT_HISTORY_LIMIT) {
    if (typeof oldText !== "string") throw Error("历史读取失败");
    const entries = [];
    let current;
    for (const line of oldText.replace(/^\ufeff/, "").split(/\r?\n/)) {
        const match = HISTORY_HEADER.exec(line);
        if (match) {
            current = { time: match[2], cost: match[3], lines: [] };
            entries.push(current);
        } else if (current) current.lines.push(line);
        else if (line.trim()) throw Error("旧历史段落头格式无效");
    }
    const all = [entry, ...entries.map(e => ({ time: e.time, cost: e.cost, body: e.lines.join("\n").replace(/\n+$/, "") }))]
        .slice(0, parseHistoryLimit(maxEntries).limit);
    return all.map((e, i) => "===== 第 " + (all.length - i) + " 次 · " + e.time + " · 耗时 " + e.cost
        + "s =====\n" + e.body).join("\n\n") + "\n";
}

export function parseWatchList(text) {
    return [...new Set(String(text ?? "").split(/[，,、;；\n\r]+/).map(s => s.trim()).filter(Boolean))];
}

export function collectWatched(out, watchList) {
    const qty = new Map();
    for (const item of Object.values(out.分类).flat()) if (!qty.has(item.材料)) qty.set(item.材料, item.数量);
    return watchList.map(name => ({ name, count: qty.get(name) ?? null, found: qty.has(name) }));
}

export function buildNotifyMessage(statsText, watched = []) {
    if (!statsText) return null;
    const lines = [statsText];
    if (watched.length) {
        lines.push("扫描到关注物品数量如下：");
        let omitted = 0;
        for (const w of watched) {
            const line = w.name + "×" + (w.found ? quantity(w.count) : "未扫到");
            if (lines.join("\n").length + line.length + 1 > 480) omitted++;
            else lines.push(line);
        }
        if (omitted) lines.push("（还有 " + omitted + " 项未显示）");
    }
    return lines.join("\n");
}

export function recordPaths(account) {
    let name = String(account ?? "").trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, "")
        .replace(/^[. ]+|[. ]+$/g, "").slice(0, 40).replace(/[. ]+$/, "");
    if (/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(name)) name = "";
    const root = name ? "record/" + name : "record";
    return { root, result: root + "/扫描结果.txt", history: root + "/扫描结果历史记录.txt" };
}

// 适配器用 missing 区分新账户和读取失败。可提供 withLock 串行化同账户更新。
export async function writeReports(io, account, out, watched = [], options = {}) {
    const paths = recordPaths(account);
    const input = options?.historyLimit;
    const limitInfo = parseHistoryLimit(input);
    if (!limitInfo.valid) {
        const type = typeof input;
        const display = type === "string" ? JSON.stringify(input)
            : type === "object" || type === "function" ? "[" + type + "]" : String(input);
        io.warn?.("历史记录保留上限 " + display + " 无效，须为正整数，已按默认 " + DEFAULT_HISTORY_LIMIT + " 次处理");
    }
    const update = async () => {
        const problems = [];
        const write = async (path, text) => {
            try {
                if (await io.writeText(path, text) === false) throw Error("写入返回失败");
                return true;
            } catch (e) {
                problems.push(path + " 写入失败：" + (e.message || String(e)));
                return false;
            }
        };
        const resultWritten = await write(paths.result, buildTextReport(out, watched));
        let historyWritten = false;
        try {
            const old = await io.readText(paths.history);
            const text = old?.state === "missing" ? "" : old?.state === "ok" ? old.text
                : typeof old === "string" && old.length > 0 ? old : null;
            const history = mergeHistory(text, buildHistoryEntry(out), limitInfo.limit);
            historyWritten = await write(paths.history, history);
        } catch (e) {
            problems.push(paths.history + " 未更新：" + (e.message || String(e)));
        }
        return { paths, resultWritten, historyWritten, problems, historyLimit: limitInfo.limit };
    };
    return io.withLock ? io.withLock(paths.root, update) : update();
}
