/// <reference path="bettergi.d.ts" />
// 入口：只做初始化、调用主流程、收尾清理；执行逻辑在 src/modules 下按职责拆分。
import { SCRIPT_NAME } from "./src/constants.js";
import { run } from "./src/modules/task.js";
import { clearTimers } from "./src/modules/triggers.js";
import { stopHook, releaseHook } from "./src/modules/hook.js";
import { logI, logE } from "./src/utils/log.js";

(async function () {
  try {
    await run();
  } catch (fatal) {
    const msg = (fatal && fatal.message) ? fatal.message : String(fatal);
    logE("脚本异常终止：" + msg);
    try { notification.error(SCRIPT_NAME + " 异常：" + msg); } catch (e) { }
  } finally {
    clearTimers();
    stopHook();
    // 吸干后台循环的 pending sleep timer：keyLoop(120ms)/watchdog(200ms) 醒来发现退出条件后不再排队，
    // 此后 IIFE 才 resolve → BGI 释放 V8 时已无悬挂 continuation（否则它们醒来访问引擎对象必抛
    // ObjectDisposedException(V8ScriptItem) → BGI「发生非致命异常」弹窗）。
    try { await sleep(400); } catch (e) { }
    releaseHook();
    try { htmlMask.closeAll(); } catch (e) { }
    logI("已清理并退出");
  }
})();
