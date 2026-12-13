/**
 * report.js — 通知文本：按 ctx 拼一条中文汇报，缺哪段跳哪段。
 * 对外从 render() 进。
 */

/** dayType → 完整活动名 */
export const DAY_CN = {
  leyline: "地脉移涌",
  material: "盛材移涌",
  artifact: "祝圣移涌",
  stygian: "幽境危战",
  normal: "日常",
};

/** 双倍日型：只有这三天带「双倍」次数 */
const DOUBLE_DAYS = ["leyline", "material", "artifact"];

/** today.index 0 周日 … 6 周六 */
const WEEK_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 只有原粹、浓缩有固定上限；须臾上限随持有天数变、脆弱没有上限，都不写分母 */
const RESIN_CAP = { original: 200, condensed: 5 };

/**
 * 拼一条通知文本。
 * @param {object} ctx 运行上下文，读 snapshot / version / dayType / today / rounds / doubles / resin / runs / failed / aborted
 * @returns {string} 通知正文
 */
export function render(ctx) {
  if (ctx.aborted) return `已中止：${ctx.aborted}`;

  const lines = [head(ctx), `游戏版本：${ctx.version || "?"}`, identity(ctx), `原粹：${num(ctx.resin.before)}→${num(ctx.resin.after)}`, dayLine(ctx)].filter(Boolean);
  if (ctx.resin.full) lines.push(...resinLines(ctx.resin.full));
  for (const run of ctx.runs) lines.push(runLine(run));
  for (const fail of ctx.failed) lines.push(`✗ ${fail.label}：${fail.error}`);
  return lines.join("\n");
}

/**
 * 有失败或中止 → 通知走 error，否则 send。
 * @param {object} ctx 运行上下文，读 failed / aborted
 * @returns {boolean} 有失败或中止为 true
 */
export function isFailed(ctx) {
  return ctx.failed.length > 0 || !!ctx.aborted;
}

// =====  行  =====

/** 首行：脚本名；有失败行尾接「有失败」 */
function head(ctx) {
  return `自动战斗计划（ACP）${isFailed(ctx) ? " · 有失败" : ""}`;
}

/** 昵称：uid；缺昵称只留 uid */
function identity(ctx) {
  const name = ctx.snapshot.account.name;
  return name ? `${name}：${ctx.snapshot.uid}` : ctx.snapshot.uid;
}

/** 日型行：只有双倍日型带「双倍 done/total」；树脂不可执行时还没判日型，整行不出 */
function dayLine(ctx) {
  if (!ctx.today) return "";
  const day = `${DAY_CN[ctx.dayType]}（${WEEK_CN[ctx.today.index]}）`;
  return DOUBLE_DAYS.includes(ctx.dayType) ? `${day}：双倍 ${num(ctx.doubles.done)}/${num(ctx.doubles.total)}` : day;
}

/** 四项两行；须臾数量没读到时天数也不括 */
function resinLines(full) {
  const days = full.transient !== null && full.stats.transientDays !== null
    ? `（余 ${full.stats.transientDays} 天）`
    : "";
  return [
    `原粹 ${count("original", full.original)} · 浓缩 ${count("condensed", full.condensed)}`,
    `须臾 ${count("transient", full.transient)}${days} · 脆弱 ${count("fragile", full.fragile)}`,
  ];
}

/** 目标行：阶段：目标；双倍段补次数，日常 / 幽境 / 备选打到耗尽不写次数 */
function runLine(run) {
  return `${run.tag}：${run.label}${run.rounds > 0 ? ` ×${run.rounds}` : ""}`;
}

function num(value) {
  return value === null || value === undefined ? "?" : String(value);
}

/** 有上限写「12/200」，没上限写裸数字，读不到写「未知」 */
function count(kind, value) {
  if (value === null || value === undefined) return "未知";
  const cap = RESIN_CAP[kind];
  return cap ? `${value}/${cap}` : String(value);
}
