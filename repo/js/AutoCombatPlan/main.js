/**
 * main.js — 入口：按 settings.mode 分发；「直接运行」跑一天主链，其余模式不做事。
 * 一天主链：读盘 → 检测树脂 → 读取日型 → 执行日型程序 → 收尾。
 */

import { loadSnapshot, savePlayed } from "./src/config.js";
import { resolveDay } from "./src/gameclock.js";
import { checkGuide } from "./src/guideCheck.js";
import { openPanel } from "./src/htmlmask/index.js";
import { createLogger, section } from "./src/log.js";
import { runProbe } from "./src/probe.js";
import { DAY_CN, isFailed, render } from "./src/report.js";
import { readResin } from "./src/resinReader/index.js";
import { runDay } from "./src/stages.js";

const MODE_PANEL = "打开配置面板";
const MODE_RUN = "直接运行";
const MODE_PROBE = "参数探针";

/** 原粹够一轮的下限；不够时看浓缩 */
const RESIN_MIN = 20;

/** ctx.today.index 0 周日 … 6 周六 */
const WEEK_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const actLog = createLogger();

// =====  模式分发  =====

(async function () {
  syncUidOptions();

  const opt = typeof settings !== "undefined" && settings ? settings : {};
  const mode = String(opt.mode || MODE_PANEL);

  if (mode === MODE_PANEL) {
    try {
      await openPanel();
    } catch (e) {
      actLog.error(`[面板] 打开失败：${errText(e)}`);
    }
    return;
  }
  if (mode === MODE_PROBE) {
    try {
      runProbe();
    } catch (e) {
      actLog.error(`[面板] 探针失败：${errText(e)}`);
    }
    return;
  }
  if (mode !== MODE_RUN) {
    actLog.info(`[开始] 当前模式「${mode}」，不做任何事`);
    return;
  }
  section("主链");
  actLog.info(`[开始] 模式「${mode}」`);
  await runToday();
})();

// =====  一天主链  =====

/** 读盘 → 检测树脂 → 读取日型 → 执行日型程序 → 收尾；读盘中止只发通知 */
async function runToday() {
  actLog.info("[读盘] 开始");
  const ctx = {
    startedAt: Date.now(),
    snapshot: null,
    version: "",
    today: null,
    dayType: "",
    baseDayType: "",
    allOpen: false,
    rounds: 0,
    bosses: [],
    doubles: { done: 0, total: 0 },
    resin: { before: null, after: null, full: null },
    runs: [],
    failed: [],
    aborted: "",
  };

  try {
    ctx.snapshot = loadSnapshot();
  } catch (e) {
    ctx.aborted = errText(e);
    actLog.error(`[读盘] 失败 ${ctx.aborted}`);
    return notify(ctx);
  }
  actLog.info(`[读盘] uid ${ctx.snapshot.uid}，昵称 ${ctx.snapshot.account.name}，本轮已打 ${ctx.snapshot.state.played.length} 条`);

  // 检测树脂：确认原粹不够 20 且没有浓缩，今天没有可做的事；读不到按未知继续
  const first = await readResin(true, true, true, true);
  actLog.info(`[树脂] ${first.message}`);
  ctx.resin.before = first.original;
  ctx.resin.full = first; // 后面的日志用：失败也留一份「未知」
  if (!first.stats.success) ctx.failed.push({ label: "树脂读取", error: first.stats.reason });
  if (first.original !== null && first.original < RESIN_MIN && first.condensed === 0) {
    actLog.info(`[树脂] 不足（原粹 ${first.original}，无浓缩），今天不执行`);
    return finish(ctx);
  }
  if (!first.stats.success) actLog.warn(`[树脂] 读取失败（${first.stats.reason}），按未知继续`);

  // 读取日型
  try {
    Object.assign(ctx, resolveDay(ctx.snapshot));
  } catch (e) {
    ctx.aborted = errText(e);
    actLog.error(`[日型] 读取失败 ${ctx.aborted}`);
    return finish(ctx);
  }
  ctx.doubles.total = ctx.rounds;
  actLog.info(`[日型] ${DAY_CN[ctx.dayType]}，${ctx.today.date}（${WEEK_CN[ctx.today.index]}），版本 ${ctx.version}，双倍 ${ctx.rounds} 次，全开 ${ctx.allOpen ? "是" : "否"}`);

  // 培养指南：勾选则检查提升指南，有目标时改为 guide 日型并记住原日型
  if (ctx.snapshot.account.plan.on) {
    let check;
    try {
      check = await checkGuide();
    } catch (e) {
      ctx.aborted = errText(e);
      actLog.error(`[检查] 失败 ${ctx.aborted}`);
      return finish(ctx);
    }
    if (check.success) {
      ctx.baseDayType = ctx.dayType;
      ctx.dayType = "guide";
      actLog.info(`[切换] ${DAY_CN[ctx.baseDayType]} → 培养指南`);
    }
  }

  // 执行日型程序
  // 任务层逃逸的异常（如游戏未就绪时参数构造失败）记一条失败，仍走收尾通知
  try {
    await runDay(ctx, readResin);
  } catch (e) {
    ctx.failed.push({ label: "执行", error: errText(e) });
    actLog.error(`[执行] 异常 ${errText(e)}`);
  }
  actLog.info(`[执行] 完成，成功 ${ctx.runs.length} 项，失败 ${ctx.failed.length} 项`);

  // 收尾
  await finish(ctx);
}

/** 收尾：回主界面 → 树脂终点读数 → 写 played → 通知 */
async function finish(ctx) {
  section("收尾");
  actLog.info(`[主界面] 本轮成功 ${ctx.runs.length} 项，失败 ${ctx.failed.length} 项`);
  try {
    await genshin.returnMainUi();
  } catch (e) {
    actLog.warn(`[主界面] 返回失败（不影响结果）${errText(e)}`);
  }

  if (ctx.runs.length > 0) {
    const pack = await readResin(true, true, true, true);
    actLog.info(`[树脂] ${pack.message}`);
    ctx.resin.full = pack;
    ctx.resin.after = pack.original;
    if (!pack.stats.success) ctx.failed.push({ label: "树脂读取", error: pack.stats.reason });
  } else {
    actLog.info("[树脂] 本轮没有执行任何任务，跳过终点读取");
  }

  try {
    savePlayed(ctx.snapshot.state.played);
    actLog.info(`[存档] played 已写盘，共 ${ctx.snapshot.state.played.length} 条`);
  } catch (e) {
    ctx.failed.push({ label: "轮换状态", error: errText(e) });
  }

  actLog.info(`[通知] ${isFailed(ctx) ? "有失败，发错误通知" : "无失败，发正常通知"}`);
  notify(ctx);
  actLog.info(`[耗时] ${Math.round((Date.now() - ctx.startedAt) / 1000)} 秒`);
}

/** 发通知：有失败或中止走 error，否则 send；发送失败只记日志 */
function notify(ctx) {
  const text = render(ctx);
  try {
    if (typeof notification === "undefined" || !notification) {
      actLog.warn(`[通知] 组件不可用，跳过发送\n${text}`);
      return;
    }
    if (isFailed(ctx)) {
      if (typeof notification.error === "function") notification.error(text);
      else notification.send(text);
    } else {
      notification.send(text);
    }
  } catch (e) {
    actLog.error(`[通知] 发送失败（不影响结果）：${errText(e)}\n${text}`);
  }
}

function errText(e) {
  return e && e.message ? e.message : String(e);
}

// =====  设置页  =====

/** 让 BGI 设置页的 UID 下拉跟着 config/ 走：账号有增减就重写这一项，当前 uid 排第一 */
function syncUidOptions() {
  const cur = typeof settings !== "undefined" && settings ? String(settings.uid || "") : "";
  const order = accountsUnderConfig();
  if (!order.length) return;
  const first = order.indexOf(cur);
  if (first > 0) order.unshift(order.splice(first, 1)[0]);

  let form;
  try {
    form = JSON.parse(file.readTextSync("settings.json"));
  } catch (e) {
    actLog.warn(`[设置] 读取失败，跳过 UID 下拉同步：${errText(e)}`);
    return;
  }
  if (!Array.isArray(form)) {
    actLog.warn("[设置] 不是数组，跳过 UID 下拉同步");
    return;
  }
  const item = form.find((x) => x && x.name === "uid");
  if (!item) {
    actLog.warn("[设置] 没有 uid 项，跳过 UID 下拉同步");
    return;
  }
  const same = item.type === "select"
    && Array.isArray(item.options)
    && item.options.length === order.length
    && item.options.every((v, i) => String(v) === order[i]);
  if (same) return;

  item.type = "select";
  item.options = order;
  item.default = order[0];
  try {
    if (file.writeTextSync("settings.json", JSON.stringify(form, null, 2) + "\n", false) === false) {
      actLog.warn("[设置] 写入失败，UID 下拉下次再同步");
    }
  } catch (e) {
    actLog.warn(`[设置] 写入失败，UID 下拉下次再同步：${errText(e)}`);
  }
}

/** config/ 下的账号 UID，排好序 */
function accountsUnderConfig() {
  const out = [];
  try {
    for (const path of Array.from(file.readPathSync("config"))) {
      const base = String(path).replace(/\\/g, "/").split("/").pop();
      const hit = /^(\d+)\.json$/i.exec(base);
      if (hit) out.push(hit[1]);
    }
  } catch (e) {
    actLog.warn(`[设置] 读取账号目录失败：${errText(e)}`);
  }
  out.sort();
  return out;
}
