import { SCRIPT_NAME } from "../constants.js";

export function logI(msg) { log.info("[" + SCRIPT_NAME + "] " + msg); }
export function logW(msg) { log.warn("[" + SCRIPT_NAME + "] " + msg); }
export function logE(msg) { log.error("[" + SCRIPT_NAME + "] " + msg); }

  // 诊断落盘（BGI 脚本目录 data\panel_diag.log）：真机排查用，失败不影响流程
export function diag(msg) {
    try {
      file.writeTextSync("data/panel_diag.log",
        "[" + new Date().toISOString() + "] " + msg + "\n", true);
    } catch (e) { }
  }

  // BGI 停止脚本/任务被取消的信号：所有 await（sleep/pathing/keymouse）都会抛它。
  // 必须识别并干净退出——当普通异常吞掉会空转跳完剩余步骤、把 progress 写成完成态
  // （2026-12-07 实测：停止后 8 秒跳完 4 步、progress=23 → 下次启动秒退"全部完成"）。
export function isCancelMsg(msg) {
    return !!msg && msg.indexOf("A task was canceled") >= 0;
  }
