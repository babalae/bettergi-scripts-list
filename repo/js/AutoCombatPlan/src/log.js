/**
 * log.js — 统一日志：按模块名加前缀，BGI 日志里能一眼看出是哪一块。
 * 对外从 createLogger() 进。
 */

/**
 * 生成带模块名前缀的日志器。
 * @param {string} name 模块名，如「自动战斗」「树脂读取」
 * @returns {{info: (message: string) => void, warn: (message: string) => void, error: (message: string) => void}}
 *   info / warn / error 各收一行文本，输出时前置 `[name] `
 */
export function createLogger(name) {
  const prefix = `[${name}] `;
  return {
    info: (message) => log.info(prefix + message),
    warn: (message) => log.warn(prefix + message),
    error: (message) => log.error(prefix + message),
  };
}
