import { S } from "../state.js";
import { diag, logI, logW } from "../utils/log.js";
import { takeRestart } from "./hook.js";
import { sendUpdate } from "./panel.js";
import { waitTeleportArrive } from "./recognition.js";

// 传送：BGI 强制传送 → 落地确认 → 手动辅助（小号未点亮）→ 锚点三级回退
// 以及坐标读取/交叉验证（判断是否"被传送走"，宁可不传也不误传）
  // 传送：交给 BGI 官方传送实现（TpTask）——与「跑地图追踪」同一个入口（PathExecutor.HandleTeleportWaypoint
  // 调的也是 tpTask.Tp），所以行为与地图追踪一致，不会每次传送都切国家/长拖图。
  // 源码依据（本机 BGI 0.67.0：BetterGenshinImpact/GameTask/AutoTrackPath/TpTask.cs）：
  //   TpOnce = 开图 → ResolveTeleportTarget → 按需切地图 → 准备点击视图 → 点坐标 → 处理传送面板/选择列表 → 等完成
  //   · force=false：落点 = 传送点表里「离坐标最近的点」的坐标
  //   · force=true ：落点 = 请求坐标本身（点击点由绝对坐标换算 + 邻近图标安全距离校正）
  //   · 「七天神像-冰 / 新基捷城」这类图标重叠选择列表：HandleTeleportPanel 会识别候选列表
  //     （TryClickMapChooseCandidate：图标行匹配 + 目标名 OCR 兜底）自行点掉，失败按 RetryPoint 换点重试
  //   · 整体 60s 超时（TeleportTimeoutMs）+ TpWithRetries 3 次；超时抛异常 → 脚本 catch 后继续，不会永久卡死
  // ★ 必须 force=true（2026-12-10 真机实证）：
  //   本机 BGI 0.67.0 的传送点表里没有 7.2 的【新基捷城】(Novokitezhgrad；exe 内字符串计数 0)。
  //   force=false 会选中「至冬 / 白桦雪葬地 - 传送锚点」（BGI 日志实锤），脚本 diag 打出 tp FAR ... dist=1045；
  //   改 force=true 点段首坐标本身（4455.1,9981.5 就在新基捷城图标上，与表内坐标偏差仅 1.8）→ 旧版 fallback 实证落点 29。

export async function tpViaBgi(x, y, tag) {
    // 2026-12-10 用户要求：**仅调用失败时**重试一次。
    //   BGI 的 TpWithRetries 内部已重试 3 次；这里再加一次整调用重试，用来兜住"视觉点击偶尔点偏神像/锚点"
    //   （BGI 日志实锤：开始传送：七天神像-冰 之后没有"传送完成"）。仍走同一机制，不混用 clickMapPoint。
    let lastErr = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await genshin.tp(Number(x), Number(y), true);
        if (attempt > 1) diag("tp retry ok attempt=" + attempt + " tag=" + (tag || ""));
        return true;
      } catch (e) {
        lastErr = (e && e.message) || String(e);
        diag("tp bgi err attempt=" + attempt + " err=" + lastErr + " tag=" + (tag || ""));
        if (attempt < 2) {
          // BGI 失败路径会按 ESC 关图；等它复位再重试（不在这里消费 restart 标志，留给检查点）
          await sleep(800);
          continue;
        }
      }
    }
    return false;
  }

  // ---------------- 传送失败后的手动辅助（2026-12-10 用户定案） ----------------
  // 真机实测定案：小号地图未点亮时 BGI 的点击坐标会非确定性偏移（同一画面一成一败；失败日志无「点击候选列表」
  // = 点击落空）。脚本层无法控制它点哪里，因此不再做任何自动点击兜底（原 moveMapTo+clickMapPoint 兜底已删除：
  // 4 次真机全失败，唯一一次"成功"是假阳性）。
  // 用户方案：两次 BGI 传送都失败后 → 面板提示用户手动点击目标【传送锚点/七天神像】；
  //   若弹出多目标选择列表，由用户自己点选（脚本不做自动选择）；
  //   脚本只负责在【传送】按钮出现时点击它，然后等落地、继续本步剩余操作。
export async function findAndClickTpButton() {
    try {
      const RO = (typeof RecognitionObject !== "undefined") ? RecognitionObject : null;
      if (!RO || typeof RO.ocr !== "function") return false;
      if (typeof captureGameRegion === "undefined") return false;
      const W = (typeof genshin.width === "number" && genshin.width > 0) ? genshin.width : 1920;
      const H = (typeof genshin.height === "number" && genshin.height > 0) ? genshin.height : 1080;
      const img = captureGameRegion();
      try {
        if (typeof img.findMulti !== "function") return false;
        // 传送面板在右侧：限定右半区，减少地图上「传送锚点」等文字的干扰；OCR 全量后精确匹配「传送」
        const ro = RO.ocr(W * 0.55, H * 0.40, W * 0.45, H * 0.60);
        const rs = img.findMulti(ro);
        const n = rs ? (typeof rs.count === "number" ? rs.count : (typeof rs.length === "number" ? rs.length : 0)) : 0;
        for (let i = 0; i < n; i++) {
          const r = rs[i];
          const txt = String((r && (r.text !== undefined ? r.text : r.Text)) || "").trim();
          if (txt !== "传送") continue;   // 必须精确等于「传送」，避免点到「传送锚点」列表项
          try { if (typeof r.click === "function") { r.click(); return true; } } catch (e1) { }
          const rx = (typeof r.x === "number") ? r.x : r.X;
          const ry = (typeof r.y === "number") ? r.y : r.Y;
          const rw = (typeof r.width === "number") ? r.width : r.Width;
          const rh = (typeof r.height === "number") ? r.height : r.Height;
          if (typeof click === "function" && typeof rx === "number" && typeof ry === "number") {
            click(rx + rw / 2, ry + rh / 2);
            return true;
          }
        }
        return false;
      } finally {
        try { if (img && typeof img.dispose === "function") img.dispose(); } catch (e) { }
      }
    } catch (e) {
      return false;
    }
  }

  // ---------------- 传送点名称（手动辅助提示用） ----------------
  // 数据 = data/tp_points.json（tools/build_tp_names.py 从 BGI 内置传送点表生成）
  // BGI 的 point.name 是通用名「传送锚点」，具体名称在 areas 末级（如 ["新基捷城","雪桦车站"] → 雪桦车站）。
  // 坐标：pathing(x,y) = position[2],position[0]；P02 两个段首实测偏差 2.5 / 3.4 单位。
  let tpPointsCache = null;
export function loadTpPoints() {
    if (tpPointsCache) return tpPointsCache;
    try {
      const arr = JSON.parse(file.readTextSync("data/tp_points.json"));
      tpPointsCache = Array.isArray(arr) ? arr : [];
    } catch (e) {
      tpPointsCache = [];
    }
    return tpPointsCache;
  }

  // 按坐标找最近的传送点名称（阈值 60 单位）；找不到返回 null（提示退回通用文案）
export function tpNameFor(x, y) {
    try {
      const pts = loadTpPoints();
      if (!pts.length) return null;
      let best = null, bestD = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const dx = p.x - x, dy = p.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) { bestD = d2; best = p; }
      }
      if (!best) return null;
      const d = Math.sqrt(bestD);
      return d <= 60 ? { n: best.n, p: best.p, d: d } : null;
    } catch (e) {
      return null;
    }
  }

  // 传送点所属区域 key（用于「本次运行该区域七天神像已点亮」缓存）
  // 从 tp_points.json 的全路径取前两段：至冬 / 新基捷城 / 雪桦车站 → "至冬/新基捷城"
  // 找不到名称时返回 null（调用方每次都检测，不缓存——避免误判后永久跳过检测）
  const lightedRegions = {};   // 本次运行已确认点亮的区域（只在检测确认「已点亮」时才写入）
export function tpRegionOf(x, y) {
    try {
      const nm = tpNameFor(Number(x), Number(y));
      if (!nm || !nm.p) return null;
      const parts = String(nm.p).split(" / ");
      if (parts.length >= 2) return parts[0] + "/" + parts[1];
      return parts[0] || null;
    } catch (e) {
      return null;
    }
  }

  // 返回 "ok"（已点传送并落地）/ "restart"（用户点了重播）/ "timeout"（90s 没等到传送按钮）
export async function manualTpAssist(x, y, tag) {
    // 查目标坐标对应的锚点/神像名称，让玩家知道要点哪个（查不到则用通用文案）
    const nm = tpNameFor(Number(x), Number(y));
    const nameLine = nm
      ? ("请手动点击地图上的锚点【" + nm.n + "】\n（位置：" + nm.p + "）")
      : "请手动点击地图上的目标【传送锚点/七天神像】";
    try {
      sendUpdate(S.panelWinId, {
        step_num: "",
        desc: (tag || "") + " 传送失败",
        hint: "传送失败：" + nameLine + "。\n若弹出多个选项，请自行点选目标。\n脚本会自动点击【传送】按钮并继续本步。",
        state: { text: "等待手动传送", cls: "" },
        footer_tip: "脚本会自动点【传送】按钮；终止用 BGI 终止热键",
        can_continue: false,
        can_skip: true
      });
    } catch (e) { }
    logW("传送失败：请手动点击" + (nm ? "锚点【" + nm.n + "】（" + nm.p + "）" : "目标【传送锚点/七天神像】") + "，脚本会自动点【传送】按钮");
    diag("manual-tp wait " + (tag || "") + (nm ? " name=" + nm.n + " dist=" + Math.round(nm.d) : " name=?"));
    const t0 = Date.now();
    const budget = 90000;
    let clicked = false;
    while (Date.now() - t0 < budget) {
      if (takeRestart()) {
        diag("manual-tp restart " + (tag || ""));
        return "restart";
      }
      if (await findAndClickTpButton()) {
        clicked = true;
        logI("已点击【传送】按钮，等待落地…");
        diag("manual-tp clicked " + (tag || "") + " cost=" + (Date.now() - t0) + "ms");
        break;
      }
      await sleep(500);
    }
    if (!clicked) {
      logW("手动传送等待超时（90s）：未出现【传送】按钮");
      diag("manual-tp timeout " + (tag || ""));
      return "timeout";
    }
    let arrived = false;
    try { arrived = await waitTeleportArrive(20000, x, y); } catch (e) { }
    diag("manual-tp done " + (tag || "") + " arrived=" + (arrived ? 1 : 0));
    return "ok";
  }

  // 判断当前区域地图是否未点亮（七天神像未开）：
  // 未点亮时大地图**右下角**会显示「触碰「七天神像」以点亮地图」（2026-12-10 用户截图实证；
  //   同区域左下角什么都没有，底部中间是「臻冰造物管理」按钮，不能作为判据）。
  // 检测失败一律按「已点亮」处理（返回 false）——保证不会因误判把正常号推进手动流程。
  // 诊断：每次探测都把 OCR 实际文本写入 panel_diag.log（unlit probe ...），便于确认区域/时机是否正确。
  // 判断「角色当前所在区域」的地图是否未点亮（七天神像未开）。
  // 真机实证（用户 2026-12-10 两次纠正）：
  //   · 提示在**右下角**：「新基捷城 / 触碰「七天神像」以点亮地图 / UID」；
  //   · 提示只跟**角色所在区域**走——即使把大地图移动/切换到目标锚点区域，角色不在该未点亮区域时也不会出现。
  // 因此这里**不移动地图**，只读默认视图（中心=角色）右下的「区域名」与「提示」：
  //   · 读到提示 → 角色在未点亮区域（unlit=true）
  //   · 没读到提示 + 区域名 == 目标锚点区域 → 目标区域已点亮（areaMatched=true，可缓存）
  //   · 没读到提示 + 区域名 != 目标区域 → 无法确认（不缓存，交回 BGI 尝试）
export async function isMapUnlit(x, y) {
    let n = 0, texts = [], hit = false, areaMatched = false, lastErr = "";
    const nm = tpNameFor(Number(x), Number(y));
    const targetArea = (nm && nm.p) ? (String(nm.p).split(" / ")[1] || "") : "";
    try {
      keyPress("M");
      const W = (typeof genshin.width === "number" && genshin.width > 0) ? genshin.width : 1920;
      const H = (typeof genshin.height === "number" && genshin.height > 0) ? genshin.height : 1080;
      // 开图动画未完成时提示文字还没出现：首次等 1200ms，未命中再补 2 次（各 700ms）
      for (let attempt = 0; attempt < 3 && !hit; attempt++) {
        await sleep(attempt === 0 ? 1200 : 700);
        const img = captureGameRegion();
        try {
          if (!img || typeof img.findMulti !== "function") { lastErr = "无 findMulti"; break; }
          const ro = RecognitionObject.ocr(W * 0.55, H * 0.78, W * 0.45, H * 0.22);   // 右下角：区域名 + 提示
          const rs = img.findMulti(ro);
          n = rs ? (typeof rs.count === "number" ? rs.count : (typeof rs.length === "number" ? rs.length : 0)) : 0;
          texts = [];
          for (let i = 0; i < n && i < 10; i++) {
            const t = String((rs[i] && (rs[i].text !== undefined ? rs[i].text : rs[i].Text)) || "");
            if (t) texts.push(t);
            if (t.indexOf("点亮地图") >= 0 || t.indexOf("七天神像") >= 0) hit = true;
            if (targetArea && t.indexOf(targetArea) >= 0) areaMatched = true;
          }
        } catch (e) {
          lastErr = (e && e.message) || String(e);
        } finally {
          try { if (img && typeof img.dispose === "function") img.dispose(); } catch (e) { }
        }
      }
      // 不关图：未点亮时要保留大地图给用户手动点锚点；已点亮由调用方关图。
      return { unlit: hit, areaMatched: areaMatched, targetArea: targetArea, confirmed: areaMatched };
    } catch (e) {
      lastErr = (e && e.message) || String(e);
      return { unlit: false, areaMatched: false, targetArea: targetArea, confirmed: false };
    } finally {
      try {
        diag("unlit probe hit=" + (hit ? 1 : 0) + " areaMatched=" + (areaMatched ? 1 : 0) +
          " n=" + n + " targetArea=" + (targetArea || "?") +
          " texts=" + texts.join("|").slice(0, 100) + (lastErr ? " err=" + lastErr : ""));
      } catch (e) { }
    }
  }

  // 返回 true=传送调用完成（不代表一定到位；落地由 waitTeleportArrive + 落点距离日志确认），false=调用失败。
  // **绝不向外抛异常**：传送失败只影响本步，不能终结脚本；也**绝不二次传送**（二次传送=当年点偏的根源）。
export async function tpAndWait(x, y, tag) {
    const t0 = Date.now();
    let before = "?";
    try {
      if (posMissStreak >= 2) {
        before = "跳过(小地图连续读不到)";   // 省一次 ~2.3s 的识别，只影响日志
      } else {
        const p0 = genshin.getPositionFromMap();
        before = Math.round(p0.X) + "," + Math.round(p0.Y);
      }
    } catch (e) { before = "读不到(非主界面)"; }
    diag("tp START " + (tag || "") + " target=" + Math.round(x) + "," + Math.round(y) + " from=" + before);
    const ck = Math.round(Number(x)) + "," + Math.round(Number(y));
    // 小号（地图未点亮）：BGI 点击会随机偏移，两次尝试基本必失败 → 直接进手动辅助，省掉约 20 秒空等。
    // 检测规则（用户 2026-12-10 定）：
    //   · 按「锚点所属区域」缓存：本次运行已确认点亮的区域，后续同区域锚点不再检测；
    //   · 未点亮区域每次传送都要检测；
    //   · 提示只跟角色所在区域走，所以必须用「区域名 OCR == 目标区域名」确认检测有效，
    //     对不上就按未知处理（不缓存、交回 BGI），避免把「角色不在目标区域」误判成已点亮。
    const reg = tpRegionOf(x, y);
    let unlit = false;
    if (reg && lightedRegions[reg]) {
      diag("tp skip unlit-check " + (tag || "") + " region=" + reg);
    } else {
      let u = null;
      try { u = await isMapUnlit(x, y); } catch (e) { u = null; }
      unlit = !!(u && u.unlit);
      if (!unlit) {
        // 已点亮或无法确认：关图后交还 BGI；只有「区域名确认匹配」才把该区域记为已点亮
        try { await genshin.returnMainUi(); } catch (e) { try { keyPress("M"); } catch (e2) { } }
        try { await sleep(200); } catch (e) { }
        if (u && u.areaMatched && reg) {
          lightedRegions[reg] = true;
          diag("tp region lit " + (tag || "") + " region=" + reg);
        } else {
          diag("tp unlit-unknown " + (tag || "") + " region=" + (reg || "?") +
            " targetArea=" + ((u && u.targetArea) || "?"));
        }
      }
    }
    if (unlit) {
      // 图保持打开（isMapUnlit 不关图），用户可直接在大地图上点锚点
      logW("当前锚点所在区域地图未点亮（七天神像未开）：保留大地图，请手动点击锚点");
      diag("tp unlit skip-bgi " + (tag || "") + " target=" + ck + " region=" + (reg || "?"));
      const ru = await manualTpAssist(x, y, tag);
      if (ru === "ok") {
        logI("已传送 (" + Math.round(x) + "," + Math.round(y) + ")");
        diag("tp END   " + (tag || "") + " target=" + ck + " mode=manual(unlit) cost=" + (Date.now() - t0) + "ms");
        return true;
      }
      if (ru === "restart") {
        diag("tp manual restart " + (tag || "") + " target=" + ck);
        return false;
      }
      logW("未点亮区域手动传送未完成（超时）：关闭大地图，继续按寻路/人工兜底");
      diag("tp FAIL " + (tag || "") + " target=" + ck + " unlit-manual-timeout cost=" + (Date.now() - t0) + "ms");
      try { await genshin.returnMainUi(); } catch (e) { try { keyPress("M"); } catch (e2) { } }
      return false;
    }
    const ok = await tpViaBgi(x, y, tag);
    if (!ok) {
      // 两次 BGI 传送都失败（小号地图未点亮时点击坐标会随机偏移，脚本层无法控制）
      // → 转手动辅助：用户自己点【传送锚点/七天神像】（弹出列表也由用户选），脚本只点【传送】按钮。
      logW("传送失败（" + (tag || "") + "）：转手动辅助，请手动点击目标锚点/神像");
      diag("tp manual assist " + (tag || "") + " target=" + ck);
      const r = await manualTpAssist(x, y, tag);
      if (r === "ok") {
        logI("已传送 (" + Math.round(x) + "," + Math.round(y) + ")");
        diag("tp END   " + (tag || "") + " target=" + ck + " mode=manual cost=" + (Date.now() - t0) + "ms");
        return true;
      }
      if (r === "restart") {
        diag("tp manual restart " + (tag || "") + " target=" + ck);
        return false;   // 交回主循环消费 restart，重跑本步
      }
      logW("手动传送未完成（超时）：继续按寻路/人工兜底");
      diag("tp FAIL " + (tag || "") + " target=" + ck + " cost=" + (Date.now() - t0) + "ms");
      return false;
    }
    let arrived = false;
    try { arrived = await waitTeleportArrive(20000, x, y); } catch (e) { }
    // 未确认落地时不再调 distTo：弱纹理区一次全图识别要 2s+，已知读不到就别再浪费
    const d0 = arrived ? distTo(x, y) : -1;
    if (d0 >= 0 && d0 > 600) {
      // 落点明显偏离：只告警（不重传，防二次传送）；后续寻路/回段首逻辑会自行纠正
      logW("传送落点偏离目标 " + Math.round(d0) + " 单位（tag=" + (tag || "") + "），继续按流程执行");
      diag("tp FAR " + (tag || "") + " target=" + Math.round(x) + "," + Math.round(y) + " dist=" + Math.round(d0));
    } else {
      logI("已传送 (" + Math.round(x) + "," + Math.round(y) + ")");
    }
    diag("tp END   " + (tag || "") + " target=" + Math.round(x) + "," + Math.round(y) +
      " mode=bgi dist=" + (d0 < 0 ? "读不到" : Math.round(d0)) + " cost=" + (Date.now() - t0) + "ms");
    return true;
  }

  // 读当前坐标与目标的距离；读不到返回 -1（加载中/非主界面）
export function distTo(x, y) {
    try {
      const p = genshin.getPositionFromMap();
      return Math.sqrt(Math.pow(p.X - x, 2) + Math.pow(p.Y - y, 2));
    } catch (e) {
      return -1;
    }
  }

export function nearPoint(x, y, tol) {
    const d = distTo(x, y);
    return d >= 0 && d <= tol;
  }

  // 稳定坐标读数：连读两次（间隔 waitMs），两次一致才可信。
  // 小地图匹配在加载/过场/转视角瞬间会返回离谱坐标（实测 P03-17 返回 (7499,97)），
  // 单次读数不可作为「被传送走」的判据——传送是破坏性动作，宁可不动也不误动。
  // 返回 {x, y, gap} 或 null（读不到 / 两次不一致 = 不可信）
  // 2026-12-12 延迟优化：弱纹理区一次 getPositionFromMap 要 ~2.3s。第一次就读不到时立即返回
  //   （不再 sleep 1.2s + 读第二次，结果同样是 null）；连续 2 次不可信后由调用方直接跳过检测。
  let posMissStreak = 0;   // 连续「不可信」次数，读到稳定坐标才清零
export async function readPosStable(waitMs) {
    const a = (function () {
      try { const p = genshin.getPositionFromMap(); return { x: p.X, y: p.Y }; } catch (e) { return null; }
    })();
    if (!a) { posMissStreak++; return null; }
    await sleep(waitMs || 1200);
    const b = (function () {
      try { const p = genshin.getPositionFromMap(); return { x: p.X, y: p.Y }; } catch (e) { return null; }
    })();
    if (!b) { posMissStreak++; return null; }
    const gap = Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
    if (gap > 200) { posMissStreak++; return null; }   // 两次读数差太大 = 地图识别不稳，不可信
    posMissStreak = 0;
    return { x: b.x, y: b.y, gap: Math.round(gap) };
  }

  // 点到「线段/包围盒」的距离：用于判断是否真在本段附近
export function distToSegBox(p, sx, sy, ex, ey) {
    const minX = Math.min(sx, ex) - 0, maxX = Math.max(sx, ex);
    const minY = Math.min(sy, ey) - 0, maxY = Math.max(sy, ey);
    const dx = (p.x < minX) ? (minX - p.x) : (p.x > maxX ? p.x - maxX : 0);
    const dy = (p.y < minY) ? (minY - p.y) : (p.y > maxY ? p.y - maxY : 0);
    return Math.sqrt(dx * dx + dy * dy);
  }

  // 读大地图坐标（独立于小地图的第二识别源）：按地图快捷键开大地图 → 读 → 回主界面
  // 大地图用另一套识别（全图特征），小地图误识别时它通常是对的，因此可作交叉验证
export async function readBigMapPos() {
    let opened = false;
    try {
      keyPress("M");                 // 游戏内地图快捷键（原神默认 M）
      opened = true;
      await sleep(700);              // 等大地图展开
      const p = genshin.getPositionFromBigMap();
      if (p && typeof p.X === "number" && typeof p.Y === "number" && !isNaN(p.X) && !isNaN(p.Y)) {
        return { x: p.X, y: p.Y };
      }
      return null;
    } catch (e) {
      return null;
    } finally {
      if (opened) {
        try { await genshin.returnMainUi(); } catch (e) { }
        await sleep(300);
      }
    }
  }

  // 三方交叉验证「是否真的被传送走（远离本段）」。
  // 传送是破坏性动作，所以**宁可不动也不误动**：任一来源存疑就返回 far=false。
  //   ① 小地图连读两次，两次一致才可信（readPosStable）
  //   ② 小地图显示远离本段时，开大地图再读一次（独立识别源）
  //   ③ 两源都远离、且彼此一致 → 才判定"真被传送走"
export async function confirmTeleportedAway(seg) {
    const FAR = 800;                 // 离本段包围盒多远才算"远"
    // 小地图连续读不到（弱纹理区常见）：再读也是 null，直接判"不动"，省掉每步 ~2.3s 的识别
    if (posMissStreak >= 2) {
      return { far: false, reason: "小地图连续读不到（已跳过检测）" };
    }
    const mini = await readPosStable(1200);
    if (!mini) {
      return { far: false, reason: "小地图读数不稳/读不到（识别不可信），不动" };
    }
    const dMini = distToSegBox(mini, seg.firstX, seg.firstY, seg.lastX, seg.lastY);
    if (dMini <= FAR) {
      return { far: false, reason: "小地图显示仍在本段附近 " + Math.round(dMini) + " 单位" };
    }
    // 小地图说远 → 用大地图交叉验证（另一套识别，能兜住小地图误识别）
    const big = await readBigMapPos();
    if (!big) {
      return { far: false, reason: "大地图读数失败（交叉验证不通过），不动" };
    }
    const dBig = distToSegBox(big, seg.firstX, seg.firstY, seg.lastX, seg.lastY);
    if (dBig <= FAR) {
      return { far: false, reason: "大地图显示仍在本段附近 " + Math.round(dBig) + " 单位（小地图误识别）" };
    }
    const gap = Math.sqrt(Math.pow(mini.x - big.x, 2) + Math.pow(mini.y - big.y, 2));
    if (gap > 400) {
      return { far: false, reason: "小/大地图坐标互相矛盾（差 " + Math.round(gap) + " 单位），不动" };
    }
    return { far: true, x: big.x, y: big.y, d: Math.round(dBig), gap: Math.round(gap) };
  }

  // 传送到"已解锁的传送锚点"：三级回退 —— ①BGI 官方传送（选最近真实传送点，内部处理选择列表）
  //                                     ②BGI 强制传送（单点 force_tp 段）
  //                                     ③大地图点击（最后兜底，不处理选择列表）
  // 全部失败返回 null，由调用方回退"更早步骤的段首传送"补路
export async function tpToAnchor(x, y, tag, mapMatch) {
    // ① BGI 官方传送：与地图追踪同款（「新基捷城」这类特殊传送点只有内置传送点表认识）
    try {
      if (await tpViaBgi(x, y, tag + "(bgi)")) {
        let arrived = false;
        try { arrived = await waitTeleportArrive(20000, x, y); } catch (e) { }
        // 未确认落地 = 该区小地图识别不可用（真机实测），不再重读；BGI 传送已完成即视为成功
        let d0 = arrived ? distTo(x, y) : -1;
        if (arrived && d0 < 0) { await sleep(1500); d0 = distTo(x, y); }
        diag("anchor-tp bgi dist=" + (d0 < 0 ? "读不到" : Math.round(d0)));
        if (d0 < 0 || d0 <= 600) {
          logI("锚点传送成功");
          return "bgi";
        }
        logW("BGI 传送未到锚点附近（" + Math.round(d0) + " 单位），尝试强制传送段");
      }
    } catch (e) {
      logW("BGI 传送失败：" + e.message);
    }
    // ② 强制传送（单点 force_tp 段）
    try {
      const doc = {
        info: {
          name: "__anchor_tp", bgi_version: "0.67.0", type: "collect", order: 0,
          description: "补路锚点传送（临时文件）", authors: [], enable_monster_loot_split: false,
          map_name: "Teyvat", map_match_method: mapMatch || "SIFT", items: [], version: "0.4.0",
          tags: ["tmp"]
        },
        config: { realtime_triggers: { AutoPick: true } },
        farming_info: {
          allow_farming_count: false, normal_mob_count: 0, elite_mob_count: 0,
          primary_target: "", duration_seconds: 0, elite_details: "", total_mora: 0
        },
        positions: [{
          id: 1, action: "force_tp", action_params: "", move_mode: "walk",
          point_ext_params: {
            misidentification: { type: ["unrecognized"], handling_mode: "previousDetectedPoint", arrival_time: 0 },
            description: "", enable_monster_loot_split: false
          },
          type: "teleport", x: x, y: y
        }]
      };
      file.writeTextSync("pathing/__anchor_tp.json", JSON.stringify(doc));
      let okVal = null;
      try {
        okVal = await pathingScript.runFile("pathing/__anchor_tp.json");
      } catch (e) {
        okVal = "ERR:" + e.message;
      }
      await waitTeleportArrive(20000, x, y);
      let d1 = distTo(x, y);
      if (d1 < 0) {
        // 刚落地可能读不到坐标：再等一会儿重读
        await sleep(1500);
        d1 = distTo(x, y);
      }
      diag("anchor-tp force_tp runFile=" + okVal + " dist=" + (d1 < 0 ? "读不到" : Math.round(d1)));
      // 判据以"实际落点距离"为准：单点 force_tp 段返回 false 是已知误报（实际已传送），不能据此判失败
      if (d1 >= 0 && d1 <= 600) {
        logI("锚点传送成功");
        diag("anchor-tp ok mode=force_tp dist=" + Math.round(d1) + " runFile=" + okVal);
        return "force_tp";
      }
      if (d1 < 0 && okVal !== false) {
        logI("锚点传送成功");
        diag("anchor-tp ok mode=force_tp(no-pos) runFile=" + okVal);
        return "force_tp";
      }
      logW("BGI 强制传送未到位，改用大地图点击兜底");
      diag("anchor-tp force_tp miss runFile=" + okVal + " dist=" + (d1 < 0 ? "读不到" : Math.round(d1)));
    } catch (e) {
      logW("BGI 强制传送失败：" + e.message);
    }
    // ③ 不再做自动点击兜底（用户 2026-12-10 定案：小号点击偏移不可控，自动点击只会假成功）。
    //    两级都失败就返回 null，让调用方回退到更早步骤的传送点补路。
    logW("两级传送方式都未到达锚点 (" + Math.round(x) + "," + Math.round(y) + ")，回退更早步骤的传送点补路");
    diag("anchor-tp FAIL target=" + Math.round(x) + "," + Math.round(y));
    return null;
  }
