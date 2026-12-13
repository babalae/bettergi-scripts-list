/**
 * index.js — 面板的对外出口
 *
 * 单元顺序：
 *   openPanel   开窗、循环收消息、关窗
 *   backToMainUi 退回主界面
 *   toPaimonMenu 按一次 ESC 停在派蒙菜单
 *   errorText    异常 → 一行文本
 */

import { route } from "./routes.js";
import { available, showWindow, raiseWindow, windowExists, receive, reply, closeAll } from "./bridge.js";

// =====  开窗  =====
// 职责：把配置面板压在派蒙菜单上，直到关窗
// 返回：Promise，关窗即结束；没有 htmlMask 时抛出
// 边界：不解析配置内容，不写盘
/**
 * 开窗并一直等到关窗
 * @//returns/{Promise<void>} 关窗即结束；没有 htmlMask 接口时抛出
 */
export async function openPanel() {
  if (!available()) throw new Error("当前 BGI 版本没有 htmlMask 接口，无法打开面板");

  await backToMainUi();
  await toPaimonMenu();

  const win = showWindow();
  // 开窗后 BGI 的遮罩可能正好刷新、把窗口压到下面，隔一拍再抢一次层级
  await sleep(400);
  raiseWindow(win);
  log.info("配置面板已打开，关闭窗口即结束");
  try {
    while (windowExists(win)) {
      // 轮询间隔就是面板的响应延迟：120ms 够省 CPU，也不会让人觉出停顿
      const raw = await receive(win, 120);
      if (!raw) continue;
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch (e) {
        continue;
      }
      const url = msg?.url ?? "";
      reply(win, url, route(url, msg.data));
    }
  } finally {
    closeAll();
  }
  log.info("配置面板已关闭");
}

// =====  返回主界面  =====
// 职责：退回主界面，让面板压在干净画面上
// 返回：Promise
// 边界：失败只提醒，不中止开窗
async function backToMainUi() {
  if (typeof genshin === "undefined" || !genshin?.returnMainUi) {
    log.warn("无 genshin.returnMainUi 接口，跳过返回主界面");
    return;
  }
  try {
    log.info("正在返回主界面…");
    await genshin.returnMainUi();
  } catch (e) {
    log.warn(`返回主界面失败（${errorText(e)}），继续`);
  }
}

// =====  派蒙菜单  =====
// 职责：按一次 ESC 停在派蒙菜单
// 返回：Promise
// 边界：失败只提醒
async function toPaimonMenu() {
  try {
    keyPress("ESCAPE");
    await sleep(800); // 等菜单展开动画走完，否则遮罩会先于菜单出现
  } catch (e) {
    log.warn(`按 ESC 失败（${errorText(e)}），面板照常打开`);
  }
}

// =====  错误文本  =====
// 职责：异常 → 一行文本
// 返回：字符串
// 边界：不打印、不吞异常
function errorText(e) {
  return String((e && e.message) || e || "未知错误");
}
