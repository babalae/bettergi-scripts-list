/**
 * report.js — 生成通知文本与失败判定。
 * 入口：render()、isFailed()。
 */

// =====  常量  =====

/** dayType → 完整活动名 */
export const DAY_CN = {
  leyline: "地脉移涌",
  material: "盛材移涌",
  artifact: "祝圣移涌",
  stygian: "幽境危战",
  normal: "日常",
  guide: "培养指南",
};

/** 仅这三日输出「双倍」次数 */
const DOUBLE_DAYS = ["leyline", "material", "artifact"];

/** today.index 0 周日 … 6 周六 */
const WEEK_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 仅原粹、浓缩存在固定上限；须臾上限随持有天数变化，脆弱无上限，均不输出分母 */
const RESIN_CAP = { original: 200, condensed: 5 };

/** 原粹 20 为一轮；每日最低消耗 6 轮（120 树脂） */
const RESIN_PER_ROUND = 20;
const DAILY_ROUNDS_MIN = 6;
const DAILY_RESIN_MIN = DAILY_ROUNDS_MIN * RESIN_PER_ROUND;

// =====  入口  =====

/**
 * 生成通知文本。
 * @param {object} ctx 运行上下文，读 snapshot / version / dayType / baseDayType / today / doubles / resin / runs / failed / aborted
 * @returns {string} 通知正文
 */
export function render(ctx) {
  if (ctx.aborted) return `已中止：${ctx.aborted}`;
  const { before, after, full } = ctx.resin;

  // 首行失败标记：任务失败、中止或当日消耗不足
  const short = resinShort(before, after);
  const failed = ctx.failed.length > 0 || !!ctx.aborted || short;

  // 日型段：「 | 日型（周几）」；双倍日型及培养指南承接盛材日追加「：双倍 {完成}/{总数}」
  let day = "";
  if (ctx.today) {
    const guideMaterial = ctx.baseDayType === "material";
    const label = guideMaterial ? `${DAY_CN.guide}（${DAY_CN.material}）` : DAY_CN[ctx.dayType];
    day = ` | ${label}（${WEEK_CN[ctx.today.index]}）`;
    if (guideMaterial || DOUBLE_DAYS.includes(ctx.dayType)) {
      day += `：双倍 ${num(ctx.doubles.done)}/${num(ctx.doubles.total)}`;
    }
  }

  // 须臾天数括号：「（余 N 天）」；须臾或天数未读到时为空串
  const days = full && full.transient !== null && full.stats.transientDays !== null
    ? `（余 ${full.stats.transientDays} 天）`
    : "";

  // 目标段：每条「{活动类型}：{副本}」，双倍段追加「 ×{次数}」，多条换行；无任务时为空串
  const runs = ctx.runs
    .map((run) => `${run.tag}：${run.label}${run.rounds > 0 ? ` ×${run.rounds}` : ""}`)
    .join("\n");

  // 每日委托检查提示：消耗不足时输出「注意：今日体力消耗不足120树脂，请检查每日委托是否完成」，未触发时为空串
  const notice = short
    ? `注意：今日体力消耗不足${DAILY_RESIN_MIN}树脂，请检查每日委托是否完成！！！`
    : "";

  // 失败段：每条「✗ {任务名}：{失败原因}」，多条换行；无失败时为空串
  const fails = ctx.failed.map((fail) => `✗ ${fail.label}：${fail.error}`).join("\n");

  // 通知正文（读数缺失：起始 / 结束为「?」，浓缩 / 须臾 / 脆弱为「未知」）：
  // 自动战斗计划（ACP）{失败标记}
  // 游戏版本：{版本}{日型}
  // {昵称}：{UID}
  // 原粹：{起始} → {结束}/200 · 浓缩 {浓缩}
  // 须臾 {须臾}{天数} · 脆弱 {脆弱}
  // {副本执行情况}
  // {每日委托检查提示}
  // ✗ {任务名}：{失败原因}

  return [
    `自动战斗计划（ACP）${failed ? " · 有失败" : ""}`,
    `游戏版本：${ctx.version || "?"}${day}`,
    `${ctx.snapshot.account.name}：${ctx.snapshot.uid}`,
    `原粹：${num(before)} → ${num(after)}/200 · 浓缩 ${count("condensed", full?.condensed)}`,
    `须臾 ${count("transient", full?.transient)}${days} · 脆弱 ${count("fragile", full?.fragile)}`,
    runs,
    notice,
    fails,
  ].filter(Boolean).join("\n");
}

/**
 * 失败判定：存在任务失败、中止或当日消耗不足时返回 true，通知走 error；否则走 send。
 * @param {object} ctx 运行上下文，读 failed / aborted / resin
 * @returns {boolean} 存在失败、中止或消耗不足时为 true
 */
export function isFailed(ctx) {
  return ctx.failed.length > 0 || !!ctx.aborted || resinShort(ctx.resin.before, ctx.resin.after);
}

// =====  辅助  =====

/** 当日消耗不足：按原粹差 /20 四舍五入计次，任一读数缺失或达到 6 轮时返回 false */
function resinShort(before, after) {
  if (before === null || after === null) return false;
  const rounds = Math.round((before - after) / RESIN_PER_ROUND);
  return rounds < DAILY_ROUNDS_MIN;
}

function num(value) {
  return value === null || value === undefined ? "?" : String(value);
}

/** 有上限输出「12/200」，无上限输出数值，缺失时输出「未知」 */
function count(kind, value) {
  if (value === null || value === undefined) return "未知";
  const cap = RESIN_CAP[kind];
  return cap ? `${value}/${cap}` : String(value);
}
