// SPDX-License-Identifier: AGPL-3.0-or-later
import { model } from "./data.js";
function choose({ active: a, chars, hand, dice: d, round, enemyHp, legal, equipped }, weights) {
  const w = weights.slice(),
    ok = new Set(legal),
    weapon = (id) => id >= 311301 && id <= 311310;
  if (!ok.size) throw Error("没有可用动作");
  function top(s) {
    return [...ok].sort((i, j) => s[j] - s[i] || j - i)[0];
  }
  if (ok.has(58)) {
    let mask = 0,
      armed = false;
    if (!round)
      hand.slice(0, 5).forEach((id, j) => {
        const keep = weapon(id)
          ? !armed
          : (id >= 330001 && id <= 330015) || [312002, 312004, 312023, 333029, 332021].includes(id);
        if (weapon(id)) armed = true;
        if (!keep) mask |= 1 << j;
      });
    return ok.has(58 + mask) ? 58 + mask : 58;
  }
  if (ok.has(90)) return w[0] > 0 && ok.has(92) ? 92 : ok.has(91) ? 91 : 90;
  if (Math.max(...ok) < 3) return top(round ? w.slice(4, 7) : w.slice(1, 4));
  if (!ok.has(57)) return Math.min(...ok);
  const c = chars[a],
    early = round === 1,
    full = c[3] >= c[4],
    s = Array(110).fill(-1000);
  s[57] = 0;
  s[6] = s[109] = w[36];
  chars.forEach((t, j) => {
    s[j] =
      w[7 + j] +
      (early ? w[10 + j] : 0) +
      (d < 3 ? w[13] : 0) +
      (t[3] >= t[4] ? w[14] : 0) +
      (c[1] <= 3 ? w[15] : 0) +
      (full ? w[16] : 0);
    s[3 + j] = w[17 + 3 * a + j] + (early ? w[26 + 3 * a + j] : 0) + (j === 0 && enemyHp <= 2 ? w[35] : 0);
  });
  hand.forEach((id, j) => {
    const bonus = [330006, 332005, 332021].includes(id)
      ? 38
      : weapon(id)
        ? 32
        : [312002, 312004, 312023].includes(id)
          ? 24
          : [333005, 333029, 333003].includes(id)
            ? 28
            : id === 211061
              ? 30
              : null;
    if (bonus !== null) w[45 + (id % 64)] = bonus;
    const type = Math.floor(id / 1000);
    chars.forEach((t, k) => {
      if (
        equipped[k].some(
          (x) => (weapon(id) && weapon(x)) || (type === 312 && Math.floor(x / 1000) === 312),
        ) ||
        (id === 333005 && t[1] === t[2]) ||
        ((weapon(id) || [312, 333].includes(type)) && k !== a)
      )
        ok.delete(8 + 4 * j + k);
    });
  });
  hand.forEach((id, j) => {
    const b = w[45 + (id % 64)];
    for (let k = 0; k < 4; k++)
      s[7 + 4 * j + k] = w[37] + b + (k === a + 1 ? w[38] : 0) + (early ? w[39] : 0) + (d < 3 ? w[40] : 0);
    s[47 + j] =
      d >= 3 && !ok.has(4) && !ok.has(5)
        ? w[41] + (full ? w[42] : 0) + (early ? w[43] : 0) + w[44] * hand.length - 0.1 * b
        : -200;
  });
  return top(s);
}
// SPDX-License-Identifier: AGPL-3.0-or-later
const centers = [750, 960, 1170],
  els = ["cryo", "geo", "anemo"],
  maxHp = [11, 10, 12];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fullDice = (faces) =>
  Math.max(
    0,
    ...els
      .concat(["pyro", "dendro", "electro", "hydro"])
      .map((el) => faces.filter((x) => x === el || x === "omni").length),
  );
const matchCount = (faces, a) => faces.filter((x) => x === els[a] || x === "omni").length;
const startState = () => ({
  round: 0,
  active: null,
  phase: "start",
  gear: [[], [], []],
  food: [],
  used: [],
  lastHp: null,
  earlyRound: null,
  protectionRound: null,
});
// After a hit, leave enough dice for the same number of three-die attacks.
// Budget two dice for switching, as observed in the tavern trials.
function earlyRelief(f, s, base, other) {
  const a = f.active,
    hp = f.hp[a],
    d = f.count;
  if (
    s.phase !== "skill" ||
    s.active !== a ||
    !s.lastHp ||
    s.protectionRound === s.round ||
    (base !== 3 && base !== 4 && !(base >= 47 && base < 57)) ||
    f.energy === 2 ||
    f.blocked ||
    f.hp.filter((v) => v === 0).length !== 1 ||
    hp > 7 ||
    d < 5 ||
    Math.floor((d - 2) / 3) < Math.floor(d / 3)
  )
    return null;
  const hit = s.lastHp[a] - hp;
  if (!Number.isInteger(hit) || hit < 3 || hp - hit > 4) return null;
  const i = other[0];
  if (i == null || f.hp[i] < 8 || f.hp[i] - hp < 5) return null;
  // A matching die after the switch allows a normal attack. If both
  // matching dice are spent, require a card the usual planner can tune.
  const matches = matchCount(f.faces, i);
  if (matches < 2 || (matches === 2 && !f.cards?.some((c) => ![330010, 311302].includes(c.id)))) return null;
  return { kind: "switch", idx: i, protect: true, early: true, hit };
}
// Only rescore a pass. No shared weights are modified between decisions or games.
function protectPass(obs, weights, base, enabled, s) {
  if (!enabled || base !== 57 || obs.dice < 1 || obs.dice > 2 || (s && s.protectionRound === s.round))
    return base;
  const { active, chars, legal } = obs,
    hp = chars[active][1];
  if (hp < 1 || hp > 4 || chars.filter((c) => c[1] === 0).length !== 1) return base;
  const returning = s?.earlyRound != null && s.round === s.earlyRound + 1 && hp <= 3;
  const minimum = returning ? Math.max(6, hp + 4) : 8;
  const safe = (i) => i >= 0 && i < 3 && i !== active && chars[i][1] >= minimum;
  if (!legal.some(safe)) return base;
  const adjusted = weights.slice();
  adjusted[13] = 19;
  const candidate = choose(obs, adjusted);
  return safe(candidate) ? candidate : base;
}
function plan(f, s, specialChallenge = false) {
  const choose11 = (o) => choose(o, model.weights),
    a = f.active;
  if (f.phase === "over") return { kind: "stop" };
  if (f.phase === "mulligan" && s.phase === "start") {
    const hand = f.cards.map((c) => c.id);
    const mask =
      hand.length === 5
        ? choose11({ round: 0, hand, legal: Array.from({ length: 32 }, (_, j) => 58 + j) }) - 58
        : 0;
    return { kind: "mulligan", indices: hand.flatMap((id, j) => (mask & (1 << j) ? [j] : [])) };
  }
  if (f.phase === "pick") {
    const legal = f.hp.flatMap((v, i) => (v > 0 ? [i] : []));
    if (legal.length) return { kind: "pick", idx: choose11({ round: s.round, legal }) };
  }
  if (f.phase === "roll" && s.active !== null && s.phase !== "rolled") {
    const mode = choose11({ legal: [90, 91, 92] });
    const keep = mode === 92 ? els : [els[s.active]];
    return {
      kind: "roll",
      indices: f.dice.flatMap((q, i) => (q.name === "omni" || keep.includes(q.name) ? [] : [i])),
    };
  }
  if (f.phase !== "turn" || a == null || !f.hp[a] || f.faces == null || f.faces.length !== f.count)
    return null;
  const d = f.count,
    m = matchCount(f.faces, a),
    legal = [57],
    slots = f.cards || [],
    hand = slots.map((c) => c.id);
  const chars = f.hp.map((v, i) => [model.characters[i], v, maxHp[i], i === a ? f.energy : 0, 2]);
  if (!f.blocked && d >= 3 && m) {
    legal.push(3);
    if (m >= 3) {
      legal.push(4);
      if (f.energy === 2) legal.push(5);
    }
  }
  const other = f.hp.flatMap((v, i) => (v > 0 && i !== a ? [i] : []));
  if (d >= 1) legal.push(...other);
  const sameCost = fullDice(f.faces);
  slots.forEach(({ id }, j) => {
    const target = 8 + 4 * j + a,
      simple = target - a - 1;
    if (!s.used.includes(id) && !s.gear[a].includes(id)) {
      if (
        ([311301, 311302].includes(id) && a === 0 && sameCost >= (id === 311302 ? 3 : 2)) ||
        (id === 312023 && d >= 2)
      )
        legal.push(target);
      if (
        !s.food.includes(a) &&
        (([333005, 333029].includes(id) && f.hp[a] < maxHp[a]) || (id === 333004 && d >= 2 && m > 0))
      )
        legal.push(target);
      if (id === 330010 || (id === 332004 && sameCost >= 1 && hand.length <= 8) || (id === 323007 && d >= 3))
        legal.push(simple);
    }
    if (!f.blocked && m < 3 && d >= 3 && m < d && ![330010, 311302].includes(id)) legal.push(47 + j);
  });
  const obs = {
    active: a,
    chars,
    dice: d,
    round: Math.max(1, s.round),
    enemyHp: f.enemyHp ?? 3,
    legal,
    hand,
    equipped: s.gear,
  };
  const base = choose11(obs);
  if (specialChallenge) {
    const early = earlyRelief(f, s, base, other);
    if (early) return early;
  }
  const action = protectPass(obs, model.weights, base, specialChallenge, s);
  if (action !== base) return { kind: "switch", idx: action, protect: true };
  if (action === 57) {
    if (d >= 4 && (f.blocked || !m)) {
      const viable = other
        .filter((i) => matchCount(f.faces, i) > 0)
        .sort((x, y) => matchCount(f.faces, y) - matchCount(f.faces, x));
      if (viable.length) return { kind: "switch", idx: viable[0] };
    }
    return { kind: "end" };
  }
  if (action < 3) return { kind: "switch", idx: action };
  if (action <= 5) return { kind: "skill", action, x: 1320 + 100 * action, y: 960 };
  const tune = action >= 47,
    j = tune ? action - 47 : Math.floor((action - 7) / 4);
  return { kind: tune ? "tune" : "card", idx: j, id: hand[j], target: !tune && (action - 7) % 4 ? a : null };
}
function commit(s, f, p) {
  if (p.kind === "pick" || p.kind === "switch") s.active = p.idx;
  else if (f.active != null) s.active = f.active;
  if (p.kind === "roll") {
    s.round++;
    s.food = [];
    s.phase = "rolled";
    return;
  }
  if (f.phase === "turn" && !s.round) s.round = 1;
  if (p.kind === "skill") s.lastHp = f.hp.slice();
  if (p.protect) {
    s.protectionRound = s.round;
    if (p.early) s.earlyRound = s.round;
  }
  if (p.kind === "card") {
    if ([311301, 311302, 312023].includes(p.id)) s.gear[f.active].push(p.id);
    if (Math.floor(p.id / 1000) === 333) s.food.push(f.active);
    if ([330010, 323007].includes(p.id)) s.used.push(p.id);
  }
  s.phase = p.kind;
}
export { centers, els, maxHp, same, matchCount, startState, plan, commit, choose };
