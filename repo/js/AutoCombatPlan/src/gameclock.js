/**
 * gameclock.js — 游戏日（04:00 换日）与当日日型：按当前时刻选定版本，给出日型、双倍次数、全开与三场 BOSS。
 * 对外从 resolveDay() 进。
 */

// =====  常量  =====

/** 换日点：04:00 前算前一天；移涌与双倍也在这个点开关 */
const DAY_START_HOUR = 4;

/** 版本官方 11:00 开、结束日 06:00 关；开服可能提前，按 10:00 起判 */
const VERSION_ON_HOUR = 10;
const VERSION_OFF_HOUR = 6;

/** 幽境 10:00 开、04:00 关 */
const STYGIAN_ON_HOUR = 10;

/** 限时全开：首期跟版本开服同一起点（官方 11:00，提前按 10:00 认），二期 18:00 开；关都在 04:00 */
const OPEN_FIRST_ON_HOUR = 10;
const OPEN_SECOND_ON_HOUR = 18;

// =====  入口  =====

/**
 * 按当前时刻选定版本并判定日型。
 * @param {object} snapshot 运行快照，只读 `global.versions`
 * @param {Date} [now] 当前时刻，测试注入用；省略取本机时间
 * @returns {{today: {date: string, index: number}, version: string, dayType: string, allOpen: boolean, rounds: number, bosses: string[]}}
 *   `today.date` 是游戏日 `YYYY-MM-DD`，`today.index` 是 0 周日 … 6 周六；
 *   `dayType` 为 leyline / material / artifact / stygian / normal；`rounds` 幽境与普通日为 0；
 *   `bosses` 为第 1 / 2 / 3 场 BOSS 名，空串 = 那场不打
 * @throws {Error} 当前时刻不在任何版本期内
 */
export function resolveDay(snapshot, now = new Date()) {
  const today = gameToday(now);
  const versions = snapshot.global.versions;

  const version = Object.keys(versions).find((key) => {
    const spans = versions[key].periods;
    return spans && inPeriods(spans, now, VERSION_ON_HOUR, VERSION_OFF_HOUR);
  });
  if (!version) throw new Error(`今天不在任何版本期内：${today.date}`);
  const config = versions[version];

  const doubles = config.doubles;
  const leyline = doubles.leyline ? hit(doubles.leyline, now, DAY_START_HOUR, DAY_START_HOUR) : false;
  const weapon = doubles.weapon ? hit(doubles.weapon, now, DAY_START_HOUR, DAY_START_HOUR) : false;
  const talent = doubles.talent ? hit(doubles.talent, now, DAY_START_HOUR, DAY_START_HOUR) : false;
  const artifact = doubles.artifact ? hit(doubles.artifact, now, DAY_START_HOUR, DAY_START_HOUR) : false;
  const openPeriod = config.open.periods ? openHit(config.open.periods, now, config.periods[0].from) : false;
  // 盛材期武器 / 天赋命中即材料本全开，限时全开另算
  const allOpen = weapon || talent || openPeriod;

  // 活动日不重叠，先后只为取值确定
  let dayType = "normal";
  let rounds = 0;
  if (leyline) {
    dayType = "leyline";
    rounds = doubles.leyline.rounds;
  } else if (weapon || talent) {
    dayType = "material";
    rounds = (weapon ? doubles.weapon : doubles.talent).rounds;
  } else if (artifact) {
    dayType = "artifact";
    rounds = doubles.artifact.rounds;
  } else if (hit(config.stygian, now, STYGIAN_ON_HOUR, DAY_START_HOUR)) {
    dayType = "stygian";
  }

  const bosses = config.stygian.bosses;
  return { today, version, dayType, allOpen, rounds, bosses: [bosses.first, bosses.second, bosses.third] };
}

// =====  游戏日  =====

/** 游戏日：把时钟往回拨 4 小时再取日期，04:00 之前自然落到前一天 */
function gameToday(now) {
  const d = new Date(now.getTime() - DAY_START_HOUR * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    index: d.getDay(),
  };
}

// =====  时刻  =====

/** 日期 + 小时 → 本地时刻 */
function atHour(day, hour) {
  const d = new Date(`${day}T00:00:00`);
  d.setHours(hour);
  return d;
}

/** 当前时刻落在任意一段内：from 当天 onHour 起，到 to 当天 offHour 止（右端不含） */
function inPeriods(spans, now, onHour, offHour) {
  return spans.some((p) => now >= atHour(p.from, onHour) && now < atHour(p.to, offHour));
}

/** 开是前提；勾了「禁用日期判定」不看日期；没有 periods 段 = 不限日期。互斥由面板保证，这里不判 */
function hit(slot, now, onHour, offHour) {
  if (slot.enabled !== true) return false;
  if (slot.daily === true) return true;
  return !slot.periods || inPeriods(slot.periods, now, onHour, offHour);
}

/**
 * 限时全开：首期跟版本开服同一起点（官方 11:00，开服可能提前，按 10:00 认），二期 18:00 开，关闭都在 04:00。
 * 开点按「段首日 = 版本起始日」认首期：没勾的段已被读盘剔掉，段位不可靠。
 */
function openHit(spans, now, versionFrom) {
  return spans.some((p) => {
    const onHour = p.from === versionFrom ? OPEN_FIRST_ON_HOUR : OPEN_SECOND_ON_HOUR;
    return now >= atHour(p.from, onHour) && now < atHour(p.to, DAY_START_HOUR);
  });
}
