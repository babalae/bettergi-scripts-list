/**
 * probe.js — 参数探针：用 tasks.js 的参数构造器生成三个参数对象，逐个字段回读打印。
 * 对外从 runProbe() 进。
 */

import { domainParam, leylineParam, stygianParam } from "./tasks.js";

/** 探针用的战斗策略：与 `User\AutoFight` 下的文件名完全一致 */
const STRATEGY = "万能战斗策略（萌新推荐）.txt";

/** 本体只认不带后缀的策略名，由上面的文件名去掉 `.txt` */
const STRATEGY_NAME = STRATEGY.replace(/\.txt$/i, "");

/** 探针使用的一组参数，取自实际配置 */
const DOMAIN = { domain: "逆悬的冰河", roundNum: 1, only20: true, pick: "" };
const LEYLINE = { country: "纳塔", flower: "藏金之花", count: 1, only20: true };
const STYGIAN = { boss: 1 };
const OPTS = { combatTeam: "好感度", friendshipTeam: "好感度", strategy: STRATEGY, salvage: true, maxStar: "4" };

/** 三个参数类要打印的字段路径，带 `.` 的按层取 */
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

/** 异常 → 一行原因 */
function msg(e) {
  return e && e.message ? e.message : String(e);
}

/** 值 → 一行文本，读不出来的宿主对象给个占位 */
function format(value) {
  try {
    return JSON.stringify(value);
  } catch (e) {
    return String(value);
  }
}

/**
 * 打印一个参数对象上的字段值。
 *
 * @param {string} label 类型名（秘境 / 地脉 / 幽境），只用于日志
 * @param {object} p 本体参数对象
 * @param {string[]} fields 字段路径
 * @returns {void} 只写日志
 */
function dump(label, p, fields) {
  let ok = 0;
  let bad = 0;
  for (const path of fields) {
    try {
      const value = path.split(".").reduce((o, k) => o[k], p);
      log.info(`[探针] ${label}.${path} = ${format(value)}`);
      ok += 1;
    } catch (e) {
      log.info(`[探针] ${label}.${path} 读不到：${msg(e)}`);
      bad += 1;
    }
  }
  log.info(`[探针] ${label} 汇总：读到 ${ok} 项，读不到 ${bad} 项`);
}

/**
 * 跑一遍：全局类型 + 三个参数对象的字段。
 *
 * @returns {void} 只写日志，不返值
 */
export function runProbe() {
  const globals = ["ResinUsage", "ResinUsageMode", "OriginalResinTier", "ResinKind", "TargetItem"];
  log.info(`[探针] 全局 ${globals.map((n) => `${n}=${typeof globalThis[n]}`).join(" ")}`);

  const domain = domainParam(DOMAIN, OPTS);
  dump("秘境", domain, DOMAIN_FIELDS);

  // 地脉策略由任务执行前落到全局，这里照做一次看实际值，打完还原
  const leyline = leylineParam(LEYLINE, OPTS);
  const fc = leyline.FightConfig;
  const prev = fc.StrategyName;
  fc.StrategyName = STRATEGY_NAME;
  dump("地脉", leyline, LEYLINE_FIELDS);
  fc.StrategyName = prev;

  const stygian = stygianParam(STYGIAN, OPTS);
  dump("幽境", stygian, STYGIAN_FIELDS);

  // 能否统一改全局 StrategyName：看三个对象上的 FightConfig 是否同一个实例
  for (const [label, p] of [["秘境", domain], ["地脉", leyline], ["幽境", stygian]]) {
    try {
      const cfg = p.FightConfig;
      log.info(`[探针] ${label}.FightConfig = ${typeof cfg}，StrategyName = ${format(cfg && cfg.StrategyName)}`);
    } catch (e) {
      log.info(`[探针] ${label}.FightConfig 读不到：${msg(e)}`);
    }
  }
  try {
    log.info(`[探针] 秘境 / 地脉 FightConfig 同一实例：${domain.FightConfig === leyline.FightConfig}`);
    log.info(`[探针] 幽境 / 地脉 FightConfig 同一实例：${stygian.FightConfig === leyline.FightConfig}`);
  } catch (e) {
    log.info(`[探针] FightConfig 比较失败：${msg(e)}`);
  }
}
