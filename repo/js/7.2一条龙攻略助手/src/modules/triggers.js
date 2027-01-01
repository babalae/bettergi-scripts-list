import { diag } from "../utils/log.js";

  // ---------------- 实时任务（触发器名单重建式管理） ----------------
  // BGI 源码实锤（TaskTriggerDispatcher）：
  //   · 脚本运行=任务模式：实时触发只认脚本 addTrigger 的名单（_leases），用户 UI 开关
  //     （IsEnabledByConfig）被设计性忽略——"用户开关被清"是错觉，真正原因是 inTask。
  //   · RealtimeTimer.Interval 不参与调度节流（Options 不影响 OnCapture，每 50ms 必跑）——
  //     "改 Interval 停用"无效（实测 OFF 后仍点击）。
  //   · 停用触发器的唯一方式=不挂在名单里（lease 不存在）；clearAllTriggers=清空名单=真停。
  //     任务模式下用户开关本来就不生效 → clearAllTriggers 无损失，可放心用。
  // 管理=重建式：每次状态变化 clearAllTriggers 后按需重挂（AutoPick 按步阶段、AutoSkip 按开关）。
  // AutoSkip 开关跟随：settings.auto_skip 总开关 && skipEnabled（热键 ] 同步 / 配置读数接管）。
  const ownTrigs = { pick: null, skip: null };
  let trigPhase = "none";      // none=等待期 / auto=collect·fight·移动 / talk=对话步
  let skipEnabled = true;      // 热键同步的临时状态（与 BGI 默认一致）
  let skipLastRead = null;

export function readSkipEnabled() {
    let cfg = null;
    try { cfg = AutoSkipConfig(); } catch (e1) {
      try { cfg = new AutoSkipConfig(); } catch (e2) { }
    }
    if (!cfg) return null;
    try { return !!cfg.Enabled; } catch (e) { return null; }
  }

export function rebuildTrigs() {
    try {
      dispatcher.clearAllTriggers();   // 清名单=真停全部（任务模式下用户开关本来就不生效，无损失）
      ownTrigs.pick = null;
      ownTrigs.skip = null;
      if (trigPhase === "auto" && settings.auto_pick) {
        ownTrigs.pick = new RealtimeTimer("AutoPick");
        dispatcher.addTrigger(ownTrigs.pick);
      }
      if (settings.auto_skip && skipEnabled) {
        ownTrigs.skip = new RealtimeTimer("AutoSkip");
        dispatcher.addTrigger(ownTrigs.skip);
        diag("AutoSkip mirror → ON（phase=" + trigPhase + "）");
      }
    } catch (e) { }
  }

export function syncSkipMirror() {
    try {
      const r = readSkipEnabled();
      if (r !== null && r !== skipLastRead) {
        skipEnabled = r;
        if (skipLastRead !== null) diag("AutoSkip read-sync → " + r);
        skipLastRead = r;
      }
      rebuildTrigs();
    } catch (e) { }
  }

  //   applyNone()  —— 等待期（手动步/步末确认/出错待处理/talk 等待）
export function applyNone() { trigPhase = "none"; syncSkipMirror(); }

  //   applyAuto()  —— 运行期 collect/fight/移动：挂 AutoPick
export function applyAuto() { trigPhase = "auto"; syncSkipMirror(); }

  //   applyTalk()  —— talk（自动对话步）：AutoSkip 跟随开关
export function applyTalk() { trigPhase = "talk"; syncSkipMirror(); }

export function clearTimers() { trigPhase = "none"; rebuildTrigs(); }

  // 兼容旧名
export function applyTimers() { applyAuto(); }

// 「自动剧情」热键切换（由键鼠钩子调用）：返回切换后的状态
export function toggleSkipMirror() {
  skipEnabled = !skipEnabled;
  return skipEnabled;
}
