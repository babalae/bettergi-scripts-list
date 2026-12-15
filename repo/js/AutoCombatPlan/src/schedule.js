/**
 * schedule.js — 材料本折算：材料在副本里的组号，以及这个材料今天能不能打。
 * 对外从 pick() 进；只有材料本（Materials / material）会走这里，其他副本不调。
 */

/**
 * 材料在副本里的组号，以及今天能不能打。
 * @param {object} options 数据库原样，只读 `domains[].groups` 与 `groupDays`
 * @param {string} domain 材料本名，取自配置的 `domain`
 * @param {string} material 材料名，必须在这个本的 `groups` 里
 * @param {object} day `gameclock.resolveDay()` 的返回值，读 `allOpen` 与 `today.index`
 * @returns {{group: "1" | "2" | "3", canRun: boolean}}
 *   `canRun` 按盛材期 → 限时全开 → 周日 → 组号顺序判
 */
export function pick(options, domain, material, day) {
  const found = options.domains.find((d) => d.name === domain);
  const group = Object.keys(found.groups).find((key) => found.groups[key] === material);
  const canRun = day.allOpen
    || day.today.index === 0
    || options.groupDays[group].includes(day.today.index);
  return { group, canRun };
}
