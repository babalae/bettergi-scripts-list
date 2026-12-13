/**
 * utils.js — 树脂读数 · 类型、常量、纯函数与模板资源
 *
 * 单元顺序：
 *   类型       ResinKind           公共 typedef
 *   常量       RESIN_KINDS         基准尺寸、量程、界面比例、等待、关键字
 *   通用工具   safeDispose         释放、日志、异常与判定
 *   坐标换算   rectFromRatio       比例矩形 → 像素矩形
 *   文本与数字 toHalfWidth         OCR 文本归一、数字提取、候选排序
 *   校验与文案 validateCount       量程校验、展示文案、报告拼装
 *   模板资源   loadMat             模板 Mat 的懒加载、取用与释放
 *
 * 不访问游戏界面：截图、识别、点击都在 resin.js；本文件只做数值、文本与资源。
 */

import { createLogger } from "../log.js";

const resinLog = createLogger("树脂读取");

// =====  类型  =====
// 职责：声明全模块共用的 typedef
// 返回：无
// 边界：不参与运行，不读取界面

/**
 * 树脂种类。四项固定，顺序即 message 的排列顺序。
 * @typedef {"original" | "condensed" | "transient" | "fragile"} ResinKind
 */

/**
 * 一项树脂的读数。null = 未知（未请求或读取失败），0 = 确认为零。
 * @typedef {number | null} ResinCount
 */

/**
 * 四项树脂的读数快照。
 * @typedef {Record<ResinKind, ResinCount>} ResinCounts
 */

/**
 * 本次请求读取哪几项。
 * @typedef {Record<ResinKind, boolean>} ResinRequest
 */

/**
 * 截图坐标矩形，单位为截图像素。
 * @typedef {Object} PixelRect
 * @property {number} x      左边界
 * @property {number} y      上边界
 * @property {number} width  宽
 * @property {number} height 高
 */

/**
 * 界面区域比例矩形，取值 0~1，与分辨率无关。
 * @typedef {Object} RatioRect
 * @property {number} x 左边界比例
 * @property {number} y 上边界比例
 * @property {number} w 宽比例
 * @property {number} h 高比例
 */

/**
 * 一次 OCR 命中。
 * @typedef {Object} OcrItem
 * @property {string} text   识别文本，已去除首尾空白
 * @property {number} x      左边界，截图像素
 * @property {number} y      上边界，截图像素
 * @property {number} width  宽，截图像素
 * @property {number} height 高，截图像素
 */

/**
 * BGI 模板 Mat 句柄。不透明对象，只做传递与释放。
 * @typedef {object} ImageMat
 */

/**
 * 一位数字模板及其代表值。
 * @typedef {Object} DigitTemplate
 * @property {number} value 该模板代表的数字
 * @property {ImageMat} mat 模板句柄
 */

/**
 * 单次模板匹配结果。
 * @typedef {Object} DigitHit
 * @property {number} value 命中的数字
 * @property {number} score 匹配得分，0~1；未命中为 -1
 */

/**
 * 从 OCR 文本提取的数字候选。
 * @typedef {Object} NumberCandidate
 * @property {number} value 数字值
 * @property {string} text  原始文本
 * @property {number} score 与数字区中心的契合度，0~1
 */

/**
 * 截图基准尺寸。
 * @typedef {Object} Frame
 * @property {number} width  基准宽
 * @property {number} height 基准高
 */

/**
 * 一个界面步骤的结局：done = 走通，failed = 未走通，skip = 按开关未走。
 * @typedef {"done" | "failed" | "skip"} StepState
 */

/**
 * 三个界面步骤的结局。
 * @typedef {Object} CollectSteps
 * @property {StepState} openSecret   打开「秘境」页
 * @property {StepState} clickPlus    点击补充树脂加号
 * @property {StepState} dialogClosed 退出补充树脂弹窗
 */

/**
 * 过程状态。
 * @typedef {Object} ResinStats
 * @property {boolean} success       全流程是否成功
 * @property {string} reason          success=false 的原因；成功时为空串
 * @property {string|null} uid        账号 UID；未进界面时为 null
 * @property {StepState} openSecret   打开「秘境」页
 * @property {StepState} clickPlus    点击补充树脂加号
 * @property {StepState} dialogClosed 退出补充树脂弹窗
 * @property {ResinKind[]} unknown    请求了但未读到的项
 * @property {ResinCount} transientDays 须臾剩余天数
 * @property {number} elapsedMs       耗时，毫秒
 */

/**
 * 读数结果。四项为 null 表示未知，0 表示确认为零。
 * @typedef {Object} ResinReport
 * @property {ResinCount} original  原粹
 * @property {ResinCount} condensed 浓缩
 * @property {ResinCount} transient 须臾
 * @property {ResinCount} fragile   脆弱
 * @property {ResinStats} stats     过程状态
 * @property {string} message       一行摘要，可直接进日志
 */

/**
 * 界面元素比例常量，只用于限定 OCR 搜索范围。
 * @typedef {Object} RatioTable
 * @property {RatioRect} HANDBOOK_TABS            冒险之证左侧竖排标签列
 * @property {RatioRect} BOOK_ITEM_IN_ESC         ESC 菜单里的「冒险之证」条目
 * @property {number} BOOK_ITEM_OFFSET_Y          点击「冒险之证」的纵向偏移，相对画面高度
 * @property {number} CONDENSED_NUM_WIDTH_SCALE   浓缩数字区宽，相对图标宽
 * @property {number} CONDENSED_NUM_HEIGHT_SCALE  浓缩数字区高，相对图标高
 * @property {number} OTHER_NUM_HEIGHT_SCALE      须臾 / 脆弱数字区高，相对图标高
 */

/**
 * 识别关键字表。
 * @typedef {Object} KeywordTable
 * @property {string[]} HANDBOOK   左侧竖排标签，命中 2 个即认为冒险手册已打开
 * @property {string[]} SECRET_TAB 「秘境」标签
 * @property {string[]} BOOK_ITEM  ESC 菜单里的「冒险之证」
 */

/**
 * 等待与重试参数。
 * @typedef {Object} RuntimeConfig
 * @property {number} SLEEP_INTERVAL      模板匹配轮询间隔，毫秒
 * @property {number} UI_DELAY            常规界面操作后的等待，毫秒
 * @property {number} BOOK_OPEN_DELAY     冒险手册打开后的等待，毫秒
 * @property {number} DIALOG_DELAY        加号点击后的弹窗等待，毫秒
 * @property {number} RETRY               OCR 重试次数
 * @property {number} TEXT_RETRY_DELAY    OCR 重试间隔，毫秒
 * @property {number} COUNT_RETRY         读数校验失败后的最大尝试次数，含首次
 * @property {number} COUNT_RETRY_DELAY   读数重试间隔，毫秒
 * @property {number} TEMPLATE_TIMEOUT    模板匹配超时，毫秒
 * @property {KeywordTable} KEYWORDS      识别关键字
 */

// =====  常量  =====
// 职责：声明基准尺寸、量程、界面比例、等待时长与识别关键字
// 返回：无
// 边界：不读取运行状态与界面

/** 脚本声明的基准分辨率，BGI 按实际窗口等比适配 */
export const BASE_WIDTH = 1920;
export const BASE_HEIGHT = 1080;

/** 四项树脂的固定顺序，也是 message 的排列顺序 */
/** @type {ReadonlyArray<ResinKind>} */
export const RESIN_KINDS = ["original", "condensed", "transient", "fragile"];

/** 合法上限：原粹可溢出（判据见 validateCount），浓缩 5，须臾 9，脆弱 999 */
/** @type {Readonly<Record<ResinKind, number>>} */
export const RESIN_LIMITS = {
    original: 200,
    condensed: 5,
    transient: 9,
    fragile: 999
};

/** 四项的书面名称 */
/** @type {Readonly<Record<ResinKind, string>>} */
export const RESIN_LABELS = {
    original: "原粹树脂",
    condensed: "浓缩树脂",
    transient: "须臾树脂",
    fragile: "脆弱树脂"
};

/** 通知里只给真上限：原粹 200、浓缩 5 */
/** @type {Readonly<Partial<Record<ResinKind, number>>>} */
export const NOTIFY_CAPS = {
    original: 200,
    condensed: 5
};

/** 设置里没填昵称时的缺省值 */
export const FALLBACK_NICKNAME = "旅行者";

/** 界面元素比例，只用于限定 OCR 搜索范围，不是点击坐标 */
/** @type {Readonly<RatioTable>} */
export const RATIO = {
    HANDBOOK_TABS: { x: 0.1115, y: 0.0352, w: 0.0661, h: 0.9093 },
    BOOK_ITEM_IN_ESC: { x: 0.0776, y: 0.7972, w: 0.0490, h: 0.0380 },
    BOOK_ITEM_OFFSET_Y: -0.0463,
    CONDENSED_NUM_WIDTH_SCALE: 1.0,
    CONDENSED_NUM_HEIGHT_SCALE: 1.0,
    OTHER_NUM_HEIGHT_SCALE: 0.75
};

/** 等待与重试参数 */
/** @type {Readonly<RuntimeConfig>} */
export const CONFIG = {
    SLEEP_INTERVAL: 300,
    UI_DELAY: 1200,
    BOOK_OPEN_DELAY: 2200,
    DIALOG_DELAY: 1500,
    RETRY: 3,
    TEXT_RETRY_DELAY: 700,
    COUNT_RETRY: 3,
    COUNT_RETRY_DELAY: 600,
    TEMPLATE_TIMEOUT: 3000,

    KEYWORDS: {
        HANDBOOK: ["见闻", "委托", "秘境", "讨伐", "向导", "备战"],
        SECRET_TAB: ["秘境"],
        BOOK_ITEM: ["冒险之证"]
    }
};

/** 数字模板命中的最低得分 */
export const DIGIT_MATCH_MIN = 0.78;

/** OCR 数字与数字区中心的契合度门槛 */
export const OCR_FIT_MIN = 0.5;

// =====  通用工具  =====
// 职责：提供异常归一、资源释放、识别结果判定与入参归一
// 返回：各自声明
// 边界：不读取界面，不修改游戏状态

/**
 * 异常归一成一行文本。宿主抛出的对象不一定继承 Error，先读 message 字段。
 * @param {unknown} e 捕获到的异常
 * @returns {string} 异常说明；不是 Error 时原样转成字符串
 */
export function errorText(e) {
    if (e && typeof e === "object") {
        const holder = /** @type {{ message?: unknown }} */ (e);
        if (typeof holder.message === "string") {
            return holder.message;
        }
    }
    return String(e);
}

/**
 * 释放识别对象或模板句柄；释放失败不中断主流程。
 * @param {unknown} target 具备 dispose() 的对象，可为 null
 * @returns {void}
 */
export function safeDispose(target) {
    if (!target) {
        return;
    }
    try {
        const handle = /** @type {{ dispose?: () => void }} */ (target);
        if (typeof handle.dispose === "function") {
            handle.dispose();
        }
    } catch (e) {
        // 释放失败不影响主流程
    }
}

/**
 * 识别结果是否为空，兼容 isEmpty() 与旧版 isExist()。
 * @param {unknown} result 单次识别结果
 * @returns {boolean}
 */
export function isEmptyResult(result) {
    if (!result) {
        return true;
    }
    const handle = /** @type {{ isEmpty?: () => boolean, isExist?: () => boolean, width?: number }} */ (result);
    try {
        if (typeof handle.isEmpty === "function") {
            return handle.isEmpty();
        }
        if (typeof handle.isExist === "function") {
            return !handle.isExist();
        }
    } catch (e) {
        // 落到下面的缺省判定
    }
    return !(typeof handle.width === "number" && handle.width > 0);
}

/**
 * 在文本项里找第一个含关键字的。
 * @param {ReadonlyArray<OcrItem>} items
 * @param {ReadonlyArray<string>} keywords
 * @returns {OcrItem|null}
 */
export function findTextIn(items, keywords) {
    for (const item of items) {
        for (const keyword of keywords) {
            if (item.text.indexOf(keyword) >= 0) {
                return item;
            }
        }
    }
    return null;
}

// =====  坐标换算  =====
// 职责：把比例矩形换算为截图像素矩形
// 返回：像素矩形
// 边界：不读取界面，不判定数值

/**
 * 比例矩形换算为像素矩形。
 * @param {RatioRect} ratio
 * @param {Frame} frame 截图基准尺寸
 * @returns {PixelRect}
 */
export function rectFromRatio(ratio, frame) {
    return {
        x: Math.round(ratio.x * frame.width),
        y: Math.round(ratio.y * frame.height),
        width: Math.max(1, Math.round(ratio.w * frame.width)),
        height: Math.max(1, Math.round(ratio.h * frame.height))
    };
}

// =====  文本与数字  =====
// 职责：把 OCR 文本归一为半角、提取数字、按位置排序候选
// 返回：各自声明，抠不出数字为 null
// 边界：不读取界面，不判定量程

/**
 * 全角转半角。
 * @param {string} text
 * @returns {string}
 */
export function toHalfWidth(text) {
    return String(text).replace(/[\uFF01-\uFF5E]/g,
        ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}

/**
 * 在整屏文本里按正则找第一个数字。
 * @param {ReadonlyArray<OcrItem>} items
 * @param {RegExp} pattern 含一个捕获组，取 group 1
 * @param {string} label 日志用的项名
 * @returns {ResinCount}
 */
export function findNumberByPattern(items, pattern, label) {
    for (const item of items) {
        const text = toHalfWidth(item.text);
        const match = text.match(pattern);
        if (!match) {
            continue;
        }
        const value = parseInt(match[1], 10);
        if (!isNaN(value)) {
            resinLog.info(`${label}按「当前/上限」格式读到 ${value}（原文 "${item.text}"）`);
            return value;
        }
    }
    return null;
}

/**
 * 原粹按「21/200」格式读。界面里没有树脂名称文字，不做名称匹配。
 * @param {ReadonlyArray<OcrItem>} items
 * @returns {ResinCount}
 */
export function readOriginalCount(items) {
    return findNumberByPattern(items, /(\d{1,4})\s*[\/／]\s*200/, RESIN_LABELS.original);
}

/**
 * 从单条文本抠数字：全角转半角、去空白、斜杠取前段，其余字符丢弃。
 * @param {unknown} text
 * @returns {ResinCount} 抠不出 1~3 位数字时为 null
 */
export function extractNumberFromText(text) {
    if (text === null || text === undefined) {
        return null;
    }
    let raw = toHalfWidth(String(text)).replace(/\s/g, "");
    if (!raw) {
        return null;
    }

    // 「0/5」是当前/上限写法，取斜杠前那段；冒号多为斜杠被认歪
    if (/[\/／:：]/.test(raw)) {
        raw = raw.split(/[\/／:：]/)[0];
    }

    const digits = raw.replace(/\D/g, "");
    if (!/^\d{1,3}$/.test(digits)) {
        return null;
    }
    return parseInt(digits, 10);
}

/**
 * 从 OCR 结果取数字候选，按到数字区中心的距离打分并降序排列。
 * @param {ReadonlyArray<OcrItem>} items
 * @param {PixelRect} rect 数字区
 * @returns {NumberCandidate[]}
 */
export function pickClosestNumber(items, rect) {
    /** @type {NumberCandidate[]} */
    const candidates = [];
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    // 半对角线：框中心到框角的距离，用来把距离归一成 0~1
    const norm = Math.max(1, Math.hypot(rect.width / 2, rect.height / 2));

    for (const item of items) {
        const value = extractNumberFromText(item.text);
        if (value === null) {
            continue;
        }
        // 识别结果可能给截图坐标，也可能给相对识别区域的坐标，统一成框内坐标
        const localX = item.x >= rect.x - 4 ? item.x - rect.x : item.x;
        const localY = item.y >= rect.y - 4 ? item.y - rect.y : item.y;
        const cx = localX + item.width / 2;
        const cy = localY + item.height / 2;
        const distance = Math.hypot(cx - centerX, cy - centerY);
        candidates.push({
            value: value,
            text: item.text,
            score: Math.max(0, 1 - distance / norm)
        });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates;
}

// =====  校验与文案  =====
// 职责：校验读数是否可信，拼装通知、到期与返回值文案
// 返回：各自声明
// 边界：不读取界面，不修改读数

/**
 * 量程校验。
 * @param {ResinKind} kind
 * @param {unknown} value 待校验的原始读数
 * @param {number} attempt 第几次尝试，从 1 起
 * @returns {ResinCount} 合法返回数值，需要重试返回 null
 */
export function validateCount(kind, value, attempt) {
    const label = RESIN_LABELS[kind];
    if (value === null || value === undefined) {
        return null;  // 未读到，由调用方说明
    }

    const num = Number(value);
    if (!isFinite(num) || isNaN(num) || !Number.isInteger(num)) {
        resinLog.warn(`${label}识别结果非法（${String(value)}），需要重试`);
        return null;
    }
    if (num < 0) {
        resinLog.warn(`${label}识别值 ${num} 低于 0，需要重试`);
        return null;
    }

    const max = RESIN_LIMITS[kind];
    if (num <= max) {
        return num;
    }

    // 原粹可溢出：第 2 次（含）以后读到 200 < x < 999，按有效值采用
    if (kind === "original" && attempt >= 2 && num < 999) {
        resinLog.info(`${label}超出上限，第 ${attempt} 次读到 ${num}（200 < ${num} < 999），按有效值采用`);
        return num;
    }

    resinLog.warn(`${label}识别值 ${num} 超出上限 ${max}，需要重试`);
    return null;
}

/**
 * 单值展示。
 * @param {ResinCount} value
 * @returns {string} 未知时返回「未知」
 */
export function formatCount(value) {
    return value === null || value === undefined ? "未知" : String(value);
}

/**
 * 得分展示：保留 4 位小数，第 5 位起舍去。
 * @param {number} value 非数值原样转成字符串
 * @returns {string}
 */
export function formatScore(value) {
    if (typeof value !== "number" || !isFinite(value)) {
        return String(value);
    }
    // 先 toFixed(10) 抹平浮点尾巴再切字符串；用 ×1e4 截断会把 0.29 变成 0.2899
    const fixed = value.toFixed(10);
    return fixed.slice(0, fixed.indexOf(".") + 5);
}

/**
 * 通知写法：未知 / 17/200 / 须臾带天数 1（9天）。
 * @param {ResinKind} kind
 * @param {ResinCount} value
 * @param {ResinCount} [days] 须臾剩余天数
 * @returns {string}
 */
export function formatNotifyCount(kind, value, days) {
    if (value === null || value === undefined) {
        return "未知";
    }
    const cap = NOTIFY_CAPS[kind];
    const text = cap === undefined ? String(value) : `${value}/${cap}`;
    if (kind === "transient" && days !== null && days !== undefined) {
        return `${text}（${days}天）`;
    }
    return text;
}

/**
 * 须臾快到期提醒：持有且不足 3 天时返回文案。
 * @param {ResinCount} days 剩余天数
 * @param {ResinCount} count 持有数量
 * @returns {string|null} 不需提醒时为 null
 */
export function formatExpireReminder(days, count) {
    if (days === null || count === null || !(count > 0) || days >= 3) {
        return null;
    }
    if (days <= 0) {
        return "！！！须臾树脂今天过期，记得用掉！！！";
    }
    return `！！！须臾树脂 ${days} 天后过期，记得用掉！！！`;
}

/**
 * 从弹窗文字解析须臾剩余天数：认「9天后过期」，不足一天按 0 天。
 * @param {ReadonlyArray<Pick<OcrItem, "text">>} items
 * @returns {ResinCount} 读不到时为 null
 */
export function parseTransientExpireDays(items) {
    const text = items.map(item => String(item.text || "")).join("").replace(/\s/g, "");
    const byDay = text.match(/(\d{1,3})天后过期/);
    if (byDay) {
        return parseInt(byDay[1], 10);
    }
    if (/(\d{1,2})小时后过期/.test(text)) {
        return 0;
    }
    return null;
}

/**
 * 昵称：设置里填的名字，留空用缺省值。
 * @returns {string}
 */
export function readNickname() {
    const raw = (typeof settings !== "undefined" && settings) ? settings.nickname : null;
    const name = (raw === null || raw === undefined) ? "" : String(raw).trim();
    if (name.length > 0) {
        resinLog.info(`当前昵称：${name}（来自设置）`);
        return name;
    }
    resinLog.info(`当前昵称：${FALLBACK_NICKNAME}（设置里没填）`);
    return FALLBACK_NICKNAME;
}

/**
 * 拼装返回值。
 * @param {{
 *   resin: ResinCounts,
 *   want: ResinRequest,
 *   steps: CollectSteps,
 *   uid: string|null,
 *   transientDays: ResinCount,
 *   failure: string,
 *   startedAt: number
 * }} input
 * @returns {ResinReport}
 */
export function buildReport(input) {
    /** @type {ResinStats} */
    const stats = {
        success: input.failure === "",
        reason: input.failure,
        uid: input.uid,
        openSecret: input.steps.openSecret,
        clickPlus: input.steps.clickPlus,
        dialogClosed: input.steps.dialogClosed,
        unknown: RESIN_KINDS.filter(kind => input.want[kind] && input.resin[kind] === null),
        transientDays: input.transientDays,
        elapsedMs: Date.now() - input.startedAt
    };

    return {
        original: input.resin.original,
        condensed: input.resin.condensed,
        transient: input.resin.transient,
        fragile: input.resin.fragile,
        stats: stats,
        message: composeMessage(input)
    };
}

/**
 * 一行摘要：只列请求过的项，失败时追加原因。
 * @param {{resin: ResinCounts, want: ResinRequest, transientDays: ResinCount, failure: string}} input
 * @returns {string}
 */
function composeMessage(input) {
    /** @type {string[]} */
    const parts = [];
    for (const kind of RESIN_KINDS) {
        if (!input.want[kind]) {
            continue;
        }
        parts.push(`${RESIN_LABELS[kind]} ${formatPart(kind, input.resin[kind], input.transientDays)}`);
    }
    if (parts.length === 0) {
        parts.push("无读数请求");
    }
    let text = parts.join("  ");
    if (input.failure !== "") {
        text += `  ｜失败：${input.failure}`;
    }
    return text;
}

/**
 * 单项写法：未知 / 17/200 / 须臾带天数 0（2天）。
 * @param {ResinKind} kind
 * @param {ResinCount} value
 * @param {ResinCount} transientDays
 * @returns {string}
 */
function formatPart(kind, value, transientDays) {
    if (value === null) {
        return "未知";
    }
    if (kind === "transient") {
        return transientDays === null ? `${value}` : `${value}（${transientDays}天）`;
    }
    const cap = NOTIFY_CAPS[kind];
    return cap === undefined ? `${value}` : `${value}/${cap}`;
}

// =====  模板资源  =====
// 职责：懒加载图标与数字模板，缓存句柄，支持统一释放
// 返回：各自声明，模板缺失为 null
// 边界：不读取界面，不判定识别结果

/** 图标目录，按脚本根目录解析 */
const ICON_DIR = "assets/resin/";

const REPLENISH_BUTTON_PATH = ICON_DIR + "replenish_resin_button.png";
const CONDENSED_ICON_PATH = ICON_DIR + "condensed_resin.png";

/** 已加载的模板，键为脚本根相对路径 */
/** @type {Record<string, ImageMat>} */
const matCache = Object.create(null);

/**
 * 按路径加载模板，只缓存成功的。读取失败记一条日志并返回 null。
 * @param {string} path
 * @returns {ImageMat|null}
 */
function loadMat(path) {
    if (path in matCache) {
        return matCache[path];
    }
    try {
        const mat = file.readImageMatSync(path);
        matCache[path] = mat;
        return mat;
    } catch (e) {
        resinLog.warn(`模板读取失败 ${path}：${errorText(e)}`);
        return null;
    }
}

/**
 * 按规格表加载数字模板，缺失的项跳过。
 * @param {ReadonlyArray<{value: number, path: string}>} spec
 * @returns {DigitTemplate[]}
 */
function loadDigitTemplates(spec) {
    /** @type {DigitTemplate[]} */
    const out = [];
    for (const item of spec) {
        const mat = loadMat(item.path);
        if (mat) {
            out.push({ value: item.value, mat: mat });
        }
    }
    return out;
}

/**
 * 补充树脂加号的识别对象。
 * @returns {object}
 * @throws {Error} 模板缺失
 */
export function getReplenishButtonRo() {
    const mat = loadMat(REPLENISH_BUTTON_PATH);
    if (!mat) {
        throw new Error(`补充树脂加号模板缺失：${REPLENISH_BUTTON_PATH}`);
    }
    return RecognitionObject.templateMatch(mat);
}

/**
 * 浓缩树脂图标的识别对象。
 * @returns {object}
 * @throws {Error} 模板缺失
 */
export function getCondensedIconRo() {
    const mat = loadMat(CONDENSED_ICON_PATH);
    if (!mat) {
        throw new Error(`浓缩树脂图标模板缺失：${CONDENSED_ICON_PATH}`);
    }
    return RecognitionObject.templateMatch(mat);
}

/** 浓缩数字模板：白色 0~5，覆盖浓缩上限 */
/** @type {ReadonlyArray<{value: number, path: string}>} */
const CONDENSED_DIGIT_SPEC = [
    { value: 0, path: ICON_DIR + "num0_white.png" },
    { value: 1, path: ICON_DIR + "num1_white.png" },
    { value: 2, path: ICON_DIR + "num2_white.png" },
    { value: 3, path: ICON_DIR + "num3_white.png" },
    { value: 4, path: ICON_DIR + "num4_white.png" },
    { value: 5, path: ICON_DIR + "num5_white.png" }
];

/** 弹窗数字模板：底色偏亮，深色 1~4 与白色 0/5 都试 */
/** @type {ReadonlyArray<{value: number, path: string}>} */
const DIALOG_DIGIT_SPEC = [
    { value: 0, path: ICON_DIR + "num0_white.png" },
    { value: 1, path: ICON_DIR + "num1.png" },
    { value: 2, path: ICON_DIR + "num2.png" },
    { value: 3, path: ICON_DIR + "num3.png" },
    { value: 4, path: ICON_DIR + "num4.png" },
    { value: 5, path: ICON_DIR + "num5_white.png" }
];

/**
 * 浓缩数字模板。
 * @returns {DigitTemplate[]}
 */
export function getCondensedDigitMats() {
    return loadDigitTemplates(CONDENSED_DIGIT_SPEC);
}

/**
 * 弹窗数字模板。
 * @returns {DigitTemplate[]}
 */
export function getDialogDigitMats() {
    return loadDigitTemplates(DIALOG_DIGIT_SPEC);
}

/** 须臾 / 脆弱树脂图标 */
/** @type {Record<"transient" | "fragile", string>} */
const OTHER_RESIN_ICONS = {
    transient: ICON_DIR + "transient_resin.png",
    fragile: ICON_DIR + "fragile_resin.png"
};

/**
 * 须臾与脆弱图标。
 * @returns {{transient: ImageMat|null, fragile: ImageMat|null}}
 */
export function getOtherResinIconMats() {
    return {
        transient: loadMat(OTHER_RESIN_ICONS.transient),
        fragile: loadMat(OTHER_RESIN_ICONS.fragile)
    };
}

/**
 * 释放全部模板句柄并清空缓存。
 * @returns {void}
 */
export function disposeResources() {
    for (const path of Object.keys(matCache)) {
        safeDispose(matCache[path]);
        delete matCache[path];
    }
}
