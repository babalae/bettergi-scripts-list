import { SCRIPT_NAME, PANEL_ID } from "../constants.js";
import { S } from "../state.js";
import { logI, logW, logE, diag, isCancelMsg } from "../utils/log.js";
import { settingStr } from "../utils/common.js";
import { saveProgress, loadProgress } from "./progress.js";
import { sendUpdate, drainPanel } from "./panel.js";
import { applyNone, applyAuto, applyTalk, applyTimers, clearTimers } from "./triggers.js";
import { hookState, takeRestart, sleepInterruptible, keyLoop, acquireHook, waitContinue, watchdogRestart } from "./hook.js";
import { waitTeleportArrive } from "./recognition.js";
import { runKeymouseInterruptible, runPathingInterruptible, segInfo } from "./navigation.js";
import { tpAndWait, tpToAnchor, confirmTeleportedAway, distTo } from "./teleport.js";

// 主流程：载入分集 → 起点补路 → 逐步执行（移动 + 操作 + 步末确认）→ 分P切换。
export async function run() {
  // ---------------- 主流程 ----------------
  let fgStarted = false;   // 前台探针只启动一次（多分P复用）

    // 1. 载入分集数据
    let episodesRaw;
    try {
      episodesRaw = file.readTextSync("data/episodes.json");
    } catch (e) {
      logE("无法读取 data/episodes.json：" + e.message);
      notification.error(SCRIPT_NAME + "：缺少步骤数据文件");
      return;
    }
    const book = JSON.parse(episodesRaw);
    const wantEpId = (settings.episode || "P02").trim();
    const allEps = book.episodes || [];
    if (!allEps.length) {
      logE("episodes.json 里没有任何分集");
      notification.error(SCRIPT_NAME + "：episodes.json 没有分集");
      return;
    }
    let epPos = allEps.findIndex(function (e) { return e.id === wantEpId; });
    if (epPos < 0) {
      logW("未找到分集 " + wantEpId + "，回退到第一个分P " + allEps[0].id);
      epPos = 0;
    }

    // 分P连续推进：每轮跑一集；本集完成后按【继续】进入下一集
    let firstRun = true;      // 本次运行的第一个分P（只有它受「指定起始步骤序号」影响）
    while (epPos < allEps.length) {
    const ep = allEps[epPos];
    const steps = ep.steps || [];
    const total = steps.length;
    logI("载入分集 [" + ep.id + "] " + ep.part_title + "，共 " + total + " 步（第 " + (epPos + 1) + "/" + allEps.length + " 个分P）");

    // 2. 起始步骤
    //    · 开着「从上次继续」→ 用该集进度
    //    · 关掉时：只有「本次运行的第一集」才用「指定起始步骤序号」，后续分P一律从头
    const firstEver = firstRun;   // 本集是本次运行的第一个分P（起点补路/指定起始步骤只对它生效）
    let startIdx = 0;
    if (settings.resume) {
      startIdx = loadProgress(ep.id);
      if (startIdx > 0) logI("从上次进度继续：第 " + (startIdx + 1) + " 步");
    } else if (firstRun) {
      const ss = settingStr(settings.start_step, "").trim();
      if (ss) {
        const n = parseInt(ss, 10);
        if (!isNaN(n) && n >= 1) {
          startIdx = Math.min(n - 1, total);
          logI("指定起始步骤：从第 " + n + " 步开始（" + ep.id + " 共 " + total + " 步）");
          diag("start_step=" + n + " ep=" + ep.id + " startIdx=" + startIdx);
        } else {
          logW("「指定起始步骤序号」不是有效数字（" + ss + "），忽略，从第 1 步开始");
        }
      }
    }
    firstRun = false;
    if (startIdx >= total) {
      logW("[" + ep.id + "] 的步骤已全部完成，跳过执行，直接进入分P切换");
      startIdx = total;   // 不执行 for，直接走「本集完成」分支
    }

    // 3. 打开攻略面板（全程点击穿透，绝不拦截游戏鼠标；多分P复用同一个窗口）
    if (!S.panelWinId) {
      S.panelWinId = htmlMask.show("assets/guide_panel.html", PANEL_ID);
      try { htmlMask.setClickThrough(S.panelWinId, true); } catch (e) { }
    }

    // 交互方式：暂停时可用快捷键（H/N）或点面板按钮；运行期只用面板【重新执行此步】按钮
    const kC = settingStr(settings.key_continue, "H").trim();
    const kS = settingStr(settings.key_skip, "N").trim();
    hookState.kCont = kC.toUpperCase();
    hookState.kSkip = kS.toUpperCase();
    hookState.fgOnly = settingStr(settings.key_foreground_only, "是") !== "否";
    const modSel = settingStr(settings.key_modifier, "左Alt");
    hookState.modKey = (modSel === "无") ? "" : (modSel.indexOf("Ctrl") >= 0 ? "CONTROL" : "ALT");
    const skipToggleSel = settingStr(settings.key_auto_skip_toggle, "Oem6").trim();
    hookState.kSkipToggle = skipToggleSel ? skipToggleSel.toUpperCase() : "";   // 空=不用热键切换
    // 自动剧情默认开（skipEnabled 初值 true）：首次按热键即切为关，无需任何初值设置
    const confirmEveryStep = settingStr(settings.confirm_every_step, "是") !== "否";
    const tpMode = settingStr(settings.tp_mode, "自动").trim();   // 自动 / 路线 / API
    const modTxt = hookState.modKey === "CONTROL" ? "Ctrl+" : (hookState.modKey ? "Alt+" : "");
    logI("面板已打开：" + modTxt + kC + "=继续 / " + modTxt + kS + "=重播本步；终止用 BGI 终止热键");

    // 4. 键鼠钩子全程常驻 + 前台探针（captureGameRegion 每秒试截一次）
    hookState.active = true;
    acquireHook();
    if (!fgStarted) { fgStarted = true; keyLoop().catch(function (e) { }); }

    // 5. 挂实时任务
    applyTimers();

    const epTitle = "[" + ep.id + "] " + ep.part_title;

    const confirmTip = "点【" + kS + "】或面板按钮重播，终止脚本用 BGI 的【停止当前脚本/独立任务】快捷键";
    const confirmState = "请手动操作（" + kC + "继续 / " + kS + "重播本步）";
    const runningTip = "运行中按【" + kS + "】或点面板【重新执行此步】可从本步重新开始";

    // 5.5 起点补路：从非第 1 步开始时，先"传送"到合适的传送起点，再沿路线点位逐段补路到该步起点
    //     传送起点优先级（2026-12-10 用户定规则；由近到远倒序回溯，同一步内锚点/神像优先）：
    //       第 k 步解锁的锚点/神像（unlock_tp） > 第 k 步的段首传送 > 再往前的第 k-1 步…
    //     例（P02 第 11 步）：第 11 步段首传送（新基捷城） > 第 10 步锚点/神像 > 第 9 步段首（七天神像）
    //     只覆盖有路径追踪点位的步；遇到键鼠录制步会跳过（录制必须人工对齐起点）
    // 某一步的"段首传送点"：优先段文件首点（type=teleport），否则 episodes 的 tp 字段
    // （P02 的 rebuild 会把段首 force_tp 点从段文件里剥掉，坐标只剩在 step.tp 里——两种来源都要认）
    const stepFirstTp = function (st) {
      if (!st) return null;
      if (st.pathing) {
        const si = segInfo(st.pathing);
        if (si.firstType === "teleport" && typeof si.firstX === "number") {
          return { x: si.firstX, y: si.firstY, src: "seg" };
        }
      }
      if (st.tp && typeof st.tp.x === "number") return { x: st.tp.x, y: st.tp.y, src: "tp" };
      return null;
    };
    const runPrepSegs = async function (from, to) {
      for (let k = from; k < to; k++) {
        const sk = steps[k];
        if (!sk) continue;
        if (sk.keymouse) {
          logW("补路跳过录制步 " + sk.id + "（录制必须人工对齐起点，无法自动补）");
          continue;
        }
        if (!sk.pathing) continue;
        sendUpdate(S.panelWinId, {
          ep_title: epTitle,
          step_num: (k + 1) + " / " + total,
          progress: Math.round(((k + 1) / total) * 100),
          desc: "补路中：" + (sk.desc || sk.id),
          hint: "沿路线点位走向第 " + (startIdx + 1) + " 步起点…\n" + (sk.hint || ""),
          video_ref: "",
          state: { text: "自动补路中", cls: "" },
          footer_tip: runningTip,
          can_continue: false,
          can_skip: true
        });
        drainPanel(S.panelWinId);
        const t0 = Date.now();
        const before = distTo(sk.target_pos.x, sk.target_pos.y);
        let runRet = "?";
        try {
          // 补路只做「移动」：战斗点当途径点（清掉 action，避免 BGI 路径到此自动开战）。
          // 段首是传送点：已在上面传送过，跳过首点 —— 否则 BGI 会按 force_tp 再传一次（重新选站、可能再弹选择列表）。
          const doc = JSON.parse(file.readTextSync(sk.pathing));
          const rawPs = (doc.positions || []).slice();
          if (rawPs.length && rawPs[0] && rawPs[0].type === "teleport") rawPs.shift();
          if (!rawPs.length) {
            diag("prep seg=" + sk.id + " 只有段首传送点，无需寻路");
            continue;
          }
          const ps = rawPs.map(function (p) {
            const q = {};
            for (const key in p) {
              if (Object.prototype.hasOwnProperty.call(p, key)) q[key] = p[key];
            }
            if (q.action === "fight") q.action = "";
            return q;
          });
          const doc2 = {
            info: doc.info, config: doc.config, farming_info: doc.farming_info,
            positions: ps
          };
          runRet = await pathingScript.run(JSON.stringify(doc2));
        } catch (e) {
          runRet = "ERR:" + e.message;
          logW("补路段 " + sk.id + " 失败（继续下一段）：" + e.message);
        }
        const after = distTo(sk.target_pos.x, sk.target_pos.y);
        diag("prep seg=" + sk.id + " cost=" + (Date.now() - t0) + "ms ret=" + runRet +
          " dist=" + (before < 0 ? "?" : Math.round(before)) + "->" + (after < 0 ? "?" : Math.round(after)));
        if (takeRestart()) {
          logI("补路中收到【重新执行此步】请求，停止补路");
          return false;
        }
      }
      return true;
    };

    // 起点补路是"尽力而为"的恢复：任何异常都只跳过补路，绝不终结脚本
    try {
    // 起始步是「无移动步」（无 tp/teleport/keymouse/pathing，例如 P03-11 原地坐矿车）时不做补路：
    // 用户 2026-12-10 要求——从这种步开始时直接进入等待【继续】/【重跑】界面，按继续即进入下一步。
    const startSt = steps[startIdx];
    const startHasMove = !!(startSt && (startSt.tp || startSt.teleport || startSt.keymouse || startSt.pathing));
    if (firstEver && startIdx > 0 && startIdx < total && !startHasMove) {
      diag("resume-prep skip: start step has no move " + ((startSt && startSt.id) || ""));
      logI("起始步无寻路（原地操作步）：跳过起点补路，直接等待【继续】");
    } else if (firstEver && startIdx > 0 && startIdx < total) {
      const startTp = stepFirstTp(steps[startIdx]);
      if (startTp) {
        // 起始步自己有段首传送：执行该步时就会传（tpAndWait → BGI 官方传送），补路不预传送，
        // 否则"先传一次 + 执行本步再传一次" = 二次传送。
        diag("resume-prep skip: start step has first-tp(" + startTp.src + ") " +
          Math.round(startTp.x) + "," + Math.round(startTp.y));
      } else {
        // 倒序回溯（由近到远）：第 k 步锚点/神像优先，其次第 k 步段首传送；第一个命中的即传送起点
        let pick = null;
        for (let k = startIdx - 1; k >= 0; k--) {
          const sk = steps[k];
          if (!sk) continue;
          const mm = sk.pathing ? segInfo(sk.pathing).mapMatch : "";
          if (sk.unlock_tp && typeof sk.unlock_tp.x === "number") {
            pick = { k: k, kind: "anchor", x: sk.unlock_tp.x, y: sk.unlock_tp.y,
                     name: (sk.unlock_tp.name || "传送锚点"), step: sk, mapMatch: mm };
            break;
          }
          const ftp = stepFirstTp(sk);
          if (ftp) {
            pick = { k: k, kind: "tp", x: ftp.x, y: ftp.y, name: sk.id + " 段首传送", step: sk, mapMatch: mm };
            break;
          }
        }
        if (!pick) {
          logW("起始步之前没有可用的传送锚点/段首传送；将从当前位置开始寻路");
          diag("resume-prep none");
        } else {
          logI("起点补路：传送到【" + pick.name + "】(" + Math.round(pick.x) + "," + Math.round(pick.y) +
            ") 后补路到第 " + (startIdx + 1) + " 步");
          diag("resume-prep via=" + pick.kind + " k=" + pick.k + " step=" + pick.step.id + " to=" + startIdx);
          let via = null;
          if (pick.kind === "anchor") {
            via = await tpToAnchor(pick.x, pick.y, pick.step.id + "(锚点)", pick.mapMatch);
          } else {
            via = (await tpAndWait(pick.x, pick.y, pick.step.id + "(段首)")) ? "bgi" : null;
          }
          if (!via) {
            logW("起点补路传送失败，从当前位置开始寻路");
            diag("resume-prep tp failed k=" + pick.k);
          } else {
            logI("开始逐段补路到第 " + (startIdx + 1) + " 步");
            diag("resume-prep via=" + via);
            await runPrepSegs(pick.k + 1, startIdx);
          }
        }
      }
    }
    } catch (prepFatal) {
      logW("起点补路失败（跳过补路，直接从起始步执行）：" +
        ((prepFatal && prepFatal.message) || String(prepFatal)));
      diag("resume-prep fatal msg=" + ((prepFatal && prepFatal.message) || String(prepFatal)));
    }

    // 6. 逐步执行（每步 = ① 移动到点 ② 操作）
    for (let i = startIdx; i < total; i++) {
      const step = steps[i];
      const stepNumTxt = (i + 1) + " / " + total;
      const progressPct = Math.round(((i + 1) / total) * 100);
      logI("步骤 " + stepNumTxt + " [" + step.type + "] " + (step.desc || step.id));

      saveProgress(ep.id, i);

      // ==== 本步执行体（try/catch 包裹：任何异常只影响这一步，绝不终结脚本）====
      try {
      // 自检故障注入（仅 tools\selftest_main.js 设置 __SELFTEST_THROW_AT 时生效，生产无此全局）
      if (typeof __SELFTEST_THROW_AT !== "undefined" && __SELFTEST_THROW_AT === i) {
        throw new Error("selftest 注入故障（验证步骤异常不终结脚本）");
      }
      // 本步可整体重播：按「重播本步」后 retryStep=true，从阶段①重新开始（含重新传送/重放录制）
      let retryStep = false;
      let attempt = 0;
      do {
        retryStep = false;
        attempt++;
        if (attempt > 1) logI("↻ 从本步起始重新播放（第 " + attempt + " 次）：" + (step.desc || step.id));

        // 本步的"运行期重跑"看门狗：面板按钮点击 → 立刻 tp 回本步起点打断当前动作
        S.watchGen++;
        const myGen = S.watchGen;
        watchdogRestart(step, myGen).catch(function (e) { });

        // 检查点：上一次动作期间点过按钮
        if (takeRestart()) {
          diag("retry checkpoint step=" + (step.id || ""));
          applyTimers();
          retryStep = true;
          continue;
        }

      // ---- 阶段①：移动（teleport 传送 + keymouse 键鼠寻路 + pathing 兼容）----
      let moveFailed = false;
      let moveNeedManual = false;
      let moveManualHint = "";
      let justTeleported = false;   // 本步刚由脚本传送到段首：跳过"被传送走"检查（读数滞后会误判回段首=重复传送）
      const hasMove = step.tp || step.teleport || step.keymouse || step.pathing;
      if (attempt > 1 && hasMove) {
        // 重跑本步前先确认主界面就绪（传送/加载未完成时回放会丢输入）
        diag("wait ui before replay step=" + (step.id || ""));
        await waitTeleportArrive(12000);
      }
      if (hasMove) {
        sendUpdate(S.panelWinId, {
          ep_title: epTitle,
          step_num: stepNumTxt,
          progress: progressPct,
          desc: step.desc || step.id,
          hint: step.hint || "",   // 赶路阶段也显示文字攻略
          video_ref: step.video_ref ? (ep.id + " · " + step.video_ref) : "",
          state: { text: "自动赶路中", cls: "" },
          footer_tip: runningTip,
          can_continue: false,
          can_skip: true        // 运行期显示【重新执行此步】按钮
        });
        drainPanel(S.panelWinId);

        // ①a 传送：优先 genshin.tp 强制传送
        // （2026-12-06 实测：单点 teleport 的 pathing 段文件 runFile 会静默返回 false、不传送）
        if (!moveFailed && step.tp && typeof step.tp.x === "number") {
          // 传送策略（用户要求）：只要路线里该点是 force_tp，就必须按强制传送走 —— 一律由 BGI 路线执行，
          // 不再用 genshin.tp 代替（genshin.tp 走"移大地图+点地图点"，不重试，容易点到别的锚点）。
          //   · 无键鼠录制：这里不做事，稍后由 pathing 分支跑整段（段首 force_tp 先传送再走）
          //   · 有键鼠录制：先单独跑该段完成强制传送，再回放录制
          //   · tp_mode=API 仅用于极端兜底（或段执行返回 false 时自动回退）
          const si = step.pathing ? segInfo(step.pathing) : { n: 0, firstType: "" };
          const isForceTp = si.firstType === "teleport";
          let useRoute = isForceTp && tpMode !== "API";

          if (useRoute) {
            if (step.keymouse) {
              logI("本步先传送（地图点击+快速传送），再回放录制");
              diag("tp mode=MAPCLICK-SEG step=" + step.id + " n=" + si.n);
              if (await tpAndWait(si.firstX, si.firstY, step.id + "(段首)")) justTeleported = true;
              if (si.n > 1) {
                diag("tp warn: seg has " + si.n + " points + keymouse, path runs before replay");
                try { await runPathingInterruptible(step.pathing, true); } catch (e) { diag("seg path err=" + ((e && e.message) || e)); }
              }
            } else {
              logI("传送：地图点击+快速传送（段首）");
              diag("tp mode=MAPCLICK step=" + step.id + " seg=" + step.pathing + " n=" + si.n);
              if (await tpAndWait(si.firstX, si.firstY, step.id + "(段首)")) justTeleported = true;
            }
          }

          if (!useRoute) {
            try {
              if (!isForceTp) diag("tp warn: seg first point is not force_tp, use genshin.tp");
              diag("tp mode=API step=" + step.id + " firstType=" + (si.firstType || "-") + " n=" + si.n);
              await tpAndWait(step.tp.x, step.tp.y, step.id);
            } catch (e) {
              logE("步骤 " + step.id + " 传送失败：" + e.message);
              moveFailed = true;
            }
          }
        }
        // 兼容旧格式：teleport 指向 pathing 文件
        if (!moveFailed && step.teleport) {
          try {
            const tpOk = await pathingScript.runFile(step.teleport);
            if (tpOk === false) logW("步骤 " + step.id + " 传送段返回 false（未实际传送）：" + step.teleport);
          } catch (e) {
            logE("步骤 " + step.id + " 传送失败：" + e.message);
            moveFailed = true;
          }
        }

        // ①b 键鼠录制段（替代寻路）
        if (!moveFailed && step.keymouse) {
          // 位置恢复已交回「地图追踪」：需要回到某处时由用户在整P路线里放 force_tp 点，
          // 脚本不再自动 tp 回段起点（原 chainOK 绝对恢复 + 人工确认暂停已移除）。
          // 朝向校准：跑键鼠段前先用 orientation 点把视角转向目标点
          // （消除任务对话/过场后视角不可复现导致的相对键鼠转向误差）
          // no_face=true 的步骤跳过校准：传送落地后直接回放录制
          // keymouse 可以是字符串，也可以是数组（同一步拆成多段录制，按顺序播放）
          const kmList = Array.isArray(step.keymouse) ? step.keymouse : [step.keymouse];
          const fp = step.no_face ? null : step.target_pos;
          if (fp && typeof fp.x === "number") {
            try {
              const faceDoc = JSON.stringify({
                info: { name: "face", type: "collect" },
                positions: [{
                  action: "", move_mode: "walk", type: "orientation",
                  x: fp.x, y: fp.y
                }]
              });
              await pathingScript.run(faceDoc);
              diag("face-calibrated to " + Math.round(fp.x) + "," + Math.round(fp.y));
            } catch (e) {
              logW("朝向校准失败（继续键鼠段）：" + e.message);
            }
          }
          let restartKm = false;
          try {
            for (let ki = 0; ki < kmList.length; ki++) {
              if (ki > 0) diag("replay part " + (ki + 1) + "/" + kmList.length + ": " + kmList[ki]);
              let r;
              try {
                r = await runKeymouseInterruptible(kmList[ki]);   // 自回放：按重播可立即中止
                diag("replay self " + r + " " + kmList[ki]);   // ok=跑完 / restart=被中止（勿混）
              } catch (eSelf) {
                diag("replay self fail " + kmList[ki] + " → fallback runFile: " + (eSelf && eSelf.message));
                logW("自回放不可用，降级 BGI 原生回放（本段内按重播要等播完）：" + ((eSelf && eSelf.message) || eSelf));
                await keyMouseScript.runFile(kmList[ki]);
                r = takeRestart() ? "restart" : "ok";
              }
              if (r === "restart") { restartKm = true; break; }
            }
          } catch (e) {
            logE("步骤 " + step.id + " 键鼠段失败/未录制：" + e.message);
            moveNeedManual = true;
            moveManualHint = "⚠ 本段键鼠录制缺失或执行失败（" + kmList.join("、") + "）。请手动走到目标点并完成操作，然后点「继续」。\n" + (step.hint || "");
          }
          if (restartKm) {
            diag("retry checkpoint step=" + (step.id || ""));
            applyTimers();
            retryStep = true;
            continue;
          }
        }

        // ①c 兼容旧 pathing 段（无键鼠文件时）
        if (!moveFailed && !step.keymouse && !step.teleport && step.pathing) {
          // 与 BGI 路径追踪一致：按段内点位逐个寻路。
          // 若途中被剧情/自动回血等"传送走"，当前坐标会离本段起点很远 —— 此时先强制传送回【本段起点】，
          // 再由 BGI 从起点逐点走到目标（之前是 tp 到"目标点"直接跳过整段路，属于错误做法）。
          const si2 = segInfo(step.pathing);
          // justTeleported 只在「读数确认已到段首附近」时跳过检查（防传送滞后误判回段首=重复传送）；
          // 读数远离=真被传送走，照常走检查（回段首）
          let skipPreCheck = false;
          if (justTeleported && typeof si2.firstX === "number") {
            const dNow = distTo(si2.firstX, si2.firstY);
            skipPreCheck = (dNow < 0 || dNow <= 800);
          }
          if (!step.no_pre_tp && !skipPreCheck && typeof si2.firstX === "number") {
            // 传送是破坏性动作：只有「小地图两次 + 大地图」都确认远离本段才动手；
            // 任一来源存疑（小地图误识别、大地图读不到、两源矛盾）就直接跑段，绝不多事
            const verdict = await confirmTeleportedAway(si2);
            if (verdict.far) {
              logI("已确认被传送走，先传回段首再寻路");
              diag("resume-tp CONFIRMED step=" + step.id + " d=" + verdict.d + " gap=" + verdict.gap);
              try {
                await tpAndWait(si2.firstX, si2.firstY, step.id + "(回段首)");
              } catch (e) {
                // tpAndWait 已不抛错，这里是双保险；失败也要继续尝试跑段
                logW("回段首传送失败（继续尝试跑段）：" + e.message);
                diag("resume-tp FAIL step=" + step.id + " msg=" + e.message);
              }
            } else {
              diag("resume-tp SKIP step=" + step.id + " reason=" + verdict.reason);
            }
          }
          let pathOk;
          let pathRestart = false;
          const tSeg = Date.now();
          try {
            // 段首 teleport 已由脚本 tpAndWait 传过（地图点击+快速传送）：跳过首点防 BGI force_tp 再触发缩放覆盖
            const dropFirst = (si2.firstType === "teleport");
            const r = await runPathingInterruptible(step.pathing, dropFirst);   // 逐点跑：按重播只等当前点
            if (r === "restart") {
              pathRestart = true;
              diag("seg step=" + step.id + " cost=" + (Date.now() - tSeg) + "ms ret=restart");
            } else {
              pathOk = true;
              diag("seg step=" + step.id + " cost=" + (Date.now() - tSeg) + "ms ret=pointwise-ok");
            }
          } catch (eSelf) {
            diag("pathing pointwise fail step=" + step.id + " msg=" + ((eSelf && eSelf.message) || eSelf) + " → fallback runFile");
            logW("逐点寻路不可用，降级整段执行（段内按重播要等整段跑完）：" + ((eSelf && eSelf.message) || eSelf));
            try {
              pathOk = await pathingScript.runFile(step.pathing);
              diag("seg step=" + step.id + " cost=" + (Date.now() - tSeg) + "ms ret=" + pathOk);
            } catch (e) {
              logE("步骤 " + step.id + " 赶路出错：" + e.message);
              moveFailed = true;
              pathOk = false;
            }
          }
          if (pathRestart) {
            logI("↻ 已中止寻路，重跑本步");
            diag("retry checkpoint step=" + (step.id || "") + " via=pathing-interrupt");
            applyTimers();
            retryStep = true;
            continue;
          }
          if (!moveFailed && pathOk === false) {
            // 跑段失败（多数是途中被打断/偏离）：回段首重试一次，仍失败就交人工
            logW("寻路段返回 false（可能途中被打断），回段首重试一次：" + step.pathing);
            diag("path-retry step=" + step.id);
            try {
              if (typeof si2.firstX === "number") await tpAndWait(si2.firstX, si2.firstY, step.id + "(重试回段首)");
              const ok2 = await runPathingInterruptible(step.pathing, si2.firstType === "teleport");
              if (ok2 === "restart") {
                logI("↻ 重试寻路被中止，重跑本步");
                applyTimers();
                retryStep = true;
                continue;
              }
              diag("path-retry ok step=" + step.id);
            } catch (e2) {
              logE("重试也失败：" + e2.message);
              moveFailed = true;
            }
          }
          if (takeRestart()) {
            diag("retry checkpoint step=" + (step.id || ""));
            applyTimers();
            retryStep = true;
            continue;
          }
        }
      }

      // ---- 阶段②：操作 ----
      let needManual = moveFailed || moveNeedManual;
      let manualHint = step.hint || "";
      if (moveFailed) {
        manualHint = "⚠ 自动赶路失败（可检查 pathing 草稿/在录制编辑器修正）。请自行前往目标点完成操作，然后点「继续」。\n" + manualHint;
      } else if (moveNeedManual) {
        manualHint = moveManualHint;
      } else if (step.type === "manual") {
        needManual = true;
      } else if (step.type === "collect" && !settings.auto_pick) {
        needManual = true;
        manualHint = manualHint || ("请手动完成收集：" + (step.target || ""));
      } else if (step.type === "fight" && !settings.auto_fight) {
        needManual = true;
        manualHint = "请手动完成战斗，打完后点「继续」。";
      }
      // talk 步不再看 settings.auto_skip：自动剧情 100% 跟随 BGI 开关
      //（开了=对话自动跳；没开=步末确认后手动过完对话再继续）

      if (needManual) {
        // ---- 暂停：提示玩家手动操作（清空自动任务，绝不自动点击对话，让玩家自己选选项） ----
        applyNone();
        logI("等待手动操作");
        if (settings.notify_on_manual) {
          try { notification.send("[" + ep.id + "] " + stepNumTxt + " 需要手动操作：" + (step.target || step.desc || "")); } catch (e) { }
        }
        sendUpdate(S.panelWinId, {
          ep_title: epTitle,
          step_num: stepNumTxt,
          progress: progressPct,
          desc: step.desc || step.id,
          hint: manualHint,
          video_ref: step.video_ref ? (ep.id + " · " + step.video_ref) : "",
          state: { text: confirmState, cls: "manual" },
          footer_tip: confirmTip,
          can_continue: true,
          can_skip: true
        });
        const action = await waitContinue(S.panelWinId);
        if (action === "retry") {
          logI("玩家选择：从本步起始重播");
          applyTimers();
          retryStep = true;
          continue;
        }
        logI("玩家选择：继续");
        applyTimers();
        saveProgress(ep.id, i + 1);
        break;
      }

      // ---- 自动操作 ----
      // 只有 talk（自动对话步）才挂 AutoSkip；collect/fight 只挂 AutoPick，不点对话
      if (step.type === "talk") applyTalk(); else applyAuto();
      diag("auto-op start type=" + step.type + " skip=" + (step.type === "talk" ? "on" : "off"));
      logI("自动操作：" + step.type);
      let stateText = "自动进行中";
      if (step.type === "collect") stateText = "自动拾取中";
      else if (step.type === "fight") stateText = "自动战斗中";
      else if (step.type === "talk") stateText = "自动对话中";

      sendUpdate(S.panelWinId, {
        ep_title: epTitle,
        step_num: stepNumTxt,
        progress: progressPct,
        desc: step.desc || step.id,
        hint: step.hint || "",   // 自动操作阶段也显示文字攻略
        video_ref: step.video_ref ? (ep.id + " · " + step.video_ref) : "",
        state: { text: stateText, cls: "" },
        footer_tip: runningTip,
        can_continue: false,
        can_skip: true          // 运行期显示【重新执行此步】
      });
      drainPanel(S.panelWinId);

      try {
        let interrupted = false;
        if (step.type === "fight") {
          const tFight = Date.now();
          diag("fight START step=" + step.id + " restartPending=" + hookState.restart +
            " pendingRestart=" + hookState.pendingRestart + " attempt=" + attempt);
          try {
            try {
              S.fightCts = new CancellationTokenSource();
              await dispatcher.runAutoFightTask(new AutoFightParam(), S.fightCts.Token);
              diag("fight END step=" + step.id + " cost=" + (Date.now() - tFight) + "ms mode=customCt");
            } catch (eMode) {
              const mm = (eMode && eMode.message) ? eMode.message : String(eMode);
              if (isCancelMsg(mm)) {
                // 用户按【重播】经 customCt 取消了战斗（A 方案活口）
                diag("fight cancelled by user step=" + step.id + " cost=" + (Date.now() - tFight) + "ms");
                interrupted = true;
              } else {
                // customCt 接口不可用（如 AutoFightParam 不存在）→ 降级 SoloTask（只能打完才重跑）
                diag("fight customCt fallback: " + mm);
                S.fightCts = null;
                await dispatcher.runTask(new SoloTask("AutoFight"));
                diag("fight END step=" + step.id + " cost=" + (Date.now() - tFight) + "ms mode=solo");
              }
            }
          } catch (eF) {
            diag("fight ERR step=" + step.id + " cost=" + (Date.now() - tFight) + "ms msg=" + eF.message);
            throw eF;
          }
          S.fightCts = null;
          if (!interrupted) interrupted = takeRestart();     // SoloTask 降级路径：打完才可重跑
          if (interrupted) diag("fight interrupted by restart step=" + step.id + " → 将重跑本步");
        } else if (step.type === "collect") {
          // 到达点位后由 AutoPick 实时任务完成拾取，稍等其生效（等待可被按钮打断）
          interrupted = await sleepInterruptible(2500);
        } else if (step.type === "talk") {
          interrupted = await sleepInterruptible(3000);
        }
        if (interrupted) {
          diag("retry checkpoint step=" + (step.id || ""));
          applyTimers();
          retryStep = true;
          continue;
        }
      } catch (e) {
        const me = (e && e.message) ? e.message : String(e);
        if (isCancelMsg(me)) {
          logI("脚本已终止（BGI 停止/任务取消），干净退出");
          diag("cancelled during auto-op step=" + (step.id || ""));
          S.watchGen++;
          return;
        }
        logE("步骤 " + step.id + " 执行出错：" + me);
        sendUpdate(S.panelWinId, {
          ep_title: epTitle,
          step_num: stepNumTxt,
          progress: progressPct,
          desc: "步骤执行出错：" + (step.desc || step.id),
          hint: "原因：" + e.message + "\n请手动完成这一步，完成后按 " + kC + " 继续（或点面板按钮）。",
          video_ref: "",
          state: { text: "出错待处理（" + kC + "继续）", cls: "manual" },
          footer_tip: confirmTip,
          can_continue: true,
          can_skip: true
        });
        const errAction = await waitContinue(S.panelWinId);
        if (errAction === "retry") {
          logI("玩家选择：出错后从本步起始重播");
          applyTimers();
          retryStep = true;
          continue;
        }
        applyTimers();
      }
      saveProgress(ep.id, i + 1);
      applyNone();   // 进入等待前清空自动任务：步末确认期间绝不能自动点击对话

      // 每步结束的人工确认：自动步（拾取/战斗/对话）跑完也必须等玩家点继续或按快捷键，
      // 不允许自动进入下一步（手动步在上面已经等过一次，不会走到这里）
      if (confirmEveryStep) {
        logI("步骤 " + stepNumTxt + " 已完成，等待确认");
        sendUpdate(S.panelWinId, {
          ep_title: epTitle,
          step_num: stepNumTxt,
          progress: progressPct,
          desc: (step.desc || step.id) + " —— 已完成 ✔",
          hint: (step.hint || "") + "\n\n本步已完成：确认无误后按【" + kC + "】或点按钮进入下一步；" +
            "按【" + kS + "】重播本步。",
          video_ref: step.video_ref ? (ep.id + " · " + step.video_ref) : "",
          state: { text: "待确认（" + kC + " 进入下一步）", cls: "manual" },
          footer_tip: "按【" + kC + "】/ 点按钮 → 下一步；按【" + kS + "】→ 重播本步",
          can_continue: true,
          can_skip: true
        });
        const ack = await waitContinue(S.panelWinId);
        if (ack === "retry") {
          logI("玩家选择：重播本步");
          saveProgress(ep.id, i);
          applyTimers();
          retryStep = true;
          continue;
        }
        logI("玩家选择：进入下一步");
        applyTimers();
      }
      } while (retryStep);
      S.watchGen++;   // 本步结束，停掉它的看门狗
      } catch (stepFatal) {
        // 任何未捕获异常都只影响这一步：转人工暂停，脚本继续跑后面的步骤
        const msg = (stepFatal && stepFatal.message) ? stepFatal.message : String(stepFatal);
        if (isCancelMsg(msg)) {
          // 闸 2/3：被终止（BGI 停止）不是步骤异常——立即干净退出，绝不空转跳步/污染进度
          logI("脚本已终止（BGI 停止/任务取消），干净退出");
          diag("cancelled at step=" + (step.id || ""));
          S.watchGen++;
          return;
        }
        logE("步骤 " + stepNumTxt + " 执行异常：" + msg);
        diag("step fatal step=" + (step.id || "") + " msg=" + msg);
        S.watchGen++;   // 停掉本步看门狗
        logI("已转手动：出错待处理（" + kC + "继续 / " + kS + "重播本步）—— 脚本未退出，会继续后面的步骤");
        try {
          applyNone();
          sendUpdate(S.panelWinId, {
            ep_title: epTitle,
            step_num: stepNumTxt,
            progress: progressPct,
            desc: (step.desc || step.id),
            hint: "⚠ 本步执行时发生异常（已转手动，脚本未退出）：\n" + msg +
              "\n\n请手动完成这一步，完成后按【" + kC + "】继续；按【" + kS + "】重播本步。",
            video_ref: step.video_ref ? (ep.id + " · " + step.video_ref) : "",
            state: { text: "出错待处理（" + kC + "继续 / " + kS + "重播本步）", cls: "manual" },
            footer_tip: confirmTip,
            can_continue: true,
            can_skip: true
          });
          const act = await waitContinue(S.panelWinId);
          if (act === "retry") {
            logI("玩家选择：重播出错的本步");
            applyTimers();
            saveProgress(ep.id, i);
            i--;   // 抵消 for 的 i++，重跑本步
          } else {
            logI("玩家选择：跳过异常步骤，继续下一步");
            applyTimers();
            saveProgress(ep.id, i + 1);
          }
        } catch (e2) {
          const m2 = (e2 && e2.message) ? e2.message : String(e2);
          if (isCancelMsg(m2)) {
            // 闸 3/3：异常处理期间被终止（waitContinue 里的 sleep 也被取消）→ 干净退出
            logI("脚本已终止（BGI 停止/任务取消），干净退出");
            diag("cancelled during error-handling step=" + (step.id || ""));
            S.watchGen++;
            return;
          }
          logE("异常处理阶段又出错（跳过本步）：" + m2);
        }
      }
    }

    // 7. 本集完成 → 询问是否进入下一分P
    clearTimers();
    saveProgress(ep.id, total);
    const nextEp = allEps[epPos + 1];
    if (nextEp) {
      logI("分集 [" + ep.id + "] 完成（" + total + " 步）。按【" + kC + "】进入 " + nextEp.id +
        " " + nextEp.part_title + "，按【" + kS + "】重跑本集");
      try { notification.send(SCRIPT_NAME + "：[" + ep.id + "] 完成，按 " + kC + " 进入 " + nextEp.id); } catch (e) { }
      sendUpdate(S.panelWinId, {
        ep_title: "[" + ep.id + "] " + ep.part_title,
        step_num: total + " / " + total,
        progress: 100,
        desc: "本集已完成 ✔　下一分P：" + nextEp.id + " " + nextEp.part_title,
        hint: "按【" + kC + "】进入下一分P：" + nextEp.id + " " + nextEp.part_title +
          "\n按【" + kS + "】重跑本集；结束用 BGI 终止热键。\n（快捷键仅游戏在前台时有效，面板按钮同样可用）",
        video_ref: "",
        state: { text: "本集完成（" + kC + " 进 " + nextEp.id + "）", cls: "done" },
        footer_tip: "按【" + kC + "】进入下一分P " + nextEp.id + "；按【" + kS + "】重跑本集",
        can_continue: true,
        can_skip: true
      });
      const act = await waitContinue(S.panelWinId);
      if (act === "retry") {
        logI("玩家选择：重跑本集 " + ep.id);
        saveProgress(ep.id, 0);
        continue;
      }
      logI("玩家选择：进入下一分P " + nextEp.id);
      epPos++;
      continue;
    }

    // 没有下一个分P
    sendUpdate(S.panelWinId, {
      ep_title: "[" + ep.id + "] " + ep.part_title,
      step_num: total + " / " + total,
      progress: 100,
      desc: "全部分P已完成 ✔（最后一个：" + ep.id + "）",
      hint: "episodes.json 里的 " + allEps.length + " 个分P全部完成。结束请用 BGI 终止热键。",
      video_ref: "",
      state: { text: "全部完成", cls: "done" },
      can_continue: false,
      can_skip: false
    });
    logI("episodes.json 里所有分P已完成（" + allEps.length + " 个）");
    try { notification.send(SCRIPT_NAME + "：全部分P已完成（" + allEps.length + " 个）"); } catch (e) { }
    break;
    }   // while (epPos < allEps.length)
}
