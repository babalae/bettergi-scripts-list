// SPDX-License-Identifier: AGPL-3.0-or-later
import { centers, same, matchCount, startState, plan, commit } from "./policy.js";
import { near, dist, library } from "./vision.js";
function actionLabel(round, f, p) {
  const roles = ["优菈", "丘丘岩盔王", "黑蛇骑士·斩风之剑"];
  const who = roles[f.active] || "出战角色";
  const card = () => {
    const name = library.find((c) => c.id === p.id)?.name;
    return name ? (name.startsWith("「") ? name : "「" + name + "」") : "第 " + (p.idx + 1) + " 张手牌";
  };
  const prefix = round ? "第 " + round + " 回合 · " : "开局 · ";
  switch (p.kind) {
    case "mulligan":
      return "起手 · " + (p.indices.length ? "更换 " + p.indices.length + " 张手牌" : "保留全部手牌");
    case "roll":
      return (
        "第 " +
        (round + 1) +
        " 回合 · " +
        (p.indices.length ? "重投 " + p.indices.length + " 枚骰子" : "保留全部骰子")
      );
    case "pick":
      return prefix + "选择" + roles[p.idx] + "出战";
    case "switch":
      return prefix + (p.protect ? "保护" + who + "，" : "") + "切换到" + roles[p.idx];
    case "skill":
      return prefix + who + "使用" + ["普通攻击", "元素战技", "元素爆发"][p.action - 3];
    case "tune":
      return prefix + "元素调和 · 用" + card() + "将一枚骰子转为" + ["冰", "岩", "风"][f.active] + "元素骰";
    case "card":
      return prefix + (p.target == null ? "打出" : "为" + roles[p.target] + "使用") + card();
    case "end":
      return prefix + "结束回合";
    default:
      return prefix + "检查局面";
  }
}
function stopReason(message) {
  if (/前台|会话/.test(message)) return "前台许可已失效，请检查游戏窗口或停止键";
  if (message.startsWith("未确认调和")) return "未能连续两次识别元素调和按钮，未点击确认";
  if (message.startsWith("调和预览异常")) return "出现其他界面，已取消调和操作";
  if (message.startsWith("找不到 ")) return "未找到这一步需要的文字或按钮";
  if (/specialChallenge|JSON/.test(message)) return "请检查挑战配置文件";
  const brief = message.split("，已停止")[0];
  return /^[一-鿿·，、。 0-9×]{2,36}$/.test(brief) ? brief : "操作异常，详情见脚本目录的 trial.log";
}

function aligned(A, B, r = 10) {
  return (
    A.length === B.length && A.every((p, i) => p.id === B[i].id && p.name === B[i].name && near(p, B[i], r))
  );
}
function fingerprint(f) {
  return JSON.stringify([
    f.phase,
    f.marked,
    f.ready,
    f.id,
    f.action,
    f.active,
    f.hp,
    f.count,
    f.faces,
    f.energy,
    f.blocked,
    f.cards?.map((c) => c.id),
    f.dice?.map((q) => q.name),
  ]);
}
function consistent(a, b) {
  return (
    !!a &&
    fingerprint(a) === fingerprint(b) &&
    (!a.confirm || near(a.confirm, b.confirm)) &&
    (!a.end || near(a.end, b.end)) &&
    aligned(a.cards || [], b.cards || []) &&
    aligned(a.dice || [], b.dice || [], 18)
  );
}
function requireState(ok, msg) {
  if (!ok) throw Error(msg + "，已停止，未重试");
}
function ack(f, p, next) {
  if (next.phase === "over") return true;
  if (p.kind === "mulligan") return next.phase === "pick";
  if (p.kind === "roll") return ["turn", "wait", "pick"].includes(next.phase);
  if (p.kind === "pick") return ["roll", "turn", "wait"].includes(next.phase);
  if (p.kind === "end") return ["wait", "roll", "pick"].includes(next.phase);
  if (p.kind === "card" && p.verified && next.phase === "turn") return true;
  if (p.kind === "card")
    return (
      (next.phase === "turn" &&
        next.cards.length > 0 &&
        next.cards.filter((c) => c.id === p.id).length < f.cards.filter((c) => c.id === p.id).length) ||
      (next.phase === "turn" && next.count < f.count)
    );
  if (p.kind === "tune")
    return (
      next.phase === "turn" &&
      next.active === f.active &&
      matchCount(next.faces, f.active) > matchCount(f.faces, f.active)
    );
  if (next.phase === "pick" || next.phase === "roll") return true;
  if (next.phase !== "turn" && next.phase !== "wait") return false;
  if (p.kind === "switch") return next.active === p.idx;
  return p.kind === "skill" && (next.phase === "wait" || next.count < f.count);
}
async function pilot(io) {
  const s = startState(),
    start = io.now();
  let prev = null,
    pending = null,
    last = start,
    noted = "",
    session = 0,
    steps = 0;
  const note = (x) => {
    if (noted !== x) io.note(x);
    noted = x;
  };
  const guard = async () =>
    io.pulse ? await io.pulse() : requireState(session && io.permit() === session, "前台检查中断");
  const deadline = (t) => requireState(io.now() >= t && io.now() - t < 5500, "截图耗时异常");
  const pause = async (t) => {
    await io.sleep(t);
    await guard();
  };
  async function look(mode = "scan", id = null, single = false) {
    for (let i = 0; i < 4; i++) {
      await pause(5);
      const time = io.now(),
        f = io.capture(mode, id);
      await pause(5);
      if (io.now() - time >= 5500 && io.fan) {
        note("丢弃过期帧 " + mode);
        continue;
      }
      if (!single && io.fan && mode !== "scan" && f.phase === "unknown" && i < 3) {
        await pause(220);
        continue;
      }
      deadline(time);
      f.time = time;
      return f;
    }
    throw Error("连续截图超时");
  }
  async function press(f, point) {
    await guard();
    deadline(f.time);
    requireState(point && point.x > 0 && point.x < 1920 && point.y > 0 && point.y < 1080, "坐标异常");
    await io.click(Math.round(point.x), Math.round(point.y));
  }
  const role = (i) => ({ x: centers[i], y: 775 });
  async function perform(f, p) {
    const kind = p.kind;
    if (kind === "mulligan" || kind === "roll") {
      let curr = f;
      if (kind === "roll" && io.fan) {
        const target = p.indices.reduce((m, i) => m | (1 << i), 0);
        requireState(
          f.dice.every((q, i) => near(q, { x: 624 + 224 * (i % 4), y: i < 4 ? 406 : 654 }, 55)),
          "重投布局",
        );
        for (let pass = 0; pass < 3; pass++) {
          curr = await look("mask");
          requireState(
            curr.phase === "mask" && curr.mask >= 0 && near(curr.confirm, f.confirm, 24),
            "重投界面",
          );
          if (curr.mask === target) {
            await press(curr, curr.confirm);
            return;
          }
          for (let i = 0; i < 8; i++)
            if ((curr.mask ^ target) & (1 << i)) {
              await press(curr, { x: 624 + 224 * (i % 4), y: i < 4 ? 406 : 654 });
              await pause(100);
            }
          await pause(490);
        }
        throw Error("重投选中未确认");
      }
      if (kind === "roll")
        requireState(
          f.dice.every((q) => !near(q, f.confirm, 70)),
          "确认按钮与骰子重叠",
        );
      for (const i of p.indices) {
        let point = kind === "roll" ? curr.dice[i] : f.cards[i];
        requireState(!!point, "未确认待选目标");
        await press(curr, point);
        await pause(330);
        curr = await look(kind);
        requireState(curr.phase === kind && near(curr.confirm, f.confirm), "选择界面变化");
        if (kind === "roll") {
          const stable = curr;
          await pause(130);
          curr = await look(kind);
          requireState(
            consistent(stable, curr) &&
              aligned(stable.dice, curr.dice, 5) &&
              aligned(f.dice, curr.dice, 40) &&
              io.now() - f.time < 30000,
            "骰子位置或种类变化",
          );
        }
      }
      await press(curr, curr.confirm);
      return;
    }
    if (kind === "pick" || kind === "switch") {
      if (kind === "pick" && f.ready && f.marked === p.idx) {
        await press(f, { x: 1822, y: 960 });
        return;
      }
      await press(f, role(p.idx));
      await pause(550);
      const q = await look(kind === "pick" && io.fan ? "pickConfirm" : "preview");
      if (q.phase === "pickConfirm" && q.marked === p.idx && q.ready) {
        await press(q, { x: 1822, y: 960 });
        return;
      }
      if (ack(f, p, q)) return;
      requireState(q.phase === f.phase && same(q.hp, f.hp), "角色选择变化");
      if (kind === "pick") {
        requireState(q.ready && q.marked === p.idx, "未确认出战角色");
        await press(q, { x: 1822, y: 960 });
        return;
      }
      requireState(
        q.active === f.active && q.count === f.count && dist(q.buttons[2], f.buttons[2]) > 12,
        "未识别切换按钮",
      );
      await press(q, { x: 1820, y: 960 });
      await pause(860);
      const z = await look("switchDialog");
      if (ack(f, p, z)) return;
      requireState(z.phase === "switchDialog" && z.marked === p.idx, "换人目标未确认");
      await pause(160);
      const checked = await look("switchDialog");
      requireState(consistent(z, checked), "换人预览变化");
      await press(checked, checked.confirm);
      return;
    }
    if (kind === "end") {
      let curr = f;
      for (let attempt = 0; attempt < 3; attempt++) {
        requireState(curr.phase === "turn" && curr.end && near(f.end, curr.end, 16), "结束回合按钮变化");
        await press(curr, curr.end);
        await pause(650);
        let unchanged = 0,
          retry = false;
        for (let n = 0; n < 14; n++) {
          // Keep end-dialog OCR enabled even during effects and delayed result screens.
          if (n) await pause(500);
          const q = await look("endDialog", null, true);
          if (q.phase === "over") return "over";
          if (ack(f, p, q)) return;
          if (q.phase === "endDialog") {
            await press(q, q.confirm);
            return;
          }
          if (q.phase === "unknown") {
            unchanged = 0;
            continue;
          }
          requireState(q.phase === "turn" && consistent(f, q), "回合结束前局面已变化");
          if (++unchanged === 3 && attempt < 2) {
            curr = q;
            retry = true;
            note("再次打开回合结束菜单");
            io.status?.("结束回合 · 局面未变，重新打开菜单");
            break;
          }
        }
        if (!retry) break;
      }
      throw Error("未识别回合结束文字");
    }
    if (kind === "skill") {
      await press(f, p);
      await pause(1100);
      const selected = (v) => {
        if (v.phase !== "turn" || v.active !== f.active || v.count !== f.count || !same(f.hp, v.hp))
          return false;
        const change = f.buttons.map((b, i) => dist(b, v.buttons[i])),
          k = p.action - 3;
        return (
          change[k] > 16 &&
          change.every((x, i) => i === k || x < change[k] * 0.72) &&
          dist(f.panel, v.panel) > 12
        );
      };
      let q = null;
      for (let i = 0; i < 6; i++) {
        if (i) await pause(240);
        const z = await look("skillDialog", null, true);
        if (z.phase === "over") return "over";
        if (ack(f, p, z)) return;
        if (z.phase === "skillDialog") requireState(z.action === p.action, "技能预览不符");
        else requireState(["turn", "unknown"].includes(z.phase), "技能预览异常");
        if (
          consistent(q, z) &&
          (z.phase === "skillDialog" || (selected(q) && selected(z) && dist(q.panel, z.panel) < 9))
        ) {
          await press(z, p);
          return;
        }
        q = z;
      }
      throw Error("未确认技能预览，已停止");
    }
    requireState(kind === "tune" || kind === "card", "未知动作");
    await press(f, { x: 960, y: io.fan ? 995 : 1030 });
    await pause(880);
    const q = await look("expand", p.id);
    await pause(125);
    const z = await look("expand", p.id);
    requireState(
      z.phase === "expand" && consistent(q, z) && z.cards.length && z.cards[0].id === p.id,
      "未重新识别展开手牌",
    );
    async function drag(frame, from) {
      const to =
        kind === "tune" ? { x: 1870, y: 540 } : p.target === null ? { x: 960, y: 505 } : role(p.target);
      requireState(
        [from, to].every(
          (q) =>
            Number.isInteger(q.x) && Number.isInteger(q.y) && q.x > 0 && q.x < 1920 && q.y > 0 && q.y < 1080,
        ) && from.y < 1000,
        "拖牌坐标异常",
      );
      await guard();
      deadline(frame.time);
      io.move(from.x, from.y);
      await pause(110);
      try {
        io.down();
        await pause(kind === "tune" ? 220 : 120);
        for (let j = 1; j <= 6; j++) {
          io.move(
            Math.round(from.x + ((to.x - from.x) * j) / 6),
            Math.round(from.y + ((to.y - from.y) * j) / 6),
          );
          await pause(50);
        }
        if (kind === "tune") await pause(200);
      } finally {
        io.up();
      }
    }
    await drag(z, z.cards[0]);
    if (kind === "tune") {
      // A missed drag can leave the board visible. Never retry after seeing a dialog.
      const board = { ...f, cards: [] };
      let previous = null,
        seenDialog = false,
        retried = false,
        confirmed = false;
      for (let i = 0; i < 8; i++) {
        await pause(previous ? 240 : 1000);
        const v = await look("preview", null, true);
        if (v.phase === "over") return "over";
        if (v.phase === "tune") {
          seenDialog = true;
          if (previous?.phase === "tune" && previous.confirm && v.confirm && consistent(previous, v)) {
            await press(v, v.confirm);
            confirmed = true;
            break;
          }
        } else if (v.phase === "turn") {
          if (ack(f, p, v)) {
            note("调和骰子已增加，等待复核");
            return;
          }
          requireState(consistent(board, v), "调和局面变化");
          if (
            io.fan &&
            !seenDialog &&
            !retried &&
            i <= 5 &&
            previous?.phase === "turn" &&
            consistent(previous, v)
          ) {
            await press(v, { x: 960, y: 995 });
            await pause(880);
            const a = await look("fan");
            await pause(160);
            const h = await look("fan");
            requireState(
              h.phase === "expand" &&
                consistent(a, h) &&
                same(
                  h.cards.map((c) => c.id),
                  f.cards.map((c) => c.id),
                ) &&
                h.cards[p.idx]?.id === p.id,
              "调和手牌变化",
            );
            io.status?.("元素调和 · 局面和手牌未变，再拖一次");
            note("调和局面及手牌未变，重拖一次 " + p.id);
            await drag(h, h.cards[p.idx]);
            retried = true;
            previous = null;
            continue;
          }
        } else requireState(v.phase === "unknown", "调和预览异常 " + v.phase);
        previous = v;
      }
      if (!confirmed) throw Error("未确认调和，已停止，重拖次数 " + Number(retried));
    } else if (p.id !== 330010) {
      const dialog = async () => {
        const a = await look("cardDialog", p.id);
        await pause(150);
        const b = await look("cardDialog", p.id);
        requireState(consistent(a, b) && b.id === p.id, "出牌界面不稳定");
        return b;
      };
      await pause(950);
      let v = await dialog();
      if (v.phase === "target" && p.target !== null) {
        await press(v, role(p.target));
        await pause(600);
        v = await dialog();
      }
      requireState(v.phase === "play" && v.marked === (p.target ?? -1), "未确认出牌对象");
      await press(v, v.confirm);
    }
    if (io.fan) {
      await pause(p.id === 330010 ? 4000 : 2400);
      const hand = await look("fan");
      if (hand.phase === "over") return "over";
      if (hand.phase === "expand" && hand.cards.length) {
        await press(hand, { x: 572, y: 552 });
        // Only reuse a complete observed hand after a fast action. Recheck the selected card before dragging.
        const remainder = f.cards.map((c) => c.id);
        remainder.splice(p.idx, 1);
        if (
          remainder.length &&
          same(
            remainder,
            hand.cards.map((c) => c.id),
          )
        )
          p.remaining = hand.cards;
      }
      if (
        p.kind === "card" &&
        hand.phase === "expand" &&
        hand.cards.length &&
        hand.cards.filter((c) => c.id === p.id).length < f.cards.filter((c) => c.id === p.id).length
      )
        p.verified = true;
      return;
    }
    await pause(1800);
    const after = await look();
    if (after.phase === "over") return "over";
    if (after.phase === "turn" && after.active === f.active) await press(after, { x: 572, y: 552 });
  }
  note("已接管，按 F8 停止");
  while (!(session = io.permit()) && io.now() - start < 30000) await io.sleep(250);
  await guard();
  last = io.now();
  while (io.now() - start < 1800000 && steps < 180) {
    await pause(180);
    const f = await look();
    if (f.phase === "over") {
      note("已识别对局结束，等待核实结果");
      return;
    }
    requireState(f.phase !== "blocked", "骰子不足");
    requireState(io.now() - last < (pending ? 85000 : 95000), "等待局面变化超时");
    if (io.fan && f.phase === "unknown") {
      if (s.phase === "start") prev = null;
      continue;
    }
    if (!consistent(prev, f) || f.time - prev.time > 11500) {
      prev = f;
      continue;
    }
    prev = f;
    if (s.phase === "start" && f.phase !== "mulligan") {
      note("等待起手换牌");
      continue;
    }
    if (pending) {
      if (pending.p.kind === "skill" && f.phase === "wait") {
        if (!pending.waitShown) io.status?.("第 " + s.round + " 回合 · 等待对方行动或结算");
        pending.waitShown = true;
        continue;
      }
      if (
        io.fan &&
        !pending.p.verified &&
        pending.p.kind === "card" &&
        f.phase === "turn" &&
        !f.cards.length &&
        f.count === pending.f.count &&
        io.now() - last > 1700
      ) {
        await press(f, { x: 960, y: 995 });
        await pause(850);
        const fan = await look("fan");
        if (fan.phase !== "expand") throw Error("出牌检查异常");
        await press(fan, { x: 572, y: 552 });
        await pause(620);
        const clean = await look();
        if (clean.phase !== "turn" || clean.active !== f.active || clean.count !== f.count) {
          prev = null;
          continue;
        }
        Object.assign(f, clean, { cards: fan.cards });
        if (
          !fan.cards.length &&
          pending.f.cards.length === 1 &&
          [330010, 333004, 333005, 333029].includes(pending.p.id)
        )
          pending = null;
      }
      if (pending && !ack(pending.f, pending.p, f)) continue;
      if (pending?.p.kind === "tune")
        io.status?.(
          "元素调和完成 · 可用骰子 " +
            matchCount(pending.f.faces, f.active) +
            " → " +
            matchCount(f.faces, f.active),
        );
      if (
        pending?.p.remaining &&
        f.phase === "turn" &&
        f.active === pending.f.active &&
        same(f.hp, pending.f.hp)
      )
        f.cards = pending.p.remaining;
      if (pending?.p.kind === "end") s.phase = "ended";
      pending = null;
      last = io.now();
    }
    if (f.phase === "wait" && f.active != null) s.active = f.active;
    if (f.phase === "turn" && (s.phase === "ended" || !s.round)) continue;
    if (f.phase === "roll" && s.round > 0 && s.phase !== "ended" && s.phase !== "pick") continue;
    if (io.fan && f.phase === "turn" && f.count >= 3 && !f.cards.length) {
      await press(f, { x: 960, y: 995 });
      await pause(850);
      const fan = await look("fan");
      if (fan.phase !== "expand") throw Error("手牌展开异常");
      await press(fan, { x: 572, y: 552 });
      await pause(610);
      const clean = await look();
      if (clean.phase !== "turn" || clean.active !== f.active || clean.count !== f.count) {
        prev = null;
        continue;
      }
      Object.assign(f, clean, { cards: fan.cards });
    }
    const p = plan(f, s, io.specialChallenge);
    if (p?.protect)
      note(
        "特殊挑战保护 轮次 " +
          s.round +
          " 血量 " +
          f.hp.join("/") +
          " 剩余骰 " +
          f.count +
          (p.early
            ? " 提前分摊 上次掉血 " + p.hit + " 切换 "
            : f.hp[p.idx] < 8
              ? " 轮换保护 切换 "
              : " 结束改切换 ") +
          (p.idx + 1),
      );
    if (!p) {
      if (f.phase === "wait" && noted !== "等待 · wait")
        io.status?.("第 " + s.round + " 回合 · 等待对方行动或结算");
      note("等待 · " + f.phase);
      continue;
    }
    note(
      "轮次 " +
        s.round +
        " · " +
        {
          roll: "重投",
          mulligan: "起手换牌",
          pick: "出战",
          end: "结束回合",
          skill: "技能",
          switch: "切换",
          card: "出牌",
          tune: "调和",
        }[p.kind] +
        " " +
        (p.id || p.action || (p.idx ?? -1) + 1 || ""),
    );
    io.status?.(actionLabel(s.round, f, p));
    prev = null;
    pending = { f, p };
    steps++;
    if ((await perform(f, p)) === "over") return;
    commit(s, f, p);
    last = io.now();
    await pause(
      io.fan
        ? { roll: 6100, mulligan: 5700, pick: s.round ? 2400 : 7200, skill: 8800, end: 4600 }[p.kind] || 850
        : 650,
    );
  }
  throw Error("达到单局时间或动作上限");
}
export { pilot, fingerprint };
