// SPDX-License-Identifier: AGPL-3.0-or-later
import { isOpening, resources, observe, hits, near } from "./vision.js";
import { pilot, fingerprint } from "./pilot.js";
import { trace14 } from "./trace.js";
async function read14(area) {
  await pulse14();
  const r = captureGameRegion();
  try {
    if (r.SrcMat.Cols !== 1920 || r.SrcMat.Rows !== 1080) throw Error("分辨率");
    const [x, y, w, h] = area,
      lines = r.FindMulti(RecognitionObject.Ocr(x, y, w, h)),
      rows = [];
    for (let i = 0; i < lines.Count; i++) {
      const z = lines[i];
      try {
        rows.push({
          t: String(z.Text).replace(/\s/g, ""),
          x: Math.round(z.X + z.Width / 2),
          y: Math.round(z.Y + z.Height / 2),
        });
      } finally {
        z.Dispose();
      }
    }
    return rows;
  } finally {
    r.Dispose();
  }
}
async function expect14(area, re, ms = 11000) {
  let end = Date.now() + ms,
    last = "";
  do {
    const lines = await read14(area);
    last = lines.map((v) => v.t).join("|");
    const hit = lines.find((v) => re.test(v.t));
    if (hit) {
      trace14("确认 " + hit.t + " " + hit.x + "," + hit.y);
      return hit;
    }
    await delay14(550);
  } while (Date.now() < end);
  throw Error("找不到 " + re + " " + last.slice(0, 130));
}
async function tap14(x, y, ms = 1500) {
  await pulse14();
  moveMouseTo(x, y);
  await delay14(310);
  leftButtonDown();
  try {
    await delay14(110);
  } finally {
    leftButtonUp();
  }
  await delay14(ms);
}
function target14(raw) {
  const t = JSON.parse(raw.replace(/^﻿/, ""));
  if (
    typeof t.name !== "string" ||
    !/^[一-鿿·]{2,24}$/.test(t.name) ||
    !["友好对局", "认真胜负"].includes(t.mode)
  )
    throw Error("挑战配置无效");
  if (t.specialChallenge !== undefined && typeof t.specialChallenge !== "boolean")
    throw Error("specialChallenge 仅接受 true 或 false");
  if (t.autoTavern !== undefined && typeof t.autoTavern !== "boolean")
    throw Error("autoTavern 仅接受 true 或 false");
  const hard = t.mode === "认真胜负";
  return {
    autoTavern: t.autoTavern === true,
    specialChallenge: t.specialChallenge === true,
    name: t.name,
    title: new RegExp(t.name),
    mode: t.mode,
    x: hard ? 1650 : 1370,
    goal: hard ? /^[01]\/1$/ : /^[0-3]\/3$/,
  };
}
async function select14(target) {
  const name = [1230, 742, 585, 101];
  // The carousel retains the most recent selection, including after returning to the tavern.
  for (const x of [1241, 1794]) {
    const visited = new Set();
    for (let index = 0; index < 48; index++) {
      const row = await expect14(name, /[一-鿿]{2}/, 4000);
      if (target.title.test(row.t)) return;
      if (visited.has(row.t)) break;
      visited.add(row.t);
      await expect14([1230, 849, 600, 120], /前往挑战/);
      await tap14(x, 588, 1350);
    }
  }
  throw Error("当前列表中未找到 " + target.name);
}
async function enter14(target) {
  const opts = [1200, 320, 670, 570],
    panel = [1190, 90, 654, 896];
  status14("与小王子对话，进入酒馆牌局挑战");
  await expect14([1070, 458, 475, 156], /小王子/, 5000);
  await pulse14();
  keyPress("F");
  await delay14(2400);
  await expect14([530, 814, 860, 185], /小王子|猫之牌圣|帮助到你/);
  await tap14(960, 930);
  await expect14(opts, /酒馆牌局挑战/);
  await tap14(1410, 580, 2400);
  if (!(await read14(panel)).some((v) => v.t.includes("酒馆挑战"))) {
    await expect14([550, 810, 820, 200], /小王子|猫之牌圣/);
    await tap14(960, 930);
  }
  await expect14(panel, /酒馆挑战/);
  await tap14(1518, 278);
  status14("寻找对手 · " + target.name);
  await select14(target);
  await tap14(1520, 908);
  status14("选择" + target.mode + "，核对挑战目标和牌组");
  await expect14(panel, /友好对局/);
  await tap14(target.x, 260);
  await expect14([1220, 97, 597, 126], target.title);
  const progress = [1690, 360, 119, 372];
  await expect14(progress, target.goal);
  const deck = [1250, 769, 555, 100];
  if (!(await read14(deck)).some((v) => v.t === "我的牌组")) {
    status14("切换到「我的牌组」");
    await expect14(deck, /挂机/);
    await tap14(1490, 812);
    await expect14([40, 0, 400, 120], /牌组列表/);
    const c = await expect14([10, 711, 1900, 153], /^我的牌组$/);
    if (c.x < 110 || c.x > 1810) throw Error("牌组不在可见范围");
    await tap14(c.x, 535);
    await expect14([990, 945, 370, 130], /^选择$/);
    await tap14(1160, 1012);
  }
  await expect14(deck, /^我的牌组$/);
  await expect14(panel, target.title);
  await expect14([1480, 852, 340, 116], /前往挑战/);
  const progressNow = await expect14(progress, target.goal);
  status14("开始挑战" + target.name + " · 已完成 " + progressNow.t + " 个目标");
  for (let i = 0; i < 3; i++) {
    await tap14(1656, 908, 3500);
    if (!(await read14([1480, 852, 340, 116])).some((v) => v.t.includes("前往挑战"))) return;
    await expect14(deck, /^我的牌组$/, 2500);
    await expect14(panel, target.title, 3000);
  }
  throw Error("未进入挑战");
}

async function finishNative() {
  status14("对局结束，正在核对结果");
  const result = await expect14([560, 100, 800, 400], /对局胜利|对局失败|挑战成功|挑战失败/);
  trace14("终局 " + result.t);
  status14(result.t.match(/对局胜利|对局失败|挑战成功|挑战失败/)[0]);
  for (let k = 0; k < 5; k++) {
    const score = (await read14([410, 312, 682, 130]))
      .map((v) => v.t)
      .join("")
      .match(/[0-3]\/[13]/);
    if (score) {
      trace14("挑战目标 " + score[0]);
      status14("挑战目标已完成 " + score[0]);
      break;
    }
    await delay14(600);
  }
  status14("退出挑战，返回酒馆");
  await expect14([480, 832, 490, 166], /退出挑战/);
  await tap14(734, 918, 5200);
  await expect14([1070, 458, 475, 156], /小王子/);
  trace14("已返回酒馆");
  status14("已返回酒馆，本次挑战结束");
}

// Based on gotoTavern in 打牌一条龙 3.0.1. Select only the tavern.
async function gotoTavern14() {
  const prompt = async () => (await read14([1070, 458, 475, 156])).find((v) => v.t.includes("小王子"));
  async function prince() {
    const first = await prompt();
    if (!first) return false;
    await delay14(200);
    return near(first, await prompt(), 15);
  }
  if (await prince()) return;
  const party = [1690, 230, 75, 350];
  await expect14(party, /[一-鿿]{2}/, 4000);
  const overhead = async () =>
    (await read14([800, 100, 320, 320])).find((v) => /^[「『“]?小王子[」』”]?$/.test(v.t));
  const npc = await overhead();
  if (npc) await delay14(250);
  if (!near(npc, npc && (await overhead()), 15)) await teleport();
  async function teleport() {
    status14("前往猫尾酒馆 · 定位蒙德城");
    await pulse14();
    await genshin.moveMapTo(-867, 2281, "蒙德");
    await delay14(500);
    await genshin.setBigMapZoomLevel(1.0);
    await delay14(650);
    await tap14(1000, 645, 950);
    function locate() {
      const region = captureGameRegion();
      try {
        return hits(region, "tavern", 0, 0, 1920, 1080, 0.89);
      } finally {
        region.Dispose();
      }
    }
    let a = null,
      b = null;
    for (let i = 0; i < 10; i++) {
      b = locate();
      if (near(a, b, 12)) break;
      a = b;
      b = null;
      await delay14(300);
    }
    async function tavern(area) {
      const rows = (await read14(area)).filter((v) => /^猫尾酒馆[>＞]?$/.test(v.t));
      return rows.length === 1 ? rows[0] : null;
    }
    if (!b) {
      const list = [1310, 100, 240, 880];
      const first = await tavern(list);
      await delay14(250);
      b = await tavern(list);
      if (!near(first, b, 12)) throw Error("未确认猫尾酒馆图标或名称");
      trace14("确认猫尾酒馆列表文字 " + b.x + "," + b.y);
    }
    await tap14(b.x, b.y, 850);
    const button = [1490, 935, 411, 110],
      label = /^传送(?:至猫尾酒馆)?$/;
    const tp = await expect14(button, label, 3500);
    if (tp.t === "传送") {
      const header = [1400, 30, 510, 210];
      const destination = await tavern(header);
      await delay14(250);
      if (!near(destination, await tavern(header), 12)) throw Error("未确认传送目的地为猫尾酒馆");
    } else await delay14(250);
    const next = await expect14(button, label, 1500);
    if (tp.t !== next.t || !near(tp, next, 12)) throw Error("传送按钮位置变化");
    status14("传送到猫尾酒馆");
    await tap14(tp.x, tp.y, 2600);
    await expect14(party, /[一-鿿]{2}/, 32000);
    await delay14(1200);
  }
  status14("走近小王子 · 等待对话提示");
  for (let i = 0; i < 10; i++) {
    if (await prince()) return;
    await expect14(party, /[一-鿿]{2}/, 1800);
    await pulse14();
    keyDown("w");
    try {
      await delay14(110);
    } finally {
      keyUp("w");
    }
    await delay14(320);
  }
  await expect14([1070, 458, 475, 156], /小王子/, 2500);
  if (!(await prince())) throw Error("小王子提示不稳定");
}

let hook = null,
  tokenSource = null,
  stopped = false,
  lastFrame = "",
  currentStep = "启动";

function status14(s) {
  currentStep = s;
  log.info(s);
  trace14(s);
}
function guard() {
  if (stopped || tokenSource?.IsCancellationRequested) throw Error("已请求停止");
}
async function pulse14() {
  guard();
}
async function delay14(ms) {
  await sleep(ms);
  guard();
}
function config(opts) {
  const mode = String(opts.mode ?? "等待开局");
  if (!["起手接管", "等待开局", "仅前往猫尾酒馆", "酒馆挑战"].includes(mode)) throw Error("启动方式无效");
  function flag(k) {
    const x = opts[k];
    if (x == null || x === false || x === "false") return false;
    if (x === true || x === "true") return true;
    throw Error("请检查开关设置");
  }
  const protect = flag("protect"),
    check = flag("checkOnly");
  const target =
    mode === "酒馆挑战"
      ? target14(
          JSON.stringify({
            name: String(opts.opponent ?? "深渊咏者").trim(),
            mode: String(opts.difficulty ?? "友好对局"),
            autoTavern: flag("travel"),
            specialChallenge: protect,
          }),
        )
      : null;
  return { mode, protect, check, target };
}
async function waitOpening(timeout) {
  const until = Date.now() + timeout;
  let seen = false;
  for (;;) {
    guard();
    const ok = isOpening();
    if (ok && seen) return;
    if (!ok && !timeout) throw Error("请停在初始手牌画面，未操作游戏");
    if (timeout && Date.now() >= until) throw Error("等待初始手牌超时");
    seen = ok;
    await delay14(ok ? 300 : 800);
  }
}
async function run() {
  hook = null;
  tokenSource = null;
  stopped = false;
  lastFrame = "";
  currentStep = "启动";
  const { mode, protect, check, target } = config(typeof settings === "undefined" ? {} : settings || {});
  {
    setGameMetrics(1920, 1080);
    if (typeof dispatcher !== "undefined" && dispatcher.GetLinkedCancellationTokenSource != null)
      tokenSource = dispatcher.GetLinkedCancellationTokenSource();
    hook = new KeyMouseHook();
    hook.OnKeyDown((k) => {
      if (["F8", "Tab", "LWin", "RWin", "Menu", "LMenu", "RMenu"].includes(String(k))) stopped = true;
    }, true);
  }
  const travelOnly = mode === "仅前往猫尾酒馆";
  status14(
    mode + " · " + (check ? "只读检查" : travelOnly ? "导航" : "单局") + " · 请保持原神在前台，按 F8 停止",
  );
  await delay14(1000);
  if (target || travelOnly) {
    if (check) {
      await expect14([1070, 458, 475, 156], /小王子/, 5000);
      status14("检查通过，已识别小王子，未操作游戏");
      return;
    }
    if (travelOnly || target.autoTavern) await gotoTavern14();
    if (travelOnly) {
      status14("已到猫尾酒馆，已识别小王子，导航结束");
      return;
    }
    await enter14(target);
  }
  status14(
    mode === "等待开局" ? "等待五张初始手牌（最多五分钟），识别后自动换牌和打牌，请勿点击" : "检查初始手牌",
  );
  await waitOpening(target ? 90000 : mode === "等待开局" ? 300000 : 0);
  if (check) {
    status14("检查通过，已识别初始手牌标题和确定按钮，未操作游戏");
    return;
  }
  let started = false;
  status14("已确认起手画面，等待识别全部五张牌");
  await pilot({
    fan: true,
    specialChallenge: protect,
    now: () => Date.now(),
    permit: () => {
      guard();
      return 1;
    },
    pulse: pulse14,
    capture(mode, id) {
      guard();
      const f = observe(mode, id);
      if (!started && f.phase !== "unknown") {
        if (f.phase !== "mulligan" || !isOpening()) throw Error("起手画面已变化");
        started = true;
      }
      const key = mode + " " + fingerprint(f);
      if (lastFrame !== key) {
        trace14(key);
        lastFrame = key;
      }
      return f;
    },
    sleep: delay14,
    status: status14,
    note: trace14,
    click: (x, y) => tap14(x, y, 15),
    move: (x, y) => {
      guard();
      moveMouseTo(x, y);
    },
    down: () => {
      guard();
      leftButtonDown();
    },
    up: () => leftButtonUp(),
  });
  if (target) await finishNative();
  else status14("对局结束，请自行查看结果和退出");
}
async function start() {
  try {
    await run();
  } catch (e) {
    const message = "已停止 · " + currentStep + " · " + String(e.message || e).slice(0, 160);
    log.info(message);
    trace14(message);
    throw Error(message);
  } finally {
    try {
      hook?.Dispose();
    } finally {
      tokenSource?.Dispose();
      for (const { img, ro } of resources.values()) {
        ro.TemplateImageGreyMat.Dispose();
        img.Dispose();
      }
      resources.clear();
    }
  }
}
export { start };
