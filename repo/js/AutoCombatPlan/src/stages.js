/**
 * stages.js — 一天的执行程序：按日型跑双倍，再进日常阶段与备选副本；唯一调 tasks.js 的地方。
 * 对外从 runDay() 进。
 */

import { pick } from "./schedule.js";
import { createLogger } from "./log.js";
import { DAY_CN } from "./report.js";
import { runDomain, runLeyline, runStygian } from "./tasks.js";

const actLog = createLogger("自动战斗");

/** 原粹够 20 一轮；不够时看浓缩 */
const RESIN_MIN = 20;

/** 双倍一次的原粹消耗，用来折算打了几次 */
const COST_PER_ROUND = 20;

/**
 * 跑完一天该执行的部分，到收尾点即返回。
 * @param {object} ctx 运行上下文，读 snapshot / dayType / rounds / bosses，写 runs / failed / doubles / resin / snapshot.state.played
 * @param {Function} readResin `resinReader` 的 readResin，四个布尔原样透传（原粹 / 浓缩 / 须臾 / 脆弱）
 * @returns {Promise<void>} 执行完即返回，剩收尾
 */
export async function runDay(ctx, readResin) {
  const { account, options } = ctx.snapshot;
  actLog.info(`阶段：执行日型 ${DAY_CN[ctx.dayType] || ctx.dayType}，双倍 ${ctx.rounds} 次`);

  if (ctx.dayType === "leyline") {
    if (account.leyline) {
      actLog.info(`阶段：双倍 地脉 ${account.leyline.country} / ${account.leyline.type} ×${ctx.rounds}`);
      await doubleLeyline(ctx, account);
      await countDoubles(ctx, readResin);
    } else {
      actLog.info("阶段：没有配置地脉移涌，跳过双倍");
    }
  } else if (ctx.dayType === "artifact") {
    if (account.artifact) {
      actLog.info(`阶段：双倍 祝圣 ${account.artifact.domain} ×${ctx.rounds}`);
      await doubleArtifact(ctx, account);
      await countDoubles(ctx, readResin);
    } else {
      actLog.info("阶段：没有配置祝圣移涌，跳过双倍");
    }
  } else if (ctx.dayType === "material") {
    await doubleMaterial(ctx, account, options);
    await countDoubles(ctx, readResin);
  } else if (ctx.dayType === "stygian" && !(account.stygian.materials && firstMaterial(account, options, ctx))) {
    actLog.info(`阶段：幽境 第 ${account.stygian.boss} 场`);
    await stygianOnce(ctx, account);
    const pack = await readResin(true, true, true, true);
    if (!pack.stats.success) ctx.failed.push({ label: "树脂读取", error: pack.stats.reason });
    if (confirmedLow(pack)) {
      actLog.info("阶段：幽境后树脂确认不足，收尾");
      return;
    }
    actLog.info("阶段：幽境后树脂可继续，进入备选");
    await fallback(ctx, account);
    return;
  }

  await daily(ctx, account, options, readResin);
}

// =====  双倍  =====

async function doubleLeyline(ctx, account) {
  const leyline = account.leyline;
  await runTask(ctx, "地脉移涌", `${leyline.country} / ${leyline.type}`, ctx.rounds, () =>
    runLeyline({ flower: leyline.type, country: leyline.country, count: ctx.rounds, only20: true }, execOpts(account, leyline.fight)));
}

async function doubleArtifact(ctx, account) {
  const domain = account.artifact.domain;
  await runTask(ctx, "祝圣移涌", domain, ctx.rounds, () =>
    runDomain({ domain, roundNum: ctx.rounds, only20: true }, execOpts(account, account.artifact.fight)));
}

async function doubleMaterial(ctx, account, options) {
  const first = firstMaterial(account, options, ctx);
  if (first) {
    actLog.info(`阶段：双倍 盛材（材料清单）${first.domain}`);
    await doubleMaterialTarget(ctx, account, first);
    return;
  }
  if (!account.material) {
    actLog.info("阶段：双倍 盛材不可执行，跳过");
    return;
  }
  const material = account.material;
  const target = pick(options, material.domain, material.material, ctx);
  if (!target.canRun) {
    actLog.info("阶段：双倍 盛材不可执行，跳过");
    return;
  }
  actLog.info(`阶段：双倍 盛材（单条配置）${material.domain}`);
  await doubleMaterialTarget(ctx, account, { domain: material.domain, group: target.group, fight: material.fight });
}

async function doubleMaterialTarget(ctx, account, target) {
  await runTask(ctx, "盛材移涌", target.domain, ctx.rounds, () =>
    runDomain({ domain: target.domain, roundNum: ctx.rounds, only20: true, pick: target.group }, execOpts(account, target.fight)));
}

// =====  双倍次数  =====

/** 双倍只放原粹 20 档，打完读原粹 + 浓缩：原粹差折算打了几次，用来确认次数用完没有 */
async function countDoubles(ctx, readResin) {
  const pack = await readResin(true, true, false, false);
  if (!pack.stats.success) ctx.failed.push({ label: "树脂读取", error: pack.stats.reason });
  ctx.resin.after = pack.original;
  if (ctx.resin.before === null || pack.original === null) {
    ctx.doubles.done = null;
    actLog.info("阶段：双倍折算失败（读数缺失），次数未知");
    return;
  }
  const used = Math.round((ctx.resin.before - pack.original) / COST_PER_ROUND);
  ctx.doubles.done = Math.max(0, Math.min(ctx.rounds, used));
  actLog.info(`阶段：双倍折算 ${ctx.doubles.done}/${ctx.rounds}（原粹 ${ctx.resin.before} → ${pack.original}）`);
}

// =====  日常阶段  =====

async function daily(ctx, account, options, readResin) {
  const material = firstMaterial(account, options, ctx);
  if (material) {
    actLog.info(`阶段：日常 材料清单 ${material.domain}`);
    await runTask(ctx, "日常", material.domain, 0, () =>
      runDomain({ domain: material.domain, pick: material.group }, execOpts(account, material.fight)));
    return;
  }

  const entry = rotationEntry(account, ctx.snapshot.state.played);
  if (!entry) {
    actLog.info("阶段：日常没有可执行的轮换条目，收尾");
    return;
  }

  if (entry.kind === "artifact") {
    actLog.info(`阶段：日常 轮换（圣遗物）${entry.domain}`);
    const result = await runTask(ctx, "日常", entry.domain, 0, () =>
      runDomain({ domain: entry.domain }, execOpts(account, entry.fight)));
    if (result.status === "done") ctx.snapshot.state.played.push(entry);
    return;
  }

  actLog.info(`阶段：日常 轮换（${entry.country} / ${entry.type}）`);
  const result = await runTask(ctx, "日常", `${entry.country} / ${entry.type}`, 0, () =>
    runLeyline({ flower: entry.type, country: entry.country }, execOpts(account, entry.fight)));
  if (result.status === "done") ctx.snapshot.state.played.push(entry);
  const pack = await readResin(true, true, true, true);
  if (!pack.stats.success) ctx.failed.push({ label: "树脂读取", error: pack.stats.reason });
  if (confirmedLow(pack)) {
    actLog.info("阶段：日常后树脂确认不足，收尾");
    return;
  }
  actLog.info("阶段：日常后树脂可继续，进入备选");
  await fallback(ctx, account);
}

// =====  幽境与备选  =====

async function stygianOnce(ctx, account) {
  const boss = Number(account.stygian.boss);
  const name = ctx.bosses[boss - 1];
  await runTask(ctx, "幽境危战", name ? `第 ${boss} 场 · ${name}` : `第 ${boss} 场`, 0, () =>
    runStygian({ boss }, execOpts(account)));
}

async function fallback(ctx, account) {
  if (!account.fallback) {
    actLog.info("阶段：没有配置备选副本，跳过");
    return;
  }
  actLog.info(`阶段：备选 ${account.fallback.domain}`);
  await runTask(ctx, "备选副本", account.fallback.domain, 0, () =>
    runDomain({ domain: account.fallback.domain }, execOpts(account, account.fallback.fight)));
}

// =====  折算  =====

/** Materials 里第一条能打的材料本；全不可打给 null */
function firstMaterial(account, options, day) {
  for (const item of account.materials) {
    const target = pick(options, item.domain, item.material, day);
    if (target.canRun) return { domain: item.domain, group: target.group, fight: item.fight };
  }
  return null;
}

/** 第一条还没打过的轮换条目；整轮打完就清空 played 回到第一条，列表为空给 undefined */
function rotationEntry(account, played) {
  const pending = account.rotation.find((item) => !played.some((done) => sameTarget(done, item)));
  if (pending) return pending;
  // 整轮打完：清空本轮记录重开一圈；played 与 ctx.snapshot.state.played 是同一个数组，收尾照常写回
  played.length = 0;
  return account.rotation[0];
}

function sameTarget(a, b) {
  if (a.kind !== b.kind) return false;
  return a.kind === "artifact"
    ? a.domain === b.domain
    : a.type === b.type && a.country === b.country;
}

/** 账户侧透传项：卡自己的 fight 优先，缺了用全局；maxStar 面板存数字，本体要字符串 */
function execOpts(account, fight) {
  const base = account.teams.global;
  return {
    combatTeam: fight?.combat ?? base.combat,
    friendshipTeam: base.friendship,
    strategy: fight?.strategy ?? base.strategy,
    salvage: account.salvage.on,
    maxStar: String(account.salvage.maxStar),
  };
}

// =====  记录  =====

/** 执行一个任务：完成进 runs，失败进 failed；结果原样返回给调用方判后续 */
async function runTask(ctx, tag, label, rounds, call) {
  actLog.info(`任务：${tag} ${label} 开始`);
  const result = await call();
  if (result.status === "done") {
    ctx.runs.push({ tag, label, rounds });
    actLog.info(`任务：${tag} ${label} 完成`);
  } else if (result.status === "failed") {
    ctx.failed.push({ label, error: result.error });
    actLog.error(`任务：${tag} ${label} 失败 ${result.error}`);
  } else {
    actLog.info(`任务：${tag} ${label} 树脂不足，本体未开打`);
  }
  return result;
}

/** 确认不够才停：原粹读到且 < 20、浓缩读到且为 0；任一没读到都当无法确认，继续打 */
function confirmedLow(pack) {
  return pack.original !== null && pack.original < RESIN_MIN && pack.condensed === 0;
}
