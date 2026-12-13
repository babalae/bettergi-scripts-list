/**
 * probe.js — 参数探针：逐个字段给 BGI 三个参数类赋值，看字段在不在、能不能写。
 * 对外从 runProbe() 进；不进游戏、不调任务，跑完即返回。
 */

const stats = { ok: 0, err: 0 };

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

/** 试写一个字段并回读；`expectMissing` 为真时反过来判：写不进去才算对 */
function probe(label, target, key, value, expectMissing) {
  const tag = `${label}.${key}`;
  let back;
  try {
    target[key] = value;
    back = target[key];
  } catch (e) {
    if (expectMissing) {
      log.info(`[探针] OK  ${tag} 按预期不存在`);
      return;
    }
    stats.err += 1;
    log.info(`[探针] ERR ${tag} → ${msg(e)}`);
    return;
  }
  if (expectMissing) {
    log.info(`[探针] 注意 ${tag} 可写，与预期不符：${format(back)}`);
    return;
  }
  stats.ok += 1;
  log.info(`[探针] OK  ${tag} = ${format(back)}`);
}

/** 试调一个方法并回读它写进去的字段 */
function probeCall(label, fn) {
  try {
    log.info(`[探针] OK  ${label} = ${format(fn())}`);
    stats.ok += 1;
  } catch (e) {
    stats.err += 1;
    log.info(`[探针] ERR ${label} → ${msg(e)}`);
  }
}

/**
 * 跑一遍：全局类型 + 三个参数类的字段。
 *
 * @returns {void} 只写日志，不返值
 */
export function runProbe() {
  const globals = ["ResinUsage", "ResinUsageMode", "OriginalResinTier", "ResinKind", "TargetItem"];
  log.info(`[探针] 全局 ${globals.map((n) => `${n}=${typeof globalThis[n]}`).join(" ")}`);

  const domain = new AutoDomainParam();
  for (const [key, value] of [
    ["DomainName", "探针本"],
    ["PartyName", "探针队"],
    ["DomainRoundNum", 3],
    ["SundaySelectedValue", "1"],
    ["AutoArtifactSalvage", true],
    ["MaxArtifactStar", "4"],
    ["RewardRecognitionEnabled", false],
    ["CombatStrategyPath", "C:\\probe.txt"],
    ["SpecifyResinUse", true],
    ["OriginalResin20UseCount", 3],
    ["OriginalResin40UseCount", 0],
    ["OriginalResinUseCount", 0],
    ["CondensedResinUseCount", 0],
    ["TransientResinUseCount", 0],
    ["FragileResinUseCount", 0],
  ]) {
    probe("秘境", domain, key, value);
  }
  probe("秘境", domain, "TargetItems", [], true); // 本脚本不写它，确认它确实没有
  probeCall("秘境.SetCombatStrategyPath", () => domain.SetCombatStrategyPath("探针策略"));

  const leyline = new AutoLeyLineOutcropParam();
  for (const [key, value] of [
    ["Country", "纳塔"],
    ["LeyLineOutcropType", "启示之花"],
    ["Team", "探针队"],
    ["FriendshipTeam", "好感队"],
    ["IsResinExhaustionMode", false],
    ["Count", 3],
    ["OpenModeCountMin", false],
    ["UseFragileResin", false],
    ["UseTransientResin", false],
  ]) {
    probe("地脉", leyline, key, value);
  }
  probe("地脉", leyline, "TargetItems", [], true);
  probe("地脉.FightConfig", leyline.FightConfig, "StrategyName", "探针策略");

  const stygian = new AutoStygianOnslaughtParam();
  for (const [key, value] of [
    ["BossNum", 2],
    ["FightTeamName", "探针队"],
    ["AutoArtifactSalvage", true],
    ["SpecifyResinUse", false],
    ["OriginalResinUseCount", 0],
    ["CondensedResinUseCount", 0],
    ["TransientResinUseCount", 0],
    ["FragileResinUseCount", 0],
  ]) {
    probe("幽境", stygian, key, value);
  }
  probe("幽境", stygian, "MaxArtifactStar", "4", true); // 本脚本不写它
  probeCall("幽境.SetCombatStrategyPath", () => {
    stygian.SetCombatStrategyPath("探针策略");
    return stygian.CombatScriptBagPath;
  });

  log.info(`[探针] 汇总：通过 ${stats.ok} 项，失败 ${stats.err} 项`);
}
