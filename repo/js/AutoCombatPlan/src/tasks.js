/**
 * 三类副本任务的执行入口：翻译参数 → 调本体 → 返回结果。
 *
 *   runDomain(params, opts)   秘境
 *   runLeyline(params, opts)  地脉
 *   runStygian(params, opts)  幽境
 *
 * params 即 step.params，字段按类型见下
 *
 * params.domain
 *   domain      string    副本名称
 *   roundNum    number    刷取轮数；仅 only20 时必传
 *   only20      boolean   双倍日：按次领奖、只吃 20 档；不传 = 打到树脂耗尽
 *   pick        string?   材料组号，空 = 不选
 *
 * params.leyline
 *   flower      string    地脉花类型
 *   country     string    地区
 *   count       number    次数；仅 only20 时必传
 *   only20      boolean   双倍日：按次领奖、只吃 20 档；不传 = 打到本体停
 *
 * params.stygian
 *   boss        number    第几场
 *
 * opts
 *   combatTeam      string?   队伍名，空 = 不切
 *   friendshipTeam  string?   好感队，仅地脉
 *   strategy        string?   策略文件名，空 = 用本体全局
 *   salvage         boolean   结束后自动分解圣遗物，仅秘境 / 幽境
 *   maxStar         string    分解星级上限 "1"–"4"，仅秘境 / 幽境
 *
 * 返回
 *   { status: "done" }                     成功
 *   { status: "resinExhausted" }           树脂不足、本体未开打，不算失败
 *   { status: "failed", error: string }    失败，error 为原因
 *
 * 缺省值与取值合法性由调用方保证，本层只透传。
 * 以上读完即可调用；再往后是实现，非必要不继续读。
 */

import { createLogger } from "./log.js";

const actLog = createLogger("自动战斗");

/** 手动改 true：三个入口只打印构造出的参数、不调本体；日常链路自测用，平时必须是 false */
const PROBE = false;

/** 探针要打印的字段路径，与 `docs/rules.md` 的三张本体字段表一一对应 */
const DOMAIN_FIELDS = [
  "DomainName", "PartyName", "DomainRoundNum", "SundaySelectedValue",
  "SpecifyResinUse", "OriginalResin20UseCount", "OriginalResin40UseCount",
  "OriginalResinUseCount", "CondensedResinUseCount", "TransientResinUseCount",
  "FragileResinUseCount", "AutoArtifactSalvage", "MaxArtifactStar",
  "RewardRecognitionEnabled", "CombatStrategyPath",
];
const LEYLINE_FIELDS = [
  "Country", "LeyLineOutcropType", "Team", "FriendshipTeam",
  "IsResinExhaustionMode", "Count", "OpenModeCountMin", "UseFragileResin",
  "UseTransientResin", "FightConfig.StrategyName",
];
const STYGIAN_FIELDS = [
  "BossNum", "FightTeamName", "AutoArtifactSalvage", "SpecifyResinUse",
  "OriginalResinUseCount", "CondensedResinUseCount", "TransientResinUseCount",
  "FragileResinUseCount", "CombatScriptBagPath",
];

/** 值 → 一行文本，宿主对象读不出来时给个占位 */
function formatValue(v) {
  try {
    return JSON.stringify(v);
  } catch (e) {
    return String(v);
  }
}

/**
 * 探针：打印参数对象上的字段值。
 *
 * @param {string} label 类型名（秘境 / 地脉 / 幽境），只用于日志
 * @param {object} p 本体参数对象
 * @param {string[]} fields 字段路径，带 `.` 的按层取
 * @returns {void} 只写日志
 */
function probeDump(label, p, fields) {
  let ok = 0;
  let err = 0;
  for (const path of fields) {
    try {
      const value = path.split(".").reduce((o, k) => o[k], p);
      actLog.info(`[探针] ${label}.${path} = ${formatValue(value)}`);
      ok += 1;
    } catch (e) {
      actLog.info(`[探针] ${label}.${path} 读不到：${errText(e)}`);
      err += 1;
    }
  }
  actLog.info(`[探针] ${label} 汇总：读到 ${ok} 项，读不到 ${err} 项`);
}

/**
 * 异常 → 一行文本，供日志与失败结果共用。
 *
 * @param {Error|string} e 捕获到的异常
 * @returns {string} 异常说明；不是 Error 时原样转成字符串
 */
function errText(e) {
  return e && e.message ? e.message : String(e);
}

/**
 * 收场：回主界面，让下一步从干净界面开始；失败只记日志，不影响本次结果。
 *
 * @returns {Promise<void>} 不返值，也不抛错
 */
async function backToMainUi() {
  try {
    await genshin.returnMainUi(); // 宿主：回主界面
  } catch (e) {
    actLog.warn(`tasks：回主界面失败（不影响本次结果）：${errText(e)}`);
  }
}

/**
 * 成功收场：记完成日志 + 回主界面。
 *
 * @param {string} label 任务名（秘境 / 地脉 / 幽境），只用于日志
 * @returns {Promise<{status: "done"}>} 成功结果
 */
async function finish(label) {
  actLog.info(`${label}：完成`);
  await backToMainUi();
  return { status: "done" };
}

/**
 * 失败收场：树脂不足按正常收场（本体未开打），其余记错误。
 *
 * @param {string} label 任务名，只用于日志
 * @param {Error|string} e 本体抛出的异常；文案含「树脂耗尽」按正常结束处理
 * @returns {{status: "resinExhausted"} | {status: "failed", error: string}} 树脂不足不算失败，其余带原因
 */
function fail(label, e) {
  const text = errText(e);
  if (/树脂耗尽/.test(text)) {
    actLog.info(`${label}：树脂不足，正常结束`);
    return { status: "resinExhausted" };
  }
  actLog.error(`${label}：失败 ${text}`);
  return { status: "failed", error: text };
}

// ========== 自动秘境 ==========

/**
 * 生成秘境参数字典。
 * 固定：树脂（不传 only20 = 耗尽（浓缩 → 原粹）；传 only20 = 按次、只吃 20 档）、奖励恒 false 不读。
 *
 * @param {object} params 秘境参数，字段见文件头 `params.domain`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {object} 本体 `AutoDomainParam` 参数对象
 */
function domainParam(params, opts) {
  const p = new AutoDomainParam(); // 本体：秘境参数

  // 要算的都在这里算完，下面只逐条赋值
  // 轮数：双倍按传入次数打，其余沿用构造默认（打到树脂耗尽）
  const roundNum = params.only20 ? params.roundNum : p.DomainRoundNum;

  const team = opts.combatTeam || ""; // 队伍名称
  const pick = params.pick || p.SundaySelectedValue; // 周日选第几项（组号 1/2/3）
  // 战斗策略路径：有策略就取绝对路径，否则沿用构造默认
  const path = opts.strategy ? p.SetCombatStrategyPath(opts.strategy) : p.CombatStrategyPath;

  p.DomainName = params.domain; // 副本名称
  p.PartyName = team; // 队伍名称
  p.DomainRoundNum = roundNum; // 刷取轮数
  p.SundaySelectedValue = pick; // 周日选第几项
  p.AutoArtifactSalvage = opts.salvage; // 结束后自动分解圣遗物
  p.MaxArtifactStar = opts.maxStar; // 分解圣遗物最大星级
  p.RewardRecognitionEnabled = false; // 奖励名称识别
  p.CombatStrategyPath = path; // 战斗策略路径

  // 树脂：双倍日按次、只吃 20 档；耗尽日交给本体实时读树脂
  p.SpecifyResinUse = !!params.only20;
  p.OriginalResin20UseCount = params.only20 ? roundNum : 0; // 原粹 20 档次数
  p.OriginalResin40UseCount = 0; // 双倍不走 40 档，否则 3 次要吃 120 原粹
  p.OriginalResinUseCount = 0; // 不分档位的原粹次数
  p.CondensedResinUseCount = 0; // 浓缩
  p.TransientResinUseCount = 0; // 须臾
  p.FragileResinUseCount = 0; // 脆弱

  return p;
}

/**
 * 自动秘境
 *
 * @param {object} params 秘境参数，字段见文件头 `params.domain`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {Promise<{status: "done" | "resinExhausted" | "failed", error?: string}>}
 *   done 成功 / resinExhausted 树脂不足本体未开打 / failed 失败（`error` 为原因）
 */
export async function runDomain(params = {}, opts = {}) {
  const p = domainParam(params, opts);
  if (PROBE) {
    probeDump("秘境", p, DOMAIN_FIELDS);
    return { status: "done" };
  }
  const how = params.only20 ? `${p.DomainRoundNum} 轮` : "直至树脂耗尽";
  const resinText = params.only20 ? "只吃 20 档" : "耗尽（浓缩 → 原粹）";

  try {
    actLog.info(`秘境：${p.DomainName} ${how}，队伍「${p.PartyName}」，树脂 ${resinText}`);
    await dispatcher.runAutoDomainTask(p); // 本体：自动秘境；返回的奖励字典不接
    return finish("秘境");
  } catch (e) {
    return fail("秘境", e);
  }
}

// ========== 地脉花（藏金之花 / 经验书之花）==========

/**
 * 生成地脉参数字典。
 * 固定：树脂（不传 only20 = 耗尽（浓缩 → 原粹）；传 only20 = 按次、只吃 20 档）。
 *
 * @param {object} params 地脉参数，字段见文件头 `params.leyline`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {object} 本体 `AutoLeyLineOutcropParam` 参数对象
 */
function leylineParam(params, opts) {
  const p = new AutoLeyLineOutcropParam(); // 本体：地脉参数

  // 要算的都在这里算完，下面只逐条赋值
  const team = opts.combatTeam || ""; // 战斗队伍
  const friendshipTeam = opts.friendshipTeam || ""; // 好感队

  p.Country = params.country; // 地区
  p.LeyLineOutcropType = params.flower; // 地脉花类型
  p.Team = team; // 战斗队伍
  p.FriendshipTeam = friendshipTeam; // 好感队（非空会每轮切队再切回）

  // 树脂：耗尽模式由本体算次数；双倍日按次数打
  p.IsResinExhaustionMode = !params.only20;
  p.Count = params.only20 ? params.count : 0;
  p.OpenModeCountMin = false; // 开取小值会让耗尽模式永远只打一次
  p.UseFragileResin = false; // 不跟着全局消耗须臾 / 脆弱
  p.UseTransientResin = false;

  return p;
}

/**
 * 战斗策略设定：临时覆盖全局策略跑一次本体，结束还原。
 *
 * @param {object} p 地脉参数对象；本体没有 SetCombatStrategyPath，只能改它身上的 `FightConfig`
 * @param {string} strategy 策略文件名，空 = 全局策略不动
 * @returns {Promise<void>} 本体无返回值
 */
async function runLeylineTask(p, strategy) {
  const fc = p.FightConfig; // 本体没有 SetCombatStrategyPath，只能临时改全局
  const prev = fc.StrategyName;
  try {
    if (strategy) fc.StrategyName = strategy;
    return await dispatcher.runAutoLeyLineOutcropTask(p); // 本体：地脉花
  } finally {
    if (strategy) fc.StrategyName = prev;
  }
}

/**
 * 自动地脉花
 *
 * @param {object} params 地脉参数，字段见文件头 `params.leyline`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`；地脉不读 `salvage` / `maxStar`
 * @returns {Promise<{status: "done" | "resinExhausted" | "failed", error?: string}>}
 *   done 成功 / resinExhausted 树脂不足本体未开打 / failed 失败（`error` 为原因）
 */
export async function runLeyline(params = {}, opts = {}) {
  const p = leylineParam(params, opts);
  if (PROBE) {
    probeDump("地脉", p, LEYLINE_FIELDS); // 策略覆盖在 runLeylineTask 里，这里读到的是全局值
    return { status: "done" };
  }
  const how = params.only20 ? `${params.count} 次` : "打到树脂耗尽";
  const resinText = params.only20 ? "只吃 20 档" : "耗尽（浓缩 → 原粹）";
  const where = `${p.Country} / ${p.LeyLineOutcropType}`; // 地区 / 花型

  try {
    actLog.info(`地脉：${where} ${how}，队伍「${p.Team}」，树脂 ${resinText}`);
    await runLeylineTask(p, opts.strategy); // 调用地脉花
    return finish("地脉");
  } catch (e) {
    return fail("地脉", e);
  }
}

// ========== 幽境危战 ==========

/**
 * 生成幽境参数字典。
 * 固定：树脂恒 Exhaust（浓缩 → 原粹）。
 *
 * @param {object} params 幽境参数，字段见文件头 `params.stygian`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {object} 本体 `AutoStygianOnslaughtParam` 参数对象
 */
function stygianParam(params, opts) {
  const p = new AutoStygianOnslaughtParam(); // 本体：幽境参数

  // 要算的都在这里算完，下面只逐条赋值
  const team = opts.combatTeam || ""; // 战斗队伍
  // 战斗脚本包路径：方法无返回值，路径由它自己写进 CombatScriptBagPath
  if (opts.strategy) p.SetCombatStrategyPath(opts.strategy);

  p.BossNum = params.boss; // 第几场
  p.FightTeamName = team; // 战斗队伍
  p.AutoArtifactSalvage = opts.salvage; // 结束后自动分解
  // p.MaxArtifactStar = opts.maxStar; // 幽境参数没这字段，写了会抛；星级跟本体全局分解设置走

  // 树脂：恒为耗尽；四个次数清零，防止构造时灌入的全局值渗入
  p.SpecifyResinUse = false;
  p.OriginalResinUseCount = 0;
  p.CondensedResinUseCount = 0;
  p.TransientResinUseCount = 0;
  p.FragileResinUseCount = 0;

  return p;
}

/**
 * 自动幽境危战
 *
 * @param {object} params 幽境参数，字段见文件头 `params.stygian`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {Promise<{status: "done" | "resinExhausted" | "failed", error?: string}>}
 *   done 成功 / resinExhausted 树脂不足本体未开打 / failed 失败（`error` 为原因）
 */
export async function runStygian(params = {}, opts = {}) {
  const p = stygianParam(params, opts);
  if (PROBE) {
    probeDump("幽境", p, STYGIAN_FIELDS);
    return { status: "done" };
  }
  try {
    actLog.info(`幽境：第 ${p.BossNum} 场，队伍「${p.FightTeamName}」，树脂 耗尽（浓缩 → 原粹）`);
    await dispatcher.runAutoStygianOnslaughtTask(p); // 本体：幽境危战
    return finish("幽境");
  } catch (e) {
    return fail("幽境", e);
  }
}
