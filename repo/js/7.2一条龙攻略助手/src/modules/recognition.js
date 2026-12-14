import { diag, logI, logW } from "../utils/log.js";

  // ---------------- 传送并等待真正落地 ----------------
  // genshin.tp() 返回 ≠ 角色已到位：传送动画/加载中若立刻回放录制，输入会被丢弃
  // （BGI 自己在 PathExecutor.HandleTeleportWaypoint 里也是 await Tp 后再 Delay(500)）。
  //
  // 判定方式（2026-12-06 二次修正）：**不看坐标数值，只看主界面 UI 是否恢复**。
  // 原因：该区域 BGI 地图匹配本身不准（日志曾出现 741 单位系统偏差），
  //       拿坐标当"到了没"的判据必然误判。而"主界面专属 API 能正常返回"这件事，
  //       恰恰等价于"传送动画/加载结束、小地图与 UI 都已渲染出来"。
  //   - 传送中/黑屏/加载：这些 API 抛异常（文档：非主界面会抛）
  //   - 落地后：能正常返回 → 连续 2 次成功即判定结束
  // ---------------- 主界面 UI 判定（派蒙头像模板匹配） ----------------
  // 2026-12-10 用户指定：用左上角派蒙菜单头像/小地图 UI 判断是否成功落地，不再只靠地图坐标识别。
  // 依据 BGI 官方文档 docs/bgi_rec.txt「通过派蒙菜单图标判断是否已经返回主界面」示例：
  //   file.readImageMatSync("assets/paimon_menu.png") + RecognitionObject.templateMatch(ROI 640x216) + image.find
  // 模板文件 = BGI 0.67.0 官方资源 GameTask/Common/Element/Assets/1920x1080/paimon_menu.png（已放入 assets）
  let paimonRo = null;
  let paimonRoErr = "";
  function getPaimonRo() {
    if (paimonRo) return paimonRo;
    try {
      const RO = (typeof RecognitionObject !== "undefined") ? RecognitionObject : null;
      if (!RO) { paimonRoErr = "无 RecognitionObject"; return null; }
      const template = file.readImageMatSync("assets/paimon_menu.png");
      // 直接调用，不要 .call：ClearScript 暴露的宿主方法对象不一定带 Function.prototype.call
      // （真机实测报错 "mk.call is not a function"）
      let ro = null;
      try { ro = RO.templateMatch(template, 0, 0, 640, 216); }
      catch (e1) { ro = RO.TemplateMatch(template, 0, 0, 640, 216); }
      if (!ro) { paimonRoErr = "templateMatch 返回空"; return null; }
      try { ro.threshold = 0.8; } catch (e) { }
      paimonRo = ro;
      paimonRoErr = "";
      return ro;
    } catch (e) {
      paimonRoErr = (e && e.message) || String(e);
      return null;   // 不永久缓存失败：下次探测重新尝试（失败一次可能只是瞬时截图/文件读取问题）
    }
  }

  // 返回 {ok:true,src} / {ok:false,skip:true,err}（模板不可用，调用方回退坐标判定）/ {ok:false,err}（匹配失败=不在主界面）
export function mainUiByPaimon() {
    const ro = getPaimonRo();
    if (!ro) return { ok: false, skip: true, err: "模板不可用:" + paimonRoErr };
    if (typeof captureGameRegion === "undefined") return { ok: false, skip: true, err: "无 captureGameRegion" };
    let img = null;
    try {
      img = captureGameRegion();
      // 老版本/非 BGI 环境（含离线自检 mock）截图对象可能没有 find → 视为模板不可用，回退坐标判定
      if (typeof img.find !== "function") return { ok: false, skip: true, err: "截图对象无 find" };
      const r = img.find(ro);
      const empty = (r && typeof r.isEmpty === "function") ? r.isEmpty() : !r;
      if (!empty) return { ok: true, src: "派蒙头像" };
      return { ok: false, err: "未匹配到派蒙头像" };
    } catch (e) {
      return { ok: false, err: (e && e.message) || String(e) };
    } finally {
      try { if (img && typeof img.dispose === "function") img.dispose(); } catch (e) { }
    }
  }

export function mainUiProbe(nearX, nearY) {
    // ① 优先：左上角派蒙头像/小地图 UI 模板匹配（不依赖地图特征纹理，弱纹理区同样有效；
    //    单次只截一屏 + 匹配 640x216 小区域，几十 ms，比全图坐标识别快一个数量级）
    const ui = mainUiByPaimon();
    if (ui.ok) return ui;
    // 模板可用但没匹配到 → 判未落地（不再跑 2s+ 的坐标识别）
    if (!ui.skip) return ui;
    // ② 回退（模板不可用）：小地图坐标识别，**只用无参版本**。
    //    getPositionFromMap(mapName, x, y) 三参局部匹配重载在 ClearScript 绑定里不可用——
    //    真机实测报 "'Genshin' does not contain a definition for 'getPositionFromMap'"
    //    （同一时刻无参调用能正常返回坐标，已证实现象只出在 3 参重载上）。
    try {
      const pos = genshin.getPositionFromMap();
      if (pos && typeof pos.X === "number" && typeof pos.Y === "number" &&
        !(Math.abs(pos.X) < 1 && Math.abs(pos.Y) < 1)) {
        return { ok: true, src: "小地图" };
      }
      return { ok: false, err: ui.err + " | 返回空/零坐标" };
    } catch (e) {
      return { ok: false, err: ui.err + " | " + ((e && e.message) || String(e)) };
    }
  }

  // 探测间隔 300ms；第一次识别成功即判定落地（不做额外稳定等待）。
  // 预算上限 4s（2026-12-10 真机修正）：genshin.tp 内部已 WaitForTeleportCompletion 等到主界面
  //   （BGI 日志"传送完成"），这里只是补一个"主界面可读"的确认。识别失败时不再硬等 20s，
  //   超时只记录原因并继续，不阻塞流程。
export async function waitTeleportArrive(timeoutMs, nearX, nearY) {
    const t0 = Date.now();
    const budget = Math.min(timeoutMs || 20000, 4000);
    let probes = 0;
    let lastErr = "";

    while (Date.now() - t0 < budget) {
      probes++;
      const r = mainUiProbe(nearX, nearY);
      if (r.ok) {
        logI("落地确认：主界面 UI 已就绪");
        diag("arrive via=" + r.src + " cost=" + (Date.now() - t0) + "ms");
        return true;
      }
      if (r.err) lastErr = r.err;
      await sleep(300);
    }

    diag("arrive skip cost=" + (Date.now() - t0) + "ms probes=" + probes + " err=" + lastErr);
    logW("落地确认未命中（" + budget + "ms，" + probes + " 次；该区域小地图识别失败属已知）" +
      "：BGI 传送已完成，继续按流程执行");
    return false;
  }
