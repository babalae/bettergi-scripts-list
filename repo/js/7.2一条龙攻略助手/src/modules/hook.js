import { S } from "../state.js";
import { diag, logI, logW } from "../utils/log.js";
import { panelRects, hitPanel, drainPanel } from "./panel.js";
import { applyNone, syncSkipMirror, toggleSkipMirror } from "./triggers.js";

// 键鼠钩子与「等待玩家确认」：常驻钩子（等待期收键盘/鼠标，运行期只收面板按钮点击），
// 后台 keyLoop 处理热键，watchdogRestart 处理运行期【重新执行此步】。
  // ---------------- 键鼠钩子（常驻：等待期收键盘/鼠标，运行期只收面板按钮点击） ----------------
  // 继续/重播：①鼠标点面板按钮 ②自定义快捷键（settings 配置，默认 H / N；**仅暂停等待时生效**）
  // 注意：不要设成 F9 —— 本机 BGI 的 cancelTaskHotkey（终止当前脚本）就是 F9
  // 运行期不响应键盘（按用户要求取消），只响应面板上【重新执行此步】按钮的鼠标点击
  export const hookState = { active: false, waiting: false, kCont: "H", kSkip: "N",
                      action: null, pendingRestart: false, restart: false,
                      fgOnly: true, fgUntil: 0,
                      pendingKey: null, fgFail: 0, modKey: "ALT",
                      kSkipToggle: "" };   // kSkipToggle=「自动剧情」开关热键（可配置，空=仅读配置）
  let keyHook = null;

  // 运行期「重新执行此步」：按钮点击 → pendingRestart → watchdog 置 restart（不做 tp 打断）
  // 主循环在最近检查点（步首/传送后/每段回放后/寻路结束/拾取等待/等待期）消费后重跑本步，
  // 并在重跑前 await 主界面就绪，避免"没落地就开始播放"。
  // BGI 的 pathing/keymouse 是 await 的 Task，没有取消接口 → 无法毫秒级硬停，只能等当前动作结束。
export function takeRestart() {
    if (!hookState.restart) return false;
    hookState.restart = false;
    return true;
  }

export async function sleepInterruptible(ms) {
    const t0 = Date.now();
    const total = Math.max(0, Math.round(Number(ms) || 0));
    while (Date.now() - t0 < total) {
      if (takeRestart()) return true;
      // sleep 参数必须是整数毫秒：小数会让 BGI 的 Task.Delay(int) 抛
      // "Invalid argument specified for parameter 'arg'"（录制 time 是浮点，实测炸过）
      await sleep(Math.round(Math.max(50, Math.min(100, total - (Date.now() - t0)))));
    }
    return takeRestart();
  }

  // 本步起点：优先 step.tp，其次键鼠录制起点，再次 pathing 段首点，最后 target_pos
export function stepStartPos(step) {
    try {
      if (step.tp && typeof step.tp.x === "number") return step.tp;
      if (step.keymouse_origin && typeof step.keymouse_origin.x === "number") return step.keymouse_origin;
      if (step.pathing) {
        const doc = JSON.parse(file.readTextSync(step.pathing));
        const ps = doc.positions || [];
        if (ps.length && typeof ps[0].x === "number") return { x: ps[0].x, y: ps[0].y };
      }
      if (step.target_pos && typeof step.target_pos.x === "number") return step.target_pos;
    } catch (e) { }
    return null;
  }

  // 按键判定循环：**平时不截图**，只有真的按了 H/N 才截一次判断是否在游戏前台
  // （原先每秒 captureGameRegion 一次，会和 BGI 寻路的截图识别抢截屏通道 → 运行中卡顿）
  function fgCheckOnce() {
    if (!hookState.fgOnly) return true;
    try {
      const img = captureGameRegion();
      const ok = !!(img && img.width > 0 && img.height > 0);
      if (img && typeof img.dispose === "function") img.dispose();
      return ok;
    } catch (e) {
      return false;
    }
  }

export async function keyLoop() {
    try {
      while (hookState.active) {
        const k = hookState.pendingKey;
        if (k) {
          hookState.pendingKey = null;
          if (fgCheckOnce()) {
            hookState.fgFail = 0;
            if (hookState.waiting) hookState.action = (k === "retry") ? "retry" : "continue";
            else if (k === "retry") hookState.pendingRestart = true;
          } else {
            hookState.fgFail++;
            if (hookState.fgFail % 5 === 1) {
              logW("按键时截不到游戏画面（游戏不在前台？）：本次按键忽略，仍可用面板按钮");
            }
          }
        }
        await sleep(120);
      }
    } catch (e) { /* V8 已释放/任务取消：后台循环静默退出，绝不让 continuation 异常冒到全局 */ }
  }

  const clickInfo = { x: -1, y: -1, hit: null, seq: 0 };
  let clickSeen = 0;
export async function watchdogRestart(step, gen) {
    try {
      const pos = stepStartPos(step);
      let syncTick = 0;
      while (gen === S.watchGen) {
        // AutoSkip 镜像每秒跟随一次「自动剧情」开关（全程覆盖：运行期/对话中/等待期）——
        // 只在 waitContinue 轮询不够：对话中用户关闭开关后镜像仍活跃会继续点（用户实测）
        syncTick++;
        if (syncTick % 5 === 0) { try { syncSkipMirror(); } catch (e) { } }
        drainPanel(S.panelWinId);              // 运行期必须持续取 /guide/rect，否则命中区是旧的 null
        if (clickInfo.seq !== clickSeen) {   // 点击结果只落盘（诊断"点不动"看 panel_diag.log，不刷 BGI 日志）
          clickSeen = clickInfo.seq;
          const rects = "skip=" + JSON.stringify(panelRects.skip) + " cont=" + JSON.stringify(panelRects.cont);
          diag("click (" + clickInfo.x + "," + clickInfo.y + ") hit=" + (clickInfo.hit || "none") + " " + rects +
            " game=" + genshin.width + "x" + genshin.height);
        }
        if (hookState.pendingRestart) {
          hookState.pendingRestart = false;
          hookState.restart = true;
          if (S.fightCts) {
            try { S.fightCts.Cancel(); diag("fight cts cancelled (user restart)"); } catch (e) { }
          }
          logI("↻ 已收到【重新执行此步】：中止当前动作后重跑");
          diag("restart accepted (abort current action)");
        }
        await sleep(200);
      }
    } catch (e) { /* V8 已释放/任务取消：后台循环静默退出 */ }
  }

export function acquireHook() {
    if (keyHook) return keyHook;
    try {
      keyHook = new KeyMouseHook();
      // 全局唯一键盘回调（禁止在等待函数里重复注册——累积回调会破坏键盘事件流）
      // 只在暂停等待期生效；运行期不响应键盘（按用户要求：运行期用面板按钮）
      keyHook.OnKeyDown(function (keyData) {
        if (!hookState.active) return;
        // KeyData(useCodeOnly=false) 格式实测："J, Control, Alt"（主键 + 当前修饰键列表）
        const parts = String(keyData).toUpperCase().split(/,\s*/);
        const main = parts[0];
        if (hookState.waiting && main && main.length > 1) diag("key=" + main);   // 等待期按键名落盘（定位热键匹配）
        // 「自动剧情」开关热键：]（VK_OEM_6）在 KeyData 里可能叫 Oem6/]//】/OemCloseBrackets——宽松匹配全家族
        const tk = hookState.kSkipToggle;
        const isTog = !!tk && (main === tk ||
          ((tk === "]" || tk === "】" || tk === "OEM6" || tk === "OEMCLOSEBRACKETS" || tk === "221") &&
           (main === "OEM6" || main === "]" || main === "】" || main === "OEMCLOSEBRACKETS" ||
            main === "CLOSEBRACKETS" || main === "221")));
        if (isTog) {
          const nowOn = toggleSkipMirror();
          hookState.pendingKey = null;
          diag("AutoSkip toggle(热键 " + tk + " main=" + main + ") → " + (nowOn ? "ON" : "OFF"));
          return;
        }
        if (hookState.modKey && parts.indexOf(hookState.modKey) < 0) return;   // 修饰键门槛：不带配置修饰键的按键（打字）一律不响应
        if (main === hookState.kCont) hookState.pendingKey = "continue";
        else if (main === hookState.kSkip) hookState.pendingKey = "retry";
        // 动作处理交给 keyLoop（回调内绝不截图/写日志，保持零阻塞）
      }, false);
      // 鼠标：面板是点击穿透的，用坐标命中面板按钮区域
      //  等待期：「继续」→ 推进；「重新执行此步」→ 立即重播
      //  运行期：只认「重新执行此步」→ 置 pendingRestart
      //  点击 vs 拖动判定：大地图划屏（moveMapTo/clickMapPoint 的拖动）按下点可能落在按钮命中区
      //  ——按下只记录、抬起才触发（位移 ≤8px 且 ≤600ms=点击；否则=拖动忽略，落盘 hit=drag）
      const downAt = { x: -1, y: -1, t: 0, hit: null };
      try {
        keyHook.OnMouseDown(function (button, mx, my) {
          if (!hookState.active) return;
          if (String(button).toUpperCase() !== "LEFT") return;
          downAt.x = Number(mx); downAt.y = Number(my); downAt.t = Date.now();
          downAt.hit = hitPanel(Number(mx), Number(my));
          // 回调内不写日志（引擎线程要快）：只记录，由 watchdog 落盘
          clickInfo.x = downAt.x; clickInfo.y = downAt.y;
          clickInfo.hit = downAt.hit; clickInfo.seq++;
        });
        keyHook.OnMouseUp(function (button, mx, my) {
          if (!hookState.active) return;
          if (String(button).toUpperCase() !== "LEFT") return;
          const hit = downAt.hit;
          downAt.hit = null;
          if (!hit) return;
          const dx = Number(mx) - downAt.x, dy = Number(my) - downAt.y;
          const isClick = (dx * dx + dy * dy) <= 64 && (Date.now() - downAt.t) <= 600;
          if (!isClick) { clickInfo.hit = "drag"; clickInfo.seq++; return; }   // 划屏拖动：不触发按钮
          if (hookState.waiting) hookState.action = hit;
          else if (hit === "retry") hookState.pendingRestart = true;
        });
      } catch (e) {
        logW("鼠标点击确认不可用（只保留快捷键）：" + e.message);
      }
    } catch (e) {
      logW("键鼠钩子初始化失败（热键不可用）：" + e.message);
      keyHook = null;
    }
    return keyHook;
  }

export function releaseHook() {
    if (!keyHook) return;
    try {
      if (typeof keyHook.RemoveAllListeners === "function") keyHook.RemoveAllListeners();
      if (typeof keyHook.Dispose === "function") keyHook.Dispose();
      else if (typeof keyHook.dispose === "function") keyHook.dispose();
    } catch (e) { }
    keyHook = null;
  }

  let rectLogged = false;   // /guide/rect 首次收到时落盘一次（面板窗口尺寸核对）

  // ---------------- 等待玩家「继续 / 重播本步」（自定义快捷键 / 鼠标点面板按钮；终止交给 BGI 的终止热键） ----------------
  // 注意：必须 async + await sleep 让出 V8 执行权。
  // 同步 while(true) 死循环会占死引擎线程，KeyMouseHook 的回调（在后台线程 InvokeAsFunction）
  // 永远进不来 → 快捷键与点击全失效，且停止脚本时引擎收尾挂起（BGI 卡死/闪退）。
export async function waitContinue(winId) {
    // 兜底：进入等待就清空所有实时任务。等待期绝不自动点击对话——否则玩家没法在对话里选正确选项。
    applyNone();
    hookState.action = null;
    hookState.waiting = true;      // 钩子常驻，这里只切"等待模式"（运行期不响应键盘）
    let waitTick = 0;
    try {
      while (true) {
        if (takeRestart()) {
          logI("↻ 面板【重新执行此步】：暂停中，立即重跑本步");
          diag("retry from waiting step=" + "waiting");
          return "retry";
        }
        if (hookState.action) {
          const act = hookState.action;
          hookState.action = null;
          return act === "retry" ? "retry" : "continue";
        }
        // 非阻塞取面板消息（htmlMask.receive 返回 Task，必须 await，这里统一改用 poll）
        let raw = null;
        try { raw = htmlMask.poll(winId); } catch (e) { raw = null; }
        if (raw) {
          let parsed = null;
          try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
          if (parsed) {
            const url = parsed.url || "";
            if (url === "/guide/continue") {
              const act = (parsed.data && parsed.data.action) ? parsed.data.action : "continue";
              return act === "retry" ? "retry" : "continue";
            }
            if (url === "/guide/rect") {
              const d = parsed.data || {};
              panelRects.cont = d.cont || null;
              panelRects.skip = d.skip || null;
              if (!rectLogged) {
                rectLogged = true;
                const gw = (typeof genshin !== "undefined" && genshin && genshin.width) ? Number(genshin.width) : 0;
                const gh = (typeof genshin !== "undefined" && genshin && genshin.height) ? Number(genshin.height) : 0;
                diag("panel " + d.vw + "x" + d.vh + " game " + gw + "x" + gh);
                if (gw > 0 && gh > 0 &&
                    (Math.abs(Number(d.vw) - gw) > 2 || Math.abs(Number(d.vh) - gh) > 2)) {
                  logW("面板窗口 " + d.vw + "x" + d.vh + " / 游戏 " + gw + "x" + gh +
                    " 不一致：按钮点击可能不准（坑#10）");
                }
              }
            }
          }
        }
        waitTick++;
        if (waitTick % 12 === 0) syncSkipMirror();   // 等待期每 ~1 秒跟随一次「自动剧情」开关（中途 toggle 1 秒内生效）
        await sleep(80); // 让出执行权，键盘/鼠标回调与 BGI 本体快捷键都能正常工作
      }
    } finally {
      hookState.waiting = false;   // 钩子保持常驻：运行期还要收面板【重新执行此步】的点击
    }
  }

// 退出清理：停后台循环 + 让所有看门狗失效（main.js 的 finally 调用）
export function stopHook() {
  hookState.active = false;
  S.watchGen++;
}
