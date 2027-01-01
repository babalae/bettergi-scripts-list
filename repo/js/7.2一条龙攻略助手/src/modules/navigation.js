import { takeRestart, sleepInterruptible } from "./hook.js";

// 移动回放：键鼠录制自回放（可中断）+ BGI 寻路段逐点执行（点间=检查点）
  // ---------------- 自回放器（键鼠录制） ----------------
  // 为什么不用 keyMouseScript.runFile：它是不可中断的 Task（run 无 token 参数、linkedCts.Cancel 实测无效），
  // 回放中按【重播】只能等整段播完。自回放=逐事件发输入，事件间检查 restart → 立即中止。
  // 录制格式（21 份实测）：macroEvents: type0/1=键盘按下/释放(keyCode=VK)、2=鼠标绝对移动、
  //   3=鼠标相对移动、4/5=鼠标键按下/释放(mouseButton)；time=相对毫秒。
  // 解析失败/缺 API 时抛错 → 调用方降级 keyMouseScript.runFile（原生回放，不可中止）。
  const VK_NAMES = {
    8: "Back", 9: "Tab", 13: "Enter", 16: "Shift", 17: "Control", 18: "Alt",
    27: "Esc", 32: "Space", 37: "Left", 38: "Up", 39: "Right", 40: "Down",
    48: "D0", 49: "D1", 50: "D2", 51: "D3", 52: "D4", 53: "D5", 54: "D6", 55: "D7", 56: "D8", 57: "D9",
    65: "A", 66: "B", 67: "C", 68: "D", 69: "E", 70: "F", 71: "G", 72: "H", 73: "I", 74: "J",
    75: "K", 76: "L", 77: "M", 78: "N", 79: "O", 80: "P", 81: "Q", 82: "R", 83: "S", 84: "T",
    85: "U", 86: "V", 87: "W", 88: "X", 89: "Y", 90: "Z",
    112: "F1", 113: "F2", 114: "F3", 115: "F4", 116: "F5", 117: "F6", 118: "F7", 119: "F8",
    120: "F9", 121: "F10", 122: "F11", 123: "F12"
  };

  // 返回 "ok" | "restart"（用户按了重播=已中止）；解析失败抛错（调用方降级原生回放）
export async function runKeymouseInterruptible(relPath) {
    const doc = JSON.parse(file.readTextSync(relPath));
    const evs = doc.macroEvents || [];
    if (!evs.length) throw new Error("录制为空");
    const held = [];   // 当前按住的键/鼠标键；中止或异常时必须全部释放（否则键卡在按下态）
    function hold(down, kind, name) {
      const tag = kind + ":" + name;
      if (down) held.push(tag);
      else {
        const i = held.indexOf(tag);
        if (i >= 0) held.splice(i, 1);
      }
    }
    function releaseAll() {
      for (const tag of held.splice(0)) {
        try {
          const kind = tag.slice(0, tag.indexOf(":"));
          const name = tag.slice(tag.indexOf(":") + 1);
          if (kind === "key") keyUp(name);
          else if (kind === "mid") middleButtonUp();
          else if (kind === "right") rightButtonUp();
          else leftButtonUp();
        } catch (e) { }
      }
    }
    try {
      let last = 0;
      for (let i = 0; i < evs.length; i++) {
        const e = evs[i];
        const t = Math.round(Number(e.time || 0));   // time 是浮点：取整防 sleep(int) 参数炸
        const wait = t - last;
        if (wait > 0) {
          if (await sleepInterruptible(wait)) return "restart";
        }
        last = t;
        if (takeRestart()) return "restart";
        const ty = e.type;
        if (ty === 0) { const k = VK_NAMES[e.keyCode] || String(e.keyCode); keyDown(k); hold(true, "key", k); }
        else if (ty === 1) { const k = VK_NAMES[e.keyCode] || String(e.keyCode); keyUp(k); hold(false, "key", k); }
        else if (ty === 2) moveMouseTo(Math.round(e.mouseX), Math.round(e.mouseY));
        else if (ty === 3) moveMouseBy(Math.round(e.mouseX), Math.round(e.mouseY));
        else if (ty === 4 || ty === 5) {
          const btn = String(e.mouseButton || "Left").toLowerCase();
          const down = (ty === 4);
          if (btn.indexOf("middle") >= 0) { if (down) middleButtonDown(); else middleButtonUp(); hold(down, "mid", "M"); }
          else if (btn.indexOf("right") >= 0) { if (down) rightButtonDown(); else rightButtonUp(); hold(down, "right", "R"); }
          else { if (down) leftButtonDown(); else leftButtonUp(); hold(down, "left", "L"); }
        }
      }
      return "ok";
    } finally {
      releaseAll();   // 中止/异常/正常结束都释放残留按键（实测：中止后键会卡在按下态）
    }
  }

  // 逐点跑寻路段（点间=检查点，按【重播】只等当前点走完而不是整段）；失败抛错→调用方降级整段 runFile
  // dropFirst=true 跳过段首点（段首 teleport 已由脚本 tpAndWait 传过，防止 BGI force_tp 再触发缩放覆盖）
  // 返回 "ok" | "restart"
export async function runPathingInterruptible(relPath, dropFirst) {
    const doc = JSON.parse(file.readTextSync(relPath));
    const ps = doc.positions || [];
    if (!ps.length) throw new Error("段内无点位");
    for (let i = (dropFirst ? 1 : 0); i < ps.length; i++) {
      const one = {
        info: doc.info, config: doc.config, farming_info: doc.farming_info,
        positions: [ps[i]]
      };
      await pathingScript.run(JSON.stringify(one));
      if (takeRestart()) return "restart";
    }
    return "ok";
  }

  // 读 pathing 段：点数 + 段首点类型（判断能否把传送交给 BGI 的 force_tp 执行）
export function segInfo(rel) {
    try {
      const doc = JSON.parse(file.readTextSync(rel));
      const ps = doc.positions || [];
      const f = ps[0] || {};
      const l = ps[ps.length - 1] || {};
      return {
        n: ps.length,
        firstType: f.type || "",
        mapMatch: (doc.info && doc.info.map_match_method) || "",
        firstX: (typeof f.x === "number") ? f.x : null,
        firstY: (typeof f.y === "number") ? f.y : null,
        lastX: (typeof l.x === "number") ? l.x : null,
        lastY: (typeof l.y === "number") ? l.y : null
      };
    } catch (e) {
      return { n: 0, firstType: "", firstX: null, firstY: null, lastX: null, lastY: null };
    }
  }
