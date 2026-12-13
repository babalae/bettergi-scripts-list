import { capture1080p, dispose, scope } from "./frame.js";

export function createHostAdapter({ host: api = globalThis, assetRoot = "assets", account = "默认账户", isCancelled = () => false } = {}) {
    const assets = String(assetRoot).replace(/\/+$/, "");
    if (!assets) throw Error("assetRoot 不能为空");
    const globals = api;
    const token = globals.dispatcher?.getLinkedCancellationToken?.();
    const cv = globals.OpenCvSharp?.OpenCvSharp ?? globals.OpenCvSharp;
    const resources = scope(), uiTemplates = new Map();
    const stats = { captures: 0, captureMs: 0, pages: 0, recognitionMs: 0, turns: 0, settleSamples: 0, scrollTicks: 0, slowTurns: 0 };
    const now = globals.now ?? Date.now;
    const cancelled = () => isCancelled() || !!(token?.isCancellationRequested ?? token?.IsCancellationRequested);
    function checkCancelled() {
        if (cancelled()) throw Error("扫描已取消");
    }
    const pause = async ms => {
        checkCancelled();
        await globals.sleep(ms);
        checkCancelled();
    };
    const grab = () => {
        checkCancelled();
        const start = now();
        try { const frame = capture1080p(globals); stats.captures++; return frame; }
        finally { stats.captureMs += now() - start; }
    };
    async function withFrame(fn) {
        const frame = grab();
        try { return await fn(frame); }
        finally { frame.dispose(); }
    }
    const file = globals.file;
    const assetPath = path => assets + "/" + path;
    function readText(path) {
        try {
            if (!file.isExists(path)) return { state: "missing" };
            const text = file.readTextSync(path);
            return typeof text === "string" && text.length ? { state: "ok", text } : { state: "error" };
        } catch (e) { return { state: "error", reason: e.message || String(e) }; }
    }
    function assetText(path) {
        const result = readText(assetPath(path));
        if (result.state !== "ok") throw Error("资产读取失败：" + assetPath(path));
        return result.text;
    }
    function readMat(path) {
        const mat = file.readImageMatSync(assetPath(path));
        if (!mat || mat.Empty?.() || mat.empty?.()) {
            dispose(mat);
            throw Error("图像资产读取失败：" + assetPath(path));
        }
        return mat;
    }
    // ClearScript 的 HostMethod 不是 JS Function，禁止提取后用 .call()，统一直接成员调用。
    function createTemplateRo(mat, rect) {
        const RO = globals.RecognitionObject;
        return typeof RO.TemplateMatch === "function"
            ? RO.TemplateMatch(mat, rect.x, rect.y, rect.w, rect.h)
            : RO.templateMatch(mat, rect.x, rect.y, rect.w, rect.h);
    }
    function createOcrRo(rect) {
        const RO = globals.RecognitionObject;
        if (!RO) return null;
        if (typeof RO.Ocr === "function") return RO.Ocr(rect.x, rect.y, rect.w, rect.h);
        if (typeof RO.ocr === "function") return RO.ocr(rect.x, rect.y, rect.w, rect.h);
        return null;
    }
    function findInRegion(region, ro) {
        return typeof region.find === "function" ? region.find(ro) : region.Find(ro);
    }
    function regionExists(hit) {
        if (!hit) return false;
        if (typeof hit.isExist === "function") return !!hit.isExist();
        if (typeof hit.IsExist === "function") return !!hit.IsExist();
        return false;
    }

    function locate(frame, path, rect, threshold, mode) {
        const key = `${path}|${rect.x},${rect.y},${rect.w},${rect.h}|${threshold}|${mode ?? ""}`;
        let ro = uiTemplates.get(key);
        if (!ro) {
            const mat = resources.own(readMat(path));
            ro = createTemplateRo(mat, rect);
            ro.Threshold = threshold;
            if (mode) {
                const enumVal = cv?.TemplateMatchModes?.[mode];
                try { ro.TemplateMatchMode = enumVal ?? mode; } catch { /* 忽略不支持的匹配模式赋值 */ }
            }
            if (typeof ro.initTemplate === "function") ro.initTemplate();
            else if (typeof ro.InitTemplate === "function") ro.InitTemplate();
            const grey = ro.TemplateImageGreyMat ?? ro.templateImageGreyMat;
            if (grey && grey !== mat) resources.own(grey);
            if (ro.Dispose || ro.dispose) resources.own(ro);
            uiTemplates.set(key, ro);
        }
        const hit = findInRegion(frame.region, ro);
        try {
            if (!regionExists(hit)) return null;
            return { x: hit.x ?? hit.X, y: hit.y ?? hit.Y, w: hit.width ?? hit.Width, h: hit.height ?? hit.Height,
                score: hit.matchScore ?? hit.MatchScore ?? threshold };
        } finally { if (hit !== frame.region) dispose(hit); }
    }
    function ocr(frame, rect, threshold) {
        const ro = createOcrRo(rect);
        if (!ro) return "";
        ro.Threshold = threshold;
        let hit;
        try {
            hit = findInRegion(frame.region, ro);
            return String(hit?.text ?? hit?.Text ?? "");
        } finally { if (hit !== frame.region) dispose(hit); dispose(ro); }
    }

    // 保持 globals 为调用接收者，避免 ClearScript 宿主函数脱绑；具体等待由上层导航/翻页负责。
    const callHost = (name, ...args) => globals[name](...args);
    let restore;
    return {
        globals, cv, assetRoot: assets, account, assetPath, assetText, readMat, readText, locate, ocr,
        stats, now, isCancelled: cancelled, checkCancelled, sleep: pause, capture: grab, withFrame,
        click: (x, y) => callHost("click", x, y),
        moveMouseTo: (x, y) => callHost("moveMouseTo", x, y),
        keyPress: k => callHost("keyPress", k),
        verticalScroll: d => callHost("verticalScroll", d),
        leftButtonDown: () => callHost("leftButtonDown"),
        leftButtonUp: () => callHost("leftButtonUp"),
        async returnMainUi() { await globals.genshin.returnMainUi(); },
        exists: path => file.isExists(path),
        makeDir(path) { if (!file.createDirectory(path) && !file.isExists(path)) throw Error("创建目录失败：" + path); },
        writeText: (path, text, append = false) => file.writeTextSync(path, text, append),
        writeImage: (path, mat) => file.writeImageSync(path, mat),
        configureInput() {
            const prev = globals.getGameMetrics?.();
            if (prev && globals.setGameMetrics) restore = () => globals.setGameMetrics(prev[0], prev[1], prev[2]);
            globals.setGameMetrics?.(1920, 1080, 1);
        },
        warn(text) { globals.log?.warn?.(text); },
        info(text) { globals.log?.info?.(text); },
        notify(text) { globals.notification?.send?.(text); },
        dispose() { try { resources.dispose(); } finally { if (restore) restore(); } }
    };
}
