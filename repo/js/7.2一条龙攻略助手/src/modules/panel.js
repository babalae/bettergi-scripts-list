import { diag } from "../utils/log.js";

// 攻略面板：htmlMask 推送 / 排空消息 / 按钮命中区（面板点击穿透，用按钮矩形判定点击）
export function sendUpdate(winId, payload) {
    try {
      htmlMask.send(winId, "/guide/update", JSON.stringify(payload));
    } catch (e) { /* 面板通信容错 */ }
    try {
      const sig = (payload.step_num || "?") + "|" + ((payload.state && payload.state.text) || "") + "|" +
        (payload.can_continue === true) + "|" + (payload.can_skip === true);
      if (sig !== lastUpdateSig) {   // 状态有变化才写文件，避免每帧写盘
        lastUpdateSig = sig;
        diag("update step=" + sig);
      }
    } catch (e) { }
  }

  let lastUpdateSig = "";

  // 面板按钮命中区（由 HTML 上报，数值为相对窗口的比例 0~1；面板点击穿透时用它判定点击）
  export const panelRects = { cont: null, skip: null };

export function hitPanel(x, y) {
    try {
      if (typeof x !== "number" || typeof y !== "number" || x < 0 || y < 0) return null;
      const W = (typeof genshin !== "undefined" && genshin && genshin.width) ? Number(genshin.width) : 0;
      const H = (typeof genshin !== "undefined" && genshin && genshin.height) ? Number(genshin.height) : 0;
      if (!(W > 0) || !(H > 0)) return null;
      const nx = x / W;
      const ny = y / H;
      const PAD_X = 0.012, PAD_T = 0.014, PAD_B = 0.020;   // 命中区外扩容差（按钮位置会随面板内容轻微移动）
      const inRect = function (r) {
        return !!r && typeof r.l === "number" && typeof r.r === "number"
          && r.r > r.l && r.b > r.t
          && nx >= (r.l - PAD_X) && nx <= (r.r + PAD_X)
          && ny >= (r.t - PAD_T) && ny <= (r.b + PAD_B);
      };
      if (inRect(panelRects.cont)) return "continue";
      if (inRect(panelRects.skip)) return "retry";   // 面板第二个按钮 = 重播本步
    } catch (e) { }
    return null;
  }

  let rectReadyLogged = false;
  // 运行期面板消息通常没人取：顺手排空，并用最新的按钮矩形刷新命中区
  // （面板每个 render 都会上报 /guide/rect，运行期也必须持续取，否则命中区会停留在上一次 can_skip=false 的 null）
export function drainPanel(winId) {
    for (let k = 0; k < 30; k++) {
      let raw = null;
      try { raw = htmlMask.poll(winId); } catch (e) { raw = null; }
      if (!raw) break;
      try {
        const p = JSON.parse(raw);
        if (p && p.url === "/guide/rect") {
          panelRects.cont = (p.data && p.data.cont) || null;
          panelRects.skip = (p.data && p.data.skip) || null;
          if (!rectReadyLogged && panelRects.skip) {
            rectReadyLogged = true;
            const d = p.data || {};
            diag("rect ready skip=" + JSON.stringify(panelRects.skip) + " vw/vh=" + d.vw + "x" + d.vh +
              " game=" + genshin.width + "x" + genshin.height);
          }
        }
      } catch (e) { }
    }
  }
