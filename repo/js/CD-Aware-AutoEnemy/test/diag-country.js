/**
 * 只读诊断：用真订阅目录 + 假宿主复现一次扫描，统计“蒙德”为什么 75 → 62。
 * 输出 record/_diag/mondstadt-breakdown.json
 * 用法：node test/diag-country.js
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const repo = path.resolve(__dirname, "..");
const BASE = "D:\\software\\miHoYo Launcher\\BetterGI\\User\\AutoPathing\\敌人与魔物";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cdae-diag-"));
fs.copyFileSync(path.join(repo, "main.js"), path.join(tmp, "main.js"));
fs.cpSync(path.join(repo, "assets"), path.join(tmp, "assets"), { recursive: true });

const runner = path.join(tmp, "runner.js");
const code = `
const fs = require("fs");
const path = require("path");
const BASE = ${JSON.stringify(BASE)};
const tmp = ${JSON.stringify(tmp)};
function emit(level) { return function () { if (level === "ERROR" || level === "WARN") process.stderr.write(level + " " + Array.prototype.join.call(arguments, " ") + "\\n"); }; }
global.settings = {
  runMode: "执行自动讨伐",
  filterMode: "选择交集（同时命中才执行）",
  countries: ["蒙德"],
  categories: [],
  families: [],
  targetMode: "不限数量",
  targetCount: "50",
  statPeriod: "每日累计",
  partyName: "",
  accountName: "默认账户",
  cooldownHours: "24"
};
global.file = {
  IsExists: function (p) { return fs.existsSync(path.join(tmp, p)); },
  IsFolder: function (p) { try { return fs.statSync(path.join(tmp, p)).isDirectory(); } catch (e) { return false; } },
  readTextSync: function (p) { try { return fs.readFileSync(path.join(tmp, p), "utf8"); } catch (e) { return ""; } },
  writeTextSync: function (p, text) {
    const target = path.join(tmp, p);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text, "utf8");
  },
  createDirectory: function (p) { fs.mkdirSync(path.join(tmp, p), { recursive: true }); }
};
function absInSub(dir) {
  const parts = String(dir).replace(/\\\\/g, "\\\\").split("\\\\").filter(function (x) { return x && x !== "敌人与魔物"; });
  return path.join(BASE, parts.join("\\\\"));
}
global.pathingScript = {
  ReadPathSync: function (dir) {
    const abs = absInSub(dir);
    return fs.readdirSync(abs).map(function (n) { return String(dir).replace(/\\\\+$/, "") + "\\\\" + n; });
  },
  IsFolder: function (p) { try { return fs.statSync(absInSub(p)).isDirectory(); } catch (e) { return false; } },
  readTextSync: function (p) { try { return fs.readFileSync(absInSub(p), "utf8"); } catch (e) { return ""; } },
  runFileFromUser: async function () { return true; }
};
global.genshin = { switchParty: function () { return true; } };
global.log = { info: emit("INFO"), warn: emit("WARN"), error: emit("ERROR"), debug: emit("DBG") };
global.sleep = function () {};
global.notification = { send: function () {} };

// 注入点：main.js 里 runExecute 的 selectRoutes 之后统计
const src = fs.readFileSync(path.join(tmp, "main.js"), "utf8");
const marker = "const selected = selectRoutes(routes, cfg);";
const inject = marker + "\\n" +
"    try {\\n" +
"        const mond = function (r) { return r.country === '蒙德'; };\\n" +
"        const picked = routes.filter(mond);\\n" +
"        const dump = {\\n" +
"            totalAll: scan.routes.length,\\n" +
"            mondAll: scan.routes.filter(mond).length,\\n" +
"            mondSupported: scan.routes.filter(function (r) { return r.supported && mond(r); }).length,\\n" +
"            mondPicked: picked.length,\\n" +
"            selectedCount: selected.length,\\n" +
"            selectedMond: selected.filter(mond).length,\\n" +
"            unsupportedMond: scan.routes.filter(function (r) { return !r.supported && mond(r); }).map(function (r) { return r.category + ' | ' + r.familyDir + ' | ' + r.fileName; }),\\n" +
"            pickedList: picked.map(function (r) { return r.familyName + ' | ' + r.versionDir + ' | ' + r.fileName + ' | ' + r.category + ' | ' + r.countrySource; }),\\n" +
"            selectedList: selected.slice(0, 200).map(function (r) { return r.familyName + ' | ' + r.versionDir + ' | ' + r.fileName; }),\\n" +
"            mondByFamilyDir: (function () { var m = {}; scan.routes.filter(mond).forEach(function (r) { var k = r.familyName + ' || ' + r.versionDir + ' || ' + r.category + ' || sup=' + r.supported; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map(function (k) { return k + ' || count=' + m[k]; }); })(),\\n" +
"            relationsForMond: (function () { var names = {}; scan.routes.filter(mond).forEach(function (r) { names[r.familyName] = 1; }); var out = []; Object.keys(names).forEach(function (f) { if (env.relations[f]) out.push(f + ' => ' + JSON.stringify(env.relations[f])); }); return out; })()\\n" +
"        };\\n" +
"        file.writeTextSync('record/_diag/mondstadt-breakdown.json', JSON.stringify(dump, null, 2));\\n" +
"    } catch (e) { }\\n";
fs.writeFileSync(path.join(tmp, "main-instr.js"), src.replace(marker, inject), "utf8");

require(path.join(tmp, "main-instr.js"));
setTimeout(function () {
  const p = path.join(tmp, "record/_diag/mondstadt-breakdown.json");
  console.log(fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "NO DUMP");
}, 3000);
`;
fs.writeFileSync(runner, code, "utf8");
const out = execFileSync(process.execPath, [runner], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
console.log(out);
