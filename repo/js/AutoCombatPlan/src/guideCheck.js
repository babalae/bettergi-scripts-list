/**
 * guideCheck.js — 培养指南检查：判断游戏内提升指南是否有可刷目标。
 *
 * 流程与本体 AutoDomainTask.TrainingGuide（Navigation + ScanGuideDomains 预检）一致：
 *   返回主界面 → F1 打开冒险之证 → 点击左侧「秘境」→ 点击「提升指南」→ 识别无目标提示区
 *   → 未出现提示时执行全屏 OCR，按数据库内炼武 / 精通秘境名匹配（允许 1~2 个 OCR 错字）→ 返回主界面。
 *
 * 对外入口为 checkGuide()：返回 { success, error }，success 为是否存在可刷目标，error 为失败原因。
 */

import { createLogger } from "./log.js";

const actLog = createLogger();

/** 等待与重试，数值取自本体 */
const CONFIG = {
  RETURN_DELAY: 500,     // 回主界面后等待
  OPEN_DELAY: 1200,      // F1 后等待冒险之证展开
  CLICK_RETRY: 12,       // 单次点击的识别次数
  CLICK_INTERVAL: 300,   // 两次识别的间隔
  CLICK_SETTLE: 700,     // 点击后的界面等待
  CHECK_RETRY: 3,        // 无目标提示未命中时的识别次数
  CHECK_INTERVAL: 300,   // 两次识别的间隔
};

/** 点击目标的 OCR 搜索区，比例矩形（x / y / 宽 / 高），取自本体 */
const SECRET_TAB = { x: 0.1, y: 0.2, w: 0.1, h: 0.6 };     // 左侧「秘境」标签
const GUIDE_TAB = { x: 0.2, y: 0.17, w: 0.18, h: 0.15 };    // 「提升指南」入口

/** 无目标提示区，基准 1920×1080：x 880、y 470、宽 600、高 100，取自本体 */
const EMPTY_AREA = { x: 880 / 1920, y: 470 / 1080, w: 600 / 1920, h: 100 / 1080 };


/**
 * 在指定区域内查找文本并点击；去除空白后与目标完全一致视为命中。
 * @param {string} text 要点击的文本
 * @param {{x: number, y: number, w: number, h: number}} area 搜索区（比例矩形）
 * @returns {Promise<boolean>} true = 已点击
 */
async function clickText(text, area) {
  for (let attempt = 0; attempt < CONFIG.CLICK_RETRY; attempt++) {
    let region = null;
    let matches = [];
    try {
      region = captureGameRegion();
      const w = region.width;
      const h = region.height;
      matches = region.findMulti(RecognitionObject.ocr(
        Math.round(w * area.x), Math.round(h * area.y),
        Math.round(w * area.w), Math.round(h * area.h)));
      let hit = null;
      for (const item of matches) {
        if (item.text.replace(/\s/g, "") === text) {
          hit = item;
          break;
        }
      }
      if (hit) {
        hit.click();
        await sleep(CONFIG.CLICK_SETTLE);
        return true;
      }
    } finally {
      for (const item of matches) {
        item.dispose();
      }
      region?.dispose();
    }
    if (attempt < CONFIG.CLICK_RETRY - 1) {
      await sleep(CONFIG.CLICK_INTERVAL);
    }
  }
  return false;
}

/**
 * 在提升指南页的无目标提示区做一次 OCR，返回去掉空白后的文本。
 * 未识别到文字时返回空串。
 * @returns {string}
 */
function readHintText() {
  let region = null;
  let result = null;
  try {
    region = captureGameRegion();
    const w = region.width;
    const h = region.height;
    result = region.find(RecognitionObject.ocr(
      Math.round(w * EMPTY_AREA.x), Math.round(h * EMPTY_AREA.y),
      Math.round(w * EMPTY_AREA.w), Math.round(h * EMPTY_AREA.h)));
    return (result?.text ?? "").replace(/\s/g, "");
  } finally {
    result?.dispose();
    region?.dispose();
  }
}

/**
 * 去除空白并统一「堇色之庭」写法（本体同样修正 菫 / 董 的 OCR 误识别）。
 * @param {string} s
 * @returns {string}
 */
function normalize(s) {
  return String(s).replace(/\s/g, "").replace(/[菫董]色之庭/g, "堇色之庭");
}

/**
 * 从数据库读取培养指南支持的秘境名（炼武 / 精通）。
 * @returns {string[]}
 */
function loadDomainNames() {
  const raw = JSON.parse(file.readTextSync("assets/options.json"));
  return raw.domains
    .filter((d) => d.type === "MasteryDomain" || d.type === "ForgeryDomain")
    .map((d) => normalize(d.name));
}

/**
 * 执行全屏 OCR，返回去除空白后的合并文本。
 * @returns {string}
 */
function ocrAllText() {
  let region = null;
  let items = [];
  try {
    region = captureGameRegion();
    items = region.findMulti(RecognitionObject.ocrThis);
    let text = "";
    for (const item of items) text += normalize(item.text);
    return text;
  } finally {
    for (const item of items) item.dispose();
    region?.dispose();
  }
}

/**
 * OCR 错字容限：3~4 字名称允许 1 个错字，5 字及以上允许 2 个错字。
 * @param {string} name
 * @returns {number}
 */
function maxErrors(name) {
  return name.length >= 5 ? 2 : 1;
}

/**
 * 计算两字符串的编辑距离；等长时等于最少替换字数。
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/**
 * 在 OCR 文本中查找秘境名：先判断完整包含，再以等长窗口计算编辑距离并与容限比较。
 * @param {string} text 去除空白后的全屏文本
 * @param {string[]} names 秘境名
 * @returns {string} 命中的秘境名；未命中返回空串
 */
function matchDomain(text, names) {
  for (const name of names) {
    if (text.includes(name)) return name;
    for (let i = 0; i + name.length <= text.length; i++) {
      const window = text.slice(i, i + name.length);
      if (editDistance(window, name) <= maxErrors(name)) return name;
    }
  }
  return "";
}

/**
 * 培养指南检查：判断提升指南是否存在可刷目标。
 * 识别最多 3 次：任一次检测到「当前暂无可获取的培养素材」即判为不可打；
 * 否则执行全屏 OCR 并在数据库中匹配炼武 / 精通秘境名（按名称长度允许 1~2 个错字），
 * 任一次命中即判为可打，3 次均未命中判为不可打。界面无法打开或点击失败按不可打处理；
 * 返回主界面失败视为卡住，直接抛出。
 *
 * @returns {Promise<{success: boolean, error: string}>}
 *   success 为是否存在可刷目标；error 为失败原因，无目标或成功时为空串
 */
export async function checkGuide() {
  let success = false;
  let error = "";

  await genshin.returnMainUi();
  await sleep(CONFIG.RETURN_DELAY);

  try {
    keyPress("F1");
    await sleep(CONFIG.OPEN_DELAY);

    if (!await clickText("秘境", SECRET_TAB)) {
      throw new Error("未找到左侧「秘境」标签");
    }
    if (!await clickText("提升指南", GUIDE_TAB)) {
      throw new Error("未找到「提升指南」入口");
    }

    const names = loadDomainNames();
    let name = "";
    let empty = false;
    for (let attempt = 0; attempt < CONFIG.CHECK_RETRY; attempt++) {
      const text = readHintText();
      if (text.includes("当前暂无可获取的培养素材")) {
        empty = true;
        break;
      }
      name = matchDomain(ocrAllText(), names);
      if (name) break;
      if (attempt < CONFIG.CHECK_RETRY - 1) await sleep(CONFIG.CHECK_INTERVAL);
    }

    if (empty) {
      actLog.info("[检查] 当前暂无可获取的培养素材");
    } else if (name) {
      success = true;
      actLog.info(`[检查] 提升指南有可刷目标：${name}`);
    } else {
      error = "未识别到炼武 / 精通秘境";
      actLog.warn(`[检查] ${error}`);
    }
  } catch (e) {
    error = e?.message ?? String(e);
    actLog.error(`[检查] 失败，${error}`);
  }

  await genshin.returnMainUi();
  return { success, error };
}
