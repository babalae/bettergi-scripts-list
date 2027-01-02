/**
 * log.js — 统一日志：区段分割 + 行内短标签。
 * 对外从 section() / createLogger() 进。
 */

/**
 * 输出区段分割行，标记当前处在主链 / 日型 / 收尾哪一段。
 * @param {string} name 区段名，如「主链」「盛材移涌」「收尾」
 * @returns {void}
 */
export function section(name) {
  log.info(`── ${name} ──`);
}

/**
 * 生成按调用处自带短标签的日志器；也可传模块名作为固定前缀。
 * @param {string} [name] 模块名，传入时每条日志前置 `[name] `；不传则不加前缀
 * @returns {{info: (message: string) => void, warn: (message: string) => void, error: (message: string) => void}}
 *   info / warn / error 各收一行文本
 */
export function createLogger(name = "") {
  const prefix = name ? `[${name}] ` : "";
  return {
    info: (message) => log.info(prefix + message),
    warn: (message) => log.warn(prefix + message),
    error: (message) => log.error(prefix + message),
  };
}
