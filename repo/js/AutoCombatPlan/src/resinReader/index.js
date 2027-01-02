/**
 * index.js — 树脂读数
 *
 * 对外入口。readResin 定义在本文件，读完这段即可调用，不需要看其他文件。
 * 内部文件不对外：resin.js 执行、utils.js 类型与工具。
 */

import { collectOnce } from "./resin.js";

/** @typedef {import("./utils.js").ResinKind} ResinKind */
/** @typedef {import("./utils.js").ResinCount} ResinCount */
/** @typedef {import("./utils.js").ResinRequest} ResinRequest */
/** @typedef {import("./utils.js").ResinStats} ResinStats */
/** @typedef {import("./utils.js").ResinReport} ResinReport */

/**
 * 读取四项树脂。唯一入口，不抛异常。
 * 模板 Mat 的释放与界面复位由本函数收尾，调用方不需要处理。
 *
 * 用法：
 *   const r = await readResin(true, false, false, false);  // 只读原粹
 *
 * 返回 { original, condensed, transient, fragile, stats, message }：
 *
 *   original / condensed / transient / fragile
 *       number 读到的值（0 是确认为零）；null 未请求或没读到。
 *       两者看 stats.unknown 区分：在里面的就是请求了但没读到。
 *   stats.success     true 全流程成功；false 时看 stats.reason
 *   stats.reason      success=false 的一行原因；成功为空串
 *   stats.unknown     请求了但没读到的项名，如 ["condensed"]
 *   stats.uid         账号 UID；未进界面为 null
 *   stats.openSecret / clickPlus / dialogClosed
 *                     "done" | "failed" | "skip"
 *   stats.transientDays  须臾剩余天数；null 未知
 *   stats.elapsedMs   耗时，毫秒
 *   message           一行摘要，可直接进日志
 *
 * @param {boolean} original  读原粹
 * @param {boolean} condensed 读浓缩
 * @param {boolean} transient 读须臾
 * @param {boolean} fragile   读脆弱
 * @returns {Promise<ResinReport>}
 */
export async function readResin(original, condensed, transient, fragile) {
    /** @type {ResinRequest} */
    const want = {
        original: original === true,
        condensed: condensed === true,
        transient: transient === true,
        fragile: fragile === true
    };
    return collectOnce(want);
}
