// 由 esbuild 从 src/main.ts 构建；请修改 src/ 下的 .ts 源码后运行 node tools/build.mjs，不要直接编辑本文件。
(async () => {
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/core/assets.ts
var SCORE_DIR = "assets/score_file/";
var SETTINGS_PATH = "settings.json";
var OPERATION_SNAPSHOT_PATH = "assets/operation-snapshot.json";
var HOST_PANEL_PAGE = "assets/index.html";
var HOST_PANEL_ID = "auto-yuan-qin-panel";
function recognitionImage(name) {
  return `assets/images/recognition/${name}`;
}
function instrumentImage(name) {
  return `assets/images/instruments/${name}.png`;
}

// src/core/host.ts
function createHostStorage() {
  return {
    readText: (path) => file.readTextSync(path),
    writeText: (path, content) => file.writeTextSync(path, content, false),
    readPathSync: (dir) => Array.from(file.readPathSync(dir)),
    isFolder: (path) => file.isFolder(path),
    isExists: (path) => file.isExists(path),
    renamePath: (oldPath, newPath) => file.renamePathSync(oldPath, newPath),
    readImageMatSync: (path) => file.readImageMatSync(path)
  };
}
function hostSleep(ms) {
  const value = Number(ms);
  const milliseconds = Number.isFinite(value) ? value > 0 ? Math.max(1, Math.round(value)) : 0 : 0;
  return Promise.resolve(sleep(milliseconds));
}
function monotonicNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

// src/domain/instruments/data.ts
var naturalHigh = [
  { key: "Q", pitches: [72] },
  { key: "W", pitches: [74] },
  { key: "E", pitches: [76] },
  { key: "R", pitches: [77] },
  { key: "T", pitches: [79] },
  { key: "Y", pitches: [81] },
  { key: "U", pitches: [83] }
];
var naturalMiddle = [
  { key: "A", pitches: [60] },
  { key: "S", pitches: [62] },
  { key: "D", pitches: [64] },
  { key: "F", pitches: [65] },
  { key: "G", pitches: [67] },
  { key: "H", pitches: [69] },
  { key: "J", pitches: [71] }
];
var naturalLow = [
  { key: "Z", pitches: [48] },
  { key: "X", pitches: [50] },
  { key: "C", pitches: [52] },
  { key: "V", pitches: [53] },
  { key: "B", pitches: [55] },
  { key: "N", pitches: [57] },
  { key: "M", pitches: [59] }
];
var naturalRows = [
  { label: "高音", keys: naturalHigh },
  { label: "中音", keys: naturalMiddle },
  { label: "低音", keys: naturalLow }
];
var chordRow = [
  { key: "Q", pitches: [48, 52, 55], chord: true, label: "C" },
  { key: "W", pitches: [50, 53, 57], chord: true, label: "Dm" },
  { key: "E", pitches: [52, 55, 59], chord: true, label: "Em" },
  { key: "R", pitches: [53, 57, 60], chord: true, label: "F" },
  { key: "T", pitches: [55, 59, 62], chord: true, label: "G" },
  { key: "Y", pitches: [57, 60, 64], chord: true, label: "Am" },
  { key: "U", pitches: [59, 62, 65], chord: true, label: "Bdim" }
];
var hornHigh = [
  { key: "Q", pitches: [60] },
  { key: "W", pitches: [62] },
  { key: "E", pitches: [64] },
  { key: "R", pitches: [65] },
  { key: "T", pitches: [67] },
  { key: "Y", pitches: [69] },
  { key: "U", pitches: [71] }
];
var hornLow = [
  { key: "A", pitches: [48] },
  { key: "S", pitches: [50] },
  { key: "D", pitches: [52] },
  { key: "F", pitches: [53] },
  { key: "G", pitches: [55] },
  { key: "H", pitches: [57] },
  { key: "J", pitches: [59] }
];
var hornRows = [
  { label: "高音谱号", keys: hornHigh },
  { label: "低音谱号", keys: hornLow }
];
var chordLyreRows = [
  { label: "和弦", keys: chordRow },
  { label: "中音", keys: naturalMiddle },
  { label: "低音", keys: naturalLow }
];
var INSTRUMENT_DATA = [
  { id: "windsong-lyre", name: "风物之诗琴", aliases: ["风物诗琴"], kind: "pitched", rows: naturalRows },
  { id: "floral-zither", name: "镜花之琴", kind: "pitched", rows: naturalRows },
  { id: "harmony-clavier", name: "谐律键琴", kind: "pitched", rows: naturalRows },
  { id: "sprightly-lyre", name: "跃律琴", kind: "pitched", rows: naturalRows },
  {
    id: "vintage-lyre",
    name: "老旧的诗琴",
    kind: "pitched",
    rows: [
      {
        label: "高音",
        keys: [
          { key: "Q", pitches: [72] },
          { key: "W", pitches: [73] },
          { key: "E", pitches: [75] },
          { key: "R", pitches: [77] },
          { key: "T", pitches: [79] },
          { key: "Y", pitches: [80] },
          { key: "U", pitches: [82] }
        ]
      },
      {
        label: "中音",
        keys: [
          { key: "A", pitches: [60] },
          { key: "S", pitches: [62] },
          { key: "D", pitches: [63] },
          { key: "F", pitches: [65] },
          { key: "G", pitches: [67] },
          { key: "H", pitches: [69] },
          { key: "J", pitches: [70] }
        ]
      },
      {
        label: "低音",
        keys: [
          { key: "Z", pitches: [48] },
          { key: "X", pitches: [50] },
          { key: "C", pitches: [51] },
          { key: "V", pitches: [53] },
          { key: "B", pitches: [55] },
          { key: "N", pitches: [57] },
          { key: "M", pitches: [58] }
        ]
      }
    ]
  },
  { id: "evening-horn", name: "晚风圆号", kind: "pitched", rows: hornRows },
  { id: "yuco-lyre", name: "悠可琴", kind: "pitched", rows: chordLyreRows },
  { id: "lingering-echo", name: "余音", kind: "pitched", rows: chordLyreRows },
  {
    id: "festive-drum",
    name: "荒泷·盛世豪鼓",
    kind: "percussion",
    rows: [
      {
        label: "鼓",
        keys: [
          { key: "S", pitches: [], voice: "don" },
          { key: "A", pitches: [], voice: "ka" }
        ]
      }
    ]
  },
  {
    id: "banquet-drum",
    name: "绮筵之鼓",
    kind: "percussion",
    rows: [
      {
        label: "鼓",
        keys: [
          { key: "A", pitches: [], voice: "ka" },
          { key: "S", pitches: [], voice: "don" },
          { key: "K", pitches: [], voice: "don-2" },
          { key: "L", pitches: [], voice: "ka-2" }
        ]
      }
    ]
  },
  {
    id: "juju-drum",
    name: "聚聚鼓",
    kind: "percussion",
    rows: [
      {
        label: "上排",
        keys: [
          { key: "Q", pitches: [], voice: "bass" },
          { key: "W", pitches: [], voice: "snare" },
          { key: "I", pitches: [], voice: "hi-hat" },
          { key: "O", pitches: [], voice: "triplet" }
        ]
      },
      {
        label: "下排",
        keys: [
          { key: "A", pitches: [], voice: "bass-2" },
          { key: "S", pitches: [], voice: "snare-2" },
          { key: "K", pitches: [], voice: "hi-hat-2" },
          { key: "L", pitches: [], voice: "triplet-2" }
        ]
      }
    ]
  }
];

// src/domain/instruments/profile.ts
function flattenKey(data) {
  return {
    key: data.key,
    pitches: data.pitches,
    chord: data.chord === true,
    label: data.label,
    voice: data.voice
  };
}
function toProfile(data) {
  return {
    id: data.id,
    name: data.name,
    aliases: data.aliases ?? [],
    kind: data.kind,
    keys: data.rows.flatMap((row) => row.keys.map(flattenKey))
  };
}
var INSTRUMENTS = INSTRUMENT_DATA.map(toProfile);
var INSTRUMENT_NAMES = INSTRUMENTS.filter((profile) => profile.kind === "pitched").map((profile) => profile.name);
var DEFAULT_INSTRUMENT = "风物之诗琴";
function findInstrument(name) {
  if (!name) return INSTRUMENTS.find((profile) => profile.name === DEFAULT_INSTRUMENT);
  for (const candidate of name.split(",").map((part) => part.trim()).filter(Boolean)) {
    const found = INSTRUMENTS.find((profile) => profile.id === candidate || profile.name === candidate || profile.aliases.includes(candidate));
    if (found) return found;
  }
  return void 0;
}
function getInstrument(name) {
  const profile = findInstrument(name);
  if (!profile) throw new Error("未知乐器 " + (name ?? ""));
  return profile;
}
function singleKeys(profile) {
  return profile.keys.filter((key) => !key.chord && key.pitches.length === 1);
}
function chordKeys(profile) {
  return profile.keys.filter((key) => key.chord);
}
function nearestPitchKey(profile, pitch) {
  let best;
  for (const key of singleKeys(profile)) {
    const candidate = key.pitches[0];
    if (!best || Math.abs(candidate - pitch) < Math.abs(best.pitch - pitch) || Math.abs(candidate - pitch) === Math.abs(best.pitch - pitch) && candidate < best.pitch) {
      best = { key, pitch: candidate };
    }
  }
  return best;
}

// src/app/settings-schema.ts
var SETTINGS_SCHEMA = [
  { name: "music_start", type: "input-text", label: "定时启动时间（示例 19:19:10 默认：不启用）" },
  { name: "pause_hotkey", type: "hotkey", label: "暂停/继续快捷键（点击后按键录入）", default: "F8" },
  { name: "type_select", type: "select", label: "播放模式（默认：单曲单次执行）", options: ["单曲单次执行", "单曲循环", "队列单次执行", "队列循环"] },
  { name: "instrument", type: "select", label: "选择乐器（默认按曲谱推荐）", options: INSTRUMENT_NAMES },
  { name: "music_selector", type: "hidden", label: "选择的乐曲", options: [] },
  { name: "auto_switch", type: "checkbox", label: "演奏前自动更换推荐乐器", default: true },
  { name: "disable_chord_keys", type: "checkbox", label: "禁用和弦键（全部改用单音键，仍自动移调；与锁定八度互斥）", default: false },
  { name: "lock_octave", type: "checkbox", label: "锁定八度（不整体移调，和弦键仅在原八度发声；与禁用和弦键互斥）", default: false },
  { name: "migrate_legacy_scores", type: "checkbox", label: "读取旧版乐谱时自动迁移并写回新版（旧 yuanqin→staff、旧 midi→新版 midi；默认：禁用）", default: false },
  { name: "music_queue", type: "input-text", label: "队列执行（输入曲名或文件名，空格隔开，不填默认不启用）" },
  { name: "music_interval", type: "input-text", label: "队列内间隔时间（单位：s, 队列模式中有效）" },
  { name: "music_repeat", type: "input-text", label: "循环执行次数（值为0时无限循环 默认：1）" },
  { name: "repeat_interval", type: "input-text", label: "循环间隔时间（单位：s, 循环模式中生效，默认：0s）" },
  { name: "debug_mode", type: "select", label: "调试模式（默认：禁用）", options: ["禁用", "启用"] },
  { name: "random_rhythm_offset", type: "input-text", label: "随机节奏偏移（示例 0.05 10）", default: "0.05 10" }
];

// src/app/playback-settings.ts
var PlayType = {
  SingleMusicOnce: 0,
  SingleMusicRepeat: 1,
  QueueMusicOnce: 2,
  QueueMusicRepeat: 3
};
function normalizeMigrationEnabled(value) {
  return value === true;
}
function normalizePitchFlags(disableChordKeys, lockOctave) {
  const lock = lockOctave === true;
  return { disableChordKeys: lock ? false : disableChordKeys === true, lockOctave: lock };
}
function normalizePauseHotkey(value) {
  if (typeof value !== "string" || !value.trim()) return "F8";
  const order = { Ctrl: 0, Alt: 1, Shift: 2 };
  const unique = Array.from(new Set(value.split("+").map((part) => part.trim()).filter(Boolean)));
  const modifiers = unique.filter((part) => Object.prototype.hasOwnProperty.call(order, part)).sort((a, b) => order[a] - order[b]);
  const mainKeys = unique.filter((part) => !Object.prototype.hasOwnProperty.call(order, part));
  const mainKey = mainKeys[0];
  if (!mainKey) return "F8";
  if (/^[A-Z]$/.test(mainKey) && modifiers.length === 0) return "F8";
  const supported = /^[A-Z0-9]$/.test(mainKey) || /^F(?:[1-9]|1[0-2])$/.test(mainKey) || [
    "Ctrl",
    "Alt",
    "Shift",
    "Backspace",
    "Tab",
    "Enter",
    "Space",
    "PageUp",
    "PageDown",
    "End",
    "Home",
    "ArrowLeft",
    "ArrowUp",
    "ArrowRight",
    "ArrowDown",
    "Insert",
    "Delete",
    "Semicolon",
    "Equal",
    "Comma",
    "Minus",
    "Period",
    "Slash",
    "Backquote",
    "BracketLeft",
    "Backslash",
    "BracketRight",
    "Quote"
  ].includes(mainKey);
  return supported ? [...modifiers, mainKey].join("+") : "F8";
}
function targetTimestamp(timeText, now = /* @__PURE__ */ new Date()) {
  const parts = timeText.replace(/[^0-9:]/g, "").split(":").map(Number);
  const hours = parts[0] || 0;
  const minutes = parts[1] || 0;
  const seconds = parts[2] || 0;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, seconds).getTime();
}
function parsePlaybackSettings(raw, libraryNames2) {
  const typeName = typeof raw.type_select === "string" ? raw.type_select : "单曲单次执行";
  const playType = typeName === "单曲循环" ? PlayType.SingleMusicRepeat : typeName === "队列单次执行" ? PlayType.QueueMusicOnce : typeName === "队列循环" ? PlayType.QueueMusicRepeat : PlayType.SingleMusicOnce;
  let musicQueue = [];
  if (playType === PlayType.SingleMusicOnce || playType === PlayType.SingleMusicRepeat) {
    const selected = typeof raw.music_selector === "string" ? raw.music_selector : "";
    const resolved = resolveLibraryName(selected, libraryNames2);
    if (resolved) musicQueue = [resolved];
  } else if (typeof raw.music_queue === "string") {
    musicQueue = resolveQueue(raw.music_queue, libraryNames2);
  }
  const startText = typeof raw.music_start === "string" && raw.music_start.trim() ? raw.music_start : "00:00:00";
  const repeatText = String(raw.music_repeat ?? "1").trim();
  const parsedRepeat = /^\d+$/.test(repeatText) ? Number(repeatText) : 1;
  const repeatTimes = playType === PlayType.SingleMusicOnce || playType === PlayType.QueueMusicOnce ? 1 : Number.isSafeInteger(parsedRepeat) ? parsedRepeat : 1;
  const pitchFlags = normalizePitchFlags(raw.disable_chord_keys, raw.lock_octave);
  return {
    startTime: targetTimestamp(startText),
    playType,
    musicQueue,
    autoSwitch: raw.auto_switch !== false,
    queueInterval: Number.parseInt(String(raw.music_interval ?? "0"), 10) || 0,
    repeatTimes,
    repeatInterval: Number.parseInt(String(raw.repeat_interval ?? "0"), 10) || 0,
    debug: raw.debug_mode === "启用",
    pauseHotkey: normalizePauseHotkey(raw.pause_hotkey),
    instrument: typeof raw.instrument === "string" ? raw.instrument.trim() : "",
    randomRhythmOffset: typeof raw.random_rhythm_offset === "string" ? raw.random_rhythm_offset : "0.05 10",
    migrateLegacyScores: normalizeMigrationEnabled(raw.migrate_legacy_scores),
    ...pitchFlags
  };
}
function displayNameOf(name) {
  return name.replace(/\.json$/i, "").replace(/ - [0-9A-Za-z]{8}$/, "").replace(/^\d{4}\./, "");
}
function resolveQueue(text, libraryNames2) {
  const queue = [];
  const add3 = (name) => {
    if (name && !queue.includes(name)) queue.push(name);
  };
  const phrases = [];
  for (const name of libraryNames2) {
    phrases.push({ text: name, name });
    const display = displayNameOf(name);
    const sameDisplay = libraryNames2.filter((candidate) => displayNameOf(candidate) === display).length;
    if (display && display !== name && sameDisplay === 1) phrases.push({ text: display, name });
  }
  phrases.sort((a, b) => b.text.length - a.text.length);
  let position = 0;
  while (position < text.length) {
    while (position < text.length && /\s/.test(text[position])) position += 1;
    if (position >= text.length) break;
    const phrase = phrases.find((item) => text.startsWith(item.text, position) && (position + item.text.length === text.length || /\s/.test(text[position + item.text.length])));
    if (phrase) {
      add3(phrase.name);
      position += phrase.text.length;
      continue;
    }
    let end = position;
    while (end < text.length && !/\s/.test(text[end])) end += 1;
    const token = text.slice(position, end);
    const displayMatches = libraryNames2.filter((name) => displayNameOf(name) === token);
    const exact = libraryNames2.find((name) => name === token) || (displayMatches.length === 1 ? displayMatches[0] : void 0);
    if (exact) add3(exact);
    else {
      const prefix = libraryNames2.filter((name) => name.startsWith(token) || displayNameOf(name).startsWith(token));
      if (prefix.length === 1) add3(prefix[0]);
    }
    position = end;
  }
  return queue;
}
function resolveLibraryName(selected, libraryNames2) {
  if (!selected) return void 0;
  const plain = selected.replace(/\.json$/i, "");
  const exact = libraryNames2.find((name) => name === selected || name === plain);
  if (exact) return exact;
  const display = displayNameOf(plain);
  const matches = libraryNames2.filter((name) => displayNameOf(name) === display);
  return matches.length === 1 ? matches[0] : void 0;
}

// src/app/operation-snapshot.ts
var OPERATION_SNAPSHOT_VERSION = 1;
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function sanitizeConfig(value) {
  const result = {};
  if (!isRecord(value)) return result;
  for (const field of SETTINGS_SCHEMA) {
    if (!Object.prototype.hasOwnProperty.call(value, field.name)) continue;
    const item = value[field.name];
    if (field.type === "checkbox") {
      if (typeof item === "boolean") result[field.name] = item;
    } else if (typeof item === "string") {
      result[field.name] = item;
    }
  }
  return result;
}
function loadOperationSnapshot(storage2, path) {
  if (!storage2.isExists(path)) return { exists: false, config: {} };
  try {
    const parsed = JSON.parse(storage2.readText(path));
    if (!isRecord(parsed) || parsed.version !== OPERATION_SNAPSHOT_VERSION || !isRecord(parsed.config)) {
      return { exists: true, config: {}, error: "文件版本或结构无效" };
    }
    return { exists: true, config: sanitizeConfig(parsed.config) };
  } catch (error) {
    return { exists: true, config: {}, error: error instanceof Error ? error.message : String(error) };
  }
}
function saveOperationSnapshot(storage2, path, config) {
  const snapshot = {
    version: OPERATION_SNAPSHOT_VERSION,
    savedAt: (/* @__PURE__ */ new Date()).toISOString(),
    config: sanitizeConfig(config)
  };
  try {
    return storage2.writeText(path, JSON.stringify(snapshot, null, 2) + "\n");
  } catch {
    return false;
  }
}

// src/core/sha256.ts
function sha256To8(data) {
  function stringToBytes(str) {
    var bytes2 = [];
    for (var i2 = 0; i2 < str.length; i2++) {
      var code = str.charCodeAt(i2);
      if (code < 128) {
        bytes2.push(code);
      } else if (code < 2048) {
        bytes2.push(192 | code >> 6);
        bytes2.push(128 | code & 63);
      } else {
        bytes2.push(224 | code >> 12);
        bytes2.push(128 | code >> 6 & 63);
        bytes2.push(128 | code & 63);
      }
    }
    return bytes2;
  }
  function rotr(x, n) {
    return (x >>> n | x << 32 - n) >>> 0;
  }
  var bytes;
  if (typeof data === "string") {
    bytes = stringToBytes(data);
  } else {
    bytes = data.slice();
  }
  var bitLen = bytes.length * 8;
  bytes.push(128);
  while (bytes.length % 64 !== 56) {
    bytes.push(0);
  }
  for (var i = 7; i >= 0; i--) {
    bytes.push(bitLen >>> i * 8 & 255);
  }
  var k = [
    1116352408,
    1899447441,
    3049323471,
    3921009573,
    961987163,
    1508970993,
    2453635748,
    2870763221,
    3624381080,
    310598401,
    607225278,
    1426881987,
    1925078388,
    2162078206,
    2614888103,
    3248222580,
    3835390401,
    4022224774,
    264347078,
    604807628,
    770255983,
    1249150122,
    1555081692,
    1996064986,
    2554220882,
    2821834349,
    2952996808,
    3210313671,
    3336571891,
    3584528711,
    113926993,
    338241895,
    666307205,
    773529912,
    1294757372,
    1396182291,
    1695183700,
    1986661051,
    2177026350,
    2456956037,
    2730485921,
    2820302411,
    3259730800,
    3345764771,
    3516065817,
    3600352804,
    4094571909,
    275423344,
    430227734,
    506948616,
    659060556,
    883997877,
    958139571,
    1322822218,
    1537002063,
    1747873779,
    1955562222,
    2024104815,
    2227730452,
    2361852424,
    2428436474,
    2756734187,
    3204031479,
    3329325298
  ];
  var h0 = 1779033703;
  var h1 = 3144134277;
  var h2 = 1013904242;
  var h3 = 2773480762;
  var h4 = 1359893119;
  var h5 = 2600822924;
  var h6 = 528734635;
  var h7 = 1541459225;
  for (var chunk = 0; chunk < bytes.length; chunk += 64) {
    var w = new Array(64);
    for (var i = 0; i < 16; i++) {
      var j = chunk + i * 4;
      w[i] = (bytes[j] << 24 | bytes[j + 1] << 16 | bytes[j + 2] << 8 | bytes[j + 3]) >>> 0;
    }
    for (var i = 16; i < 64; i++) {
      var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ w[i - 15] >>> 3;
      var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ w[i - 2] >>> 10;
      w[i] = w[i - 16] + s0 + w[i - 7] + s1 >>> 0;
    }
    var a = h0;
    var b = h1;
    var c = h2;
    var d = h3;
    var e = h4;
    var f = h5;
    var g = h6;
    var hh = h7;
    for (var i = 0; i < 64; i++) {
      var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      var ch = e & f ^ ~e & g;
      var temp1 = hh + S1 + ch + k[i] + w[i] >>> 0;
      var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      var maj = a & b ^ a & c ^ b & c;
      var temp2 = S0 + maj >>> 0;
      hh = g;
      g = f;
      f = e;
      e = d + temp1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = temp1 + temp2 >>> 0;
    }
    h0 = h0 + a >>> 0;
    h1 = h1 + b >>> 0;
    h2 = h2 + c >>> 0;
    h3 = h3 + d >>> 0;
    h4 = h4 + e >>> 0;
    h5 = h5 + f >>> 0;
    h6 = h6 + g >>> 0;
    h7 = h7 + hh >>> 0;
  }
  var hashBig = BigInt(h0) << 224n | BigInt(h1) << 192n | BigInt(h2) << 160n | BigInt(h3) << 128n | BigInt(h4) << 96n | BigInt(h5) << 64n | BigInt(h6) << 32n | BigInt(h7);
  var mod = 62n ** 8n;
  var num = hashBig % mod;
  var chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  var result = "";
  for (var i = 0; i < 8; i++) {
    result = chars[Number(num % 62n)] + result;
    num = num / 62n;
  }
  return result;
}

// src/domain/score/model/fraction.ts
function gcd(a, b) {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}
function frac(n, d = 1n) {
  let num = BigInt(n);
  let den = BigInt(d);
  if (den === 0n) throw new Error("分母为零");
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const g = gcd(num, den) || 1n;
  return { n: num / g, d: den / g };
}
var add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
var sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
var mul = (a, b) => frac(a.n * b.n, a.d * b.d);
var div = (a, b) => frac(a.n * b.d, a.d * b.n);
function cmp(a, b) {
  const value = a.n * b.d - b.n * a.d;
  return value < 0n ? -1 : value > 0n ? 1 : 0;
}
var fractionText = (a) => a.d === 1n ? String(a.n) : `${a.n}/${a.d}`;
function parseFraction(value) {
  if (value.includes("/")) {
    const [n, d] = value.split("/");
    return frac(BigInt(n), BigInt(d));
  }
  return frac(BigInt(value));
}
function fractionFromNumber(value) {
  if (!Number.isFinite(value)) throw new Error(`非法数值 ${value}`);
  const raw = String(value);
  if (raw.includes("e-")) {
    const [m, e] = raw.split("e-");
    return frac(BigInt(m), 10n ** BigInt(e));
  }
  const dot = raw.indexOf(".");
  if (dot < 0) return frac(BigInt(raw));
  return frac(BigInt(raw.replace(".", "")), 10n ** BigInt(raw.length - dot - 1));
}
function fractionToNumber(a) {
  return Number(a.n) / Number(a.d);
}

// src/domain/score/legacy/parse.ts
function parseMusicSheet(sheet) {
  const result = [];
  for (const bar of sheet.split("|")) {
    let i = 0;
    while (i < bar.length) {
      let note = "";
      let type = "";
      let chord = false;
      let spl = "none";
      if (bar[i] === "(") {
        chord = true;
        i += 1;
        while (i < bar.length && bar[i] !== ")") {
          note += bar[i];
          i += 1;
        }
        if (i >= bar.length) throw new Error("和弦括号未闭合");
        i += 1;
      } else if (bar[i] === "@" || bar[i] === "%") {
        note = bar[i];
        i += 1;
      } else {
        note = bar[i];
        i += 1;
      }
      if (bar[i] === "[") {
        i += 1;
        let rawType = "";
        while (i < bar.length && bar[i] !== "]") {
          rawType += bar[i];
          i += 1;
        }
        if (i >= bar.length) throw new Error("时值括号未闭合");
        i += 1;
        type = rawType;
      }
      if (typeof type === "string" && type.includes("-")) {
        const index = type.indexOf("-");
        spl = type.slice(index + 1);
        type = parseInt(type.slice(0, index), 10);
      } else if (type === "^" || type === "&") {
        spl = type;
      }
      result.push({ note, type, chord, spl });
    }
  }
  return result;
}
function keySheetSerialization(stringSheet) {
  var _a;
  const isLeftBrackets = (char) => char.length === 1 && /[\(\[\{]/.test(char);
  const isRightBrackets = (char) => char.length === 1 && /[\)\]\}]/.test(char);
  class GroupProcess {
    constructor() {
      __publicField(this, "stack", [{ type: "ROOT", listKey: [] }]);
      __publicField(this, "current", this.stack[0]);
    }
    push(char) {
      if (isLeftBrackets(char)) {
        const group2 = { type: char, listKey: [] };
        this.current.listKey.push(group2);
        this.stack.push(group2);
        this.current = group2;
      } else if (isRightBrackets(char)) {
        if (this.stack.length > 1) {
          this.stack.pop();
          this.current = this.stack[this.stack.length - 1];
        }
      } else if (char !== "-") {
        this.current.listKey.push(char);
      }
      return this;
    }
    invalidMatch() {
      return this.stack.length === 1 && this.stack[0].listKey.length !== 0;
    }
    clear() {
      this.stack = [{ type: "ROOT", listKey: [] }];
      this.current = this.stack[0];
    }
    genAll() {
      let out = this.stack[0].listKey[0];
      if (typeof out === "string") out = { type: "{", listKey: [out] };
      out.mult = 1;
      this.clear();
      return out;
    }
  }
  const keySheetProcess = (input) => input.replace(/\/\(([^)]+)\)/g, "{$1}").replace(/\/([A-Z])/g, "{$1}").replace(/ /g, "0").replace(/\/\[([^\]]+)\]/g, "{[$1]}").replace(/[\/>]/g, "");
  const processed = keySheetProcess(stringSheet);
  const group = new GroupProcess();
  const groups = [];
  for (let i = 0; i < processed.length; i += 1) {
    const char = processed[i];
    if (char !== "-") group.push(char);
    else groups[groups.length - 1].mult = (groups[groups.length - 1].mult ?? 1) + 1;
    if (group.invalidMatch()) groups.push(group.genAll());
  }
  const unfolded = [];
  const processGroup = (node, mult, beats, baseOffset) => {
    let offset = baseOffset;
    if (node.type === "{") offset += 1e-3;
    if (node.type === "[") {
      const unitTime = mult / node.listKey.length;
      node.listKey.forEach((item, index) => {
        const itemOffset = offset + index * unitTime;
        if (typeof item === "string") {
          if (item !== "0") unfolded.push({ beats, offset: itemOffset, key: item, time: unitTime });
        } else processGroup(item, unitTime, beats, itemOffset);
      });
    } else {
      node.listKey.forEach((item) => {
        if (typeof item === "string") {
          if (item !== "0") unfolded.push({ beats, offset, key: item, time: mult });
        } else processGroup(item, mult, beats, offset);
      });
    }
  };
  let cumulativeBeats = 0;
  for (const item of groups) {
    const beats = cumulativeBeats;
    cumulativeBeats += item.mult ?? 1;
    processGroup(item, item.mult ?? 1, beats, 0);
  }
  const buckets = {};
  for (const note of unfolded) (buckets[_a = note.key] ?? (buckets[_a] = [])).push({ ...note });
  const merged = [];
  for (const bucket of Object.values(buckets)) {
    bucket.sort((a, b) => a.beats + a.offset - (b.beats + b.offset));
    let i = 0;
    while (i < bucket.length - 1) {
      const current = bucket[i];
      const next = bucket[i + 1];
      if (Math.abs(current.beats + current.time - (next.beats + next.offset)) < 0.01) {
        current.time += next.time;
        bucket.splice(i + 1, 1);
      } else i += 1;
    }
    merged.push(...bucket);
  }
  merged.sort((a, b) => a.beats !== b.beats ? a.beats - b.beats : a.offset - b.offset);
  const wholeBeats = Math.floor(merged[merged.length - 1].beats / 4) + 1;
  const grouped = [];
  for (let i = 0; i < wholeBeats; i += 1) grouped.push([4]);
  for (const note of merged) {
    grouped[Math.floor(note.beats / 4)].push({ offset: note.beats % 4 + note.offset, key: note.key, time: note.time });
  }
  return grouped;
}

// src/domain/score/model/raw.ts
function scoreInfoFromRaw(raw) {
  return {
    name: raw.name ?? "未知曲名",
    author: raw.author ?? "未知作者",
    instrument: raw.instrument ?? "风物之诗琴",
    description: raw.description ?? "无描述",
    composer: raw.composer ?? "未知作曲者",
    arranger: raw.arranger ?? "未知编曲者",
    type: raw.type ?? "yuanqin",
    bpm: Number(raw.bpm ?? 120),
    timeSignature: String(raw.time_signature ?? "4/4"),
    ticks: Number(raw.ticks ?? 480)
  };
}

// src/domain/score/legacy/convert.ts
var LEGACY_KEY_GAP_MS = 30;
function legacyTempoPoints(bpm, changes) {
  const points = [{ beat: frac(0), bpm }];
  const ordered = changes.map((change, index) => ({ change, index })).sort((a, b) => cmp(a.change.at, b.change.at) || a.index - b.index).map((item) => item.change);
  for (const change of ordered) {
    const last = points[points.length - 1];
    if (cmp(change.at, last.beat) === 0) last.bpm = change.bpm;
    else if (cmp(change.at, last.beat) > 0) points.push({ beat: change.at, bpm: change.bpm });
  }
  return points;
}
function legacyBeatToMs(beat, points) {
  let ms = 0;
  let from = frac(0);
  let bpm = points[0].bpm;
  for (let i = 1; i < points.length; i += 1) {
    const boundary = points[i].beat;
    if (cmp(beat, boundary) <= 0) break;
    ms += fractionToNumber(sub(boundary, from)) * 6e4 / bpm;
    from = boundary;
    bpm = points[i].bpm;
  }
  ms += fractionToNumber(sub(beat, from)) * 6e4 / bpm;
  return ms;
}
function scheduleLegacyIntervals(intervals, bpm, tempoChanges = []) {
  if (!Number.isFinite(bpm) || bpm <= 0) throw new Error("非法 BPM " + bpm);
  for (const change of tempoChanges) {
    if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error("非法 BPM " + change.bpm);
  }
  const points = legacyTempoPoints(bpm, tempoChanges);
  const intervalsByKey = /* @__PURE__ */ new Map();
  for (const interval of intervals) {
    const start = legacyBeatToMs(interval.start, points);
    const end = Math.max(start, legacyBeatToMs(interval.end, points));
    const list = intervalsByKey.get(interval.key) ?? [];
    list.push({ start, end });
    intervalsByKey.set(interval.key, list);
  }
  const timed = [];
  let seq = 0;
  for (const key of Array.from(intervalsByKey.keys()).sort()) {
    const list = intervalsByKey.get(key);
    list.sort((a, b) => a.start - b.start || a.end - b.end);
    const unique = list.filter((item, index) => index === 0 || item.start !== list[index - 1].start || item.end !== list[index - 1].end);
    const merged = [];
    for (const item of unique) {
      const last = merged[merged.length - 1];
      if (last && item.start < last.end) {
        last.end = Math.max(last.end, item.end);
      } else {
        merged.push({ ...item });
      }
    }
    for (let i = 0; i < merged.length - 1; i += 1) {
      merged[i].end = Math.max(merged[i].start, merged[i].end - LEGACY_KEY_GAP_MS);
    }
    for (const item of merged) {
      timed.push({ atMs: item.start, kind: "down", key, seq: seq += 1 });
      timed.push({ atMs: item.end, kind: "up", key, seq: seq += 1 });
    }
  }
  timed.sort((a, b) => a.atMs - b.atMs || a.seq - b.seq);
  const events = timed.map((action) => ({ atMs: action.atMs, kind: action.kind, key: action.key }));
  const durationMs = events.length === 0 ? 0 : events[events.length - 1].atMs;
  return { events, durationMs };
}
function sortActions(actions) {
  return actions.map((action, seq) => ({ action, seq })).sort((a, b) => cmp(a.action.at, b.action.at) || a.seq - b.seq).map((item) => item.action);
}
function finishIntervals(actions, end) {
  const pending = /* @__PURE__ */ new Map();
  const intervals = [];
  const tempoChanges = [];
  for (const action of sortActions(actions)) {
    if (action.kind === "tempo") {
      tempoChanges.push({ at: action.at, bpm: action.bpm });
      continue;
    }
    for (const key of action.keys) {
      if (action.kind === "down") {
        if (!pending.has(key)) pending.set(key, action.at);
        continue;
      }
      const start = pending.get(key);
      if (start === void 0) continue;
      pending.delete(key);
      intervals.push({ key, start, end: cmp(action.at, start) >= 0 ? action.at : start });
    }
  }
  for (const [key, start] of pending) {
    intervals.push({ key, start, end: cmp(end, start) >= 0 ? end : start });
  }
  return { intervals, tempoChanges };
}
function finishActions(actions, info, end) {
  const { intervals, tempoChanges } = finishIntervals(actions, end);
  return scheduleLegacyIntervals(intervals, info.bpm, tempoChanges);
}
function yuanqinActions(raw, info) {
  if (typeof raw.notes !== "string") throw new Error("yuanqin notes 必须是字符串");
  const symbol = BigInt(parseInt(info.timeSignature.split("/")[1], 10));
  const notes = parseMusicSheet(raw.notes.replace(/[\n]/g, ""));
  const actions = [];
  let at = frac(0);
  let i = 0;
  const remainingOrnaments = (index) => {
    let count = 0;
    let j = index + 1;
    while (j < notes.length && notes[j].spl === "#") {
      count += 1;
      j += 1;
    }
    return count;
  };
  const ornamented = (base, index) => {
    const count = remainingOrnaments(index);
    if (count === 0) return base;
    const used = frac(BigInt(count), 16n);
    return cmp(used, base) < 0 ? sub(base, used) : base;
  };
  const play = (keys, duration) => {
    if (keys !== "@") {
      actions.push({ at, kind: "down", keys });
      actions.push({ at: add(at, duration), kind: "up", keys });
    }
    at = add(at, duration);
  };
  while (i < notes.length) {
    const note = notes[i];
    const spl = String(note.spl);
    if (spl === "%") {
      const bpm = Number(note.type);
      if (!Number.isFinite(bpm) || bpm <= 0) throw new Error(`非法 BPM 标记 ${note.type}`);
      actions.push({ at, kind: "tempo", bpm });
      i += 1;
      continue;
    }
    if (spl === "^" || spl === "&") {
      if (note.note !== "@") actions.push({ at, kind: spl === "^" ? "down" : "up", keys: note.note });
      i += 1;
      continue;
    }
    if (spl === "#") {
      play(note.note, frac(1, 16n));
      i += 1;
      continue;
    }
    if (/\.[36$]/.test(spl)) {
      const group = [];
      while (i < notes.length) {
        group.push(notes[i]);
        const current = String(notes[i].spl);
        i += 1;
        if (current.includes("$")) break;
        if (!/\.[36]/.test(current)) throw new Error("连音组缺少结束标记");
      }
      const final = group[group.length - 1];
      if (!String(final.spl).includes("$")) throw new Error("连音组未闭合");
      const base = frac(symbol, BigInt(parseInt(String(final.type), 10)));
      const weights = group.map((token) => frac(1, BigInt(parseInt(String(token.spl).split(".")[0], 10))));
      const total = weights.reduce(add, frac(0));
      for (let g = 0; g < group.length; g += 1) {
        let duration2 = mul(base, div(weights[g], total));
        if (g === group.length - 1) duration2 = ornamented(duration2, i - 1);
        play(group[g].note, duration2);
      }
      continue;
    }
    const type = parseInt(String(note.type), 10);
    if (!Number.isFinite(type)) throw new Error(`非法音符类型 ${note.type}`);
    if (spl !== "none" && spl !== "*") throw new Error(`未支持的特殊音符 ${spl}`);
    let duration = frac(symbol, BigInt(type));
    if (spl === "*") duration = mul(duration, frac(3, 2));
    play(note.note, ornamented(duration, i));
    i += 1;
  }
  return { actions, end: at };
}
function convertYuanqin(raw, info) {
  const { actions, end } = yuanqinActions(raw, info);
  return finishActions(actions, info, end);
}
function midiActions(raw, info) {
  if (typeof raw.notes !== "string") throw new Error("midi notes 必须是字符串");
  if (!Number.isFinite(info.ticks) || info.ticks <= 0) throw new Error("非法 ticks");
  const actions = [];
  let elapsed = 0n;
  for (const rawEvent of raw.notes.split("|")) {
    const event = rawEvent.trim();
    if (!event) continue;
    if (event[0] === "*") {
      const bpm = Number(event.slice(1));
      if (!Number.isFinite(bpm) || bpm <= 0) throw new Error(`非法变速 ${event}`);
      actions.push({ at: frac(elapsed, BigInt(info.ticks)), kind: "tempo", bpm });
      continue;
    }
    const match = event.match(/^([A-Z])([A-Z@]+)(\d+)$/);
    if (!match) throw new Error(`非法 MIDI 事件 ${event}`);
    if (match[1] !== "D" && match[1] !== "U") throw new Error(`非法 MIDI 状态 ${match[1]}`);
    elapsed += BigInt(match[3]);
    if (match[2] !== "@") {
      actions.push({
        at: frac(elapsed, BigInt(info.ticks)),
        kind: match[1] === "D" ? "down" : "up",
        keys: match[2]
      });
    }
  }
  return { actions, end: frac(elapsed, BigInt(info.ticks)) };
}
function convertMidi(raw, info) {
  const { actions, end } = midiActions(raw, info);
  return finishActions(actions, info, end);
}
function decodeLegacyScore(raw) {
  const info = scoreInfoFromRaw(raw);
  if (raw.notes === void 0) throw new Error("缺少 notes");
  if (typeof raw.notes !== "string") throw new Error("旧谱 notes 必须是字符串");
  if (raw.notes.trim() === "") throw new Error("notes 不能为空");
  if (!Number.isFinite(info.bpm) || info.bpm <= 0) throw new Error("非法 BPM " + info.bpm);
  if (info.type !== "yuanqin" && info.type !== "midi" && info.type !== "keyboard") throw new Error("只支持旧 yuanqin、旧 midi 与 keyboard，收到 " + info.type);
  let end;
  let intervals;
  let tempoChanges;
  if (info.type === "keyboard") {
    ({ intervals, end } = keyboardIntervals(raw));
    tempoChanges = [];
  } else {
    const source = info.type === "yuanqin" ? yuanqinActions(raw, info) : midiActions(raw, info);
    ({ intervals, tempoChanges } = finishIntervals(source.actions, source.end));
    end = source.end;
  }
  for (const change of tempoChanges) {
    if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error("非法 BPM " + change.bpm);
  }
  return { bpm: info.bpm, timeSignature: info.timeSignature, ticks: info.ticks, end, intervals, tempoChanges };
}
function keyboardIntervals(raw) {
  if (typeof raw.notes !== "string") throw new Error("keyboard notes 必须是字符串");
  const bars = keySheetSerialization(raw.notes);
  const intervals = [];
  bars.forEach((bar, barIndex) => {
    const barStart = frac(BigInt(barIndex) * 4n);
    for (const note of bar.slice(1)) {
      const start = add(barStart, fractionFromNumber(note.offset));
      intervals.push({ key: note.key, start, end: add(start, fractionFromNumber(note.time)) });
    }
  });
  let end = frac(0);
  for (const interval of intervals) if (cmp(interval.end, end) > 0) end = interval.end;
  return { intervals, end };
}
function convertKeyboard(raw, info) {
  const { intervals } = keyboardIntervals(raw);
  return scheduleLegacyIntervals(intervals, info.bpm);
}
function convertScore(raw) {
  const info = scoreInfoFromRaw(raw);
  if (raw.notes === void 0) throw new Error("缺少 notes");
  if (typeof raw.notes === "string" && raw.notes.trim() === "") throw new Error("notes 不能为空");
  if (info.type === "yuanqin") return convertYuanqin(raw, info);
  if (info.type === "midi") return convertMidi(raw, info);
  if (info.type === "keyboard") return convertKeyboard(raw, info);
  throw new Error(`未知乐谱类型 ${info.type}`);
}

// src/domain/score/pitch/notation.ts
function parseTimeSignature(text) {
  const parts = text.trim().split("/");
  if (parts.length !== 2) throw new Error("非法拍号 " + text);
  const numerator = Number(parts[0]);
  const denominator = Number(parts[1]);
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator) || numerator <= 0 || denominator <= 0) throw new Error("非法拍号 " + text);
  return { numerator, denominator, barBeats: frac(4 * numerator, denominator) };
}
function positionToBeat(position, timeSignature) {
  if (!Number.isInteger(position.bar) || position.bar < 1) throw new Error("非法小节 " + position.bar);
  const barBeats = parseTimeSignature(timeSignature).barBeats;
  const offset = sub(position.beat, frac(1));
  if (cmp(offset, frac(0)) < 0) throw new Error("拍位不能小于 1");
  return add(mul(frac(position.bar - 1), barBeats), offset);
}
function beatToPosition(beat, timeSignature) {
  if (cmp(beat, frac(0)) < 0) throw new Error("绝对拍位不能小于 0");
  const barBeats = parseTimeSignature(timeSignature).barBeats;
  const barIndex = floorDiv(beat.n * barBeats.d, beat.d * barBeats.n);
  const inBar = sub(beat, mul(frac(barIndex), barBeats));
  return { bar: Number(barIndex) + 1, beat: add(inBar, frac(1)) };
}
function positionKey(position, duration) {
  return position.bar + ":" + fractionText(position.beat) + (duration ? ":" + fractionText(duration) : "");
}
function sortTempoChanges(changes, timeSignature) {
  return changes.map((change, seq) => ({ change, seq, beat: change.absoluteBeat ?? positionToBeat(change.at, timeSignature) })).sort((a, b) => cmp(a.beat, b.beat) || a.seq - b.seq).map((item) => item.change);
}
function floorDiv(n, d) {
  if (d <= 0n) throw new Error("分母必须为正");
  if (n >= 0n) return n / d;
  return -((-n + d - 1n) / d);
}

// src/domain/score/pitch/syntax.ts
var LETTER_SEMITONES = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11
};
var MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
var STAFF_OCTAVE_BASE = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71 };
var MAJOR_KEY_SIGNATURES = {
  C: [],
  G: ["F#"],
  D: ["F#", "C#"],
  A: ["F#", "C#", "G#"],
  E: ["F#", "C#", "G#", "D#"],
  B: ["F#", "C#", "G#", "D#", "A#"],
  "F#": ["F#", "C#", "G#", "D#", "A#", "E#"],
  "C#": ["F#", "C#", "G#", "D#", "A#", "E#", "B#"],
  F: ["Bb"],
  Bb: ["Bb", "Eb"],
  Eb: ["Bb", "Eb", "Ab"],
  Ab: ["Bb", "Eb", "Ab", "Db"],
  Db: ["Bb", "Eb", "Ab", "Db", "Gb"],
  Gb: ["Bb", "Eb", "Ab", "Db", "Gb", "Cb"],
  Cb: ["Bb", "Eb", "Ab", "Db", "Gb", "Cb", "Fb"]
};
var MODE_TO_MAJOR = {
  ionian: 0,
  major: 0,
  dorian: -2,
  phrygian: -4,
  lydian: -5,
  mixolydian: -7,
  aeolian: -9,
  minor: -9,
  min: -9,
  locrian: -11
};

// src/domain/score/pitch/tracks.ts
function buildTracks(document) {
  const groups = /* @__PURE__ */ new Map();
  for (const note of document.notes) {
    const start = positionToBeat(note.start, document.timeSignature);
    const key = start.n + "/" + start.d + ":" + note.duration.n + "/" + note.duration.d;
    let event = groups.get(key);
    if (!event) {
      event = { start, duration: note.duration, pitches: [] };
      groups.set(key, event);
    }
    if (!event.pitches.includes(note.pitch)) event.pitches.push(note.pitch);
  }
  const events = Array.from(groups.values()).sort((a, b) => cmp(a.start, b.start) || cmp(a.duration, b.duration) || a.pitches[0] - b.pitches[0]);
  for (const event of events) event.pitches.sort((a, b) => a - b);
  const tracks = [];
  for (const event of events) {
    let target;
    for (const track of tracks) {
      if (cmp(track.end, event.start) <= 0 && (!target || cmp(track.end, target.end) > 0)) target = track;
    }
    if (!target) {
      target = { end: event.start, events: [] };
      tracks.push(target);
    }
    target.events.push(event);
    target.end = add(event.start, event.duration);
  }
  return tracks.map((track) => ({ events: track.events }));
}

// src/domain/score/pitch/formats/staff.ts
var ORNAMENT_STEP = frac(1, 8);
var GRACE_HALF = frac(1, 2);
var DECORATION_NAMES = {
  arpeggio: "arpeggio",
  arp: "arpeggio",
  trill: "trill",
  tr: "trill",
  mordent: "mordent",
  lowermordent: "mordent",
  pralltriller: "pralltriller",
  uppermordent: "pralltriller",
  turn: "turn",
  staccato: "staccato",
  staccatissimo: "staccatissimo",
  tenuto: "tenuto"
};
var DYNAMIC_NAMES = /* @__PURE__ */ new Set(["p", "pp", "ppp", "pppp", "mp", "mf", "f", "ff", "fff", "ffff", "sf", "sfz", "fp", "sforzando", "piano", "forte", "accent", "marcato", "strongaccent"]);
function isSpace(char) {
  return char === " " || char === "	" || char === "\r" || char === "\n";
}
function isDigit(char) {
  return char !== void 0 && char >= "0" && char <= "9";
}
function isAsciiLetter(char) {
  return char >= "A" && char <= "Z" || char >= "a" && char <= "z";
}
function keySignatureFromMap(signature) {
  const result = {};
  for (const item of signature) {
    result[item[0]] = item[1] === "#" ? 1 : -1;
  }
  return result;
}
var LETTER_ORDER = "CDEFGAB";
var MODE_RELATIVE_LETTER_STEPS = {
  major: 0,
  ionian: 0,
  dorian: -1,
  phrygian: -2,
  lydian: -3,
  mixolydian: -4,
  minor: -5,
  min: -5,
  aeolian: -5,
  locrian: -6
};
var STAFF_MODE_MAP = {
  "": "major",
  maj: "major",
  major: "major",
  ion: "ionian",
  ionian: "ionian",
  m: "minor",
  min: "minor",
  minor: "minor",
  aeo: "aeolian",
  aeolian: "aeolian",
  dor: "dorian",
  dorian: "dorian",
  phr: "phrygian",
  phrygian: "phrygian",
  lyd: "lydian",
  lydian: "lydian",
  mix: "mixolydian",
  mixolydian: "mixolydian",
  loc: "locrian",
  locrian: "locrian"
};
function parseStaffKey(value) {
  const tokens = value.trim().split(/\s+/);
  const token = tokens[0];
  if (!token || token.toLowerCase() === "none") return {};
  let index = 0;
  const letter = token[index]?.toUpperCase();
  if (!letter || !(letter in LETTER_SEMITONES)) throw new Error("调号写法错误 " + value);
  index += 1;
  let accidental = 0;
  while (index < token.length && (token[index] === "#" || token[index] === "b")) {
    accidental += token[index] === "#" ? 1 : -1;
    index += 1;
  }
  let modeText = token.slice(index).toLowerCase();
  if (!modeText) {
    const spaced = tokens[1]?.toLowerCase() ?? "";
    if (spaced && STAFF_MODE_MAP[spaced]) modeText = spaced;
  }
  const mode = STAFF_MODE_MAP[modeText];
  if (!mode) throw new Error("不支持的调式 " + modeText);
  const tonic = ((LETTER_SEMITONES[letter] + accidental) % 12 + 12) % 12;
  const relativeLetter = LETTER_ORDER[(LETTER_ORDER.indexOf(letter) + MODE_RELATIVE_LETTER_STEPS[mode] + 7) % 7];
  let relativeAccidental = ((tonic + MODE_TO_MAJOR[mode]) % 12 + 12) % 12 - LETTER_SEMITONES[relativeLetter];
  if (relativeAccidental > 5) relativeAccidental -= 12;
  if (relativeAccidental < -6) relativeAccidental += 12;
  const relativeMajor = relativeLetter + (relativeAccidental > 0 ? "#".repeat(relativeAccidental) : "b".repeat(-relativeAccidental));
  const signature = MAJOR_KEY_SIGNATURES[relativeMajor];
  if (!signature) throw new Error("不支持的调号 " + value);
  return keySignatureFromMap(signature);
}
function parseTempo(value) {
  const equal = value.lastIndexOf("=");
  const text = equal >= 0 ? value.slice(equal + 1).trim() : value.trim();
  const bpm = parseFloat(text);
  if (!Number.isFinite(bpm) || bpm <= 0) throw new Error("非法 BPM " + value);
  return bpm;
}
function readMultiplier(text, start) {
  let index = start;
  let numeratorText = "";
  while (isDigit(text[index])) numeratorText += text[index++];
  let slashes = 0;
  while (text[index] === "/") {
    slashes += 1;
    index += 1;
  }
  let denominator = 1;
  if (slashes === 1) {
    let denominatorText = "";
    while (isDigit(text[index])) denominatorText += text[index++];
    denominator = denominatorText ? Number(denominatorText) : 2;
  } else if (slashes > 1) {
    denominator = 2 ** slashes;
  }
  const numerator = numeratorText ? Number(numeratorText) : 1;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) throw new Error("非法时值");
  const value = frac(numerator, denominator);
  if (cmp(value, frac(0)) <= 0) throw new Error("时值必须大于 0");
  return { value, next: index };
}
function normalizeMeter(value) {
  const token = value.trim().split(" ")[0];
  if (token === "C") return "4/4";
  if (token === "C|") return "2/2";
  return token;
}
var TUPLET_DEFAULT_Q = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 8: 3, 9: 8 };
function defaultTupletQ(count) {
  const known = TUPLET_DEFAULT_Q[count];
  if (known !== void 0) return known;
  let q = 1;
  while (q * 2 < count) q *= 2;
  return q;
}
function parseStaff(lines, context = {}) {
  let timeSignature = context.timeSignature ?? "4/4";
  let unitLength = frac(1, 4);
  const initialBpm = Number(context.bpm ?? 120);
  const ticks = Number(context.ticks ?? 480);
  let defaultKeySignature = {};
  const voices = /* @__PURE__ */ new Map();
  const tempoChanges = [];
  const diagnostics = [];
  const meters = [{ startBeat: frac(0), timeSignature, barBeats: parseTimeSignature(timeSignature).barBeats, startBar: 1 }];
  let musicStarted = false;
  function warn(code, message, line, column) {
    diagnostics.push({ severity: "warning", code, message, line, column });
  }
  function makeVoice(name) {
    return {
      name,
      cursor: frac(0),
      notes: [],
      keySignature: { ...defaultKeySignature },
      accidentals: {},
      pendingGraces: [],
      pendingDecorations: [],
      slurDepth: 0
    };
  }
  function ensureVoice(name) {
    let voice = voices.get(name);
    if (!voice) {
      voice = makeVoice(name);
      voices.set(name, voice);
    }
    return voice;
  }
  let currentVoice = ensureVoice("1");
  function unitBeats() {
    return mul(frac(4), unitLength);
  }
  function positionFor(beat) {
    let segment = meters[0];
    for (const candidate of meters) {
      if (cmp(candidate.startBeat, beat) <= 0) segment = candidate;
      else break;
    }
    const delta = sub(beat, segment.startBeat);
    const barOffset = delta.n * segment.barBeats.d / (delta.d * segment.barBeats.n);
    const inBar = sub(delta, mul(frac(barOffset), segment.barBeats));
    return { bar: segment.startBar + Number(barOffset), beat: add(inBar, frac(1)) };
  }
  function addMeterSegment(beat, meter) {
    const barBeats = parseTimeSignature(meter).barBeats;
    if (cmp(beat, frac(0)) === 0) {
      meters.length = 0;
      meters.push({ startBeat: frac(0), timeSignature: meter, barBeats, startBar: 1 });
      return;
    }
    const last = meters[meters.length - 1];
    if (cmp(beat, last.startBeat) === 0) {
      last.timeSignature = meter;
      last.barBeats = barBeats;
      return;
    }
    const position = positionFor(beat);
    meters.push({ startBeat: beat, timeSignature: meter, barBeats, startBar: position.bar });
  }
  function setTempo(bpm) {
    tempoChanges.push({ at: { bar: 1, beat: frac(1) }, absoluteBeat: currentVoice.cursor, bpm });
  }
  function applyField(fieldChar, value, line, column) {
    const field = fieldChar.toUpperCase();
    if (field === "M") {
      const meter = normalizeMeter(value);
      parseTimeSignature(meter);
      if (!musicStarted) {
        timeSignature = meter;
        meters.length = 0;
        meters.push({ startBeat: frac(0), timeSignature: meter, barBeats: parseTimeSignature(meter).barBeats, startBar: 1 });
      } else {
        addMeterSegment(currentVoice.cursor, meter);
      }
    } else if (field === "L") {
      const fraction = parseFraction(value.trim().split(" ")[0]);
      if (cmp(fraction, frac(0)) <= 0) throw new Error("非法单位时值 " + value);
      unitLength = fraction;
    } else if (field === "Q") {
      setTempo(parseTempo(value));
    } else if (field === "K") {
      const signature = parseStaffKey(value);
      if (!musicStarted) {
        for (const voice of voices.values()) {
          voice.keySignature = { ...signature };
          voice.accidentals = {};
        }
        defaultKeySignature = signature;
      } else {
        currentVoice.keySignature = signature;
        defaultKeySignature = signature;
        currentVoice.accidentals = {};
      }
    } else if (field === "V") {
      const name = value.trim().split(" ")[0] || "1";
      currentVoice = ensureVoice(name);
    }
  }
  function parseNoteAt(text, start, line) {
    let index = start;
    let explicit;
    while (index < text.length && (text[index] === "^" || text[index] === "_" || text[index] === "=")) {
      const char = text[index];
      if (char === "=") {
        explicit = 0;
        index += 1;
      } else if (char === "^") {
        let count = 0;
        while (text[index] === "^") {
          count += 1;
          index += 1;
        }
        explicit = count;
      } else {
        let count = 0;
        while (text[index] === "_") {
          count += 1;
          index += 1;
        }
        explicit = -count;
      }
    }
    const rawLetter = text[index];
    if (!rawLetter) throw new Error("缺少音名（第 " + line + " 行）");
    const upper = rawLetter.toUpperCase();
    if (!(upper in LETTER_SEMITONES)) throw new Error("无法识别的音名 " + rawLetter + "（第 " + line + " 行）");
    index += 1;
    const lower = rawLetter !== upper;
    let base = STAFF_OCTAVE_BASE[upper] + (lower ? 12 : 0);
    while (text[index] === "'" || text[index] === ",") {
      base += text[index] === "'" ? 12 : -12;
      index += 1;
    }
    const octave = 4 + Math.round((base - STAFF_OCTAVE_BASE[upper]) / 12);
    const accidentalKey = upper + ":" + Math.floor((base - 60) / 12);
    let accidental;
    if (explicit !== void 0) {
      accidental = explicit;
      currentVoice.accidentals[accidentalKey] = explicit;
    } else if (currentVoice.accidentals[accidentalKey] !== void 0) {
      accidental = currentVoice.accidentals[accidentalKey];
    } else {
      accidental = currentVoice.keySignature[upper] ?? 0;
    }
    const pitch = base + accidental;
    if (pitch < 0 || pitch > 127) throw new Error("音高超出 MIDI 范围（第 " + line + " 行）");
    return { pitch, letter: upper, octave, next: index };
  }
  function neighborPitch(voice, info, direction) {
    let index = LETTER_ORDER.indexOf(info.letter) + direction;
    let octave = info.octave;
    while (index < 0) {
      index += 7;
      octave -= 1;
    }
    while (index >= 7) {
      index -= 7;
      octave += 1;
    }
    const letter = LETTER_ORDER[index];
    const accidental = voice.accidentals[letter + ":" + (octave - 4)] ?? voice.keySignature[letter] ?? 0;
    const pitch = 12 * (octave + 1) + LETTER_SEMITONES[letter] + accidental;
    if (pitch < 0 || pitch > 127) throw new Error("装饰音音高超出 MIDI 范围");
    return pitch;
  }
  function pushPitch(voice, atBeat, duration, pitch) {
    const note = { pitch, voice: voice.name, start: { bar: 1, beat: frac(1) }, duration, absoluteBeat: atBeat };
    voice.notes.push(note);
    return note;
  }
  function emitOrnament(voice, info, start, duration, ornament) {
    const created = [];
    const push = (offset, length, pitch) => {
      created.push(pushPitch(voice, add(start, offset), length, pitch));
    };
    const main2 = info.pitch;
    const upper = neighborPitch(voice, info, 1);
    if (ornament === "trill") {
      const steps = div(duration, ORNAMENT_STEP);
      let count = Number(steps.n / steps.d);
      if (count < 1) count = 1;
      if (count % 2 === 0) count += 1;
      const stepDuration = div(duration, frac(count));
      for (let i = 0; i < count; i += 1) {
        push(mul(stepDuration, frac(i)), stepDuration, i % 2 === 0 ? main2 : upper);
      }
      return created;
    }
    if (ornament === "turn") {
      const lower2 = neighborPitch(voice, info, -1);
      const quarter = div(duration, frac(4));
      const pitches = [upper, main2, lower2, main2];
      for (let i = 0; i < pitches.length; i += 1) push(mul(quarter, frac(i)), quarter, pitches[i]);
      return created;
    }
    const lower = neighborPitch(voice, info, -1);
    const third = div(duration, frac(3));
    const unit = cmp(ORNAMENT_STEP, third) < 0 ? ORNAMENT_STEP : third;
    const rest = sub(duration, mul(unit, frac(2)));
    const middle = ornament === "mordent" ? lower : upper;
    push(frac(0), unit, main2);
    push(unit, unit, middle);
    push(mul(unit, frac(2)), rest, main2);
    return created;
  }
  function consumeTuplet(voice) {
    if (!voice.tuplet) return;
    voice.tuplet.remaining -= 1;
    if (voice.tuplet.remaining <= 0) voice.tuplet = void 0;
  }
  function emitEvent(pitches, written, line, column) {
    const voice = currentVoice;
    const start = voice.cursor;
    const decorations = voice.pendingDecorations;
    voice.pendingDecorations = [];
    const graces = voice.pendingGraces;
    voice.pendingGraces = [];
    const isRest = pitches.length === 0;
    if (isRest) {
      if (voice.lastEvent?.tied && !voice.lastEvent.rest) warn("tie", "延音线后没有同音高的音符，已按原时值结束", line, column);
      if (graces.length > 0) warn("grace", "装饰音后面是休止符，已忽略装饰音", line, column);
      voice.lastEvent = { notes: [], rest: true, tied: false };
      voice.cursor = add(start, written);
      consumeTuplet(voice);
      return;
    }
    let arpeggio = false;
    let ornament;
    let lengthFactor = frac(1);
    for (const decoration of decorations) {
      if (decoration === "arpeggio") arpeggio = true;
      else if (decoration === "trill" || decoration === "mordent" || decoration === "pralltriller" || decoration === "turn") ornament = decoration;
      else if (decoration === "staccato") lengthFactor = frac(1, 2);
      else if (decoration === "staccatissimo") lengthFactor = frac(1, 4);
    }
    let principalStart = start;
    let principalSlot = written;
    if (graces.length > 0) {
      let totalWeight = frac(0);
      for (const grace of graces) totalWeight = add(totalWeight, grace.weight);
      const graceTotal = mul(written, GRACE_HALF);
      principalSlot = sub(written, graceTotal);
      let graceStart = start;
      for (const grace of graces) {
        const graceDuration = mul(graceTotal, div(grace.weight, totalWeight));
        for (const gracePitch of grace.pitches) pushPitch(voice, graceStart, graceDuration, gracePitch.pitch);
        graceStart = add(graceStart, graceDuration);
      }
      principalStart = graceStart;
    }
    const soundingDuration = mul(principalSlot, lengthFactor);
    const previous = voice.lastEvent && !voice.lastEvent.rest && voice.lastEvent.tied ? voice.lastEvent : void 0;
    const tiedByPitch = /* @__PURE__ */ new Map();
    if (previous) for (const note of previous.notes) tiedByPitch.set(note.pitch, note);
    const matchedTied = /* @__PURE__ */ new Set();
    const continuedNotes = [];
    const freshPitches = [];
    const seenFresh = /* @__PURE__ */ new Set();
    for (const pitch of pitches) {
      const tied = tiedByPitch.get(pitch.pitch);
      if (tied && !matchedTied.has(tied)) {
        tied.duration = add(tied.duration, soundingDuration);
        matchedTied.add(tied);
        continuedNotes.push(tied);
      } else if (!seenFresh.has(pitch.pitch)) {
        seenFresh.add(pitch.pitch);
        freshPitches.push(pitch);
      }
    }
    if (previous) {
      for (const tied of previous.notes) {
        if (!matchedTied.has(tied)) warn("tie", "延音线连接的音高没有紧接着重复，已按原时值结束", line, column);
      }
    }
    let arpeggioStep = frac(0);
    if (arpeggio && freshPitches.length > 1) {
      const fitted = div(soundingDuration, frac(freshPitches.length));
      arpeggioStep = cmp(ORNAMENT_STEP, fitted) < 0 ? ORNAMENT_STEP : fitted;
      freshPitches.sort((a, b) => a.pitch - b.pitch);
    }
    const freshNotes = [];
    for (let i = 0; i < freshPitches.length; i += 1) {
      const offset = mul(arpeggioStep, frac(i));
      const noteStart = add(principalStart, offset);
      const noteDuration = sub(soundingDuration, offset);
      if (ornament) {
        freshNotes.push(...emitOrnament(voice, freshPitches[i], noteStart, noteDuration, ornament));
      } else {
        freshNotes.push(pushPitch(voice, noteStart, noteDuration, freshPitches[i].pitch));
      }
    }
    voice.lastEvent = { notes: [...continuedNotes, ...freshNotes], rest: false, tied: false };
    voice.cursor = add(start, written);
    consumeTuplet(voice);
  }
  function parseGraceGroup(inner, line) {
    let index = 0;
    let found = 0;
    while (index < inner.length) {
      while (index < inner.length && (isSpace(inner[index]) || inner[index] === "/")) index += 1;
      if (index >= inner.length) break;
      const pitches = [];
      if (inner[index] === "[") {
        const close = inner.indexOf("]", index + 1);
        if (close < 0) throw new Error("装饰音和弦没有闭合（第 " + line + " 行）");
        const chord = inner.slice(index + 1, close);
        let j = 0;
        while (j < chord.length) {
          if (isSpace(chord[j])) {
            j += 1;
            continue;
          }
          const note = parseNoteAt(chord, j, line);
          pitches.push({ pitch: note.pitch, letter: note.letter, octave: note.octave });
          j = note.next;
        }
        if (pitches.length === 0) throw new Error("装饰音和弦不能为空（第 " + line + " 行）");
        index = close + 1;
      } else {
        if (!isAsciiLetter(inner[index]) && inner[index] !== "^" && inner[index] !== "_" && inner[index] !== "=") {
          throw new Error("装饰音只能包含音符（第 " + line + " 行）");
        }
        const note = parseNoteAt(inner, index, line);
        pitches.push({ pitch: note.pitch, letter: note.letter, octave: note.octave });
        index = note.next;
      }
      let weight = frac(1);
      if (index < inner.length && (isDigit(inner[index]) || inner[index] === "/")) {
        const multiplier = readMultiplier(inner, index);
        weight = multiplier.value;
        index = multiplier.next;
      }
      currentVoice.pendingGraces.push({ pitches, weight });
      found += 1;
    }
    if (found === 0) throw new Error("装饰音不能为空（第 " + line + " 行）");
  }
  function parseBodyLine(text, lineNumber) {
    let index = 0;
    while (index < text.length) {
      const char = text[index];
      if (isSpace(char)) {
        index += 1;
        continue;
      }
      if (char === "%") break;
      if (char === "|" || char === ":") {
        currentVoice.accidentals = {};
        while (index < text.length && (text[index] === "|" || text[index] === ":")) index += 1;
        if (text[index] === "]") index += 1;
        continue;
      }
      if (char === "[" && text[index + 1] === "|") {
        currentVoice.accidentals = {};
        index += 2;
        continue;
      }
      if (char === "!" || char === "+") {
        const close = text.indexOf(char, index + 1);
        if (close < 0) {
          warn("decoration", "装饰标记没有闭合，已忽略", lineNumber, index + 1);
          break;
        }
        const name = text.slice(index + 1, close).trim().toLowerCase();
        const mapped = DECORATION_NAMES[name];
        if (mapped) currentVoice.pendingDecorations.push(mapped);
        else if (DYNAMIC_NAMES.has(name)) warn("unsupported-technique", "游戏乐器无法改变力度，已忽略 " + name + "，按原谱时值演奏", lineNumber, index + 1);
        else if (name === "fermata") warn("decoration", "延长记号没有固定时值，已按原谱时值演奏", lineNumber, index + 1);
        else if (name === "breath") warn("decoration", "换气记号无法在游戏内表现，已忽略", lineNumber, index + 1);
        else warn("decoration", "不支持装饰 " + name + "，已忽略", lineNumber, index + 1);
        index = close + 1;
        continue;
      }
      if (char === "{") {
        const close = text.indexOf("}", index + 1);
        if (close < 0) throw new Error("装饰音没有闭合（第 " + lineNumber + " 行）");
        parseGraceGroup(text.slice(index + 1, close), lineNumber);
        index = close + 1;
        continue;
      }
      if (char === "(") {
        if (isDigit(text[index + 1])) {
          index += 1;
          let countText = "";
          while (isDigit(text[index])) countText += text[index++];
          const count = Number(countText);
          if (!Number.isInteger(count) || count < 2) throw new Error("非法连音数（第 " + lineNumber + " 行）");
          let inTimeText = "";
          let affectedText = "";
          if (text[index] === ":") {
            index += 1;
            while (isDigit(text[index])) inTimeText += text[index++];
            if (text[index] === ":") {
              index += 1;
              while (isDigit(text[index])) affectedText += text[index++];
            }
          }
          const inTime = inTimeText ? Number(inTimeText) : defaultTupletQ(count);
          const affected = affectedText ? Number(affectedText) : count;
          if (!Number.isInteger(inTime) || inTime <= 0) throw new Error("非法连音比例（第 " + lineNumber + " 行）");
          if (!Number.isInteger(affected) || affected <= 0) throw new Error("非法连音音符数（第 " + lineNumber + " 行）");
          currentVoice.tuplet = { remaining: affected, factor: frac(inTime, count) };
        } else {
          currentVoice.slurDepth += 1;
          warn("slur", "游戏乐器无法连奏，圆滑线按普通逐音演奏", lineNumber, index + 1);
          index += 1;
        }
        continue;
      }
      if (char === ")") {
        if (currentVoice.slurDepth > 0) currentVoice.slurDepth -= 1;
        else warn("slur", "多余的圆滑线结束括号，已忽略", lineNumber, index + 1);
        index += 1;
        continue;
      }
      if (char === "-") {
        const last = currentVoice.lastEvent;
        if (last && !last.rest) last.tied = true;
        else warn("tie", "延音线前面没有可延长的音符，已忽略", lineNumber, index + 1);
        index += 1;
        continue;
      }
      if (char === "[") {
        const close = text.indexOf("]", index + 1);
        if (close < 0) throw new Error("和弦或行内字段没有闭合（第 " + lineNumber + " 行）");
        const inner = text.slice(index + 1, close);
        if (inner.length >= 2 && isAsciiLetter(inner[0]) && inner[1] === ":") {
          applyField(inner[0], inner.slice(2), lineNumber, index + 1);
          index = close + 1;
          continue;
        }
        const pitches = [];
        let j = 0;
        while (j < inner.length) {
          if (isSpace(inner[j])) {
            j += 1;
            continue;
          }
          const note2 = parseNoteAt(inner, j, lineNumber);
          pitches.push({ pitch: note2.pitch, letter: note2.letter, octave: note2.octave });
          j = note2.next;
        }
        if (pitches.length === 0) throw new Error("和弦不能为空（第 " + lineNumber + " 行）");
        const multiplier2 = readMultiplier(text, close + 1);
        const factor2 = currentVoice.tuplet?.factor ?? frac(1);
        emitEvent(pitches, mul(mul(unitBeats(), multiplier2.value), factor2), lineNumber, index + 1);
        index = multiplier2.next;
        continue;
      }
      if (char === "z" || char === "x") {
        const multiplier2 = readMultiplier(text, index + 1);
        const factor2 = currentVoice.tuplet?.factor ?? frac(1);
        emitEvent([], mul(mul(unitBeats(), multiplier2.value), factor2), lineNumber, index + 1);
        index = multiplier2.next;
        continue;
      }
      if (char === "]" || char === "}") throw new Error("无法识别的符号 " + char + "（第 " + lineNumber + " 行）");
      const note = parseNoteAt(text, index, lineNumber);
      const multiplier = readMultiplier(text, note.next);
      const factor = currentVoice.tuplet?.factor ?? frac(1);
      emitEvent([{ pitch: note.pitch, letter: note.letter, octave: note.octave }], mul(mul(unitBeats(), multiplier.value), factor), lineNumber, index + 1);
      index = multiplier.next;
    }
  }
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const raw = lines[lineIndex];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("%")) continue;
    if (trimmed.length >= 2 && trimmed[0] >= "A" && trimmed[0] <= "Z" && trimmed[1] === ":") {
      applyField(trimmed[0], trimmed.slice(2), lineIndex + 1, 1);
      continue;
    }
    musicStarted = true;
    parseBodyLine(raw, lineIndex + 1);
  }
  for (const voice of voices.values()) {
    for (const note of voice.notes) {
      if (note.absoluteBeat !== void 0) note.start = positionFor(note.absoluteBeat);
    }
  }
  for (const change of tempoChanges) {
    if (change.absoluteBeat !== void 0) change.at = positionFor(change.absoluteBeat);
  }
  const notes = Array.from(voices.values()).flatMap((voice) => voice.notes).sort((a, b) => {
    const aBeat = a.absoluteBeat ?? frac(0);
    const bBeat = b.absoluteBeat ?? frac(0);
    const byBeat = cmp(aBeat, bBeat);
    return byBeat !== 0 ? byBeat : a.voice.localeCompare(b.voice) || a.pitch - b.pitch;
  });
  const document = {
    bpm: initialBpm,
    timeSignature,
    ticks,
    notes,
    tempoChanges: sortTempoChanges(tempoChanges, timeSignature)
  };
  return { document, diagnostics };
}
var STAFF_SPELLING = [
  ["C", 0],
  ["C", 1],
  ["D", 0],
  ["D", 1],
  ["E", 0],
  ["F", 0],
  ["F", 1],
  ["G", 0],
  ["G", 1],
  ["A", 0],
  ["A", 1],
  ["B", 0]
];
function staffPitchName(pitch, accidentals) {
  const pc = (pitch % 12 + 12) % 12;
  const octave = Math.floor(pitch / 12) - 1;
  const [letter, accidental] = STAFF_SPELLING[pc];
  const stateKey = letter + ":" + octave;
  const current = accidentals.get(stateKey) ?? 0;
  let prefix = "";
  if (accidental !== current) {
    prefix = accidental === 1 ? "^" : "=";
    accidentals.set(stateKey, accidental);
  }
  const name = octave <= 4 ? letter + ",".repeat(4 - octave) : letter.toLowerCase() + "'".repeat(octave - 5);
  return prefix + name;
}
function staffMultiplier(value) {
  if (value.d === 1n) return value.n === 1n ? "" : String(value.n);
  return value.n + "/" + value.d;
}
function wrapTokens(tokens, limit = 110) {
  const lines = [];
  let line = "";
  for (const token of tokens) {
    if (line && line.length + 1 + token.length > limit) {
      lines.push(line);
      line = token;
    } else {
      line = line ? line + " " + token : token;
    }
  }
  if (line) lines.push(line);
  return lines;
}
function emitStaff(document, options = {}) {
  const lines = ["X:1"];
  if (options.title) lines.push("T:" + options.title);
  lines.push("M:" + document.timeSignature, "L:1/4", "Q:1/4=" + document.bpm, "K:C");
  const tempos = sortTempoChanges(document.tempoChanges, document.timeSignature);
  if (tempos.length > 0) {
    lines.push("V:tempo");
    let cursor = frac(0);
    for (const change of tempos) {
      const beat = change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature);
      if (cmp(beat, cursor) > 0) {
        lines.push("z" + staffMultiplier(sub(beat, cursor)));
        cursor = beat;
      }
      lines.push("Q:1/4=" + change.bpm);
    }
  }
  const tracks = buildTracks(document);
  tracks.forEach((track, index) => {
    lines.push("V:" + (index + 1));
    const accidentals = /* @__PURE__ */ new Map();
    const tokens = [];
    let cursor = frac(0);
    for (const event of track.events) {
      if (cmp(event.start, cursor) > 0) {
        tokens.push("z" + staffMultiplier(sub(event.start, cursor)));
      }
      const names = event.pitches.map((pitch) => staffPitchName(pitch, accidentals));
      const body = names.length === 1 ? names[0] : "[" + names.join(" ") + "]";
      tokens.push(body + staffMultiplier(event.duration));
      cursor = add(event.start, event.duration);
    }
    lines.push(...wrapTokens(tokens));
  });
  return lines;
}

// src/domain/score/pitch/formats/jianpu.ts
function parseKeySemitone(text) {
  const value = text.trim();
  if (value.length < 1) throw new Error("调号写法错误");
  let accidental = 0;
  let letter = "";
  let index = 0;
  if (value[0] === "#" || value[0] === "b") {
    accidental += value[0] === "#" ? 1 : -1;
    index += 1;
  }
  if (index >= value.length || !(value[index] in LETTER_SEMITONES)) throw new Error("调号写法错误");
  letter = value[index];
  index += 1;
  while (index < value.length) {
    if (value[index] === "#") accidental += 1;
    else if (value[index] === "b") accidental -= 1;
    else throw new Error("调号写法错误");
    index += 1;
  }
  return (LETTER_SEMITONES[letter] + accidental + 12) % 12;
}
function parseDurationSuffix(text) {
  let index = 0;
  let halves = 0;
  let dots = 0;
  let explicit;
  while (index < text.length) {
    const char = text[index];
    if (char === "_") {
      halves += 1;
      index += 1;
    } else if (char === ".") {
      dots += 1;
      index += 1;
    } else if (char === ":") {
      index += 1;
      const start = index;
      while (index < text.length && text[index] !== ":" && text[index] !== "_" && text[index] !== ".") index += 1;
      if (index === start) throw new Error("显式时值缺少拍数");
      explicit = parseFraction(text.slice(start, index));
    } else {
      throw new Error("无法识别的时值符号 " + char);
    }
  }
  if (explicit !== void 0 && (halves !== 0 || dots !== 0)) throw new Error("显式时值不能与减时线或附点叠加");
  if (explicit !== void 0) {
    if (cmp(explicit, frac(0)) <= 0) throw new Error("时值必须大于 0");
    return explicit;
  }
  let base = frac(1);
  for (let i = 0; i < halves; i += 1) base = mul(base, frac(1, 2));
  let multiplier = frac(1);
  for (let i = 1; i <= dots; i += 1) multiplier = add(multiplier, frac(1n, 1n << BigInt(i)));
  return mul(base, multiplier);
}
function readPitchSpec(token, track) {
  let index = 0;
  let accidental = 0;
  while (token[index] === "#" || token[index] === "b") {
    accidental += token[index] === "#" ? 1 : -1;
    index += 1;
  }
  if (index >= token.length) throw new Error("升降号后面应该是 1–7 的数字");
  const digit = token[index];
  if (!"01234567".includes(digit)) throw new Error("升降号后面应该是 1–7 的数字");
  index += 1;
  let octaveShift = 0;
  while (token[index] === "'" || token[index] === ",") {
    octaveShift += token[index] === "'" ? 1 : -1;
    index += 1;
  }
  if (digit === "0") {
    if (accidental !== 0 || octaveShift !== 0) throw new Error("休止符不能带升降号或八度标记");
    return { rest: true, pitch: 0, consumed: index };
  }
  const degree = Number(digit);
  const pitch = 12 * (track.octave + 1) + track.keySemitone + MAJOR_SCALE[degree - 1] + accidental + octaveShift * 12;
  if (pitch < 0 || pitch > 127) throw new Error("音高超出 MIDI 范围");
  return { rest: false, pitch, consumed: index };
}
function isSpace2(char) {
  return char === " " || char === "	" || char === "\r" || char === "\n";
}
function splitTokens(text) {
  const result = [];
  let token = "";
  for (const char of text) {
    if (isSpace2(char)) {
      if (token) result.push(token);
      token = "";
    } else {
      token += char;
    }
  }
  if (token) result.push(token);
  return result;
}
function parseJianpu(lines, context = {}) {
  const source = lines.join("\n");
  const timeSignature = context.timeSignature ?? "4/4";
  const ticks = Number(context.ticks ?? 480);
  let index = 0;
  let line = 1;
  let column = 1;
  const initialBpm = Number(context.bpm ?? 90);
  let defaultKeySemitone = 0;
  let defaultOctave = 4;
  const tempoChanges = [];
  const diagnostics = [];
  const finishedTracks = [];
  function makeTrack(name) {
    return { name, cursor: frac(0), notes: [], keySemitone: defaultKeySemitone, octave: defaultOctave };
  }
  let current = makeTrack("1");
  function fail(message) {
    throw new Error(message + "（第 " + line + " 行第 " + column + " 列）");
  }
  function advance() {
    const char = source[index];
    index += 1;
    if (char === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return char;
  }
  function skipSpaceAndComments() {
    while (index < source.length) {
      const char = source[index];
      if (isSpace2(char)) {
        advance();
      } else if (char === "/" && source[index + 1] === "/") {
        while (index < source.length && source[index] !== "\n") advance();
      } else {
        break;
      }
    }
  }
  function emit(pitches, duration, rest) {
    if (rest) {
      current.cursor = add(current.cursor, duration);
      current.lastEvent = { notes: [], rest: true };
      return;
    }
    const start = beatToPosition(current.cursor, timeSignature);
    const notation = { keyTonic: current.keySemitone, keyOctave: current.octave };
    const created = pitches.map((pitch) => ({ pitch, voice: current.name, start, duration, notation }));
    current.notes.push(...created);
    current.cursor = add(current.cursor, duration);
    current.lastEvent = { notes: created, rest: false };
  }
  function extendLast() {
    const event = current.lastEvent;
    if (!event) fail("延音线前面没有音符");
    for (const note of event.notes) note.duration = add(note.duration, frac(1));
    current.cursor = add(current.cursor, frac(1));
  }
  while (true) {
    skipSpaceAndComments();
    if (index >= source.length) break;
    const char = source[index];
    if (char === "|") {
      advance();
      continue;
    }
    if (char === "@") {
      let token2 = "@";
      advance();
      while (index < source.length && !isSpace2(source[index]) && source[index] !== "|") token2 += advance();
      const equal = token2.indexOf("=");
      if (equal < 0) fail("指令缺少等号");
      const name = token2.slice(1, equal);
      const value = token2.slice(equal + 1);
      if (name === "bpm") {
        const bpm = Number(value);
        if (!Number.isFinite(bpm) || bpm <= 0) fail("非法 BPM");
        tempoChanges.push({ at: beatToPosition(current.cursor, timeSignature), bpm });
      } else if (name === "key") {
        const semitone = parseKeySemitone(value);
        current.keySemitone = semitone;
        defaultKeySemitone = semitone;
      } else if (name === "octave") {
        const octave = Number(value);
        if (!Number.isInteger(octave) || octave < -1 || octave > 8) fail("@octave 应为 -1 到 8 的整数");
        current.octave = octave;
        defaultOctave = octave;
      } else if (name === "track") {
        if (!value) fail("@track 缺少轨道名");
        if (current.notes.length === 0 && cmp(current.cursor, frac(0)) === 0) {
          current = makeTrack(value);
        } else {
          finishedTracks.push(current);
          current = makeTrack(value);
        }
      } else {
        fail("未知指令 @" + name);
      }
      continue;
    }
    if (char === "-") {
      advance();
      extendLast();
      continue;
    }
    if (char === "[") {
      advance();
      let inner = "";
      while (index < source.length && source[index] !== "]") inner += advance();
      if (index >= source.length) fail("和弦没有闭合");
      advance();
      let suffix = "";
      while (index < source.length && "_.:0123456789/".includes(source[index])) suffix += advance();
      const duration2 = parseDurationSuffix(suffix);
      const parts = splitTokens(inner);
      if (parts.length === 0) fail("和弦不能为空");
      const pitches = [];
      for (const part of parts) {
        const spec2 = readPitchSpec(part, current);
        if (spec2.rest) fail("和弦内不能包含休止符");
        if (spec2.consumed !== part.length) fail("和弦内不能写时值标记");
        pitches.push(spec2.pitch);
      }
      emit(pitches, duration2, false);
      continue;
    }
    if (char === "{") {
      advance();
      let inner = "";
      while (index < source.length && source[index] !== "}") {
        if (source[index] === "{") fail("不支持嵌套三连音");
        inner += advance();
      }
      if (index >= source.length) fail("三连音没有闭合");
      advance();
      const parts = splitTokens(inner);
      if (parts.length === 0) fail("三连音不能为空");
      for (const part of parts) {
        const spec2 = readPitchSpec(part, current);
        const base = parseDurationSuffix(part.slice(spec2.consumed));
        const duration2 = mul(base, frac(2, 3));
        if (spec2.rest) emit([], duration2, true);
        else emit([spec2.pitch], duration2, false);
      }
      continue;
    }
    if (char === "]" || char === "}") fail("无法识别的符号 " + char);
    let token = "";
    while (index < source.length) {
      const currentChar = source[index];
      if (isSpace2(currentChar) || currentChar === "|" || currentChar === "[" || currentChar === "]" || currentChar === "{" || currentChar === "}" || currentChar === "-" || currentChar === "@") break;
      token += advance();
    }
    if (!token) fail("无法识别的符号 " + char);
    if (token.startsWith("1=")) {
      const semitone = parseKeySemitone(token.slice(2));
      current.keySemitone = semitone;
      defaultKeySemitone = semitone;
      continue;
    }
    const spec = readPitchSpec(token, current);
    const duration = parseDurationSuffix(token.slice(spec.consumed));
    if (spec.rest) emit([], duration, true);
    else emit([spec.pitch], duration, false);
  }
  if (current.notes.length > 0) finishedTracks.push(current);
  const notes = finishedTracks.flatMap((track) => track.notes).sort((a, b) => {
    const byBeat = cmp(positionToBeat(a.start, timeSignature), positionToBeat(b.start, timeSignature));
    return byBeat !== 0 ? byBeat : a.voice.localeCompare(b.voice) || a.pitch - b.pitch;
  });
  const document = {
    bpm: initialBpm,
    timeSignature,
    ticks,
    notes,
    tempoChanges: sortTempoChanges(tempoChanges, timeSignature),
    notation: { keyTonic: defaultKeySemitone, keyOctave: defaultOctave }
  };
  return { document, diagnostics };
}
var JIANPU_SPELLING = [
  [1, 0],
  [1, 1],
  [2, 0],
  [2, 1],
  [3, 0],
  [4, 0],
  [4, 1],
  [5, 0],
  [5, 1],
  [6, 0],
  [6, 1],
  [7, 0]
];
function jianpuPitchName(pitch) {
  const pc = (pitch % 12 + 12) % 12;
  const [degree, accidental] = JIANPU_SPELLING[pc];
  const natural = MAJOR_SCALE[degree - 1];
  const shift = (pitch - 60 - natural - accidental) / 12;
  const marks = shift > 0 ? "'".repeat(shift) : ",".repeat(-shift);
  return (accidental === 1 ? "#" : "") + degree + marks;
}
function jianpuNumber(value) {
  return value.d === 1n ? String(value.n) : value.n + "/" + value.d;
}
function wrapJianpuTokens(tokens, limit = 110) {
  const lines = [];
  let line = "";
  for (const token of tokens) {
    if (line && line.length + 1 + token.length > limit) {
      lines.push(line);
      line = token;
    } else {
      line = line ? line + " " + token : token;
    }
  }
  if (line) lines.push(line);
  return lines;
}
function emitJianpu(document) {
  const lines = ["@key=C", "@octave=4", "@bpm=" + document.bpm];
  const tempos = sortTempoChanges(document.tempoChanges, document.timeSignature);
  if (tempos.length > 0) {
    lines.push("@track=速度");
    let cursor = frac(0);
    for (const change of tempos) {
      const beat = change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature);
      if (cmp(beat, cursor) > 0) {
        lines.push("0:" + jianpuNumber(sub(beat, cursor)));
        cursor = beat;
      }
      lines.push("@bpm=" + change.bpm);
    }
  }
  const tracks = buildTracks(document);
  tracks.forEach((track, index) => {
    lines.push("@track=声部" + (index + 1));
    const tokens = [];
    let cursor = frac(0);
    for (const event of track.events) {
      if (cmp(event.start, cursor) > 0) tokens.push("0:" + jianpuNumber(sub(event.start, cursor)));
      const body = event.pitches.length === 1 ? jianpuPitchName(event.pitches[0]) : "[" + event.pitches.map(jianpuPitchName).join(" ") + "]";
      tokens.push(body + ":" + jianpuNumber(event.duration));
      cursor = add(event.start, event.duration);
    }
    lines.push(...wrapJianpuTokens(tokens));
  });
  return lines;
}

// src/domain/score/pitch/formats/midi.ts
function parseMidi(lines, context = {}) {
  const timeSignature = context.timeSignature ?? "4/4";
  const ticks = Number(context.ticks ?? 480);
  if (!Number.isFinite(ticks) || ticks <= 0) throw new Error("非法 ticks");
  const initialBpm = Number(context.bpm ?? 120);
  const notes = [];
  const tempoChanges = [];
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const text = lines[lineIndex].trim();
    if (!text || text.startsWith("//")) continue;
    const parts = text.split("|").map((part) => part.trim());
    if (parts[0] === "@tempo") {
      if (parts.length !== 3) throw new Error("MIDI 变速行应为 @tempo|tick|bpm（第 " + (lineIndex + 1) + " 行）");
      const tick = Number(parts[1]);
      const bpm = Number(parts[2]);
      if (!Number.isInteger(tick) || tick < 0 || !Number.isFinite(bpm) || bpm <= 0) throw new Error("非法 MIDI 变速（第 " + (lineIndex + 1) + " 行）");
      tempoChanges.push({ at: beatToPosition(frac(tick, ticks), timeSignature), bpm });
      continue;
    }
    if (parts.length !== 4) throw new Error("MIDI 音符行应为 voice|startTick|durationTick|pitch（第 " + (lineIndex + 1) + " 行）");
    const voice = parts[0] || "1";
    const startTick = Number(parts[1]);
    const durationTick = Number(parts[2]);
    const pitch = Number(parts[3]);
    if (!Number.isInteger(startTick) || startTick < 0) throw new Error("非法起始 tick（第 " + (lineIndex + 1) + " 行）");
    if (!Number.isInteger(durationTick) || durationTick <= 0) throw new Error("非法时值 tick（第 " + (lineIndex + 1) + " 行）");
    if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) throw new Error("非法音高（第 " + (lineIndex + 1) + " 行）");
    notes.push({
      pitch,
      voice,
      start: beatToPosition(frac(startTick, ticks), timeSignature),
      duration: frac(durationTick, ticks)
    });
  }
  notes.sort((a, b) => {
    const byBeat = cmp(positionToBeat(a.start, timeSignature), positionToBeat(b.start, timeSignature));
    return byBeat !== 0 ? byBeat : a.voice.localeCompare(b.voice) || a.pitch - b.pitch;
  });
  const document = {
    bpm: initialBpm,
    timeSignature,
    ticks,
    notes,
    tempoChanges: sortTempoChanges(tempoChanges, timeSignature)
  };
  return { document, diagnostics: [] };
}
function beatToTicks(beat, ticks) {
  const scaled = beat.n * BigInt(ticks);
  return Number((scaled + beat.d / 2n) / beat.d);
}
function emitMidi(document) {
  const ticks = Number(document.ticks);
  if (!Number.isInteger(ticks) || ticks <= 0) throw new Error("非法 ticks");
  const notes = [];
  const tracks = buildTracks(document);
  tracks.forEach((track, trackIndex) => {
    for (const event of track.events) {
      const startTick = beatToTicks(event.start, ticks);
      const durationTick = Math.max(1, beatToTicks(event.duration, ticks));
      for (const pitch of event.pitches) notes.push({ track: trackIndex, startTick, durationTick, pitch });
    }
  });
  notes.sort((a, b) => a.startTick - b.startTick || a.track - b.track || a.pitch - b.pitch);
  const lines = notes.map((note) => note.track + 1 + "|" + note.startTick + "|" + note.durationTick + "|" + note.pitch);
  for (const change of sortTempoChanges(document.tempoChanges, document.timeSignature)) {
    const beat = change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature);
    lines.push("@tempo|" + beatToTicks(beat, ticks) + "|" + change.bpm);
  }
  return lines;
}

// src/domain/score/pitch/fit.ts
function chooseTransposition(notes, profile) {
  let bestOffset = 0;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let offset = -36; offset <= 36; offset += 1) {
    let cost = 0;
    for (const note of notes) {
      const desired = note.pitch + offset;
      const nearest = nearestPitchKey(profile, desired);
      if (!nearest) throw new Error("乐器没有可用的单音键");
      cost += Math.abs(nearest.pitch - desired);
    }
    if (cost < bestCost || cost === bestCost && Math.abs(offset) < Math.abs(bestOffset)) {
      bestCost = cost;
      bestOffset = offset;
    }
  }
  return bestOffset;
}
function pitchSetText(pitches) {
  return pitches.join(",");
}
function fitNotes(notes, profile, options = {}) {
  if (profile.kind !== "pitched" || singleKeys(profile).length === 0) {
    throw new Error("目标乐器 " + profile.name + " 没有可用的音高键，不能拟合音高乐谱");
  }
  const disableChordKeys = options.disableChordKeys === true;
  const lockOctave = options.lockOctave === true;
  if (disableChordKeys && lockOctave) throw new Error("禁用和弦键与锁定八度不能同时启用");
  const transposition = lockOctave ? 0 : chooseTransposition(notes, profile);
  const fitted = notes.map((note) => {
    const transposedPitch = note.pitch + transposition;
    const nearest = nearestPitchKey(profile, transposedPitch);
    if (!nearest) throw new Error("乐器没有可用的单音键");
    return {
      ...note,
      targetPitch: nearest.pitch,
      key: nearest.key.key,
      chord: false,
      residualDelta: nearest.pitch - transposedPitch
    };
  });
  const chordDiagnostics = [];
  const chordUses = disableChordKeys ? [] : applyChordKeys(fitted, profile, chordDiagnostics, transposition, lockOctave);
  const changes = fitted.filter((note) => note.residualDelta !== 0).map((note) => ({
    voice: note.voice,
    originalPitch: note.pitch,
    transposedPitch: note.pitch + transposition,
    targetPitch: note.targetPitch,
    residualDelta: note.residualDelta,
    key: note.key
  }));
  const diagnostics = [];
  if (transposition !== 0) {
    diagnostics.push({ severity: "warning", code: "transpose", message: "为适配乐器，整体移调 " + transposition + " 半音" });
  }
  if (changes.length > 0) {
    const maxDelta = changes.reduce((max, change) => Math.max(max, Math.abs(change.residualDelta)), 0);
    diagnostics.push({ severity: "warning", code: "nearest-pitch", message: changes.length + " 个音不在乐器可演奏音高上，已就近匹配，最大偏移 " + maxDelta + " 半音" });
  }
  diagnostics.push(...chordDiagnostics);
  return { notes: fitted, transposition, changes, chordUses, diagnostics };
}
function applyChordKeys(notes, profile, diagnostics, transposition, lockOctave) {
  const groups = /* @__PURE__ */ new Map();
  for (const note of notes) {
    const key = note.absoluteBeat !== void 0 ? "b:" + fractionText(note.absoluteBeat) + ":" + fractionText(note.duration) : positionKey(note.start, note.duration);
    const group = groups.get(key);
    if (group) group.push(note);
    else groups.set(key, [note]);
  }
  const uses = [];
  for (const group of groups.values()) {
    const targetPitchClasses = Array.from(new Set(group.map((note) => (note.targetPitch % 12 + 12) % 12))).sort((a, b) => a - b);
    if (targetPitchClasses.length < 2) continue;
    let best;
    for (const chord of chordKeys(profile)) {
      const chordClasses = Array.from(new Set(chord.pitches.map((pitch) => (pitch % 12 + 12) % 12))).sort((a, b) => a - b);
      const coveredPitchClasses = targetPitchClasses.filter((pitchClass) => chordClasses.includes(pitchClass));
      const extraPitchClasses = chordClasses.filter((pitchClass) => !targetPitchClasses.includes(pitchClass));
      const savings = coveredPitchClasses.length - 1;
      if (coveredPitchClasses.length < 2 || savings <= extraPitchClasses.length) continue;
      const score = savings - extraPitchClasses.length;
      if (!best || score > best.score || score === best.score && extraPitchClasses.length < best.extraPitchClasses.length || score === best.score && extraPitchClasses.length === best.extraPitchClasses.length && coveredPitchClasses.length > best.coveredPitchClasses.length) {
        best = { chord, coveredPitchClasses, extraPitchClasses, score };
      }
    }
    if (!best) continue;
    const chosen = best;
    const chordClassSet = new Set(chosen.chord.pitches.map((pitch) => (pitch % 12 + 12) % 12));
    if (lockOctave) {
      const chordPitchByClass = /* @__PURE__ */ new Map();
      for (const pitch of chosen.chord.pitches) {
        const pitchClass = (pitch % 12 + 12) % 12;
        if (!chordPitchByClass.has(pitchClass)) chordPitchByClass.set(pitchClass, pitch);
      }
      const changesOctave = group.some((note) => {
        const pitchClass = (note.targetPitch % 12 + 12) % 12;
        if (!chordClassSet.has(pitchClass)) return false;
        const soundingPitch = chordPitchByClass.get(pitchClass);
        return soundingPitch === void 0 || Math.floor(soundingPitch / 12) !== Math.floor(note.targetPitch / 12);
      });
      if (changesOctave) continue;
    }
    for (const note of group) {
      const pitchClass = (note.targetPitch % 12 + 12) % 12;
      if (chordClassSet.has(pitchClass)) {
        const soundingPitch = chosen.chord.pitches.find((pitch) => (pitch % 12 + 12) % 12 === pitchClass);
        note.key = chosen.chord.key;
        note.chord = true;
        if (soundingPitch !== void 0) {
          note.targetPitch = soundingPitch;
          note.residualDelta = soundingPitch - (note.pitch + transposition);
        }
      }
    }
    const label = chosen.chord.label ?? chosen.chord.key;
    const use = {
      key: chosen.chord.key,
      label,
      voices: Array.from(new Set(group.map((note) => note.voice))),
      targetPitchClasses,
      coveredPitchClasses: chosen.coveredPitchClasses,
      extraPitchClasses: chosen.extraPitchClasses,
      soundingPitches: chosen.chord.pitches
    };
    uses.push(use);
    if (chosen.extraPitchClasses.length > 0) {
      diagnostics.push({ severity: "warning", code: "chord-extra", message: "和弦键 " + label + "（" + chosen.chord.key + "）比源谱多出音级 " + pitchSetText(chosen.extraPitchClasses) + "，仍按匹配度使用" });
    } else if (chosen.coveredPitchClasses.length < targetPitchClasses.length) {
      diagnostics.push({ severity: "warning", code: "chord-partial", message: "和弦键 " + label + "（" + chosen.chord.key + "）只覆盖部分音，其余音继续用单键演奏" });
    }
  }
  return uses;
}

// src/domain/score/pitch/schedule.ts
var KEY_GAP_MS = 30;
function tempoPoints(bpm, changes) {
  const points = [{ beat: frac(0), bpm }];
  for (const change of changes) {
    const last = points[points.length - 1];
    if (cmp(change.beat, last.beat) === 0) last.bpm = change.bpm;
    else if (cmp(change.beat, last.beat) > 0) points.push({ beat: change.beat, bpm: change.bpm });
  }
  return points;
}
function beatToMs(beat, points) {
  let ms = 0;
  let from = frac(0);
  let bpm = points[0].bpm;
  for (let i = 1; i < points.length; i += 1) {
    const boundary = points[i].beat;
    if (cmp(beat, boundary) <= 0) break;
    ms += fractionToNumber(sub(boundary, from)) * 6e4 / bpm;
    from = boundary;
    bpm = points[i].bpm;
  }
  ms += fractionToNumber(sub(beat, from)) * 6e4 / bpm;
  return ms;
}
function buildPitchEvents(intervals, bpm, tempoChanges) {
  if (!Number.isFinite(bpm) || bpm <= 0) throw new Error("非法 BPM " + bpm);
  for (const change of tempoChanges) {
    if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error("非法 BPM " + change.bpm);
  }
  const points = tempoPoints(bpm, tempoChanges);
  const byKey = /* @__PURE__ */ new Map();
  for (const interval of intervals) {
    const start = beatToMs(interval.start, points);
    const end = Math.max(start, beatToMs(interval.end, points));
    const list = byKey.get(interval.key) ?? [];
    list.push({ start, end });
    byKey.set(interval.key, list);
  }
  const diagnostics = [];
  const timed = [];
  let seq = 0;
  let overlapMerged = 0;
  let retriggers = 0;
  for (const key of Array.from(byKey.keys()).sort()) {
    const list = byKey.get(key);
    list.sort((a, b) => a.start - b.start || a.end - b.end);
    const unique = list.filter((item, index) => index === 0 || item.start !== list[index - 1].start || item.end !== list[index - 1].end);
    const merged = [];
    for (const item of unique) {
      const last = merged[merged.length - 1];
      if (last && item.start < last.end) {
        overlapMerged += 1;
        last.end = Math.max(last.end, item.end);
      } else {
        merged.push({ ...item });
      }
    }
    for (let i = 0; i < merged.length - 1; i += 1) {
      merged[i].end = Math.max(merged[i].start, merged[i].end - KEY_GAP_MS);
    }
    for (let i = 0; i < merged.length - 1; i += 1) {
      if (merged[i + 1].start - merged[i].end < KEY_GAP_MS) retriggers += 1;
    }
    for (const item of merged) {
      timed.push({ atMs: item.start, kind: "down", key, seq: seq += 1 });
      timed.push({ atMs: item.end, kind: "up", key, seq: seq += 1 });
    }
  }
  timed.sort((a, b) => a.atMs - b.atMs || a.seq - b.seq);
  const events = timed.map((action) => ({ atMs: action.atMs, kind: action.kind, key: action.key }));
  if (overlapMerged > 0) {
    diagnostics.push({ severity: "warning", code: "key-overlap", message: overlapMerged + " 处同键重叠已合并为一次连续按键" });
  }
  if (retriggers > 0) {
    diagnostics.push({ severity: "warning", code: "key-retrigger", message: retriggers + " 处同键重按间隔不足 " + KEY_GAP_MS + "ms" });
  }
  const durationMs = events.length === 0 ? 0 : events[events.length - 1].atMs;
  return { sequence: { events, durationMs }, diagnostics };
}
function scheduleKeys(notes, document) {
  const tempoChanges = sortTempoChanges(document.tempoChanges, document.timeSignature).map((change) => ({ beat: change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature), bpm: change.bpm }));
  const intervals = notes.map((note) => {
    const start = note.absoluteBeat ?? positionToBeat(note.start, document.timeSignature);
    return { key: note.key, start, end: add(start, note.duration) };
  });
  return buildPitchEvents(intervals, document.bpm, tempoChanges);
}

// src/domain/score/pitch/compile.ts
function isPitchScoreType(type) {
  return type === "staff" || type === "jianpu" || type === "midi";
}
function numberOrUndefined(value, name) {
  if (value === void 0) return void 0;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error("非法 " + name);
  return number;
}
function parsePitchScore(raw) {
  const type = String(raw.type ?? "");
  if (!isPitchScoreType(type)) throw new Error("不支持的音高乐谱类型 " + type);
  if (!Array.isArray(raw.notes) || raw.notes.some((line) => typeof line !== "string")) {
    throw new Error(type + " notes 必须是字符串列表");
  }
  const lines = raw.notes;
  const timeSignature = String(raw.time_signature ?? "4/4");
  const ticks = raw.ticks === void 0 ? 480 : Number(raw.ticks);
  if (!Number.isFinite(ticks) || ticks <= 0) throw new Error("非法 ticks");
  const bpm = numberOrUndefined(raw.bpm, "bpm");
  const context = { bpm, timeSignature, ticks };
  const parsed = type === "staff" ? parseStaff(lines, context) : type === "jianpu" ? parseJianpu(lines, context) : parseMidi(lines, context);
  if (parsed.document.notes.length === 0) throw new Error("曲谱没有音符");
  for (const note of parsed.document.notes) {
    if (cmp(note.duration, frac(0)) <= 0) throw new Error("音符时值必须大于 0");
  }
  for (const change of parsed.document.tempoChanges) {
    if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error("非法 BPM");
  }
  return parsed;
}
function analyse(raw, instrumentName, options) {
  const parsed = parsePitchScore(raw);
  const profile = getInstrument(instrumentName ?? raw.instrument);
  const fit = fitNotes(parsed.document.notes, profile, options);
  const scheduled = scheduleKeys(fit.notes, parsed.document);
  return {
    document: parsed.document,
    fit,
    sequence: scheduled.sequence,
    diagnostics: [...parsed.diagnostics, ...fit.diagnostics, ...scheduled.diagnostics]
  };
}
function compilePitchScore(raw, instrumentName, options) {
  return analyse(raw, instrumentName, options);
}

// src/domain/score/compile.ts
function compileScore(raw, instrumentName, options) {
  const type = raw.type === void 0 ? "yuanqin" : String(raw.type);
  if (type === "yuanqin" || type === "keyboard" || type === "midi" && typeof raw.notes === "string") return convertScore(raw);
  if (isPitchScoreType(type)) return compilePitchScore(raw, instrumentName, options).sequence;
  return convertScore(raw);
}

// src/domain/score/legacy/reverse.ts
function gcdBig(a, b) {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}
function midiTicksFor(document, preferred) {
  let ticks = BigInt(preferred);
  const include = (beat) => {
    ticks = ticks / gcdBig(ticks, beat.d) * beat.d;
  };
  for (const note of document.notes) {
    include(positionToBeat(note.start, document.timeSignature));
    include(note.duration);
  }
  for (const change of document.tempoChanges) {
    include(change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature));
  }
  if (ticks > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("旧谱拍位过细，无法转换为新版 MIDI");
  return Number(ticks);
}
function reverseLegacyScore(raw, format, options = {}) {
  if (format !== "staff" && format !== "jianpu" && format !== "midi") throw new Error("目标格式必须是 staff、jianpu 或 midi");
  const decoded = decodeLegacyScore(raw);
  const info = scoreInfoFromRaw(raw);
  const profile = getInstrument(raw.instrument);
  if (profile.kind !== "pitched") throw new Error("推荐乐器 " + profile.name + " 是鼓类，没有音高定义，无法反推 ABC 或简谱");
  const keyByLetter = new Map(profile.keys.map((key) => [key.key, key]));
  const notes = [];
  const diagnostics = [];
  let zeroDuration = 0;
  const lowerKeys = /* @__PURE__ */ new Set();
  const unknownKeys = /* @__PURE__ */ new Map();
  for (const interval of decoded.intervals) {
    const key = keyByLetter.get(interval.key) ?? keyByLetter.get(interval.key.toUpperCase());
    if (!key) {
      if (!options.skipUnknownKeys) throw new Error("推荐乐器 " + profile.name + " 没有键位 " + interval.key);
      unknownKeys.set(interval.key, (unknownKeys.get(interval.key) ?? 0) + 1);
      continue;
    }
    if (interval.key !== key.key) lowerKeys.add(interval.key);
    if (cmp(interval.end, interval.start) <= 0) {
      zeroDuration += 1;
      continue;
    }
    const start = beatToPosition(interval.start, decoded.timeSignature);
    const duration = sub(interval.end, interval.start);
    for (const pitch of key.pitches) notes.push({ pitch, voice: "1", start, duration });
  }
  if (unknownKeys.size > 0) diagnostics.push({ severity: "warning", code: "unknown-key", message: "推荐乐器 " + profile.name + " 未定义的键位已跳过：" + Array.from(unknownKeys).map(([key, count]) => key + "×" + count).join("、") });
  if (lowerKeys.size > 0) diagnostics.push({ severity: "info", code: "lowercase-key", message: "旧谱中的小写键位 " + Array.from(lowerKeys).sort().join("") + " 已按同名大写键位读取" });
  if (zeroDuration > 0) diagnostics.push({ severity: "warning", code: "zero-duration", message: zeroDuration + " 个零时值按键区间无法记谱，已跳过" });
  if (notes.length === 0) throw new Error("旧谱没有可记谱的音高");
  const tempoChanges = decoded.tempoChanges.map((change) => ({ at: beatToPosition(change.at, decoded.timeSignature), bpm: change.bpm }));
  const document = {
    bpm: decoded.bpm,
    timeSignature: decoded.timeSignature,
    ticks: decoded.ticks,
    notes,
    tempoChanges
  };
  const tracks = buildTracks(document);
  const pitchCount = tracks.reduce((sum, track) => sum + track.events.reduce((inner, event) => inner + event.pitches.length, 0), 0);
  if (notes.length > pitchCount) diagnostics.push({ severity: "info", code: "unison-merged", message: notes.length - pitchCount + " 个同拍同值的重复音高已合并" });
  const outputTicks = format === "midi" ? midiTicksFor(document, decoded.ticks) : decoded.ticks;
  const text = format === "staff" ? emitStaff(document, { title: String(raw.name ?? "") }) : format === "jianpu" ? emitJianpu(document) : emitMidi({ ...document, ticks: outputTicks });
  const score = {
    name: raw.name ?? "未命名曲谱",
    author: raw.author ?? "未知作者",
    instrument: profile.name,
    description: raw.description ?? "无描述",
    type: format,
    bpm: decoded.bpm,
    time_signature: decoded.timeSignature,
    ticks: outputTicks,
    composer: raw.composer ?? "未知作曲者",
    arranger: raw.arranger ?? "未知编曲者",
    notes: text
  };
  return {
    score,
    format,
    instrument: profile.name,
    summary: { keyIntervals: decoded.intervals.length, notes: pitchCount, tracks: tracks.length, tempoChanges: decoded.tempoChanges.length },
    diagnostics
  };
}

// src/app/library.ts
function logError(message) {
  if (typeof log !== "undefined") log.error(message);
}
function logDebug(message) {
  if (typeof log !== "undefined") log.debug(message);
}
function logWarn(message) {
  if (typeof log !== "undefined") log.warn(message);
}
function baseName(path) {
  return path.split(/[/\\]/).pop() || path;
}
function notesContent(raw) {
  return Array.isArray(raw.notes) ? raw.notes.join("\n") : String(raw.notes ?? "");
}
function legacyMigrationTarget(raw) {
  if (typeof raw.notes !== "string") return null;
  const type = raw.type ?? "yuanqin";
  if (type === "yuanqin") return "staff";
  if (type === "midi") return "midi";
  return null;
}
function readScoreFile(storage2, path, migrateLegacyScores) {
  const raw = JSON.parse(storage2.readText(path));
  if (!migrateLegacyScores) return raw;
  const target = legacyMigrationTarget(raw);
  if (!target) return raw;
  try {
    const result = reverseLegacyScore(raw, target, { skipUnknownKeys: true });
    if (!storage2.writeText(path, JSON.stringify(result.score, null, 2))) {
      logWarn(`旧谱迁移写回失败：${path}，继续按旧格式读取`);
      return raw;
    }
    logDebug(`旧谱已迁移为 ${target} 格式：${path}`);
    for (const item of result.diagnostics) {
      if (item.severity === "warning") logWarn(`旧谱《${result.score.name ?? path}》迁移警告：${item.message}`);
      else logDebug(`旧谱《${result.score.name ?? path}》迁移提示：${item.message}`);
    }
    return result.score;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logWarn(`旧谱无法迁移为 ${target} 格式，继续按旧格式读取：${path}（${message}）`);
    return raw;
  }
}
function scoreDuration(raw) {
  return compileScore(raw).durationMs;
}
function scanLibrary(storage2, basePath, migrateLegacyScores = false) {
  const names = [];
  let entries;
  try {
    entries = storage2.readPathSync(basePath);
  } catch {
    return names;
  }
  for (const entry of entries) {
    if (storage2.isFolder(entry) || !entry.toLowerCase().endsWith(".json")) continue;
    const fileName = baseName(entry);
    const dirPath = entry.slice(0, entry.length - fileName.length);
    const name = fileName.replace(/\.json$/i, "");
    let raw;
    try {
      raw = readScoreFile(storage2, entry, migrateLegacyScores);
    } catch (error) {
      logError(`读取文件失败: ${entry}, 错误: ${error}`);
      continue;
    }
    const content = notesContent(raw);
    const hash = sha256To8(content);
    if (name.endsWith(` - ${hash}`)) {
      names.push(name);
      continue;
    }
    let displayName = name;
    const dash = name.lastIndexOf(" - ");
    if (dash > 0 && /^[0-9A-Za-z]{8}$/.test(name.slice(dash + 3))) displayName = name.slice(0, dash);
    else if (/^\d{4}\./.test(name)) displayName = name.replace(/^\d{4}\./, "");
    const newName = `${displayName} - ${hash}`;
    if (newName === name) {
      names.push(name);
      continue;
    }
    const newPath = `${dirPath}${newName}.json`;
    if (storage2.renamePath(entry, newPath)) {
      logDebug(`重命名: ${fileName} -> ${newName}.json`);
      names.push(newName);
    } else {
      logWarn(`重命名失败: ${entry} -> ${newPath}，保留原名`);
      names.push(name);
    }
  }
  names.sort((a, b) => a.localeCompare(b));
  return names;
}
function readScore(storage2, basePath, name, migrateLegacyScores = false) {
  const raw = readScoreFile(storage2, `${basePath}${name}.json`, migrateLegacyScores);
  return { info: scoreInfoFromRaw(raw), raw };
}
function syncMusicSelector(storage2, settingsPath, names) {
  let settingsJson;
  try {
    settingsJson = JSON.parse(storage2.readText(settingsPath));
  } catch (error) {
    logError(`读取脚本配置失败：${error}`);
    return { updated: false, settings: null };
  }
  const entry = settingsJson.find((item) => item.name === "music_selector");
  if (!entry) return { updated: false, settings: settingsJson };
  const current = Array.isArray(entry.options) ? entry.options : [];
  const same = current.length === names.length && [...current].sort().every((item, index) => item === [...names].sort()[index]);
  if (same) return { updated: false, settings: settingsJson };
  entry.options = names;
  if (!storage2.writeText(settingsPath, JSON.stringify(settingsJson, null, 2))) {
    logWarn(`写入脚本配置失败，无法更新曲谱列表：${settingsPath}`);
    return { updated: false, settings: settingsJson };
  }
  return { updated: true, settings: settingsJson };
}
var MUSIC_FIELDS = /* @__PURE__ */ new Set(["notes"]);
function formatMetadataValue(value) {
  if (typeof value === "string") return value === "" ? "（空）" : value;
  if (value === null || value === void 0) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}
function scoreMetadata(raw) {
  return Object.entries(raw).filter(([key]) => !MUSIC_FIELDS.has(key.toLowerCase())).map(([key, value]) => ({ key, value: formatMetadataValue(value) }));
}
function buildCatalog(storage2, basePath, names) {
  const catalog2 = {};
  for (const name of names) {
    try {
      const score = readScore(storage2, basePath, name);
      catalog2[name] = {
        name: score.info.name,
        author: score.info.author,
        instruments: score.info.instrument.split(",").map((item) => item.trim()).filter(Boolean),
        duration: scoreDuration(score.raw),
        bpm: score.info.bpm,
        timeSignature: score.info.timeSignature,
        fields: scoreMetadata(score.raw)
      };
    } catch (error) {
      logError(`读取乐谱 ${name} 失败：${error}`);
    }
  }
  return catalog2;
}
function normalizeScoreFileName(displayName, notes) {
  const clean = displayName.replace(/[\\/:*?"<>|\r\n]+/g, "_").trim() || "未命名曲谱";
  return `${clean} - ${sha256To8(notes)}`;
}
function saveScoreToLibrary(storage2, basePath, rawScore) {
  const raw = rawScore;
  const info = scoreInfoFromRaw(raw);
  if (!info.name.trim() || info.name.trim() === "未命名曲谱") throw new Error("保存前必须填写有意义的曲名");
  if (!info.author.trim() || info.author.trim() === "未填写") throw new Error("保存前必须填写录谱人");
  compileScore(raw);
  const notes = notesContent(raw);
  const base = normalizeScoreFileName(info.name, notes);
  const path = `${basePath}${base}.json`;
  const normalized = { ...rawScore, name: info.name };
  if (storage2.isExists(path)) {
    const old = JSON.parse(storage2.readText(path));
    if (JSON.stringify(old) === JSON.stringify(normalized)) return base;
  }
  if (!storage2.writeText(path, JSON.stringify(normalized, null, 2))) throw new Error("写入曲谱文件失败");
  return base;
}

// src/app/game.ts
var HostGame = class {
  constructor(storage2, sleep2) {
    __publicField(this, "storage", storage2);
    __publicField(this, "sleep", sleep2);
  }
  keyDown(key) {
    keyDown(key);
  }
  keyUp(key) {
    keyUp(key);
  }
  keyPress(key) {
    keyPress(key);
  }
  click(x, y) {
    click(x, y);
  }
  async ocr(x, y, w, h) {
    const roi = RecognitionObject.Ocr(x, y, w, h);
    const region = captureGameRegion();
    try {
      const result = region.Find(roi);
      return result && result.isExist() ? result : false;
    } finally {
      region.dispose();
    }
  }
  async scrollPage(x, y, w, h, max, min, mX, direction) {
    const up = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage("slide_bar_main_up.png")), x, y, w, h);
    const down = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage("slide_bar_main_down.png")), x, y, w, h);
    up.threshold = 0.7;
    down.threshold = 0.7;
    const region = captureGameRegion();
    try {
      const bar = region.Find(direction.toLowerCase() === "up" ? up : down);
      if (!bar.isExist()) {
        log.error(`未找到滑块: ${direction}`);
        return false;
      }
      if (direction.toLowerCase() === "up") {
        if (bar.y < max) return false;
        click(mX, bar.y - 15);
      } else {
        if (bar.y > min) return false;
        click(mX, bar.y + 15);
      }
      await this.sleep(200);
      return true;
    } finally {
      region.dispose();
    }
  }
  async findInstrument(instrument) {
    try {
      const image = this.storage.readImageMatSync(instrumentImage(instrument));
      if (!image) {
        log.error(`无法读取乐器模板图片：${instrument}`);
        return { isExist: () => false };
      }
      const roi = RecognitionObject.TemplateMatch(image, 97, 75, 1191, 891);
      roi.threshold = 0.8;
      const region = captureGameRegion();
      try {
        return region.Find(roi);
      } finally {
        region.dispose();
      }
    } catch (error) {
      log.error(`读取乐器模板图片失败（${instrument}）：${error instanceof Error ? error.message : String(error)}`);
      return { isExist: () => false };
    }
  }
  async autoSwitchInstrument(instrument) {
    if (instrument.includes(",")) instrument = instrument.split(",")[0].trim();
    let switchFlag = true;
    const settingRo = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage("setting.png")), 1578, 10, 80, 80);
    let region = captureGameRegion();
    let result = region.Find(settingRo);
    region.dispose();
    if (result.isExist()) {
      click(1618, 48);
      for (let i = 0; i < 30; i += 1) {
        region = captureGameRegion();
        result = region.Find(settingRo);
        region.dispose();
        if (!result.isExist()) {
          const name = await this.ocr(1035, 166, 254, 109);
          if (name && String(name.text).includes(instrument)) {
            log.info(`当前乐器：${name.text} （期望：${instrument}）`);
            keyPress("Escape");
            switchFlag = false;
            break;
          }
          if (name && !String(name.text).includes(instrument)) {
            log.info(`当前乐器：${name.text} （期望：${instrument}）`);
            await genshin.returnMainUi();
            break;
          }
          await this.sleep(300);
        }
      }
    } else {
      await genshin.returnMainUi();
    }
    if (!switchFlag) {
      log.info("将在3s后开始演奏...");
      await this.sleep(3e3);
      return true;
    }
    await genshin.returnMainUi();
    await this.sleep(500);
    keyPress("Escape");
    await this.sleep(1e3);
    const mode = await this.ocr(1663, 997, 168, 47);
    await genshin.returnMainUi();
    if (mode && String(mode.text).includes("提瓦特")) {
      keyDown("Z");
      await this.sleep(1500);
      keyUp("Z");
      await this.sleep(1e3);
      const found = await this.findInstrument(instrument);
      const label = await this.ocr(1333, 122, 441, 48);
      if (found.isExist()) {
        await this.sleep(500);
        found.click();
        await this.sleep(500);
        const equip = await this.ocr(1633, 985, 142, 67);
        if (equip && String(equip.text).includes("装备")) {
          click(1692, 1016);
          await this.sleep(300);
        }
        keyPress("Escape");
        log.info(`乐器更换完成(${instrument})，将在7s后开始演奏...`);
        await this.sleep(5e3);
        keyPress("Z");
        await this.sleep(2e3);
        return true;
      }
      if (label && String(label.text).includes(instrument)) {
        keyPress("Escape");
        log.info(`已经装备乐器(${instrument})，将在7s后开始演奏...`);
        await this.sleep(5e3);
        keyPress("Z");
        await this.sleep(2e3);
        return true;
      }
      log.error(`未找到乐器，请确保千星奇域支持该乐器：(${instrument})...`);
      await this.sleep(1e4);
      return false;
    }
    keyPress("B");
    await this.sleep(1e3);
    click(1054, 48);
    await this.sleep(1e3);
    for (let i = 0; i < 5; i += 1) {
      const found = await this.findInstrument(instrument);
      if (found.isExist()) {
        await this.sleep(500);
        found.click();
        await this.sleep(500);
        const replace = await this.ocr(1656, 993, 92, 47);
        if (replace && String(replace.text).includes("替换")) {
          click(1686, 1016);
          await this.sleep(300);
        }
        keyPress("Escape");
        log.info(`乐器更换完成(${instrument})，将在7s后开始演奏...`);
        await this.sleep(5e3);
        keyPress("Z");
        await this.sleep(2e3);
        const online = await this.ocr(867, 272, 185, 57);
        if (online && String(online.text).includes("联机合奏")) {
          click(758, 761);
          await this.sleep(2e3);
        }
        return true;
      }
      await this.scrollPage(1283, 113, 11, 837, 133, 931, 1288, "Down");
      await this.sleep(200);
    }
    log.error(`未找到乐器，请确保已经购买了乐器: ${instrument}`);
    await this.sleep(1e4);
    return false;
  }
  isInstrumentScreen() {
    const roi = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage("setting.png")), 1578, 10, 80, 80);
    const region = captureGameRegion();
    try {
      return region.Find(roi).isExist();
    } finally {
      region.dispose();
    }
  }
};

// src/app/playback.ts
function randomRhythmOffset(duration, debug, config, random) {
  if (!debug) return duration;
  const parts = config.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return duration;
  const probability = Number.parseFloat(parts[0]);
  const rangePercent = Number.parseFloat(parts[1]);
  if (!Number.isFinite(probability) || !Number.isFinite(rangePercent) || probability < 0 || probability > 1 || rangePercent < 0) return duration;
  if (random() >= probability) return duration;
  const factor = (random() * 2 - 1) * (rangePercent / 100);
  const next = Math.round(duration * (1 + factor));
  return next >= 40 ? next : duration;
}
var PlaybackSession = class {
  constructor(io2) {
    __publicField(this, "stopped", false);
    __publicField(this, "paused", false);
    __publicField(this, "pausedAt", null);
    __publicField(this, "pausedTotal", 0);
    __publicField(this, "held", /* @__PURE__ */ new Set());
    __publicField(this, "down", /* @__PURE__ */ new Set());
    __publicField(this, "io");
    this.io = io2;
  }
  get isPlaying() {
    return !this.stopped;
  }
  get isPaused() {
    return this.paused;
  }
  pause() {
    if (this.paused || this.stopped) return;
    this.paused = true;
    this.pausedAt = this.io.now();
    this.releasePhysical();
  }
  resume() {
    if (!this.paused || this.stopped) return;
    if (this.pausedAt !== null) {
      this.pausedTotal += Math.max(0, this.io.now() - this.pausedAt);
      this.pausedAt = null;
    }
    this.paused = false;
    for (const key of this.held) this.pressPhysical(key);
  }
  stop() {
    this.stopped = true;
    this.releasePhysical();
  }
  releaseAll() {
    this.held.clear();
    this.releasePhysical();
  }
  /** 队列/循环间隔等待：暂停期间冻结，停止后立即返回。 */
  async wait(ms) {
    if (this.stopped || ms <= 0) return;
    await this.waitUntilActive(this.activeNow() + ms);
  }
  pressPhysical(key) {
    if (this.down.has(key)) return;
    this.down.add(key);
    this.io.keyDown(key);
  }
  releasePhysical(key) {
    if (key === void 0) {
      for (const held of this.down) this.io.keyUp(held);
      this.down.clear();
      return;
    }
    if (!this.down.delete(key)) return;
    this.io.keyUp(key);
  }
  /** 暂停期间冻结的活动时间，避免暂停把后续音符的截止时间直接吃掉。 */
  activeNow() {
    if (this.paused && this.pausedAt !== null) return this.pausedAt - this.pausedTotal;
    return this.io.now() - this.pausedTotal;
  }
  /** 每次等待后按活动时间重新计算还差多少，不使用固定切片递减，避免系统误差逐次累积。 */
  async waitUntilActive(target) {
    while (!this.stopped) {
      if (this.paused) {
        await this.io.sleep(20);
        continue;
      }
      const remaining = target - this.activeNow();
      if (remaining <= 0) return;
      await this.io.sleep(Math.min(remaining, 100));
    }
  }
  async play(plan, options = {}) {
    this.held.clear();
    this.releasePhysical();
    const startedAt = this.activeNow();
    let elapsed = 0;
    let previous = 0;
    const debug = options.debug === true;
    const config = options.randomRhythmConfig ?? "0.05 10";
    let outcome = "finished";
    try {
      for (const event of plan.events) {
        if (this.stopped) break;
        const delta = Math.max(0, event.atMs - previous);
        previous = Math.max(previous, event.atMs);
        const wait = randomRhythmOffset(delta, debug, config, () => this.io.random());
        elapsed += wait;
        await this.waitUntilActive(startedAt + elapsed);
        if (this.stopped) break;
        if (this.io.keyPress && this.io.random() < 0.5) this.io.keyPress("I");
        const key = event.key;
        if (event.kind === "down") {
          if (!this.held.has(key)) {
            this.held.add(key);
            if (!this.paused) this.pressPhysical(key);
          }
        } else if (this.held.has(key)) {
          this.held.delete(key);
          this.releasePhysical(key);
        }
      }
      if (!this.stopped) await this.waitUntilActive(startedAt + Math.max(plan.durationMs, elapsed));
      if (this.stopped) outcome = "stopped";
    } finally {
      this.releaseAll();
    }
    return outcome;
  }
};
async function runPlaybackQueue(session, songCount, playSong, options) {
  if (songCount <= 0) return;
  let remaining = options.repeatTimes;
  while (session.isPlaying) {
    for (let index = 0; index < songCount; index += 1) {
      if (!session.isPlaying) return;
      await playSong(index);
      if (!session.isPlaying) return;
      if (index < songCount - 1 && options.queueIntervalMs > 0) await session.wait(options.queueIntervalMs);
    }
    if (!session.isPlaying) return;
    if (!options.alwaysRepeat) {
      remaining -= 1;
      if (remaining <= 0) return;
    }
    if (options.repeatIntervalMs > 0) await session.wait(options.repeatIntervalMs);
  }
}

// src/main.ts
var storage = createHostStorage();
var game = new HostGame(storage, hostSleep);
var rawSettings = typeof settings === "object" && settings !== null ? { ...settings } : {};
var storedSnapshot = loadOperationSnapshot(storage, OPERATION_SNAPSHOT_PATH);
if (storedSnapshot.error) log.warn(`读取操作快照失败，已忽略：${storedSnapshot.error}`);
var currentConfig = { ...defaultConfig(), ...rawSettings, ...storedSnapshot.config };
var libraryNames = [];
var catalog = {};
var activeWindowId = null;
var playbackTask = null;
var activeSession = null;
var io = {
  sleep: hostSleep,
  keyDown: (key) => game.keyDown(key),
  keyUp: (key) => game.keyUp(key),
  keyPress: (key) => game.keyPress(key),
  now: monotonicNow,
  random: () => Math.random()
};
function defaultConfig() {
  const result = {};
  for (const field of SETTINGS_SCHEMA) result[field.name] = field.type === "checkbox" ? field.default ?? false : field.default ?? "";
  return result;
}
function hotkeyName(value) {
  if (typeof value === "string" && value) return value;
  const code = Number(value);
  if (code >= 65 && code <= 90) return String.fromCharCode(code);
  if (code >= 48 && code <= 57) return String.fromCharCode(code);
  if (code >= 112 && code <= 123) return `F${code - 111}`;
  if (code === 16) return "Shift";
  if (code === 17) return "Ctrl";
  if (code === 18) return "Alt";
  const names = { 8: "Backspace", 9: "Tab", 13: "Enter", 32: "Space", 33: "PageUp", 34: "PageDown", 35: "End", 36: "Home", 37: "ArrowLeft", 38: "ArrowUp", 39: "ArrowRight", 40: "ArrowDown", 45: "Insert", 46: "Delete", 186: "Semicolon", 187: "Equal", 188: "Comma", 189: "Minus", 190: "Period", 191: "Slash", 192: "Backquote", 219: "BracketLeft", 220: "Backslash", 221: "BracketRight", 222: "Quote" };
  return names[code] ?? null;
}
function panelSettingsPayload() {
  return JSON.stringify({ schema: SETTINGS_SCHEMA, settings: currentConfig, catalog, tracks: libraryNames, instruments: INSTRUMENT_NAMES, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
}
function send(url, data) {
  if (activeWindowId && htmlMask.exists(activeWindowId)) htmlMask.send(activeWindowId, url, typeof data === "string" ? data : JSON.stringify(data));
}
function libraryPayload() {
  return { catalog, tracks: libraryNames, instruments: INSTRUMENT_NAMES, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) };
}
function refreshLibrary() {
  libraryNames = scanLibrary(storage, SCORE_DIR, normalizeMigrationEnabled(currentConfig.migrate_legacy_scores));
  const sync = syncMusicSelector(storage, SETTINGS_PATH, libraryNames);
  catalog = buildCatalog(storage, SCORE_DIR, libraryNames);
  return sync.updated;
}
function updatePlaybackConfig(raw) {
  currentConfig = { ...currentConfig, ...raw };
  if (!saveOperationSnapshot(storage, OPERATION_SNAPSHOT_PATH, currentConfig)) log.warn("保存操作快照失败");
}
function applyConfigUpdate(incoming) {
  const wasEnabled = normalizeMigrationEnabled(currentConfig.migrate_legacy_scores);
  updatePlaybackConfig(incoming);
  const enabled = normalizeMigrationEnabled(currentConfig.migrate_legacy_scores);
  if (wasEnabled || !enabled) return false;
  refreshLibrary();
  return true;
}
if (!storedSnapshot.exists) {
  if (!saveOperationSnapshot(storage, OPERATION_SNAPSHOT_PATH, currentConfig)) log.warn("保存操作快照失败");
}
async function runPlayback() {
  const config = parsePlaybackSettings(currentConfig, libraryNames);
  const scores = [];
  for (const name of config.musicQueue) {
    try {
      scores.push(readScore(storage, SCORE_DIR, name, config.migrateLegacyScores));
    } catch (error) {
      log.error(`乐曲 ${name} 信息有误，已跳过：${errorMessage(error)}`);
    }
  }
  if (scores.length === 0) {
    send("/playback/state", { playing: false, paused: false, hotkey: config.pauseHotkey, message: "没有可演奏的乐曲" });
    return;
  }
  if (!activeSession) return;
  if (Date.now() < config.startTime) {
    await activeSession.wait(config.startTime - Date.now());
    if (!activeSession) return;
  }
  const alwaysRepeat = (config.playType === 1 || config.playType === 3) && config.repeatTimes === 0;
  send("/playback/state", { playing: true, paused: activeSession.isPaused, hotkey: config.pauseHotkey });
  await runPlaybackQueue(activeSession, scores.length, async (index) => {
    if (!activeSession) return;
    const score = scores[index];
    try {
      const requested = config.instrument || score.info.instrument || "风物之诗琴";
      const profile = findInstrument(requested);
      const selected = profile ? profile.name : requested;
      let plan;
      try {
        plan = compileScore(score.raw, selected, { disableChordKeys: config.disableChordKeys, lockOctave: config.lockOctave });
      } catch (error) {
        log.error(`乐曲《${score.info.name}》无法在乐器“${selected}”上编译：${errorMessage(error)}`);
        return;
      }
      if (config.autoSwitch) {
        const switched = await game.autoSwitchInstrument(selected);
        if (!switched) {
          log.error(`乐器切换失败（目标：${selected}），已跳过《${score.info.name}》`);
          return;
        }
      }
      if (!activeSession || !activeSession.isPlaying) return;
      if (!game.isInstrumentScreen()) {
        log.error("当前未处于乐器界面...");
        send("/playback/state", { playing: false, paused: false, hotkey: config.pauseHotkey, message: "当前未处于乐器界面" });
        activeSession?.stop();
        return;
      }
      log.info(`开始演奏: ${score.info.name} - ${score.info.author}`);
      await activeSession.play(plan, {
        debug: config.debug,
        randomRhythmConfig: config.randomRhythmOffset
      });
    } catch (error) {
      log.error(`乐曲《${score.info.name}》演奏失败，已跳过：${errorMessage(error)}`);
    }
  }, {
    repeatTimes: config.repeatTimes,
    alwaysRepeat,
    queueIntervalMs: config.queueInterval * 1e3,
    repeatIntervalMs: config.repeatInterval * 1e3
  });
}
function startPlayback(raw) {
  if (playbackTask) return;
  updatePlaybackConfig(raw);
  activeSession = new PlaybackSession(io);
  playbackTask = (async () => {
    try {
      await runPlayback();
    } catch (error) {
      log.error(`演奏过程中出错：${errorMessage(error)}`);
    } finally {
      activeSession?.releaseAll();
      activeSession = null;
      playbackTask = null;
      send("/playback/state", { playing: false, paused: false, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
      if (activeWindowId && htmlMask.exists(activeWindowId)) {
        htmlMask.setClickThrough(activeWindowId, false);
        send("/frame/restore", "restore");
      }
    }
  })();
}
function togglePause() {
  if (!activeSession || !playbackTask) {
    send("/playback/state", { playing: false, paused: false, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey), message: "当前没有正在演奏的乐曲" });
    return;
  }
  if (activeSession.isPaused) activeSession.resume();
  else activeSession.pause();
  send("/playback/state", { playing: true, paused: activeSession.isPaused, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
}
function registerPauseHotkey() {
  const hook = new KeyMouseHook();
  const pressed = /* @__PURE__ */ new Set();
  let latched = false;
  let lastAt = 0;
  hook.onKeyDown((code) => {
    const name = hotkeyName(code);
    if (!name) return;
    pressed.add(name);
    const parts = normalizePauseHotkey(currentConfig.pause_hotkey).split("+");
    const main2 = parts[parts.length - 1];
    const match = name === main2 && parts.every((part) => pressed.has(part));
    const now = Date.now();
    if (!match || latched || playbackTask === null || now - lastAt < 300) return;
    latched = true;
    lastAt = now;
    togglePause();
  }, true);
  hook.onKeyUp((code) => {
    const name = hotkeyName(code);
    if (name) pressed.delete(name);
    const parts = normalizePauseHotkey(currentConfig.pause_hotkey).split("+");
    if (!parts.every((part) => pressed.has(part))) latched = false;
  }, true);
  return hook;
}
async function stopPlayback() {
  const task = playbackTask;
  if (!task) return;
  activeSession?.stop();
  try {
    await task;
  } catch (error) {
    log.error(`停止演奏时出错：${errorMessage(error)}`);
  }
}
async function main() {
  refreshLibrary();
  if (currentConfig.cover !== false && typeof htmlMask === "undefined") {
    log.error("当前 BetterGI 未提供 HTML 配置面板能力，请升级到 0.62.0 或更高版本");
    return;
  }
  const winId = currentConfig.cover === false ? null : htmlMask.show(HOST_PANEL_PAGE, HOST_PANEL_ID);
  activeWindowId = winId;
  const hook = registerPauseHotkey();
  try {
    if (winId) {
      htmlMask.setClickThrough(winId, false);
      while (htmlMask.exists(winId)) {
        let raw;
        try {
          raw = await htmlMask.receive(winId, 500);
        } catch {
          break;
        }
        if (!raw) continue;
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          continue;
        }
        const requestId = typeof parsed.requestId === "string" ? parsed.requestId : null;
        const respond = (value) => {
          if (requestId) htmlMask.respond(winId, requestId, JSON.stringify(value));
        };
        let data = parsed.data;
        if (typeof data === "string") {
          try {
            data = JSON.parse(data);
          } catch {
          }
        }
        let shouldClose = false;
        switch (parsed.url) {
          case "/page/ready":
          case "/config/settings":
            send("/config/settings", JSON.parse(panelSettingsPayload()));
            respond({ ok: true });
            break;
          case "/config/update":
            let migrated = false;
            if (data && typeof data === "object") {
              const incoming = data.settings ?? data;
              migrated = applyConfigUpdate(incoming);
            }
            send("/config/update", { status: "saved", msg: migrated ? "设置已保存，旧版乐谱已迁移" : "设置已保存", ...libraryPayload(), settings: currentConfig });
            respond({ ok: true });
            break;
          case "/config/snapshot": {
            let migrated2 = false;
            if (data && typeof data === "object") {
              const incoming = data.settings ?? data;
              migrated2 = applyConfigUpdate(incoming);
            }
            if (migrated2) send("/config/library", libraryPayload());
            respond({ ok: true });
            break;
          }
          case "/event/click": {
            if (playbackTask) {
              send("/playback/state", { playing: true, paused: activeSession?.isPaused ?? false, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey), message: "已有乐曲正在演奏" });
              respond({ ok: true });
              break;
            }
            if (data && typeof data === "object") {
              const migrated2 = applyConfigUpdate(data);
              if (migrated2) send("/config/library", libraryPayload());
            }
            send("/frame/minimize", "minimize");
            htmlMask.setClickThrough(winId, true);
            startPlayback({ ...currentConfig });
            respond({ ok: true });
            break;
          }
          case "/playback/pause": {
            const requested = data && typeof data === "object" && typeof data.paused === "boolean" ? data.paused : null;
            const session = activeSession;
            if (!session || !playbackTask || requested === null) {
              togglePause();
            } else {
              if (requested !== session.isPaused) {
                if (requested) session.pause();
                else session.resume();
              }
              send("/playback/state", { playing: true, paused: session.isPaused, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
            }
            respond({ ok: true });
            break;
          }
          case "/window/close":
            respond({ ok: true });
            shouldClose = true;
            break;
          case "/score/save":
            try {
              const saved = saveScoreToLibrary(storage, SCORE_DIR, data);
              refreshLibrary();
              send("/score/saved", { status: "ok", name: saved });
              send("/config/library", libraryPayload());
              respond({ ok: true, name: saved });
            } catch (error) {
              send("/score/saved", { status: "error", message: errorMessage(error) });
              respond({ ok: false, error: errorMessage(error) });
            }
            break;
          case "/debug":
            log.info(String(data));
            respond({ ok: true });
            break;
          default:
            respond({ ok: false, error: "未知请求" });
            break;
        }
        if (shouldClose) break;
      }
      await stopPlayback();
      htmlMask.close(winId);
    } else {
      startPlayback({ ...currentConfig });
      if (playbackTask) await playbackTask;
    }
  } finally {
    await stopPlayback();
    hook.removeAllListeners();
    hook.dispose();
    activeWindowId = null;
  }
}
var __autoYuanQinRunPromise = main().catch((error) => log.error(`原琴脚本初始化或运行失败：${errorMessage(error)}`));
return __autoYuanQinRunPromise;
})();

