/**
 * routes.js — 面板消息路由
 *
 * 单元顺序：
 *   分发       route              url → 处理函数
 *   首屏       init               配置 + 账号表 + 主题 + 页头信息 + 下拉候选 + 卡片候选
 *   账号读取   loadAccount        读一个账号与它的本轮已打列表
 *   账号新建   createAccountRoute 新建一份账号文件
 *   账号保存   saveAccountRoute   只把队伍三格、活动日四段、轮换与角色养成材料写回
 *   数据库读取 databaseLoad       读 assets/options.json
 *   数据库保存 databaseSave       只写两份清单与秘境库
 *   版本保存   savePanelRoute     只把选中的版本写回 config/_global.json
 *   关窗       closePanel         收掉遮罩
 *   今日       today              页头的日期与星期
 */

import {
  createAccount,
  listAccounts,
  listFightStrategies,
  readAccount,
  readCardSources,
  readDatabase,
  readGlobal,
  readPlayed,
  readTheme,
  saveAccount,
  saveDatabase,
  saveVersion
} from "./store.js";
import { closeAll } from "./bridge.js";

// =====  分发  =====
// 职责：把一条请求交给对应处理函数
// 返回：回包对象
// 边界：不参与窗口收发，异常收成 { ok:false, msg }
/**
 * 分发一条请求
 * @//param/{string} url 请求地址
 * @//param/{object} data 请求数据
 * @//returns/{object} 处理函数的回包；未知地址与异常都收成 `{ ok:false, msg }`
 */
export function route(url, data) {
  const hit = ROUTES[url];
  if (!hit) return { ok: false, msg: `未知请求：${url}` };
  try {
    return hit(data || {});
  } catch (e) {
    return { ok: false, msg: String((e && e.message) || e) };
  }
}

const ROUTES = {
  "/panel/init": init,
  "/account/load": loadAccount,
  "/account/create": createAccountRoute,
  "/account/save": saveAccountRoute,
  "/database/load": databaseLoad,
  "/database/save": databaseSave,
  "/panel/save": savePanelRoute,
  "/panel/close": closePanel
};

// =====  首屏  =====
// 职责：回配置、账号表、主题、下拉候选、卡片候选与页头信息
// 返回：{ ok, data, meta }
// 边界：不写盘，页面结构由 pages/*.vue 决定
function init() {
  const global = readGlobal();
  return {
    ok: true,
    data: {
      global,
      accounts: listAccounts(),
      theme: readTheme(global),
      sources: { fightStrategies: listFightStrategies() },
      cardSources: readCardSources()
    },
    meta: { today: today() }
  };
}

// =====  账号读取  =====
// 职责：读一个账号与它的本轮已打列表
// 返回：{ ok, cfg, played }
// 边界：只读不写；`played` 来自 `.state.json`，null 表示这个号还没运行过
function loadAccount(data) {
  const uid = String(data?.uid || "");
  if (!uid) return { ok: false, msg: "没有指定要读取的账号" };
  return { ok: true, cfg: readAccount(uid), played: readPlayed(uid) };
}

// =====  账号新建  =====
// 职责：新建一份最小账号文件
// 返回：{ ok, msg, account }
// 边界：只写 uid 与 name；已有同名文件就拒绝
function createAccountRoute(data) {
  const { uid, name } = data ?? {};
  const { path, account } = createAccount(uid, name);
  log.info(`账号 ${account.uid} 已新建：${path}`);
  return { ok: true, msg: `已新建账号 ${account.uid}`, account };
}

// =====  账号保存  =====
// 职责：把队伍三格、活动日四段、轮换、角色材料养成、其他与培养计划写回一个账号
// 返回：{ ok, msg }
// 边界：只替换这些键，其余字段读盘后原样保留
function saveAccountRoute(data) {
  const { uid, teams, rotation, materials, activity, other, plan } = data ?? {};
  const path = saveAccount(uid, teams, rotation, materials, activity, other, plan);
  log.info(`账号 ${uid} 已保存（队伍 / 活动日 / 轮换 / 角色材料养成 / 其他 / 培养计划）：${path}`);
  return { ok: true, msg: `已保存账号 ${uid}` };
}

// =====  数据库读取  =====
// 职责：读数据库页的三份数据
// 返回：{ ok, database }
// 边界：只读 assets/options.json，不写盘
function databaseLoad() {
  return { ok: true, database: readDatabase() };
}

// =====  数据库保存  =====
// 职责：把两份清单与秘境库写回同一份文件
// 返回：{ ok, msg }
// 边界：只动 assets/options.json，不参与账号与全局配置
function databaseSave(data) {
  const { options, domains } = data ?? {};
  const path = saveDatabase(options, domains);
  log.info(`数据库已保存：${path}`);
  return { ok: true, msg: "数据库已保存" };
}

// =====  版本保存  =====
// 职责：只把当前选中的那个版本写回磁盘，其它版本不动
// 返回：{ ok, msg }
// 边界：不做逐字段校验（形状在 store.saveVersion 里把关）
function savePanelRoute(data) {
  const { key, version, activeVersion, theme } = data ?? {};
  const path = saveVersion(key, version, activeVersion, theme);
  log.info(`版本 ${key} 已保存：${path}`);
  return { ok: true, msg: `已保存版本 ${key}` };
}

// =====  关窗  =====
// 职责：收掉遮罩窗口
// 返回：{ ok }
// 边界：不写盘
function closePanel() {
  closeAll();
  return { ok: true };
}

// =====  今日  =====
// 职责：给出面板页头要显示的今日信息
// 返回：{ date, weekday }
// 边界：不读配置、不判定日型
function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()];
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    weekday: week
  };
}
