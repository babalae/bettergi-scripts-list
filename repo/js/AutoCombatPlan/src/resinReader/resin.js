/**
 * resin.js — 树脂读数执行（唯一访问游戏界面的文件）
 *
 * 单元顺序：
 *   类型        ResinKind           公共类型引用与探测状态
 *   运行状态    frame               截图基准尺寸
 *   OCR 原语    readItems           识别结果归一与单次识别
 *   点击        clickTextIn         按文本或模板点击
 *   界面导航    openSecretPage      回主界面 → 冒险手册 → 秘境页
 *   读数        readWithRetry       四项的读取与校验
 *   缺省判定    missingAsZero       图标缺席按 0，读不出按未知
 *   账号信息    readUid             当前 UID
 *   单次流程    collectOnce         采集流程的实际执行与收场
 *
 * 对外出口是 index.js；本文件不供调用方直接 import。
 */

import {
    BASE_WIDTH,
    BASE_HEIGHT,
    RESIN_KINDS,
    RESIN_LABELS,
    RATIO,
    CONFIG,
    DIGIT_MATCH_MIN,
    OCR_FIT_MIN,
    safeDispose,
    errorText,
    isEmptyResult,
    findTextIn,
    readOriginalCount,
    pickClosestNumber,
    validateCount,
    formatCount,
    formatScore,
    parseTransientExpireDays,
    rectFromRatio,
    buildReport,
    getReplenishButtonRo,
    getCondensedIconRo,
    getCondensedDigitMats,
    getDialogDigitMats,
    getOtherResinIconMats,
    disposeResources
} from "./utils.js";

import { createLogger } from "../log.js";

const { info: logInfo, warn: logWarn, error: logError } = createLogger("树脂读取");

// =====  类型  =====
// 职责：引用公共类型，声明本文件专属的探测状态
// 返回：无
// 边界：不参与运行，不读取界面

/** @typedef {import("./utils.js").ResinKind} ResinKind */
/** @typedef {import("./utils.js").ResinCount} ResinCount */
/** @typedef {import("./utils.js").ResinCounts} ResinCounts */
/** @typedef {import("./utils.js").ResinRequest} ResinRequest */
/** @typedef {import("./utils.js").ResinReport} ResinReport */
/** @typedef {import("./utils.js").CollectSteps} CollectSteps */
/** @typedef {import("./utils.js").Frame} Frame */
/** @typedef {import("./utils.js").PixelRect} PixelRect */
/** @typedef {import("./utils.js").OcrItem} OcrItem */
/** @typedef {import("./utils.js").DigitTemplate} DigitTemplate */
/** @typedef {import("./utils.js").DigitHit} DigitHit */

/**
 * 图标探测结局：absent = 未匹配到图标，icon = 匹配到并读到数字区，
 * incomplete = 匹配到但尺寸异常，no-template = 模板缺失，error = 识别异常。
 * @typedef {"absent" | "icon" | "incomplete" | "no-template" | "error"} IconReason
 */

/**
 * 一轮图标探测过程中写入的状态。
 * @typedef {Object} IconProbe
 * @property {boolean} sawIcon   本轮是否匹配到图标
 * @property {IconReason} reason 本轮最近一次的结局
 */

/**
 * 秘境页一次识别读到的两项。
 * @typedef {Object} PageResin
 * @property {ResinCount} original
 * @property {ResinCount} condensed
 */

/**
 * 补充树脂弹窗一次识别读到的三项与整屏文本。
 * @typedef {Object} DialogResin
 * @property {ResinCount} transient
 * @property {ResinCount} fragile
 * @property {ResinCount} original
 * @property {OcrItem[]} items
 */

// =====  运行状态  =====
// 职责：保存截图基准尺寸，作为比例换算的唯一基准
// 返回：无
// 边界：不参与读数判定，不写入返回结构

/** @type {Frame} */
const frame = { width: BASE_WIDTH, height: BASE_HEIGHT };

/**
 * 量一次截图尺寸，作为比例换算基准；失败时保持当前基准。
 * @returns {void}
 */
function measureFrame() {
    let region = null;
    try {
        region = captureGameRegion();
        if (region && region.width > 0 && region.height > 0) {
            frame.width = region.width;
            frame.height = region.height;
        }
    } catch (e) {
        logWarn(`截图：获取尺寸失败，按 ${BASE_WIDTH}×${BASE_HEIGHT} 处理：${errorText(e)}`);
    } finally {
        safeDispose(region);
    }
    logInfo(`截图基准 ${frame.width}×${frame.height}（比例定位，不依赖绝对坐标）`);
}

// =====  OCR 原语  =====
// 职责：把识别结果归一成 OcrItem，并在指定区域或整屏执行一次识别
// 返回：命中文本数组，未命中或异常为空数组
// 边界：不判定业务含义，不修改调用方的截图

/**
 * 在已持有的截图上执行一次识别，异常在此处收口。
 * @param {any} region 截图对象
 * @param {object} recognitionObject RecognitionObject.ocr(...) 或 ocrThis
 * @param {string} label 日志用的项名
 * @returns {OcrItem[]} 无文本的项已剔除
 */
function readItems(region, recognitionObject, label) {
    /** @type {OcrItem[]} */
    const items = [];
    let list = [];
    try {
        list = region.findMulti(recognitionObject) || [];
    } catch (e) {
        logWarn(`识别：${label}异常：${errorText(e)}`);
        return items;
    }
    for (const item of list) {
        const text = item && item.text ? String(item.text).trim() : "";
        if (text === "") {
            continue;
        }
        items.push({
            text: text,
            x: Number(item.x) || 0,
            y: Number(item.y) || 0,
            width: Number(item.width) || 0,
            height: Number(item.height) || 0
        });
    }
    return items;
}

/**
 * 截图后在指定矩形内识别一次。
 * @param {PixelRect} rect
 * @param {string} label
 * @returns {Promise<OcrItem[]>}
 */
async function ocrArea(rect, label) {
    let region = null;
    /** @type {OcrItem[]} */
    let items = [];
    try {
        region = captureGameRegion();
        items = readItems(region,
            RecognitionObject.ocr(rect.x, rect.y, rect.width, rect.height), label);
        if (items.length === 0) {
            logWarn(`识别：${label}区域内未识别到文本`);
        }
    } catch (e) {
        logWarn(`${label} OCR 异常：${errorText(e)}`);
    } finally {
        safeDispose(region);
    }
    return items;
}

/**
 * 截图后全屏识别一次。
 * @param {string} label
 * @returns {Promise<OcrItem[]>}
 */
async function ocrScreen(label) {
    let region = null;
    /** @type {OcrItem[]} */
    let items = [];
    try {
        region = captureGameRegion();
        items = readItems(region, RecognitionObject.ocrThis, label);
        logInfo(`${label}全屏 OCR 共 ${items.length} 条文本`);
    } catch (e) {
        logError(`${label}全屏 OCR 异常：${errorText(e)}`);
    } finally {
        safeDispose(region);
    }
    return items;
}

// =====  点击  =====
// 职责：按关键字或模板定位并点击
// 返回：true = 已点击，false = 未命中
// 边界：不判定界面状态，不参与读数

/**
 * 在区域内找到第一个命中关键字的文本并点击。
 * @param {PixelRect} rect
 * @param {ReadonlyArray<string>} keywords
 * @param {{label: string, offsetYRatio?: number, attempts?: number}} options
 *   offsetYRatio：相对画面高度的纵向偏移；attempts：识别次数，缺省取 CONFIG.RETRY
 * @returns {Promise<boolean>}
 */
async function clickTextIn(rect, keywords, options) {
    const maxAttempts = options.attempts || CONFIG.RETRY;
    const offsetPx = Math.round((options.offsetYRatio || 0) * frame.height);

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        let region = null;
        let hit = null;
        let derived = null;
        try {
            region = captureGameRegion();
            hit = findTextIn(region.findMulti(
                RecognitionObject.ocr(rect.x, rect.y, rect.width, rect.height)), keywords);
            if (hit) {
                if (offsetPx !== 0) {
                    derived = hit.derive(0, offsetPx);
                    derived.click();
                    logInfo(`点击 "${hit.text}"（偏移 ${offsetPx}px）：${options.label}`);
                } else {
                    hit.click();
                    logInfo(`点击 "${hit.text}"：${options.label}`);
                }
                return true;
            }
        } catch (e) {
            logWarn(`${options.label}识别或点击异常：${errorText(e)}`);
        } finally {
            safeDispose(derived);
            safeDispose(hit);
            safeDispose(region);
        }

        if (attempt < maxAttempts - 1) {
            await sleep(CONFIG.TEXT_RETRY_DELAY);
        }
    }

    logWarn(`点击：${options.label}未找到目标文本（${keywords.join("/")}）`);
    return false;
}

/**
 * 模板匹配并点击命中区域中心。
 * @param {object} recognitionObject
 * @param {{label: string, timeout?: number}} options timeout：匹配时限，缺省取 CONFIG.TEMPLATE_TIMEOUT
 * @returns {Promise<boolean>}
 */
async function clickTemplate(recognitionObject, options) {
    const limit = options.timeout || CONFIG.TEMPLATE_TIMEOUT;
    const startTime = Date.now();

    while (Date.now() - startTime < limit) {
        let region = null;
        let result = null;
        try {
            region = captureGameRegion();
            result = region.find(recognitionObject);
            if (!isEmptyResult(result)) {
                result.click();
                logInfo(`${options.label}已点击（匹配得分 ${formatScore(result.matchScore)}）`);
                return true;
            }
        } catch (e) {
            logWarn(`${options.label}匹配异常：${errorText(e)}`);
        } finally {
            safeDispose(result);
            safeDispose(region);
        }
        await sleep(CONFIG.SLEEP_INTERVAL);
    }

    logWarn(`匹配：${options.label}超时（${limit}ms）`);
    return false;
}

// =====  界面导航  =====
// 职责：回主界面，打开冒险手册与「秘境」页，进出补充树脂弹窗
// 返回：各自声明，失败为 false
// 边界：不读取树脂数值

/**
 * 回主界面，失败只记日志。
 * @returns {Promise<void>}
 */
async function backToMainUi() {
    try {
        await genshin.returnMainUi();
    } catch (e) {
        logWarn(`界面：返回主界面失败：${errorText(e)}`);
    }
}

/**
 * 冒险手册是否已打开：左侧竖排标签至少命中 2 个。
 * @returns {Promise<boolean>}
 */
async function isHandbookOpen() {
    const items = await ocrArea(rectFromRatio(RATIO.HANDBOOK_TABS, frame), "冒险手册左侧标签");
    /** @type {string[]} */
    const hits = [];
    for (const keyword of CONFIG.KEYWORDS.HANDBOOK) {
        if (findTextIn(items, [keyword])) {
            hits.push(keyword);
        }
    }
    if (hits.length >= 2) {
        logInfo(`冒险手册已打开（左侧标签命中 ${hits.length} 个：${hits.join("、")}）`);
        return true;
    }
    logInfo(`冒险手册未打开（左侧标签仅命中 ${hits.length} 个：${hits.join("、") || "无"}）`);
    return false;
}

/**
 * 打开「秘境」页：先开冒险手册，再点左侧「秘境」标签。
 * @returns {Promise<boolean>}
 */
async function openSecretPage() {
    logInfo("打开「秘境」页");
    if (!await ensureHandbookOpen()) {
        logError("失败：冒险手册未能打开（F1 与 ESC 两条路都失败）");
        return false;
    }
    return await clickSecretDomainTab();
}

/**
 * 打开冒险手册：先按 F1，失败回落 ESC →「冒险之证」。
 * @returns {Promise<boolean>}
 */
async function ensureHandbookOpen() {
    logInfo("打开冒险手册");
    await backToMainUi();
    await sleep(CONFIG.UI_DELAY);

    keyPress("F1");
    await sleep(CONFIG.BOOK_OPEN_DELAY);
    if (await isHandbookOpen()) {
        logInfo("F1 打开冒险手册成功");
        return true;
    }

    logWarn("F1 未打开冒险手册，改用 ESC 菜单的「冒险之证」");
    keyPress("ESCAPE");
    await sleep(1800);
    const clicked = await clickTextIn(
        rectFromRatio(RATIO.BOOK_ITEM_IN_ESC, frame),
        CONFIG.KEYWORDS.BOOK_ITEM,
        { label: "ESC 菜单-冒险之证", offsetYRatio: RATIO.BOOK_ITEM_OFFSET_Y, attempts: 2 });

    if (clicked) {
        await sleep(CONFIG.BOOK_OPEN_DELAY);
        if (await isHandbookOpen()) {
            logInfo("ESC 菜单的「冒险之证」打开成功");
            return true;
        }
    } else {
        logWarn("ESC 菜单里没找到「冒险之证」");
    }

    logWarn("再试一次 F1");
    await backToMainUi();
    await sleep(800);
    keyPress("F1");
    await sleep(CONFIG.BOOK_OPEN_DELAY);
    return await isHandbookOpen();
}

/**
 * 点击左侧「秘境」标签。
 * @returns {Promise<boolean>}
 */
async function clickSecretDomainTab() {
    const clicked = await clickTextIn(
        rectFromRatio(RATIO.HANDBOOK_TABS, frame),
        CONFIG.KEYWORDS.SECRET_TAB,
        { label: "秘境标签" });

    if (!clicked) {
        logError("失败：未找到左侧「秘境」标签，界面可能未就绪");
        return false;
    }
    await sleep(CONFIG.UI_DELAY);
    return true;
}

/**
 * 点击原粹树脂旁的「+」，匹配到加号即说明秘境页已就绪。
 * @returns {Promise<boolean>}
 */
async function clickReplenishButton() {
    logInfo("点击原粹树脂旁的「+」");
    const clicked = await clickTemplate(getReplenishButtonRo(), { label: "补充树脂加号" });
    if (!clicked) {
        return false;
    }
    await sleep(CONFIG.DIALOG_DELAY);
    return true;
}

/**
 * 退出「补充树脂」弹窗。
 * @returns {Promise<void>}
 */
async function closeReplenishDialog() {
    keyPress("ESCAPE");
    await sleep(CONFIG.TEXT_RETRY_DELAY + 300);
    logInfo("已退出「补充树脂」界面");
}

// =====  读数  =====
// 职责：读取四项树脂的数值并做量程校验
// 返回：各自声明，读不到为 null
// 边界：不判定额度，不写入返回结构

/**
 * 带重试的读数：校验不通过就重读，最多 CONFIG.COUNT_RETRY 次。
 * @param {ResinKind} kind
 * @param {(attempt: number) => Promise<ResinCount>} readOnce 每次重新截图
 * @returns {Promise<ResinCount>}
 */
async function readWithRetry(kind, readOnce) {
    const label = RESIN_LABELS[kind];
    for (let attempt = 1; attempt <= CONFIG.COUNT_RETRY; attempt++) {
        /** @type {ResinCount} */
        let raw = null;
        try {
            raw = await readOnce(attempt);
        } catch (e) {
            logWarn(`${label}第 ${attempt} 次读取异常：${errorText(e)}`);
        }

        const value = validateCount(kind, raw, attempt);
        if (value !== null) {
            if (attempt > 1) {
                logInfo(`${label}第 ${attempt} 次读数通过校验：${value}`);
            }
            return value;
        }

        if (attempt < CONFIG.COUNT_RETRY) {
            logWarn(`${label}第 ${attempt} 次读数无效（原始值 ${formatCount(raw)}），重试`);
            await sleep(CONFIG.COUNT_RETRY_DELAY);
        } else {
            logWarn(`读取：${label}连续 ${CONFIG.COUNT_RETRY} 次读数无效，按未知处理`);
        }
    }
    return null;
}

/**
 * 在数字区内用一组数字模板找最像的那个。
 * @param {any} region 截图对象
 * @param {PixelRect} rect 数字区
 * @param {ReadonlyArray<DigitTemplate>} templates
 * @param {string} label 日志用的项名
 * @returns {DigitHit|null} 都不达标为 null
 */
function matchDigitTemplates(region, rect, templates, label) {
    if (templates.length === 0) {
        return null;
    }

    /** @type {DigitHit|null} */
    let best = null;
    /** @type {string[]} */
    const detail = [];
    for (const item of templates) {
        let result = null;
        try {
            const recognitionObject = RecognitionObject.templateMatch(
                item.mat, rect.x, rect.y, rect.width, rect.height);
            recognitionObject.threshold = 0.5;  // 门槛放宽，得分自行比较，才能看到全部候选
            result = region.find(recognitionObject);
            const score = result && typeof result.matchScore === "number" ? result.matchScore : -1;
            detail.push(`${item.value}:${score >= 0 ? formatScore(score) : "无"}`);
            if (!best || score > best.score) {
                best = { value: item.value, score: score };
            }
        } catch (e) {
            logWarn(`数字模板 ${item.value} 匹配异常：${errorText(e)}`);
        } finally {
            safeDispose(result);
        }
    }

    logInfo(`${label}数字模板得分 ${detail.join(" ")}`);
    if (!best || best.score < DIGIT_MATCH_MIN) {
        return null;
    }
    return best;
}

/**
 * 在数字区里跑一次 OCR，按位置取最接近的数字。
 * @param {any} region 截图对象
 * @param {PixelRect} rect 数字区
 * @returns {ResinCount}
 */
function readNumberByOcr(region, rect) {
    const items = readItems(region,
        RecognitionObject.ocr(rect.x, rect.y, rect.width, rect.height), "数字区");
    if (items.length === 0) {
        logWarn("数字区 OCR 未返回任何文本（框内可能没有文字）");
        return null;
    }
    logInfo(`数字区 OCR 原文：${items.map(it => `"${it.text}"`).join("、")}`);

    const candidates = pickClosestNumber(items, rect);
    if (candidates.length === 0) {
        logWarn("数字区没有可用候选");
        return null;
    }
    logInfo("候选：" + candidates
        .map(c => `"${c.text}" 得 ${c.value}（契合 ${formatScore(c.score)}）`)
        .join("、"));

    const best = candidates[0];
    if (best.score < OCR_FIT_MIN) {
        logWarn(`最接近的候选过虚（"${best.text}" 契合 ${formatScore(best.score)}），按未读到处理`);
        return null;
    }
    logInfo(`选中 "${best.text}" 得 ${best.value}（契合 ${formatScore(best.score)}）`);
    return best.value;
}

/**
 * 浓缩树脂：图标模板定位，读图标右侧数字区。
 * @returns {Promise<ResinCount>}
 */
async function readCondensedByIcon() {
    let region = null;
    let icon = null;
    try {
        region = captureGameRegion();
        icon = region.find(getCondensedIconRo());
        if (isEmptyResult(icon) || !(icon.width > 0) || !(icon.height > 0)) {
            logWarn("识别：秘境页未匹配到浓缩树脂图标");
            return null;
        }
        if (icon.x > region.width || icon.y > region.height) {
            logWarn(`浓缩图标坐标 ${icon.x},${icon.y} 超出截图 ${region.width}×${region.height}，判定非截图坐标系，放弃读数`);
            return null;
        }

        // 数字区 = 图标右侧紧邻的同尺寸框（图标是第一个口，数字在第二个口）
        const iconCx = icon.x + icon.width / 2;
        const iconCy = icon.y + icon.height / 2;
        const boxW = Math.round(icon.width * RATIO.CONDENSED_NUM_WIDTH_SCALE);
        const boxH = Math.round(icon.height * RATIO.CONDENSED_NUM_HEIGHT_SCALE);
        /** @type {PixelRect} */
        const rect = {
            x: Math.max(0, Math.round(icon.x + icon.width)),
            y: Math.max(0, Math.round(iconCy - boxH / 2)),
            width: boxW,
            height: boxH
        };
        logInfo(`浓缩图标在 ${icon.x},${icon.y}（大小 ${icon.width}×${icon.height}，得分 ${formatScore(icon.matchScore)}）`
            + `，中心 ${Math.round(iconCx)},${Math.round(iconCy)}`
            + `，数字区在 ${rect.x},${rect.y}（大小 ${rect.width}×${rect.height}）`);

        const byDigit = matchDigitTemplates(region, rect, getCondensedDigitMats(), RESIN_LABELS.condensed);
        if (byDigit) {
            logInfo(`数字模板命中 ${byDigit.value}（得分 ${formatScore(byDigit.score)}）`);
            return byDigit.value;
        }
        logInfo("数字模板未命中，回落 OCR");

        const byOcr = readNumberByOcr(region, rect);
        if (byOcr !== null) {
            logInfo(`OCR 读到 ${byOcr}`);
            return byOcr;
        }
        logWarn("浓缩数字未读到（模板与 OCR 均未命中）");
    } catch (e) {
        logWarn(`浓缩树脂图标识别异常：${errorText(e)}`);
    } finally {
        safeDispose(icon);
        safeDispose(region);
    }
    return null;
}

/**
 * 须臾 / 脆弱：匹配图标后读图标正下方的数字。
 * @param {ResinKind} kind 只接受 transient 与 fragile
 * @param {{probe: IconProbe, digitFallback: boolean}} options
 *   probe：本轮探测状态，函数内写入；digitFallback：读到数字前是否用数字模板回落
 * @returns {Promise<ResinCount>}
 */
async function readByIconAnchor(kind, options) {
    const mats = getOtherResinIconMats();
    const mat = kind === "transient" ? mats.transient
        : (kind === "fragile" ? mats.fragile : null);
    if (!mat) {
        logWarn(`${RESIN_LABELS[kind]}图标模板缺失，按未知处理`);
        options.probe.reason = "no-template";
        return null;
    }

    let region = null;
    let icon = null;
    try {
        region = captureGameRegion();
        icon = region.find(RecognitionObject.templateMatch(mat));
        if (isEmptyResult(icon)) {
            logWarn(`${RESIN_LABELS[kind]}图标未匹配到`);
            options.probe.reason = "absent";
            return null;
        }
        if (!(icon.width > 0) || !(icon.height > 0)) {
            // 匹配到但尺寸异常：属于半成品结果，不能当作「界面上没有这行」
            logWarn(`${RESIN_LABELS[kind]}图标匹配结果尺寸异常（${icon.width}×${icon.height}），按未知处理`);
            options.probe.reason = "incomplete";
            return null;
        }
        options.probe.sawIcon = true;
        options.probe.reason = "icon";

        /** @type {PixelRect} */
        const rect = {
            x: Math.max(0, Math.round(icon.x)),
            y: Math.max(0, Math.round(icon.y + icon.height)),
            width: Math.round(icon.width),
            height: Math.round(icon.height * RATIO.OTHER_NUM_HEIGHT_SCALE)
        };
        logInfo(`${RESIN_LABELS[kind]}图标在 ${icon.x},${icon.y}（大小 ${icon.width}×${icon.height}，得分 ${formatScore(icon.matchScore)}）`
            + `，数字区在 ${rect.x},${rect.y}（大小 ${rect.width}×${rect.height}）`);

        const items = readItems(region,
            RecognitionObject.ocr(rect.x, rect.y, rect.width, rect.height), RESIN_LABELS[kind]);
        const candidates = pickClosestNumber(items, rect);
        if (candidates.length > 0 && candidates[0].score >= OCR_FIT_MIN) {
            const best = candidates[0];
            logInfo(`${RESIN_LABELS[kind]} OCR 读到 ${best.value}（原文 "${best.text}"，契合 ${formatScore(best.score)}）`);
            return best.value;
        }
        const raw = items.length > 0 ? items.map(it => `"${it.text}"`).join("、") : "空";
        logInfo(`${RESIN_LABELS[kind]} OCR 未读到（原文：${raw}）`
            + (options.digitFallback ? "，改用数字模板" : "，该项按未知处理"));

        if (!options.digitFallback) {
            // 数字模板一位一框，两位数（脆弱常见）会被读成其中一位，按未知处理
            return null;
        }

        const byDigit = matchDigitTemplates(region, rect, getDialogDigitMats(), RESIN_LABELS[kind]);
        if (byDigit) {
            logInfo(`${RESIN_LABELS[kind]}数字模板命中 ${byDigit.value}（得分 ${formatScore(byDigit.score)}）`);
            return byDigit.value;
        }
        return null;
    } catch (e) {
        logWarn(`${RESIN_LABELS[kind]}图标识别异常：${errorText(e)}`);
        options.probe.reason = "error";
        return null;
    } finally {
        safeDispose(icon);
        safeDispose(region);
    }
}

/**
 * 秘境页第一次识别：同一屏读原粹与浓缩，各按开关。
 * @param {ResinRequest} want
 * @returns {Promise<PageResin>}
 */
async function readSecretPageResin(want) {
    logInfo("识别秘境页（原粹树脂 / 浓缩树脂）");

    /** @type {PageResin} */
    const out = { original: null, condensed: null };

    if (want.original) {
        out.original = await readWithRetry("original", async () =>
            readOriginalCount(await ocrScreen("秘境页")));
        logInfo(`${RESIN_LABELS.original}：${formatCount(out.original)}`);
    } else {
        logInfo(`${RESIN_LABELS.original}：未请求，跳过`);
    }

    if (want.condensed) {
        out.condensed = await readWithRetry("condensed", () => readCondensedByIcon());
        logInfo(`${RESIN_LABELS.condensed}：${formatCount(out.condensed)}`);
    } else {
        logInfo(`${RESIN_LABELS.condensed}：未请求，跳过`);
    }

    return out;
}

/**
 * 读取补充树脂界面：须臾与脆弱按开关，整屏文本留作解析有效期。
 * 只在弹窗本来就会打开时顺带补读原粹，不为补读单独开弹窗。
 * @param {ResinRequest} want
 * @param {boolean} needOriginalFallback 请求了原粹但秘境页未读到
 * @returns {Promise<DialogResin>}
 */
async function readReplenishDialog(want, needOriginalFallback) {
    logInfo("读取补充树脂界面（须臾 / 脆弱）");

    /** @type {DialogResin} */
    const out = { transient: null, fragile: null, original: null, items: [] };

    // 须臾上限 9，只可能是个位数，数字模板回落才安全
    if (want.transient) {
        /** @type {IconProbe} */
        const probe = { sawIcon: false, reason: "absent" };
        const raw = await readWithRetry("transient", () =>
            readByIconAnchor("transient", { probe: probe, digitFallback: true }));
        out.transient = missingAsZero("transient", raw, probe);
        logInfo(`${RESIN_LABELS.transient}：${formatCount(out.transient)}`);
    } else {
        logInfo(`${RESIN_LABELS.transient}：未请求，跳过`);
    }

    // 脆弱常见两位数，一位一框只会给出其中一位，不启用数字模板
    if (want.fragile) {
        /** @type {IconProbe} */
        const probe = { sawIcon: false, reason: "absent" };
        const raw = await readWithRetry("fragile", () =>
            readByIconAnchor("fragile", { probe: probe, digitFallback: false }));
        out.fragile = missingAsZero("fragile", raw, probe);
        logInfo(`${RESIN_LABELS.fragile}：${formatCount(out.fragile)}`);
    } else {
        logInfo(`${RESIN_LABELS.fragile}：未请求，跳过`);
    }

    // 整屏识别只服务两件事：解析须臾的「N天后过期」、给秘境页未读到的原粹补一次
    if (!want.transient && !needOriginalFallback) {
        logInfo("弹窗整屏 OCR 无需执行（未请求须臾，原粹也已读到）");
        return out;
    }

    out.items = await ocrScreen("补充树脂界面");
    if (out.items.length === 0) {
        logError("失败：补充树脂界面未识别到任何文本，请确认「+」是否点开了弹窗");
    }

    if (needOriginalFallback) {
        const fallback = await readWithRetry("original", async () =>
            readOriginalCount(await ocrScreen("补充树脂界面")));
        if (fallback !== null) {
            logInfo(`${RESIN_LABELS.original}秘境页未读到，改用弹窗结果 ${fallback}`);
            out.original = fallback;
        }
    }

    return out;
}

// =====  缺省判定  =====
// 职责：把「图标缺席」与「读不出」分开，前者按 0，后者按未知
// 返回：读数或 null
// 边界：不读取界面，不修改探测状态

/**
 * 须臾 / 脆弱的缺省判定：连续未匹配到图标即界面上没有该行，按 0 处理。
 * 见过图标却读不出数字、或中途异常 / 半成品 → 未知。
 * 依据：两者为 0 时整行不渲染（图标与名称一起消失）。
 * @param {ResinKind} kind
 * @param {ResinCount} raw 本轮读数
 * @param {IconProbe} probe 本轮探测状态
 * @returns {ResinCount}
 */
function missingAsZero(kind, raw, probe) {
    if (raw !== null) {
        return raw;
    }
    if (probe.sawIcon) {
        return null;
    }
    if (probe.reason === "absent") {
        logWarn(`${RESIN_LABELS[kind]}连续 ${CONFIG.COUNT_RETRY} 次未匹配到图标，界面上没有该行，按 0 处理`
            + `（若持续为 0，请检查图标模板是否需维护）`);
        return 0;
    }
    return null;
}

// =====  账号信息  =====
// 职责：在主界面读取当前账号 UID
// 返回：UID 字符串或 null
// 边界：不读取账号配置，不写入文件

/**
 * 读取当前 UID。
 * @returns {Promise<string|null>}
 */
async function readUid() {
    try {
        const uid = await genshin.uid();
        if (uid && Number(uid) > 0) {
            logInfo(`当前 UID：${uid}`);
            return String(uid);
        }
        logWarn("识别：UID 返回 0，识别失败");
    } catch (e) {
        logWarn(`识别：UID 异常：${errorText(e)}`);
    }
    return null;
}

// =====  单次流程  =====
// 职责：按开关执行采集流程，写入读数与过程状态，拼装返回结构并收场
// 返回：ResinReport
// 边界：不执行重试，不修改调用方数据

/**
 * 按开关执行一次采集。界面异常在此处收口，不外抛。
 * @param {ResinRequest} want 四项读数开关
 * @returns {Promise<ResinReport>}
 */
export async function collectOnce(want) {
    const startedAt = Date.now();

    const needDialog = want.transient || want.fragile;
    const needPage = want.original || want.condensed || needDialog;

    /** @type {CollectSteps} */
    const steps = {
        openSecret: needPage ? "failed" : "skip",
        clickPlus: needDialog ? "failed" : "skip",
        dialogClosed: needDialog ? "failed" : "skip"
    };
    /** @type {ResinCounts} */
    const resin = { original: null, condensed: null, transient: null, fragile: null };

    /** @type {string|null} */
    let uid = null;
    /** @type {ResinCount} */
    let transientDays = null;
    /** @type {string} 空串 = 成功 */
    let failure = "";

    if (!needPage) {
        logInfo("四项树脂都未请求读数，不进入游戏界面");
        return buildReport({
            resin: resin, want: want, steps: steps, uid: null,
            transientDays: null, failure: "", startedAt: startedAt
        });
    }

    const wanted = RESIN_KINDS.filter(kind => want[kind]).map(kind => RESIN_LABELS[kind]);
    logInfo(`统计树脂数量（需读：${wanted.join("、")}）`);

    try {
        frame.width = BASE_WIDTH;
        frame.height = BASE_HEIGHT;
        setGameMetrics(BASE_WIDTH, BASE_HEIGHT, 1);

        await backToMainUi();
        await sleep(CONFIG.UI_DELAY);

        measureFrame();

        // 账号信息趁主界面读取（UID 在主界面右下角）
        uid = await readUid();

        if (!await openSecretPage()) {
            throw new Error("未能打开「秘境」页（冒险手册或秘境标签失败）");
        }
        steps.openSecret = "done";

        const page = await readSecretPageResin(want);
        resin.original = page.original;
        resin.condensed = page.condensed;

        if (needDialog) {
            if (!await clickReplenishButton()) {
                throw new Error("未找到原粹树脂旁的「+」按钮，可能未进入秘境页");
            }
            steps.clickPlus = "done";

            const dialog = await readReplenishDialog(want, want.original && resin.original === null);
            resin.transient = dialog.transient;
            resin.fragile = dialog.fragile;
            if (dialog.original !== null) {
                resin.original = dialog.original;
            }

            // 有效期文案与须臾同屏，只有请求了须臾才有意义
            if (want.transient && dialog.items.length > 0) {
                transientDays = parseTransientExpireDays(dialog.items);
                if (resin.transient === 0) {
                    transientDays = null;
                }
                if (transientDays !== null) {
                    logInfo(`须臾树脂剩余 ${transientDays} 天`);
                }
            }

            await closeReplenishDialog();
            steps.dialogClosed = "done";
        } else {
            logInfo("未请求须臾 / 脆弱，不打开「补充树脂」弹窗");
        }
    } catch (e) {
        failure = errorText(e);
    } finally {
        disposeResources();
        // 界面复位在此收尾；走到这里必然进过界面
        await backToMainUi();
    }

    return buildReport({
        resin: resin, want: want, steps: steps, uid: uid,
        transientDays: transientDays, failure: failure, startedAt: startedAt
    });
}
