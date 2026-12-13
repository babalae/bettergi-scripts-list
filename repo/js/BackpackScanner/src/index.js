import { CURRENCY, REPORT_TABS, TAB_REGISTRY, tabOf } from "./config.js";
import { createHostAdapter } from "./host/adapter.js";
import { createSessionBackend } from "./host/backend.js";
import { createBagNavigation } from "./nav/bag.js";
import { scanTab } from "./pipeline/session.js";
import { createDebugWriter } from "./output/debug-writer.js";
import { buildNotifyMessage, collectWatched, formatLocalTime, parseWatchList, recordPaths, toReport, writeReports } from "./output/report.js";
import { parseCatalog } from "./vision/catalog.js";

const validModes = Object.freeze(["auto", "opencv", "js"]);

export function createBackpackScanner(config = {}) {
    const { host = globalThis, assetRoot = "assets", account = "默认账户", backend = "auto" } = config;
    if (!validModes.includes(backend)) throw Error("backend 须为 auto、opencv 或 js");
    let disposed = false, active = null, data, tabIndex;

    function context(options) {
        return createHostAdapter({ host, assetRoot, account: options.account ?? account,
            isCancelled: () => disposed || !!config.isCancelled?.() || !!options.isCancelled?.() });
    }
    function loadMetadata(adapter) {
        if (!data) data = JSON.parse(adapter.assetText("meta/catalog.json").replace(/^\ufeff/, ""));
        return data;
    }
    function resolveItemTab(name) {
        if (disposed) throw Error("BackpackScanner 已释放");
        if (CURRENCY.names.includes(name)) return CURRENCY.tab;
        if (!tabIndex) {
            const adapter = context({});
            try { tabIndex = parseCatalog(loadMetadata(adapter), null, null, { assetRoot: adapter.assetRoot, native: true }).itemTabs; }
            finally { adapter.dispose(); }
        }
        return tabIndex.get(name) ?? null;
    }

    async function execute(options, tabs, targets) {
        const adapter = context(options);
        const start = adapter.now(), startedAt = formatLocalTime(new Date(start));
        const pages = [], problems = [];
        const { writeFiles = !targets, notify = !targets, watchMaterials, debug } = options;
        const maxScreens = options.maxScreens ?? 60;
        if (!Number.isInteger(maxScreens) || maxScreens < 1 || maxScreens > 1000) throw Error("maxScreens 须为 1–1000 的整数");
        let vision, writer, bag, opened = false;
        try {
            if (tabs.length && !adapter.isCancelled()) {
                await adapter.withFrame(() => {});
                adapter.configureInput();
                vision = createSessionBackend(adapter, loadMetadata(adapter), options.ownedFoods ?? config.ownedFoods, backend);
                if (debug) {
                    try { writer = createDebugWriter(adapter, adapter.account); }
                    catch (e) { problems.push("调试目录初始化失败：" + (e.message || String(e))); }
                }
                bag = createBagNavigation(adapter);
                const { reused: bagReused } = await bag.open(options);
                opened = true;
                for (const tab of tabs) {
                    if (adapter.isCancelled()) break;
                    const page = await scanTab(adapter, bag, vision, tab, targets?.get(tab), { ...options, maxScreens, bagReused }, writer);
                    pages.push(page);
                    problems.push(...page.problems);
                }
            }
        } catch (e) {
            if (!adapter.isCancelled()) problems.push(e.message || String(e));
        } finally {
            try {
                if (opened && options.closeBagOnExit && !adapter.isCancelled()) {
                    try { await bag.close(); }
                    catch (e) { if (!adapter.isCancelled()) problems.push("关闭背包失败：" + (e.message || String(e))); }
                }
            } finally {
                try { vision?.dispose(); } finally { adapter.dispose(); }
            }
        }
        const cancelled = adapter.isCancelled();
        if (cancelled) problems.push("扫描已取消");
        const elapsedMs = adapter.now() - start;
        const report = toReport(pages, { startedAt, elapsedMs, problems });
        const watched = collectWatched(report, parseWatchList(watchMaterials));
        let outputWritten = false;
        const paths = recordPaths(adapter.account);
        if (writeFiles && pages.length && !cancelled) {
            try {
                adapter.makeDir(paths.root);
                const write = await writeReports(adapter, adapter.account, report, watched,
                    { historyLimit: options.historyLimit ?? config.historyLimit });
                outputWritten = write.resultWritten;
                problems.push(...write.problems);
            } catch (e) { problems.push("结果写入失败：" + (e.message || String(e))); }
        }
        if (notify && pages.length && !cancelled) {
            const stats = report.摘要.map(s => s.page + " " + s.count + " 种").join("，");
            try { adapter.notify(buildNotifyMessage("背包扫描完成\n" + stats, watched)); }
            catch (e) { problems.push("通知失败：" + (e.message || String(e))); }
        }
        if (!targets || debug || problems.length) {
            adapter.info("背包扫描 " + elapsedMs + "ms（后端=" + (vision?.active.name ?? "none")
                + "，识别=" + adapter.stats.recognitionMs + "ms，截图=" + adapter.stats.captureMs
                + "ms），识别 " + adapter.stats.pages + " 屏，截图 " + adapter.stats.captures + " 次");
        }
        const tabStatus = Object.fromEntries(tabs.map(tab => [tab, pages.find(p => p.tab === tab)?.coverage ?? (cancelled ? "cancelled" : "failed")]));
        return { ok: !problems.length, elapsedMs, backend: vision?.active.name ?? null, tabStatus, pages, problems,
            report, outputWritten, runDir: writeFiles ? paths.root : null, debugDir: writer?.dir ?? null, stats: adapter.stats };
    }

    function start(task) {
        if (disposed) throw Error("BackpackScanner 已释放");
        if (active) throw Error("此扫描器已有运行中的任务");
        active = Promise.resolve().then(task);
        const done = () => { active = null; };
        active.then(done, done);
        return active;
    }
    function scan(options = {}) {
        const pages = options.pages ?? REPORT_TABS;
        if (!Array.isArray(pages)) throw Error("pages 须为数组");
        const tabs = [...new Set(pages.map(tabOf))];
        const invalid = tabs.find(tab => !Object.prototype.hasOwnProperty.call(TAB_REGISTRY, tab));
        if (invalid !== undefined) throw Error("未知页签：" + invalid);
        return start(() => execute(options, tabs));
    }
    function scanTargets(options = {}) {
        return start(async () => {
            const names = Array.isArray(options.items) ? [...new Set(options.items.map(n => String(n ?? "").trim()).filter(Boolean))] : [];
            const targets = new Map(), tabByName = new Map(), problems = [];
            if (!names.length) problems.push("items 为空或不是数组");
            for (const name of names) {
                const tab = resolveItemTab(name);
                tabByName.set(name, tab);
                if (!tab) { problems.push("名单里没有这个物品：" + name); continue; }
                if (!targets.has(tab)) targets.set(tab, []);
                targets.get(tab).push(name);
            }
            const result = await execute({ requireTrustedCount: true, ...options }, [...targets.keys()], targets);
            const found = new Map(result.pages.flatMap(p => p.items.map(i => [i.name, i])));
            const items = Object.fromEntries(names.map(name => {
                const item = found.get(name), tab = tabByName.get(name);
                return [name, { status: item?.state ?? "unknown", count: item?.count ?? null, tab,
                    ...(item?.state === "found" && item.confidence !== undefined ? { confidence: item.confidence } : {}),
                    ...(item?.state !== "found" && item?.state !== "absent" ? { reason: item?.reason ?? (tab ? "缺少可信扫描证据" : "名单未收录") } : {}) }];
            }));
            problems.push(...result.problems);
            for (const p of result.pages) for (const d of p.duplicates) {
                if (tabByName.has(d.name)) problems.push("物品「" + d.name + "」在背包内出现 " + d.spots.length + " 个物理格");
            }
            return { ok: !problems.length, elapsedMs: result.elapsedMs, backend: result.backend, tabStatus: result.tabStatus, items, problems };
        });
    }
    return { scan, scanTargets, resolveItemTab, dispose() { disposed = true; return active?.then(() => {}, () => {}); } };
}
