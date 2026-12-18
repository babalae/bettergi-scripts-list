/**
 * config.js — 执行端唯一读盘处：四份 json → 运行快照；收尾写 played。
 * 对外从 loadSnapshot() / savePlayed() 进；存在校验、去空、补缺省都在这里一次做完，下游不再校验。
 */

// =====  常量  =====

const CONFIG_DIR = "config";
const GLOBAL_FILE = `${CONFIG_DIR}/_global.json`;
const OPTIONS_FILE = "assets/options.json";
const DOUBLE_IDS = ["leyline", "weapon", "talent", "artifact"];

// =====  读盘入口  =====

/**
 * 读四份 json，返回运行快照 `{ uid, account, global, options, state }`；任一份缺失或读坏抛一行原因。
 * @returns {{uid: string, account: object, global: object, options: object, state: object}}
 */
export function loadSnapshot() {
  const uid = currentUid();
  const account = accountOf(readJson(`${CONFIG_DIR}/${uid}.json`, "账号配置"));
  const state = readState(uid);
  const global = globalOf(readJson(GLOBAL_FILE, "全局配置"));
  const options = readJson(OPTIONS_FILE, "数据库");
  return { uid, account, global, options, state };
}

/**
 * 整份写回本轮已打列表。
 * @param {object[]} played 已打条目，形状同 rotation
 * @returns {string} 写入路径
 */
export function savePlayed(played) {
  const path = `${CONFIG_DIR}/${currentUid()}.state.json`;
  const text = JSON.stringify({ played }, null, 2) + "\n";
  if (file.writeTextSync(path, text, false) === false) {
    throw new Error(`轮换状态写入失败：${path}`);
  }
  return path;
}

// =====  文件  =====

/** settings.uid 为空时账号路径会拼成 config/.json，先在这里拦一次 */
function currentUid() {
  const opt = typeof settings !== "undefined" && settings ? settings : {};
  const uid = String(opt.uid ?? "").trim();
  if (!uid) throw new Error("没有选择账号（settings.uid 为空）");
  return uid;
}

function readJson(path, what) {
  if (file.isFile(path) !== true) throw new Error(`${what}不存在：${path}`);
  let text;
  try {
    text = file.readTextSync(path);
  } catch (e) {
    throw new Error(`${what}读取失败：${path}（${errText(e)}）`);
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`${what}解析失败：${path}（${errText(e)}）`);
  }
  if (!isObject(raw)) throw new Error(`${what}不是对象：${path}`);
  return raw;
}

function errText(e) {
  return e && e.message ? e.message : String(e);
}

function isObject(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

// =====  去空  =====

/** 递归去空：字符串 trim 后为空、null、空数组、空对象一概剔除，0 与 false 保留 */
function clean(v) {
  if (Array.isArray(v)) {
    const out = [];
    for (const item of v) {
      const kept = clean(item);
      if (!isEmpty(kept)) out.push(kept);
    }
    return out;
  }
  if (isObject(v)) {
    const out = {};
    for (const key of Object.keys(v)) {
      const kept = clean(v[key]);
      if (!isEmpty(kept)) out[key] = kept;
    }
    return out;
  }
  if (typeof v === "string") {
    const s = v.trim();
    return s === "" ? null : s;
  }
  return v;
}

function isEmpty(v) {
  return v === null
    || (Array.isArray(v) && v.length === 0)
    || (isObject(v) && Object.keys(v).length === 0);
}

// =====  账号  =====

function accountOf(raw) {
  const a = clean(raw);
  const account = {};
  if (a.name) account.name = a.name;

  const teams = isObject(a.teams) ? { ...a.teams } : {};
  const row = isObject(teams.global) ? teams.global : {};
  teams.global = {
    combat: row.combat ?? "",
    friendship: row.friendship ?? "",
    strategy: row.strategy ?? "",
  };
  account.teams = teams;

  account.rotation = listOf(a.rotation, isRotation);
  account.materials = listOf(a.Materials, (v) => has(v, "kind", "material", "domain"));
  pick(account, "leyline", a.leyline, "type", "country");
  pick(account, "material", a.material, "domain", "material");
  pick(account, "artifact", a.artifact, "domain");
  const sy = isObject(a.stygian) ? a.stygian : {};
  account.stygian = { boss: sy.boss ?? 1, materials: sy.materials ?? false };
  pick(account, "fallback", a.fallback, "domain");
  const sv = isObject(a.salvage) ? a.salvage : {};
  account.salvage = { on: sv.on ?? false, maxStar: sv.maxStar ?? 4 };
  const pl = isObject(a.plan) ? a.plan : {};
  account.plan = { on: pl.on, preference: pl.preference };
  return account;
}

// =====  全局  =====

function globalOf(raw) {
  const g = clean(raw);
  const src = isObject(g.versions) ? g.versions : {};
  const versions = {};
  for (const key of Object.keys(src)) {
    const v = src[key];

    const doubles = {};
    for (const id of DOUBLE_IDS) {
      const slot = v.doubles?.[id];
      if (isObject(slot)) doubles[id] = withPeriods({ ...slot });
    }

    const sy = withPeriods(isObject(v.stygian) ? { ...v.stygian } : {});
    sy.enabled = sy.enabled ?? false;
    const b = isObject(sy.bosses) ? sy.bosses : {};
    sy.bosses = { first: b.first ?? "", second: b.second ?? "", third: b.third ?? "" };

    const op = isObject(v.open) ? { ...v.open } : {};
    versions[key] = {
      ...withPeriods({ periods: v.periods }),
      doubles,
      stygian: sy,
      open: withPeriods(op, (p) => isPeriod(p) && p.enabled === true),
    };
  }
  return { versions };
}

// =====  轮换状态  =====

function readState(uid) {
  const path = `${CONFIG_DIR}/${uid}.state.json`;
  if (file.isFile(path) !== true) return { played: [] };
  return { played: listOf(clean(readJson(path, "轮换状态")).played, isRotation) };
}

// =====  判断  =====

function has(v, ...keys) {
  return isObject(v) && keys.every((k) => !!v[k]);
}

/** 必需键齐全才收这一段；缺一条按没配处理 */
function pick(target, key, src, ...keys) {
  if (has(src, ...keys)) target[key] = src;
}

function listOf(v, success) {
  return Array.isArray(v) ? v.filter(success) : [];
}

/** artifact 只要秘境名；leyline 要花型 + 国家（runLeyline 两样都读） */
function isRotation(v) {
  return v.kind === "artifact" ? has(v, "domain")
    : v.kind === "leyline" && has(v, "type", "country");
}

function isPeriod(v) {
  return has(v, "from", "to");
}

/** 只留 success 通过的段；整段空就不留这个键 */
function withPeriods(obj, success = isPeriod) {
  const periods = listOf(obj.periods, success);
  if (periods.length) obj.periods = periods;
  else delete obj.periods;
  return obj;
}
