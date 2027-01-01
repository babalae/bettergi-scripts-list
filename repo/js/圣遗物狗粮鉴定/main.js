/**
 * 圣遗物狗粮鉴定（强化界面浮窗）
 *
 * 用法：在圣遗物强化界面（放入材料的页面）点击任意圣遗物，右侧弹出详情卡后，
 * 脚本用 OCR 读取该卡的部位、等级与四条副词条，按五星档位反推每条词条的强化命中次数，
 * 统计落在「歪词条」上的次数，并把结果画在卡片下半部（套装说明/背景故事区域）。
 *
 * 所有坐标均基于 BetterGI 的 1920x1080 标准截图（setGameMetrics(1920, 1080, 1)）。
 * 仅适配「强化界面右侧详情卡」布局（卡片 x≈1176~1668，y≈180~1051）；
 * 背包/角色圣遗物详情页布局不同，不会触发本浮窗。
 */

const MASK_PATH = "assets/fodder-mask.html"
const MASK_ID_PREFIX = "artifact-fodder-check"
const POLL_INTERVAL = 600
const HIDE_AFTER_MISSES = 2

/* -------------------- 五星副词条单次强化档位 -------------------- */
const SUB_STAT_ROLLS = {
  hpPlus: [209.13, 239, 268.88, 298.75],
  hp: [4.08, 4.66, 5.25, 5.83],
  atkPlus: [13.62, 15.56, 17.51, 19.45],
  atk: [4.08, 4.66, 5.25, 5.83],
  defPlus: [16.2, 18.52, 20.83, 23.15],
  def: [5.1, 5.83, 6.56, 7.29],
  recharge: [4.53, 5.18, 5.83, 6.48],
  mastery: [16.32, 18.65, 20.98, 23.31],
  cpct: [2.72, 3.11, 3.5, 3.89],
  cdmg: [5.44, 6.22, 6.99, 7.77]
}
const MAX_ESTIMATED_ROLLS = 6
const rollCache = new Map()

const POSITION_NAMES = ["生之花", "死之羽", "时之沙", "空之杯", "理之冠"]
const SUB_STAT_NAMES = ["暴击伤害", "暴击率", "攻击力", "防御力", "生命值", "元素充能效率", "元素精通"]

/* -------------------- 强化界面详情卡坐标（1920x1080） -------------------- */
// 卡片整体（标题栏 ~ 第四条副词条）
const PANEL = [1165, 175, 520, 530]
// 卡片内各文字行，按中心点落在哪个 x/y 区间来归属
const BANDS = {
  position: { x1: 1190, x2: 1460, y1: 240, y2: 290 },
  level: { x1: 1188, x2: 1320, y1: 480, y2: 528 },
  subs: [
    { x1: 1195, x2: 1560, y1: 535, y2: 575 },
    { x1: 1195, x2: 1560, y1: 577, y2: 613 },
    { x1: 1195, x2: 1560, y1: 615, y2: 652 },
    { x1: 1195, x2: 1560, y1: 654, y2: 694 }
  ]
}

/* -------------------- 配置 -------------------- */
function readConfig() {
  let s = {}
  try {
    if (typeof settings !== "undefined" && settings) s = settings
  } catch (e) {
    s = {}
  }
  const flag = (name, fallback) => {
    const v = s[name]
    if (v === undefined || v === null || v === "") return fallback
    if (typeof v === "string") return !(v === "false" || v === "0")
    return Boolean(v)
  }
  const pos = String(s.overlayPosition || "卡片下半部")
  return {
    validCrit: flag("validCrit", true),
    validAtkPct: flag("validAtkPct", true),
    validMastery: flag("validMastery", true),
    validRecharge: flag("validRecharge", true),
    validHpPct: flag("validHpPct", false),
    validDefPct: flag("validDefPct", false),
    overlayMode: pos === "屏幕居中" ? "center" : "card"
  }
}

/* -------------------- 强化命中次数推算 -------------------- */
function getRollSums(rolls, count) {
  let sums = [{ sum: 0, combo: [] }]
  for (let i = 0; i < count; i++) {
    const next = []
    for (const cur of sums) {
      for (const roll of rolls) {
        next.push({ sum: cur.sum + roll, combo: cur.combo.concat(roll) })
      }
    }
    sums = next
  }
  return sums
}

function getRollTolerance(key) {
  // 固定值词条与元素精通在游戏内取整显示，允许约 ±1 的误差；百分比词条保留 1 位小数
  if (key.endsWith("Plus") || key === "mastery") return 1.05
  return 0.06
}

/**
 * 枚举合法档位组合，找出与显示数值最接近的一组，count 为「含初始 1 次」的总命中次数。
 * 说明：游戏只显示最终数值，命中次数只能估算，可能与真实强化过程不一致。
 */
function estimateRolls(key, value) {
  const rolls = SUB_STAT_ROLLS[key]
  if (!rolls || !Number.isFinite(value) || value <= 0) return null
  const cacheKey = key + "|" + value
  if (rollCache.has(cacheKey)) return rollCache.get(cacheKey)

  let best = null
  for (let count = 1; count <= MAX_ESTIMATED_ROLLS; count++) {
    for (const cand of getRollSums(rolls, count)) {
      const error = Math.abs(cand.sum - value)
      if (!best) {
        best = { count, error }
        continue
      }
      if (Math.abs(error - best.error) < 1e-9) {
        // 误差相同时取更保守（次数更多）的估计
        if (count > best.count) best = { count, error }
      } else if (error < best.error) {
        best = { count, error }
      }
    }
  }

  const tolerance = getRollTolerance(key)
  const result = best && best.error <= tolerance ? { count: best.count, error: best.error } : null
  rollCache.set(cacheKey, result)
  return result
}

function isPlausibleValue(key, value) {
  const rolls = SUB_STAT_ROLLS[key]
  if (!rolls) return false
  const max = rolls[rolls.length - 1] * MAX_ESTIMATED_ROLLS
  return value > 0 && value <= max * 1.08 + 0.8
}

/* -------------------- OCR 读取 -------------------- */
function readPanelItems() {
  const gameRegion = captureGameRegion()
  try {
    const ro = RecognitionObject.ocr(...PANEL)
    const results = gameRegion.findMulti(ro)
    const items = []
    if (!results) return items
    const total = typeof results.count === "number" ? results.count : (results.length || 0)
    for (let i = 0; i < total; i++) {
      const r = results[i]
      if (!r) continue
      const text = r.text
      if (typeof text !== "string" || !text.trim()) continue
      const x = Number(r.x)
      const y = Number(r.y)
      const width = Number(r.width !== undefined ? r.width : r.Width)
      const height = Number(r.height !== undefined ? r.height : r.Height)
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) continue
      items.push({ text: text.trim(), x, y, width, height })
    }
    items.sort((a, b) => (a.y - b.y) || (a.x - b.x))
    return items
  } finally {
    try { gameRegion.dispose() } catch (e) { /* ignore */ }
  }
}

function bandText(items, band) {
  return items
    .filter(it => {
      const cx = it.x + it.width / 2
      const cy = it.y + it.height / 2
      return cx >= band.x1 && cx <= band.x2 && cy >= band.y1 && cy <= band.y2
    })
    .sort((a, b) => (a.x - b.x) || (a.y - b.y))
    .map(it => it.text)
    .join(" ")
}

/* -------------------- 文本解析 -------------------- */
function normalizeCompact(text) {
  return String(text || "")
    .replace(/\s/g, "")
    .replace(/[＋]/g, "+")
    .replace(/[％]/g, "%")
    .replace(/[：]/g, ":")
}

function parseSubRow(rawText) {
  const raw = String(rawText || "").trim()
  if (!raw) return { status: "empty", raw: "" }
  const compact = normalizeCompact(raw)
  if (/待激活|未激活|未开启|待解锁/.test(compact)) return { status: "pending", raw, name: "待激活" }

  const statName = SUB_STAT_NAMES.find(name => compact.includes(name))
  if (!statName) return { status: "unknown", raw }

  const rest = compact.slice(compact.indexOf(statName) + statName.length)
  const numMatch = rest.match(/(\d[\d,]*(?:\.\d+)?)/)
  if (!numMatch) return { status: "unknown", raw, name: statName }
  const value = Number.parseFloat(numMatch[1].replace(/,/g, ""))
  if (!Number.isFinite(value) || value <= 0) return { status: "unknown", raw, name: statName }

  const hasPercent = /%/.test(compact)
  let key = ""
  switch (statName) {
    case "暴击率": key = "cpct"; break
    case "暴击伤害": key = "cdmg"; break
    case "元素充能效率": key = "recharge"; break
    case "元素精通": key = "mastery"; break
    case "攻击力": key = hasPercent ? "atk" : "atkPlus"; break
    case "防御力": key = hasPercent ? "def" : "defPlus"; break
    case "生命值": key = hasPercent ? "hp" : "hpPlus"; break
    default: key = ""
  }
  if (!key) return { status: "unknown", raw, name: statName }
  if (!isPlausibleValue(key, value)) return { status: "unknown", raw, name: statName }

  return { status: "ok", raw, name: statName, key, value, hasPercent }
}

/* -------------------- 判定 -------------------- */
function classifyState(key, cfg) {
  if (key === "cpct" || key === "cdmg") return cfg.validCrit ? "crit" : "wrong"
  if (key === "atk") return cfg.validAtkPct ? "valid" : "wrong"
  if (key === "mastery") return cfg.validMastery ? "valid" : "wrong"
  if (key === "recharge") return cfg.validRecharge ? "valid" : "wrong"
  if (key === "hp") return cfg.validHpPct ? "valid" : "wrong"
  if (key === "def") return cfg.validDefPct ? "valid" : "wrong"
  // 固定攻击/防御/生命（atkPlus / defPlus / hpPlus）一律算歪
  return "wrong"
}

function decideVerdict({ extraTotal, critExtra, validExtra, wrongExtra }) {
  if (extraTotal === 0) {
    return { text: "尚未强化，看不出歪没歪", level: "neutral" }
  }
  const goodExtra = critExtra + validExtra
  if (critExtra >= 4) {
    return { text: `双暴强化 ${critExtra} 次，建议留着`, level: "good" }
  }
  if (wrongExtra === 0 && goodExtra >= 3) {
    return { text: "词条很正，建议留着", level: "good" }
  }
  if (wrongExtra >= 3 || (wrongExtra >= 2 && goodExtra <= 1) || (goodExtra === 0 && wrongExtra >= 1)) {
    return { text: "基本歪了，放心当狗粮", level: "bad" }
  }
  if (wrongExtra > goodExtra) {
    return { text: "偏歪，可以当狗粮", level: "bad" }
  }
  if (goodExtra >= 3) {
    return { text: "还算能用，谨慎当狗粮", level: "warn" }
  }
  return { text: "一般，按自己需求决定", level: "warn" }
}

/* -------------------- 单次识别 -------------------- */
function inspect(cfg) {
  const items = readPanelItems()
  if (!items.length) return null

  const posText = normalizeCompact(bandText(items, BANDS.position))
  const pos = POSITION_NAMES.find(n => posText.includes(n))
  if (!pos) return null

  const levelText = normalizeCompact(bandText(items, BANDS.level))
  const levelMatch = levelText.match(/\+?(\d{1,2})/)
  const level = levelMatch ? Number.parseInt(levelMatch[1], 10) : null

  const rawRows = BANDS.subs.map(b => bandText(items, b))
  const parsed = rawRows.map(t => parseSubRow(t))
  const recognized = parsed.filter(r => r.status === "ok" || r.status === "pending")
  if (recognized.length < 2) return null

  let critExtra = 0
  let validExtra = 0
  let wrongExtra = 0
  let cpctValue = null
  let cdmgValue = null
  const rows = []

  for (const row of parsed) {
    if (row.status === "empty") continue
    if (row.status === "pending") {
      rows.push({ name: "待激活", value: "--", extra: 0, state: "pending" })
      continue
    }
    if (row.status !== "ok") {
      rows.push({ name: row.name || "未识别", value: "--", extra: 0, state: "unknown" })
      continue
    }
    const est = estimateRolls(row.key, row.value)
    const state = est ? classifyState(row.key, cfg) : "unsure"
    const extra = est ? Math.max(est.count - 1, 0) : 0
    const displayPercent = row.hasPercent || row.key === "cpct" || row.key === "cdmg" || row.key === "recharge"
    if (row.key === "cpct") cpctValue = row.value
    if (row.key === "cdmg") cdmgValue = row.value
    if (state === "crit") critExtra += extra
    else if (state === "valid") validExtra += extra
    else if (state === "wrong") wrongExtra += extra
    rows.push({
      name: row.name,
      value: "+" + row.value + (displayPercent ? "%" : ""),
      extra,
      state
    })
  }

  const extraTotal = critExtra + validExtra + wrongExtra
  const critScore = (cpctValue !== null || cdmgValue !== null)
    ? Number(((cdmgValue || 0) + (cpctValue || 0) * 2).toFixed(1))
    : null

  return {
    pos,
    level,
    rows,
    extraTotal,
    critExtra,
    validExtra,
    wrongExtra,
    critScore,
    verdict: decideVerdict({ extraTotal, critExtra, validExtra, wrongExtra }),
    mode: cfg.overlayMode
  }
}

/* -------------------- 遮罩管理 -------------------- */
let maskWindowId = null
let maskInstanceNumber = 0

function maskExists() {
  if (!maskWindowId) return false
  try {
    return htmlMask.exists(maskWindowId)
  } catch (e) {
    maskWindowId = null
    return false
  }
}

async function showMask() {
  if (maskExists()) {
    try {
      htmlMask.send(maskWindowId, "/visibility", JSON.stringify({ visible: true }))
      return
    } catch (e) {
      maskWindowId = null
    }
  }
  const instanceId = `${MASK_ID_PREFIX}-${Date.now()}-${++maskInstanceNumber}`
  maskWindowId = htmlMask.show(MASK_PATH, instanceId)
  if (!maskWindowId) throw new Error("无法创建狗粮鉴定遮罩")
  await sleep(200)
  htmlMask.setClickThrough(maskWindowId, true)
}

function hideMask() {
  if (!maskWindowId) return
  try {
    if (maskExists()) {
      htmlMask.send(maskWindowId, "/visibility", JSON.stringify({ visible: false }))
    } else {
      maskWindowId = null
    }
  } catch (e) {
    maskWindowId = null
  }
}

function sendMaskData(data) {
  try {
    if (!maskExists()) return false
    htmlMask.send(maskWindowId, "/fodder", JSON.stringify(data))
    return true
  } catch (e) {
    maskWindowId = null
    return false
  }
}

function closeMask() {
  const windowId = maskWindowId
  maskWindowId = null
  if (!windowId) return
  try {
    if (htmlMask.exists(windowId)) htmlMask.close(windowId)
  } catch (e) {
    // 窗口可能已被手动关闭
  }
}

/* -------------------- 主循环 -------------------- */
async function runLoop(cancellationToken) {
  const cfg = readConfig()
  let lastKey = ""
  let missCount = 0

  while (!cancellationToken.isCancellationRequested) {
    let result = null
    try {
      result = inspect(cfg)
    } catch (error) {
      log.debug(`狗粮鉴定识别异常：${error && error.message ? error.message : error}`)
    }

    if (result) {
      missCount = 0
      const key = JSON.stringify(result)
      if (key !== lastKey || !maskExists()) {
        lastKey = key
        try {
          await showMask()
          sendMaskData(result)
        } catch (error) {
          log.warn(`狗粮鉴定浮窗显示失败：${error && error.message ? error.message : error}`)
        }
      }
    } else {
      missCount++
      if (missCount >= HIDE_AFTER_MISSES) {
        lastKey = ""
        hideMask()
      }
    }

    await sleep(POLL_INTERVAL)
  }
}

if (
  typeof captureGameRegion === "function" &&
  typeof dispatcher !== "undefined" &&
  typeof htmlMask !== "undefined"
) {
  let cancellationToken = null
  ;(async function () {
    try {
      setGameMetrics(1920, 1080, 1)
      cancellationToken = dispatcher.getLinkedCancellationToken()
      await runLoop(cancellationToken)
    } catch (error) {
      if (!cancellationToken || !cancellationToken.isCancellationRequested) {
        log.error(`狗粮鉴定运行失败：${error && error.message ? error.message : error}`)
      }
    } finally {
      closeMask()
    }
  })()
}
