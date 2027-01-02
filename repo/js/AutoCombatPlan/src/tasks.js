/**
 * 三类副本任务的执行入口：翻译参数 → 调本体 → 返回结果。
 *
 *   runDomain(params, opts)   秘境
 *   runGuide(params, opts)    秘境 · 按提升指南（培养计划）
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
 * params.guide
 *   preference  string    刷取偏好："moderate" 保留合成收益 / "full" 忽略
 *
 * opts
 *   combatTeam      string?   队伍名，空 = 不切
 *   friendshipTeam  string?   好感队，仅地脉
 *   strategy        string?   策略文件名，空 = 用本体全局
 *   salvage         boolean   结束后自动分解圣遗物，仅秘境 / 幽境；培养指南恒关
 *   maxStar         string    分解星级上限 "1"–"4"，仅秘境 / 幽境
 *
 * 返回
 *   { status: "done" }                     成功
 *   { status: "failed", error: string }    失败，error 为异常原文
 *   { status: "resinExhausted" }           暂不产生：fail() 里的耗尽豁免已注释
 *
 * 缺省值与取值合法性由调用方保证，本层只透传。
 * 以上读完即可调用；再往后是实现，非必要不继续读。
 */

import { createLogger } from "./log.js";

const actLog = createLogger();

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
 * 策略值 → 策略名
 *
 * @param {string} v 完整文件名
 * @returns {string} 文件名无后缀
 */
function strategyName(v) {
  return v.replace(/\.[^.]+$/, "");
}

/**
 * 收场：回主界面，让下一步从干净界面开始；失败只记日志，不影响本次结果。
 *
 * @returns {Promise<void>} 不返值，也不抛错
 */
async function backToMainUi(label) {
  try {
    await genshin.returnMainUi(); // 宿主：回主界面
  } catch (e) {
    actLog.warn(`[${label}] 回主界面失败（不影响本次结果）：${errText(e)}`);
  }
}

/**
 * 成功收场：记完成日志 + 回主界面。
 *
 * @param {string} label 任务名（秘境 / 地脉 / 幽境），只用于日志
 * @returns {Promise<{status: "done"}>} 成功结果
 */
async function finish(label) {
  actLog.info(`[${label}] 完成`);
  await backToMainUi(label);
  return { status: "done" };
}

/**
 * 失败收场：一律记错误。
 * TODO 需要调整：本体用异常表示任务结束，但文案不统一
 * （地脉「树脂耗尽」、秘境「当前树脂不足」），先全按失败记，等捋清再改回来。
 *
 * @param {string} label 任务名，只用于日志
 * @param {Error|string} e 本体抛出的异常
 * @returns {{status: "failed", error: string}} 失败原因
 */
function fail(label, e) {
  const text = errText(e);
  // TODO 需要调整：这条耗尽豁免先停用
  // if (/树脂耗尽/.test(text)) {
  //   actLog.info(`[${label}] 树脂不足，正常结束`);
  //   return { status: "resinExhausted" };
  // }
  actLog.error(`[${label}] 失败 ${text}`);
  return { status: "failed", error: text };
}

// ========== 自动秘境 ==========

/**
 * 生成秘境参数字典。
 * ACP 固定设置：树脂档位清零（40 / 不分档 / 浓缩 / 须臾 / 脆弱）、奖励识别关。
 *
 * @param {object} params 秘境参数，字段见文件头 `params.domain`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {object} 本体 `AutoDomainParam` 参数对象
 */
export function domainParam(params, opts) {
  const p = new AutoDomainParam(); // 本体：秘境参数

  // 要算的都在这里算完，下面只逐条赋值
  const roundNum = params.only20 ? params.roundNum : p.DomainRoundNum; // 双倍按次数，其余打到耗尽
  const team = opts.combatTeam || ""; // 队伍
  const pick = params.pick || p.SundaySelectedValue; // 周日选第几项

  // 外部输入
  p.DomainName = params.domain;
  p.PartyName = team;
  p.DomainRoundNum = roundNum;
  p.SundaySelectedValue = pick;
  p.AutoArtifactSalvage = opts.salvage;
  p.MaxArtifactStar = opts.maxStar;
  if (opts.strategy) p.CombatStrategyPath = p.SetCombatStrategyPath(strategyName(opts.strategy));

  // 阶段决定：双倍日按次、只吃 20 档；耗尽日交给本体实时读树脂
  p.SpecifyResinUse = !!params.only20;
  p.OriginalResin20UseCount = params.only20 ? roundNum : 0;

  // ACP 固定设置
  p.OriginalResin40UseCount = 0; // 双倍不走 40 档，否则 3 次要吃 120 原粹
  p.OriginalResinUseCount = 0;
  p.CondensedResinUseCount = 0;
  p.TransientResinUseCount = 0;
  p.FragileResinUseCount = 0;
  p.RewardRecognitionEnabled = false; // 奖励识别

  return p;
}

/**
 * 自动秘境
 *
 * @param {object} params 秘境参数，字段见文件头 `params.domain`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {Promise<{status: "done" | "resinExhausted" | "failed", error?: string}>}
 *   done 成功 / failed 失败（`error` 为原因）；resinExhausted 已注释，暂不产生
 */
export async function runDomain(params = {}, opts = {}) {
  const p = domainParam(params, opts);
  const how = params.only20 ? `${p.DomainRoundNum} 轮` : "直至树脂耗尽";
  const resinText = params.only20 ? "只吃 20 档" : "耗尽（浓缩 → 原粹）";

  try {
    actLog.info(`[秘境] ${p.DomainName} ${how}，队伍「${p.PartyName}」，树脂 ${resinText}`);
    await dispatcher.runAutoDomainTask(p); // 本体：自动秘境；返回的奖励字典不接
    return finish("秘境");
  } catch (e) {
    return fail("秘境", e);
  }
}

// ========== 自动秘境 · 按提升指南（培养计划）==========

/**
 * 生成培养指南参数字典。
 * ACP 固定设置：合成收益保留 10%；其余同普通秘境。
 *
 * @param {object} params 培养指南参数，字段见文件头 `params.guide`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {object} 本体 `AutoDomainParam` 参数对象
 */
export function guideParam(params, opts) {
  const p = new AutoDomainParam(); // 本体：秘境参数

  // 外部输入
  p.TrainingGuideRunPreference = params.preference === "full" ? 1 : 0; // 偏好：0 保留合成收益 / 1 忽略
  p.PartyName = opts.combatTeam || ""; // 队伍
  if (opts.strategy) p.CombatStrategyPath = p.SetCombatStrategyPath(strategyName(opts.strategy));

  // ACP 固定设置
  p.DomainName = "根据提升指南选择秘境"; // 哨兵，进培养支路
  p.TrainingGuideCalculateRunsEnabled = true;
  p.TrainingGuideCraftingBonusReservePercent = 10;
  p.TrainingGuideRewardRecognitionEnabled = true;
  p.TrainingGuideRewardFailureBudgetEnabled = true;
  p.TrainingGuideDiagnosticsEnabled = true;
  p.TrainingGuideLowARAdaptationEnabled = false;
  p.TrainingGuideFallbackDomainName = ""; // 本体补刷设空，交给备选段
  p.TrainingGuideFallbackSundaySelectedValue = "";
  p.SpecifyResinUse = false; // 树脂交给计划决定
  p.OriginalResin20UseCount = 0;
  p.OriginalResin40UseCount = 0;
  p.OriginalResinUseCount = 0;
  p.CondensedResinUseCount = 0;
  p.TransientResinUseCount = 0;
  p.FragileResinUseCount = 0;
  p.AutoArtifactSalvage = false; // 材料本不出圣遗物
  p.MaxArtifactStar = "4"; // 分解已关，凑字段类型
  p.RewardRecognitionEnabled = false;

  return p;
}

/**
 * 自动秘境 · 按提升指南（培养计划）
 *
 * @param {object} params 培养指南参数，字段见文件头 `params.guide`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {Promise<{status: "done" | "resinExhausted" | "failed", error?: string}>}
 *   done 成功 / failed 失败（`error` 为原因）；resinExhausted 已注释，暂不产生
 */
export async function runGuide(params = {}, opts = {}) {
  const p = guideParam(params, opts);
  const how = p.TrainingGuideRunPreference === 1 ? "忽略合成收益" : "保留合成收益";

  try {
    actLog.info(`[秘境] 按提升指南，队伍「${p.PartyName}」，${how}`);
    await dispatcher.runAutoDomainTask(p); // 本体：自动秘境；返回的奖励字典不接
    return finish("秘境");
  } catch (e) {
    return fail("秘境", e);
  }
}

// ========== 地脉花（藏金之花 / 经验书之花）==========

/**
 * 生成地脉参数字典。
 * ACP 固定设置：取小值模式关、须臾 / 脆弱不消耗。
 *
 * @param {object} params 地脉参数，字段见文件头 `params.leyline`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {object} 本体 `AutoLeyLineOutcropParam` 参数对象
 */
export function leylineParam(params, opts) {
  const p = new AutoLeyLineOutcropParam(); // 本体：地脉参数

  // 要算的都在这里算完，下面只逐条赋值
  const team = opts.combatTeam || ""; // 战斗队伍
  const friendshipTeam = opts.friendshipTeam || ""; // 好感队

  // 外部输入
  p.Country = params.country;
  p.LeyLineOutcropType = params.flower;
  p.Team = team;
  p.FriendshipTeam = friendshipTeam; // 非空会每轮切队再切回

  // 阶段决定：耗尽模式由本体算次数；双倍日按次数打
  p.IsResinExhaustionMode = !params.only20;
  p.Count = params.only20 ? params.count : 0;

  // ACP 固定设置
  p.OpenModeCountMin = false; // 开取小值会让耗尽模式永远只打一次
  p.UseFragileResin = false; // 不跟着全局消耗须臾 / 脆弱
  p.UseTransientResin = false;

  return p;
}

/**
 * 自动地脉花
 *
 * @param {object} params 地脉参数，字段见文件头 `params.leyline`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {Promise<{status: "done" | "resinExhausted" | "failed", error?: string}>}
 *   done 成功 / failed 失败（`error` 为原因）；resinExhausted 已注释，暂不产生
 */
export async function runLeyline(params = {}, opts = {}) {
  const p = leylineParam(params, opts);
  const fc = p.FightConfig; // 本体没有 SetCombatStrategyPath，只能临时改全局
  const prev = fc.StrategyName;
  const name = opts.strategy ? strategyName(opts.strategy) : "";
  const how = params.only20 ? `${params.count} 次` : "打到树脂耗尽";
  const resinText = params.only20 ? "只吃 20 档" : "耗尽（浓缩 → 原粹）";
  const where = `${p.Country} / ${p.LeyLineOutcropType}`; // 地区 / 花型

  try {
    // 策略先落到全局，结束统一还原
    if (name) {
      fc.StrategyName = name;
      actLog.info(`[地脉] 策略「${name}」→ 全局 FightConfig`);
    }
    actLog.info(`[地脉] ${where} ${how}，队伍「${p.Team}」，树脂 ${resinText}`);
    await dispatcher.runAutoLeyLineOutcropTask(p); // 本体：地脉花
    return finish("地脉");
  } catch (e) {
    return fail("地脉", e);
  } finally {
    if (name) fc.StrategyName = prev;
  }
}

// ========== 幽境危战 ==========

/**
 * 生成幽境参数字典。
 * ACP 固定设置：树脂恒为耗尽（浓缩 → 原粹）、四项次数清零。
 *
 * @param {object} params 幽境参数，字段见文件头 `params.stygian`
 * @param {object} opts 账户侧透传项，字段见文件头 `opts`
 * @returns {object} 本体 `AutoStygianOnslaughtParam` 参数对象
 */
export function stygianParam(params, opts) {
  const p = new AutoStygianOnslaughtParam(); // 本体：幽境参数

  // 外部输入
  p.BossNum = params.boss;
  p.FightTeamName = opts.combatTeam || "";
  p.AutoArtifactSalvage = opts.salvage;
  // 战斗脚本包路径：本体只认纯名，方法无返回值、自己写进属性
  if (opts.strategy) p.SetCombatStrategyPath(strategyName(opts.strategy));
  // MaxArtifactStar 幽境没有这字段，写了会抛；星级跟本体全局分解设置走

  // ACP 固定设置：树脂恒为耗尽，四个次数清零防构造值渗入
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
 *   done 成功 / failed 失败（`error` 为原因）；resinExhausted 已注释，暂不产生
 */
export async function runStygian(params = {}, opts = {}) {
  const p = stygianParam(params, opts);
  try {
    actLog.info(`[幽境] 第 ${p.BossNum} 场，队伍「${p.FightTeamName}」，树脂 耗尽（浓缩 → 原粹）`);
    await dispatcher.runAutoStygianOnslaughtTask(p); // 本体：幽境危战
    return finish("幽境");
  } catch (e) {
    return fail("幽境", e);
  }
}

