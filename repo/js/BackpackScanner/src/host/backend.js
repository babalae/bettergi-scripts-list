import { dispose, matSize, readBgr } from "./frame.js";
import { initOpenCvBackend } from "./opencv.js";
import { parseCatalog } from "../vision/catalog.js";
import { createTemplateMatcher } from "../vision/digits.js";

function readImage(adapter, path, colorType = 2) {
    const mat = adapter.readMat(path);
    try {
        const size = matSize(mat), bgr = readBgr(mat);
        let data = bgr;
        if (colorType === 0) {
            data = new Uint8Array(size.width * size.height);
            for (let i = 0; i < data.length; i++) data[i] = bgr[i * 3];
        }
        return { ...size, colorType, data };
    } finally { dispose(mat); }
}

export function createSessionBackend(adapter, json, ownedFoods, mode) {
    const options = { ownedFoods, assetRoot: adapter.assetRoot };
    function pureJs() {
        const { grayAtlas, bgrAtlas } = json.meta;
        const catalog = parseCatalog(json, readImage(adapter, grayAtlas.path, 0), readImage(adapter, bgrAtlas.path), options);
        const templates = kind => Object.fromEntries(Array.from({ length: 10 }, (_, i) =>
            [i, readImage(adapter, "digits/" + kind + "/" + i + ".png")]));
        return { name: "js", catalog, digitMatcher: createTemplateMatcher(templates("item")),
            currencyMatcher: createTemplateMatcher({ ...templates("currency"), plus: readImage(adapter, "digits/currency/primogem-plus.png") }) };
    }

    let active;
    function fallback(reason) {
        adapter.warn("OpenCvSharp 降级到纯 JS：" + (reason.message || String(reason)));
        active?.dispose?.();
        active = pureJs();
        return active;
    }
    if (mode !== "js") {
        const catalog = parseCatalog(json, null, null, { ...options, native: true });
        try { active = initOpenCvBackend(adapter, catalog); }
        catch (e) { fallback(e); }
    } else active = pureJs();

    return {
        get active() { return active; },
        fallback,
        dispose() { active?.dispose?.(); }
    };
}
