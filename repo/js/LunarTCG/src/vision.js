// SPDX-License-Identifier: AGPL-3.0-or-later
import { templates, model } from "./data.js";
import { centers, els, maxHp } from "./policy.js";
import { trace14 } from "./trace.js";
function atob(s) {
  let out = "",
    v = 0,
    bits = 0;
  for (const ch of s) {
    if (ch === "=") break;
    v = v * 64 + "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode(v >> bits);
      v &= (1 << bits) - 1;
    }
  }
  return out;
}
const unpack = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const glyphs = [];
for (let [n, [w, h, s]] of Object.entries(templates.glyph)) {
  const base = unpack(s);
  for (let height of [22, 24, 26, 27, 28, 29, 30])
    for (let ratio of [0.92, 1, 1.08]) {
      const width = Math.round((w * height * ratio) / h),
        pts = [];
      for (let j = 0; j < height; j++)
        for (let i = 0; i < width; i++)
          if (base[Math.floor(((j + 0.5) * h) / height) * w + Math.floor(((i + 0.5) * w) / width)] >= 136)
            pts.push(Math.floor(i - width / 2 + 0.5) + 1920 * Math.floor(j - height / 2 + 0.5));
      glyphs.push({ n: +n, height, pts });
    }
}
// Some UI layouts use fixed advances for double-digit HP.
for (let g of glyphs.filter((q) => q.n === 1 && q.height >= 26)) {
  for (let advance of [8, 9, 10])
    glyphs.push({ ...g, n: 11, pts: g.pts.flatMap((v) => [v - advance, v + advance]) });
}
const icons = Object.fromEntries(
  Object.entries(templates.icons).map(([name, [w, h, s]]) => {
    let a = unpack(s),
      p = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let k = (y * w + x) * 3;
        p.push([(y * 1920 + x) * 4, a[k], a[k + 1], a[k + 2]]);
      }
    return [name, { w, h, a, p }];
  }),
);
function scan(pix, full, dead = [], live = false) {
  const top = full ? 540 : 0,
    white = new Uint8Array(pix.length / 4);
  for (let p = 0; p < white.length; p++) {
    let i = 4 * p;
    white[p] = Math.min(pix[i], pix[i + 1], pix[i + 2]) >= 201 ? 1 : 0;
  }
  function digit(x, y, die = false) {
    let count = 0,
      gold = 0,
      ring = 0;
    for (let j = -22; j <= 22; j++)
      for (let i = -25; i <= 25; i++) {
        let q = (top + y + j) * 1920 + x + i,
          k = q * 4,
          d = i * i + j * j;
        if (d >= 420 && d <= 660) {
          ring++;
          if (pix[k] > pix[k + 1] && pix[k + 1] > pix[k + 2] + 9 && pix[k] > pix[k + 2] + 28) gold++;
        }
        if (Math.abs(i) < (die ? 12 : 21) && Math.abs(j) < (die ? 13 : 16)) count += white[q];
      }
    let best = Array(17).fill(0);
    if (count > 44 && gold / ring > (die ? 0.35 : 0.48))
      for (let g of glyphs) {
        if (!die && g.n > (x === 677 ? 11 : x === 887 ? 10 : 12)) continue;
        if (die ? g.height > 26 : g.height < 24 || !g.n || g.n > 15) continue;
        for (let dy = -4; dy <= 4; dy++)
          for (let dx = -5; dx <= 5; dx++) {
            let off = (y + dy + top) * 1920 + x + dx,
              hit = 0;
            for (let j = 0; j < g.pts.length; j++) hit += white[off + g.pts[j]];
            let score = (2 * hit) / (count + g.pts.length);
            if (score > best[g.n]) best[g.n] = score;
          }
      }
    let [a, b] = best.map((v, n) => ({ n, v })).sort((a, b) => b.v - a.v);
    return {
      x,
      y,
      value: a.v > 0.62 && a.v - b.v > (!die && a.n === 12 && x === 1097 ? 0.035 : 0.06) ? a.n : null,
      score: +a.v.toFixed(3),
      margin: +(a.v - b.v).toFixed(3),
      ring: +(gold / ring).toFixed(2),
    };
  }
  function find(name, x0, y0, x1, y1, limit = 20, multi = false) {
    const { w, h, p } = icons[name],
      hits = [],
      N = p.length,
      step = Math.floor(N / 17);
    for (let y = y0; y <= y1 - h; y++)
      for (let x = x0; x <= x1 - w; x++) {
        let off = (y * 1920 + x) * 4,
          err = 0;
        for (let j = 0; j < 17; j++) {
          let z = p[j * step],
            i = off + z[0];
          err += Math.abs(pix[i] - z[1]) + Math.abs(pix[i + 1] - z[2]) + Math.abs(pix[i + 2] - z[3]);
          if (err > limit * 75) break;
        }
        if (err > limit * 75) continue;
        err = 0;
        for (let j = 0; j < N; j++) {
          let z = p[j],
            i = off + z[0];
          err += Math.abs(pix[i] - z[1]) + Math.abs(pix[i + 1] - z[2]) + Math.abs(pix[i + 2] - z[3]);
          if (err > limit * N * 3) break;
        }
        if (err <= limit * N * 3) {
          hits.push({ name, x: x + w / 2, y: y + h / 2, error: err / (N * 3) });
          if (hits.length > 256) return [];
        }
      }
    hits.sort((a, b) => a.error - b.error);
    return multi ? hits : hits.slice(0, 1);
  }
  let slots = [677, 887, 1097].map((x, i) => {
    if (dead.includes(i)) return { x, y: 121, value: 0 };
    let ds = [digit(x, 121), digit(x, 80)].sort((a, b) => b.ring - a.ring),
      d = ds[0];
    if (d.ring < 0.48 || d.ring - ds[1].ring < 0.18) return { x, y: null, value: null };
    return d;
  });
  let layout = slots.every((d) => d.y) && slots.filter((d) => d.y === 80).length <= 1;
  if (!layout) slots = slots.map(({ x }) => ({ x, y: null, value: null }));
  let active = layout ? slots.findIndex((d) => d.y === 80) + 1 : null;
  let markers = [];
  if (layout) {
    for (let name of ["回合结束", "对方行动中", "回合结算阶段"])
      markers.push(...find(name, 0, live ? 430 : 0, live ? 208 : 230, top + 135, 20));
    markers.push(...find("出战角色", 1590, top + 200, 1920, top + 470, 22));
  }
  const marker = markers.length === 1 ? markers[0].name : null;
  let phase =
    {
      回合结束: "我方行动标识",
      对方行动中: "对方行动标识",
      回合结算阶段: "结算标识",
      出战角色: "选择出战",
      元素调和: "元素调和",
      退出挑战: "退出挑战",
    }[marker] ?? null;
  if (marker === "回合结束" && (!active || !full)) phase = null;
  let total = layout && marker !== "出战角色" ? digit(80, 118, true) : null;
  let faces = null;
  if (full && phase === "我方行动标识" && total?.value > 0) {
    let hits = Object.keys(icons)
        .filter((n) => n.startsWith("action_"))
        .flatMap((n) => find(n, live ? 1810 : 1690, live ? 130 : 40, 1920, 898, live ? 21 : 17, true))
        .sort((a, b) => a.error - b.error),
      picked = [],
      ambiguous = false;
    for (let z of hits) {
      let h = picked.find((r) => Math.hypot(z.x - r.x, z.y - r.y) < 19);
      if (h) {
        if (h.name !== z.name && z.error - h.error < 5) ambiguous = true;
      } else picked.push(z);
    }
    if (!ambiguous && picked.length === total.value) faces = picked.map((z) => z.name.slice(7));
  }
  let energy = 0,
    blocked = false;
  if (active && faces) {
    let x = slots[active - 1].x;
    const lit = [];
    for (let h of find("满能量", x + 105, 580, x + 198, 780, 17, true))
      if (lit.every((z) => Math.hypot(h.x - z.x, h.y - z.y) > 12)) lit.push(h);
    if (lit.length === 2 && Math.abs(lit[0].x - lit[1].x) < 5 && Math.abs(lit[0].y - lit[1].y) < 55)
      energy = 2;
    if (
      live &&
      [628, 659].every((y) => {
        const lit = (dx, dy) => 4 * ((y + dy) * 1920 + x + 152 + dx);
        return (
          [-3, 0, 3].every((dx) => {
            let k = lit(dx, 0);
            return pix[k] > 245 && pix[k + 1] > 234 && pix[k + 2] > 150;
          }) &&
          [-8, 8].every((dy) => {
            let k = lit(0, dy);
            return pix[k] > 235 && pix[k + 1] > 160 && pix[k + 1] - pix[k + 2] > 37;
          })
        );
      })
    )
      energy = 2;
    blocked = ["角色状态_冻结", "角色状态_冻结2", "角色状态_水泡"].some(
      (n) => find(n, x - 30, 580, x + 195, 810, 18).length > 0,
    );
  }
  return {
    energy,
    blocked,
    layout,
    active: active || null,
    slots,
    phase,
    markers,
    total,
    faces,
    hand: null,
    legal: null,
    control: false,
  };
}
function readPixels(mat, mode) {
  const cv = OpenCvSharp.OpenCvSharp,
    channels = mat.Channels();
  if (mat.Cols !== 1920 || mat.Rows !== 1080 || ![3, 4].includes(channels))
    throw Error("仅支持 1920×1080 BGR/BGRA");
  const p = new Uint8Array(1920 * 1080 * 4);
  function rect(x, y, w, h) {
    const crop = new cv.Mat(mat, new cv.Rect(x, y, w, h));
    let str;
    try {
      str = crop.Dump();
    } finally {
      crop.Dispose();
    }
    let count = 0,
      v = -1,
      pos = (y * 1920 + x) * 4;
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i) - 48;
      if (c >= 0 && c <= 9) {
        v = v < 0 ? c : v * 10 + c;
        continue;
      }
      if (v < 0) continue;
      let ch = count % channels;
      if (ch < 3) p[pos + 2 - ch] = v;
      count++;
      v = -1;
      if (ch === channels - 1) {
        pos += 4;
        if (count % (w * channels) === 0) pos += 4 * (1920 - w);
      }
    }
    if (count !== w * h * channels) throw Error("图像格式不匹配");
  }
  if (mode === "role") {
    rect(635, 680, 650, 150);
    return p;
  }
  if (mode === "mask") {
    rect(528, 310, 864, 440);
    return p;
  }
  if (mode === "open") {
    rect(245, 360, 1430, 295);
    return p;
  }
  if (mode === "expand") {
    rect(70, 817, 1820, 230);
    return p;
  }
  rect(635, 811, 650, 12);
  rect(0, 430, 208, 265);
  rect(635, 580, 650, 231);
  rect(1810, 130, 110, 768);
  rect(1550, 898, 355, 122);
  rect(1320, 660, 215, 185);
  return p;
}
function signature(p, x, y, w, h) {
  let values = [];
  for (let j = y; j < y + h; j += 3)
    for (let i = x; i < x + w; i += 3) {
      let z = 4 * (1920 * j + i);
      values.push((p[z] + 2 * p[z + 1] + p[z + 2]) >> 2);
    }
  return values;
}
function dist(a, b) {
  return a.reduce((v, x, i) => v + Math.abs(x - b[i]), 0) / a.length;
}
// JS port of league05/policy.rs and league10/special.rs (sustain).
const fullArt = templates.art.map(([id, data]) => [id, unpack(data)]);
function matchArt(pix, x, y, w, end = 21) {
  const sample = [];
  for (let j = 5; j < end; j++)
    for (let i = 2; i < 14; i++) {
      const u = Math.round(x + ((i + 0.5) / 16 - 0.5) * w),
        v = Math.round(y + ((j + 0.5) * w) / 15.75);
      let r = 0,
        g = 0,
        b = 0;
      for (let dy = -5; dy <= 5; dy += 2)
        for (let dx = -5; dx <= 5; dx += 2) {
          const k = 4 * ((v + dy) * 1920 + u + dx);
          r += pix[k];
          g += pix[k + 1];
          b += pix[k + 2];
        }
      sample.push(r / 36, g / 36, b / 36);
    }
  let best = Infinity,
    next = Infinity,
    id = null;
  for (const [n, key] of fullArt) {
    let score = 0;
    for (let i = 0; i < sample.length; i++) score += Math.abs(sample[i] - key[i]);
    score /= sample.length;
    if (score < best) {
      next = best;
      best = score;
      id = n;
    } else if (score < next) next = score;
  }
  return best < 19 && next - best > 6 ? { id, x, score: best, y: Math.round(y + w * 0.66) } : null;
}
function opening14(pix) {
  for (const [step, y, w] of [
    [288, 364, 205],
    [245, 308, 210],
  ]) {
    const cards = [-2, -1, 0, 1, 2].map((i) => matchArt(pix, 960 + i * step, y, w));
    if (
      cards.every(
        (c) =>
          c && cards.filter((t) => t?.id === c.id).length <= model.cards.filter((n) => n === c.id).length,
      )
    )
      return cards;
  }
  return [];
}
// Red, green and blue samples of the exposed part of each card. Never infer a slot from hand size.
const library = templates.cards.map(([id, name, cost, key]) => ({ id, name, cost, rgb: unpack(key) }));
function cardsAt(pix, mode, only) {
  if (mode === "open") return opening14(pix);
  const found = [],
    opening = mode === "open",
    small = mode === "small";
  const widths = opening
    ? [180, 195, 200, 210, 225, 240, 255, 270]
    : small
      ? [167]
      : [180, 190, 200, 210, 220, 230];
  const list = only ? library.filter((c) => c.id === only) : library;
  const sample = small
    ? [
        [2, 12],
        [7, 4],
        [6, 10],
        [3, 8],
        [7, 12],
        [7, 1],
        [2, 9],
        [7, 7],
      ]
    : [
        [10, 5],
        [14, 11],
        [18, 8],
        [8, 8],
        [10, 12],
        [19, 3],
        [15, 6],
        [8, 2],
      ];
  for (const w of widths) {
    const offset = (x, y) =>
      4 * (Math.round(((9 + 6 * y) * w) / 167) * 1920 + Math.round(((9 + 6 * x) * w) / 167));
    const points = sample.map(([x, y]) => [offset(x, y), 3 * (24 * y + x)]),
      check = [];
    for (let row = 1; row < 15; row += 2)
      for (let col = 1; col < (small ? 9 : 22); col += 2)
        if (opening ? col >= 7 && row >= 3 : col >= 6 || row >= 8)
          check.push([offset(col, row), 3 * (24 * row + col)]);
    function err(base, pts, key, cut) {
      let sum = 0;
      for (let i = 0; i < pts.length; i++) {
        const j = base + pts[i][0],
          k = pts[i][1];
        sum +=
          Math.abs(pix[j] - key[k]) + Math.abs(pix[j + 1] - key[k + 1]) + Math.abs(pix[j + 2] - key[k + 2]);
        if (sum > cut) return Infinity;
      }
      return sum / (pts.length * 3);
    }
    for (
      let y = opening ? 212 : small ? 970 : 667;
      y <= (opening ? 465 : small ? 982 : 938);
      y += small ? 2 : 4
    )
      for (
        let x = opening ? 120 : small ? 300 : 80;
        x < (opening ? 1700 : small ? 1490 : 1650);
        x += small ? 1 : 4
      ) {
        const base = 4 * (1920 * y + x);
        for (let c of list) {
          if (err(base, points, c.rgb, points.length * 117) > 39) continue;
          if (err(base, check, c.rgb, check.length * 102) > 34) continue;
          let error = 0;
          for (const [j, k] of check) {
            let u = 0,
              v = 0,
              t = 0;
            for (let row = -3; row < 3; row++)
              for (let col = -3; col < 3; col++) {
                const a = base + j + 4 * (row * 1920 + col);
                u += pix[a];
                v += pix[a + 1];
                t += pix[a + 2];
              }
            error +=
              Math.abs(u / 36 - c.rgb[k]) + Math.abs(v / 36 - c.rgb[k + 1]) + Math.abs(t / 36 - c.rgb[k + 2]);
            if (error > check.length * 54) break;
          }
          const score = error / (check.length * 3);
          if (score <= 18) found.push({ id: c.id, x, y, w, score });
          if (found.length > 1800) return [];
        }
      }
  }
  const out = [];
  for (const c of found.sort((a, b) => a.score - b.score)) {
    if (
      out.some((r) => Math.abs(r.x - c.x) < 55) ||
      found.some((r) => r.id !== c.id && Math.abs(r.x - c.x) < 55 && r.score < c.score + 5)
    )
      continue;
    if (c.score > 15) continue;
    out.push(c);
  }
  out.sort((a, b) => a.x - b.x);
  if (
    out.length > 10 ||
    out.some((c) => out.filter((q) => c.id === q.id).length > model.cards.filter((id) => id === c.id).length)
  )
    return [];
  if (
    opening &&
    (out.length !== 5 ||
      out.some((c, i) => Math.abs(c.y - out[0].y) > 15 || (i && c.x - out[i - 1].x < 155)) ||
      Math.abs(out[2].x + out[2].w / 2 - 960) > 50)
  )
    return [];
  return out.map((c) => ({
    id: c.id,
    x: Math.round(c.x + (small ? 30 : c.w / 2)),
    y: Math.round(c.y + (small ? 60 : c.w * 0.65)),
  }));
}
function orderedDice(dice) {
  const rows = [dice.filter((q) => q.y < 540), dice.filter((q) => q.y >= 540)];
  if (
    dice.some((q) => ![...els, "omni", "dendro", "hydro", "pyro", "electro"].includes(q.name)) ||
    dice.length !== 8 ||
    rows.some((row) => row.length !== 4)
  )
    return null;
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    if (
      row.some(
        (q, i) =>
          q.x < 120 ||
          q.x > 1800 ||
          q.y < 100 ||
          q.y > 890 ||
          Math.abs(q.y - row[0].y) > 85 ||
          (i && q.x - row[i - 1].x < 105),
      )
    )
      return null;
  }
  if (rows[1].some((q, i) => q.y - rows[0][i].y < 105 || Math.abs(q.x - rows[0][i].x) > 150)) return null;
  return rows.flat();
}
function board(p, dead, pick, taken, live = false) {
  const r = scan(p, true, dead, live),
    hp = r.slots.map((x) => x.value),
    active = r.active ? r.active - 1 : null;
  if (
    typeof trace14 === "function" &&
    r.layout &&
    (!r.faces || hp.includes(null)) &&
    r.phase !== "对方行动标识"
  )
    trace14("观测 " + JSON.stringify([r.phase, hp, r.total?.value, r.total?.score, r.faces?.length]));
  if (!r.layout || hp.some((h, i) => h === null || h > maxHp[i] || (h === 0 && !dead.includes(i))))
    return { phase: "unknown" };
  if (
    (pick || (taken && dead.length)) &&
    hp.some((h) => h > 0) &&
    !r.markers.some((q) => ["退出挑战", "元素调和"].includes(q.name))
  )
    return { phase: "pick", hp, active: null };
  if (r.phase === "对方行动标识" || r.phase === "结算标识") return { phase: "wait", hp, active };
  if (r.phase !== "我方行动标识" || active === null || r.total?.value == null) return { phase: "unknown" };
  const count = r.total.value,
    faces = count === 0 ? [] : r.faces;
  if (!faces) return { phase: "unknown" };
  return {
    phase: "turn",
    active,
    hp,
    count,
    faces: faces.sort(),
    energy: r.energy,
    blocked: r.blocked,
    cards: live ? [] : cardsAt(p, "small"),
    end: r.markers[0],
  };
}
// Gold selection in the center of a character, raised or at rest.
function markedRole(p) {
  const marked = centers.flatMap((x, i) =>
    [734, 776].some((y) => {
      let n = 0;
      for (let v = y - 42; v < y + 42; v += 2)
        for (let u = x - 42; u < x + 42; u += 2) {
          let j = 4 * (1920 * v + u);
          if (p[j] > 235 && p[j + 1] > 145 && p[j + 1] < 227 && p[j + 2] < 120) n++;
        }
      return n > 155;
    })
      ? [i]
      : [],
  );
  return marked.length === 1 ? marked[0] : marked.length ? -2 : -1;
}
function cardDialog(title, label, marked, id) {
  const card = library.find((c) => c.id === id);
  if (!card) return { phase: "unknown" };
  const target = id < 320000 || Math.floor(id / 1000) === 333;
  const prompt =
    title.includes(card.name) ||
    (target && /选择.*角色/.test(title) && (id < 320000 ? /装备/.test(title) : /料理/.test(title)));
  if (!prompt || marked === -2) return { phase: "unknown" };
  if (target && marked === -1 && !label) return { phase: "target", id };
  if ((target ? marked >= 0 : marked === -1) && /^(确定|打出手牌)$/.test(label))
    return { phase: "play", id, marked, confirm: { x: 960, y: 948 } };
  return { phase: "unknown" };
}

function fan14(pix) {
  const hits = [];
  for (let x = 171; x < 1810; x += 5)
    for (const y of [775, 807]) {
      const h = matchArt(pix, x, y, 184, 16);
      if (h) hits.push(h);
    }
  const out = [];
  for (const h of hits.sort((a, b) => a.score - b.score))
    if (out.every((q) => Math.abs(h.x - q.x) > 115)) out.push(h);
  return out.sort((a, b) => a.x - b.x).map(({ id, x, y }) => ({ id, x, y }));
}
function rerollMask(p) {
  let mask = 0;
  for (let i = 0; i < 8; i++) {
    const x = 624 + 224 * (i % 4),
      y = i < 4 ? 406 : 654;
    let n = 0;
    for (let dy = -94; dy <= 94; dy += 2)
      for (let dx = -94; dx <= 94; dx += 2) {
        if (dx * dx + dy * dy <= 4225) continue;
        const k = 4 * ((y + dy) * 1920 + x + dx);
        if (p[k] > 238 && p[k + 1] > 223 && p[k + 2] > 151) n++;
      }
    if (n > 180) mask |= 1 << i;
    else if (n > 65) return -1;
  }
  return mask;
}
// Only used on the OCR-confirmed 1920x1080 reroll panel. Include the bright animated faces.
function rollColors(p) {
  const refs = {
    anemo: [
      [88, 231, 176],
      [125, 240, 190],
    ],
    cryo: [[150, 243, 245]],
    dendro: [[151, 240, 40]],
    electro: [[222, 111, 248]],
    geo: [[249, 222, 78]],
    hydro: [
      [128, 157, 245],
      [179, 200, 242],
    ],
    omni: [
      [237, 177, 245],
      [248, 211, 238],
      [249, 231, 202],
    ],
    pyro: [[254, 174, 76]],
  };
  const dice = [];
  for (let i = 0; i < 8; i++) {
    const x = 624 + 224 * (i % 4),
      y = i < 4 ? 406 : 654;
    let r = 0,
      g = 0,
      b = 0;
    for (let v = y - 15; v < y + 15; v++)
      for (let u = x - 15; u < x + 15; u++) {
        const k = 4 * (v * 1920 + u);
        r += p[k];
        g += p[k + 1];
        b += p[k + 2];
      }
    const [a, z] = Object.entries(refs)
      .map(([name, keys]) => ({
        name,
        d: Math.min(...keys.map(([R, G, B]) => Math.hypot(R - r / 900, G - g / 900, B - b / 900))),
      }))
      .sort((a, b) => a.d - b.d);
    if (a.d > 34 || z.d - a.d < 10) return null;
    dice.push({ name: a.name, x, y });
  }
  return orderedDice(dice);
}
function switchPanel(title, label, marked) {
  if (!title.includes("切换为出战角色") || !label.includes("切换角色") || ![0, 1, 2].includes(marked))
    return { phase: "unknown" };
  return { phase: "switchDialog", marked, confirm: { x: 1820, y: 960 } };
}

const resources = new Map();
function hits(r, name, x, y, w, h, threshold = 0.85, multi = false) {
  if (!resources.has(name)) {
    const img = file.ReadImageMatSync("Assets/RecognitionObject/" + name + ".png");
    if (img.Empty()) throw Error("缺少图片 " + name);
    resources.set(name, { img, ro: RecognitionObject.TemplateMatch(img) });
  }
  const { ro } = resources.get(name),
    crop = r.DeriveCrop(x, y, w, h);
  try {
    ro.Threshold = threshold;
    ro.MaxMatchCount = 12;
    if (!multi) {
      const z = crop.Find(ro);
      try {
        return z.Width
          ? { x: Math.round(x + z.X + z.Width / 2), y: Math.round(y + z.Y + z.Height / 2) }
          : null;
      } finally {
        z.Dispose();
      }
    }
    const list = crop.FindMulti(ro),
      points = [];
    for (let i = 0; i < list.Count; i++) {
      const z = list[i];
      try {
        points.push({ x: Math.round(x + z.X + z.Width / 2), y: Math.round(y + z.Y + z.Height / 2) });
      } finally {
        z.Dispose();
      }
    }
    return points;
  } finally {
    crop.Dispose();
  }
}
function regionText(r, x, y, w, h) {
  const lines = r.FindMulti(RecognitionObject.Ocr(x, y, w, h));
  let text = "";
  for (let i = 0; i < lines.Count; i++) {
    const z = lines[i];
    try {
      text += z.Text;
    } finally {
      z.Dispose();
    }
  }
  return text.replace(/\s/g, "");
}
function mulliganTitle(r) {
  if (hits(r, "initial", 760, 125, 400, 145, 0.85)) return true;
  const text = regionText(r, 100, 15, 1720, 300);
  return /初始手牌|替换.*手牌|起始手牌|选择.*手牌|手牌.*替换/.test(text.replace(/\s/g, ""));
}
function observe(mode = "scan", only = null) {
  const r = captureGameRegion();
  try {
    const m = r.SrcMat;
    if (m.Cols !== 1920 || m.Rows !== 1080) throw Error("需要 1920×1080");
    const hit = (...args) => hits(r, ...args);
    if (hit("exit", 0, 540, 960, 540)) return { phase: "over" };
    if (hit("warning", 960, 0, 960, 1080)) return { phase: "blocked" };
    if (mode === "pickConfirm" && hit("pick", 1590, 758, 330, 224))
      return { phase: "pickConfirm", marked: markedRole(readPixels(m, "role")), ready: true };
    if (mode === "mask") {
      const confirm = hit("confirm", 740, 850, 440, 190, 0.85);
      if (confirm && regionText(r, 700, 120, 520, 160).includes("重投"))
        return { phase: "mask", mask: rerollMask(readPixels(m, "mask")), confirm };
      return { phase: "unknown" };
    }
    if (mode === "switchDialog")
      return switchPanel(
        regionText(r, 685, 495, 555, 88),
        regionText(r, 1705, 818, 215, 90),
        markedRole(readPixels(m, "role")),
      );
    if (mode === "cardDialog")
      return cardDialog(
        regionText(r, 480, 497, 960, 84),
        regionText(r, 890, 917, 210, 64),
        markedRole(readPixels(m, "role")),
        only,
      );
    if (mode === "endDialog") {
      const label = regionText(r, 199, 496, 294, 88);
      const title = /回合结束|结束回合/.test(label) ? "" : regionText(r, 163, 472, 370, 136);
      if (/回合结束|结束回合/.test(label) || /回合结束|结束回合/.test(title)) {
        // The timed button says 回合结束. confirm.png is the unrelated 确定 label.
        const confirm = hit("roundEnd", 210, 480, 270, 120, 0.86);
        if (confirm && near(confirm, { x: 343, y: 540 }, 30)) return { phase: "endDialog", confirm };
        return { phase: "unknown" };
      }
    }
    if (mode === "skillDialog") {
      const t = regionText(r, 49, 95, 360, 177);
      const actions = [
        ["普通攻击", "西风剑术·宗室"],
        ["元素战技", "冰潮的涡旋"],
        ["元素爆发", "凝浪之光剑"],
      ].flatMap((names, i) => (names.some((n) => t.includes(n)) ? [i + 3] : []));
      if (actions.length > 1) return { phase: "unknown" };
      if (actions.length === 1) return { phase: "skillDialog", action: actions[0] };
    }
    const tune = hit("tune", 0, 540, 1920, 540, 0.9);
    if (tune) return { phase: "tune", confirm: tune };
    const confirm = hit("confirm", 0, 650, 1920, 430, 0.87);
    if (confirm) {
      if (mode === "mulligan")
        return near(confirm, { x: 960, y: 948 }, 55) && mulliganTitle(r)
          ? { phase: "mulligan", cards: [], confirm }
          : { phase: "unknown" };
      if (mode === "scan" && near(confirm, { x: 960, y: 948 }, 55) && mulliganTitle(r)) {
        const cards = cardsAt(readPixels(m, "open"), "open");
        return cards.length === 5 ? { phase: "mulligan", cards, confirm } : { phase: "unknown" };
      }
      const dice = orderedDice(
        ["anemo", "cryo", "geo", "hydro", "dendro", "pyro", "electro", "omni"].flatMap((name) =>
          hit("roll_" + name, 80, 70, 1760, 855, 0.8, true).map((q) => ({ ...q, name })),
        ),
      );
      if (dice) return { phase: "roll", dice, confirm };
      if (
        mode === "scan" &&
        near(confirm, { x: 960, y: 948 }, 60) &&
        regionText(r, 700, 120, 520, 160).includes("重投")
      ) {
        const fallback = rollColors(readPixels(m, "mask"));
        return fallback ? { phase: "roll", dice: fallback, confirm } : { phase: "unknown" };
      }
      return { phase: "modal", confirm };
    }
    if (mode === "expand" || mode === "fan") {
      const cards = fan14(readPixels(m, "expand"));
      return { phase: "expand", cards: only ? cards.filter((c) => c.id === only) : cards };
    }
    const pick = hit("pick", 960, 540, 960, 540),
      taken = hit("death", 0, 0, 1920, 1080);
    const dead = hit("dead", 635, 570, 650, 385, 0.82, true)
      .map((z) => centers.findIndex((x) => Math.abs(x - z.x) < 96))
      .filter((i) => i >= 0);
    const p = readPixels(m, "board"),
      b = board(p, dead, pick, taken, true);
    if (b.phase === "turn") b.cards = [];
    if (b.phase === "pick") {
      b.marked = markedRole(p);
      b.ready = !!pick;
    }
    if (["preview", "scan", "skillDialog", "endDialog"].includes(mode)) {
      b.buttons = [1620, 1720, 1820].map((x) => signature(p, x - 44, 916, 88, 88));
      b.panel = signature(p, 1320, 660, 215, 185);
      b.edge = signature(p, 5, 340, 200, 320);
    }
    return b;
  } finally {
    r.Dispose();
  }
}

// Only player-facing messages go to the BetterGI window. Keep the raw trace for replay.
function near(p, q, r = 10) {
  return !!p && !!q && Math.hypot(p.x - q.x, p.y - q.y) <= r;
}
function isOpening() {
  const r = captureGameRegion();
  try {
    if (r.SrcMat.Cols !== 1920 || r.SrcMat.Rows !== 1080) throw Error("需要 1920×1080");
    const title = hits(r, "initial", 760, 125, 400, 145, 0.85);
    const button = hits(r, "confirm", 740, 850, 440, 190, 0.85);
    return near(title, { x: 960, y: 198 }, 40) && near(button, { x: 960, y: 948 }, 55);
  } finally {
    r.Dispose();
  }
}
export {
  resources,
  hits,
  near,
  observe,
  isOpening,
  dist,
  library,
  board,
  cardDialog,
  orderedDice,
  switchPanel,
};
