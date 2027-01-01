import { TAB_REGISTRY } from "../config.js";
import { downGray10From30, normalizeVector } from "./features.js";

const FAMILY_TAB = Object.freeze({
    threeVariant: "食物", twin: "食物", sameShape: Object.freeze(["材料", "食物"]), starTier: "养成道具", pointColor: "养成道具", potionColor: "食物"
});

function requireCatalog(condition, label) {
    if (!condition) throw Error("catalog.json 无效：" + label);
}

function checkAtlas(meta, image, colorType, width) {
    requireCatalog(meta?.width === width && Number.isSafeInteger(meta.height) && meta.height > 0
        && image?.width === width && image.height === meta.height && image.colorType === colorType
        && image.data?.length === width * meta.height * (colorType === 0 ? 1 : 3), "图集尺寸、类型或数据");
}

function isAssetPath(path) {
    return typeof path === "string" && /^(?:[\w-]+\/)*[\w-]+\.png$/.test(path);
}

// 每次装载独立建立索引。undefined 沿用设置默认值，空数组代表全取消。
export function parseCatalog(json, gray, bgr, { ownedFoods, assetRoot = "assets", native = false } = {}) {
    const catalog = typeof json === "string" ? JSON.parse(json.replace(/^\ufeff/, "")) : json;
    const meta = catalog?.meta;
    requireCatalog(meta?.schemaVersion === 2 && meta.tplSize?.join() === "60,60" && meta.featSize === 30
        && meta.coarseSize === 10 && meta.bgrSize === 6 && meta.hueBins === 18
        && meta.hueMinSat === 0.4 && meta.specialHueMinSat === 0.2
        && catalog.tabs && Object.keys(catalog.tabs).length === Object.keys(TAB_REGISTRY).length
        && isAssetPath(meta.grayAtlas?.path) && isAssetPath(meta.bgrAtlas?.path), "元数据");
    const grayHeight = meta.grayAtlas.height, bgrHeight = meta.bgrAtlas.height;
    requireCatalog(meta.grayAtlas.width === 900 && Number.isSafeInteger(grayHeight) && grayHeight > 0
        && meta.bgrAtlas.width === 36 && Number.isSafeInteger(bgrHeight) && bgrHeight > 0, "图集元数据");
    if (!native) {
        checkAtlas(meta.grayAtlas, gray, 0, 900);
        checkAtlas(meta.bgrAtlas, bgr, 2, 36);
    }
    const byName = new Map(), tabs = {}, usedGray = new Set(), usedBgr = new Set();
    for (const [tab, spec] of Object.entries(TAB_REGISTRY)) {
        const src = catalog.tabs[tab];
        requireCatalog(src?.mode === spec.mode && src.ordered === spec.ordered && Array.isArray(src.items)
            && meta.counts?.[tab] === src.items.length, tab);
        let lastOrder = 0;
        const items = src.items.map(t => {
            const { name, order, atlasRow, bgrRow, hist } = t;
            requireCatalog(typeof name === "string" && name.trim() && !byName.has(name)
                && Number.isSafeInteger(order) && order > lastOrder
                && Number.isSafeInteger(atlasRow) && atlasRow >= 0 && atlasRow < grayHeight && !usedGray.has(atlasRow)
                && (bgrRow === null || Number.isSafeInteger(bgrRow) && bgrRow >= 0 && bgrRow < bgrHeight && !usedBgr.has(bgrRow))
                && (hist === null || hist?.length === 18 && hist.every(v => Number.isFinite(v) && v >= 0)
                    && Math.abs(hist.reduce((sum, v) => sum + v, 0) - 1) <= 1e-4), name);
            lastOrder = order;
            usedGray.add(atlasRow);
            if (bgrRow !== null) usedBgr.add(bgrRow);
            const item = { ...t, tab };
            if (!native) {
                const values = gray.data.subarray(atlasRow * 900, (atlasRow + 1) * 900);
                item.fine = normalizeVector(values);
                item.coarse = normalizeVector(downGray10From30(values));
                item.bgr = bgrRow === null ? null : bgr.data.slice(bgrRow * 108, (bgrRow + 1) * 108);
            }
            byName.set(name, item);
            return item;
        });
        tabs[tab] = { ...spec, items };
    }
    requireCatalog(usedGray.size === grayHeight && usedBgr.size === bgrHeight, "图集行覆盖");

    const families = new Map(), twins = new Map(), decoys = new Set(), threeByBase = new Map();
    const bgrMembers = new Set();
    for (const [kind, tab] of Object.entries(FAMILY_TAB)) {
        const allowedTabs = Array.isArray(tab) ? tab : [tab];
        const group = catalog.variants?.[kind];
        requireCatalog(Array.isArray(group), kind);
        for (const f of group) {
            const n = f.variants?.length;
            requireCatalog(typeof f.base === "string" && (kind === "twin" ? n === 2
                : kind === "threeVariant" || kind === "starTier" ? n === 3 : n >= 2)
                && new Set(f.variants).size === n, kind + " " + f.base);
            if (kind === "twin") {
                const familyTab = allowedTabs[0];
                const [base, secondary] = f.variants, d = f.detail;
                requireCatalog(base === f.base && byName.get(base)?.tab === familyTab && !byName.has(secondary) && !twins.has(base)
                    && d?.region?.length === 4 && d.region.every(Number.isFinite) && d.region[2] > 0 && d.region[3] > 0
                    && ["contains", "containsAny", "notEqual", "levenshtein"].includes(d.mode)
                    && (d.mode === "levenshtein" || f.variants.includes(d.positive) && f.variants.includes(d.negative)), f.base);
                twins.set(base, f);
                byName.set(secondary, { name: secondary, order: null, tab: familyTab });
                continue;
            }
            const familyTab = byName.get(f.variants[0])?.tab;
            requireCatalog(allowedTabs.includes(familyTab), kind + " " + f.base);
            if (kind === "threeVariant") {
                requireCatalog(!threeByBase.has(f.base) && f.variants.join() === ["奇怪的" + f.base, f.base, "美味的" + f.base].join(), f.base);
                threeByBase.set(f.base, f);
                decoys.add(f.variants[0]); decoys.add(f.variants[2]);
            }
            if (kind === "pointColor" || kind === "potionColor") {
                requireCatalog(Number.isFinite(f.dy) && Number.isFinite(f.tolerance) && f.colors?.length === n
                    && f.colors.every(c => Number.isFinite(c.hue) && (kind !== "potionColor" || Number.isFinite(c.sat))), f.base);
            }
            for (const name of f.variants) {
                const item = byName.get(name);
                requireCatalog(item?.tab === familyTab && item.atlasRow !== undefined && !families.has(name), name);
                if (kind === "threeVariant" || kind === "sameShape") {
                    requireCatalog(item.bgrRow !== null, name + " BGR");
                    bgrMembers.add(name);
                }
                families.set(name, { ...f, kind });
            }
        }
    }
    requireCatalog(bgrMembers.size === bgrHeight, "BGR 族覆盖");
    const retired = catalog.retiredFoods;
    requireCatalog(Array.isArray(retired?.singles) && Array.isArray(retired.families) && Array.isArray(retired.twinVariants)
        && retired.singles.every(n => byName.get(n)?.atlasRow !== undefined && byName.get(n).tab === "食物" && !families.has(n))
        && retired.families.every(n => threeByBase.has(n))
        && retired.twinVariants.every(n => byName.get(n)?.order === null), "绝版清单");
    if (ownedFoods !== undefined && !Array.isArray(ownedFoods)) throw Error("ownedFoods 须为数组");
    const owned = new Set(ownedFoods ?? [...retired.singles, ...retired.families, ...retired.twinVariants]);
    const removed = new Set(retired.singles.filter(name => !owned.has(name)));
    for (const name of retired.families) if (!owned.has(name)) {
        for (const variant of threeByBase.get(name).variants) removed.add(variant);
    }
    const twinClick = new Set();
    for (const [base, twin] of twins) {
        const second = twin.variants[1];
        if (removed.has(base) || retired.twinVariants.includes(second) && !owned.has(second)) removed.add(second);
        else twinClick.add(base);
    }
    const itemTabs = new Map([...byName].map(([name, item]) => [name, item.tab]));
    for (const name of removed) byName.delete(name);
    for (const spec of Object.values(tabs)) {
        spec.items = spec.items.filter(t => !removed.has(t.name));
        spec.templates = spec.items.filter(t => !decoys.has(t.name));
        spec.candidates = spec.items.map(t => t.name);
    }
    for (const base of twinClick) tabs.食物.candidates.push(twins.get(base).variants[1]);
    return { assetRoot, meta, tabs, byName, itemTabs, families, twins, twinClick };
}

// IO 由宿主注入，图集解码统一提供 Gray / BGR。
export async function loadCatalog({ readText, readImage, assetRoot = "assets", ownedFoods }) {
    const json = JSON.parse((await readText(assetRoot + "/meta/catalog.json")).replace(/^\ufeff/, ""));
    const { grayAtlas, bgrAtlas } = json.meta || {};
    requireCatalog(isAssetPath(grayAtlas?.path) && isAssetPath(bgrAtlas?.path), "图集路径");
    const [gray, bgr] = await Promise.all([readImage(assetRoot + "/" + grayAtlas.path), readImage(assetRoot + "/" + bgrAtlas.path)]);
    return parseCatalog(json, gray, bgr, { assetRoot, ownedFoods });
}
