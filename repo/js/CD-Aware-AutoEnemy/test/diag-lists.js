/**
 * 只读清单导出：把「待核 / 混合 / 未识别地区」路线导成人能看的表格。
 * 不写订阅目录，不改任何配置，只读扫描。
 * 用法：node test/diag-lists.js
 * 输出：report-lists/pending-review.tsv、report-lists/unknown-country.tsv、report-lists/summary.txt
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const repo = path.resolve(__dirname, "..");
const BASE = "D:\\software\\miHoYo Launcher\\BetterGI\\User\\AutoPathing\\敌人与魔物";
const outDir = path.join(repo, "report-lists");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cdae-lists-"));
fs.copyFileSync(path.join(repo, "main.js"), path.join(tmp, "main.js"));
fs.cpSync(path.join(repo, "assets"), path.join(tmp, "assets"), { recursive: true });

const runner = path.join(tmp, "runner.js");
const code = `
const fs = require("fs");
const path = require("path");
const BASE = ${JSON.stringify(BASE)};
const tmp = ${JSON.stringify(tmp)};
function emit(level) { return function () { if (level === "ERROR") process.stderr.write(Array.prototype.join.call(arguments, " ") + "\\n"); }; }
function absInSub(dir) {
  const parts = String(dir).split("\\\\").filter(function (x) { return x && x !== "敌人与魔物"; });
  return path.join(BASE, parts.join("\\\\"));
}
global.settings = { runMode: "扫描路线并更新配置", filterMode: "选择交集（同时命中才执行）", countries: [], categories: [], families: [], targetMode: "不限数量", targetCount: "50", statPeriod: "每日累计", partyName: "", accountName: "默认账户", cooldownHours: "24" };
global.file = {
  IsExists: function (p) { return fs.existsSync(path.join(tmp, p)); },
  IsFolder: function (p) { try { return fs.statSync(path.join(tmp, p)).isDirectory(); } catch (e) { return false; } },
  readTextSync: function (p) { try { return fs.readFileSync(path.join(tmp, p), "utf8"); } catch (e) { return ""; } },
  writeTextSync: function (p, text) { const t = path.join(tmp, p); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, text, "utf8"); },
  createDirectory: function (p) { fs.mkdirSync(path.join(tmp, p), { recursive: true }); }
};
global.pathingScript = {
  ReadPathSync: function (dir) { return fs.readdirSync(absInSub(dir)).map(function (n) { return String(dir).replace(/\\\\+$/, "") + "\\\\" + n; }); },
  IsFolder: function (p) { try { return fs.statSync(absInSub(p)).isDirectory(); } catch (e) { return false; } },
  readTextSync: function (p) { try { return fs.readFileSync(absInSub(p), "utf8"); } catch (e) { return ""; } },
  runFileFromUser: async function () { return true; }
};
global.genshin = { switchParty: function () { return true; } };
global.log = { info: function () {}, warn: function () {}, error: emit("ERROR"), debug: function () {} };
global.sleep = function () {};
global.notification = { send: function () {} };

const src = fs.readFileSync(path.join(tmp, "main.js"), "utf8");
const marker = "const scan = scanAll(env);";
const inject = marker + "\\n" +
"    try { file.writeTextSync('record/_diag/all-routes.json', JSON.stringify(scan.routes.map(function (r) {\\n" +
"        var posX = null, posY = null;\\n" +
"        try { var raw = pathingScript.readTextSync(r.path); var doc = JSON.parse(raw); if (doc && doc.positions && doc.positions[0] && isFinite(doc.positions[0].x)) { posX = doc.positions[0].x; posY = doc.positions[0].y; } } catch (e) {}\\n" +
"        return { path: r.path, familyDir: r.familyDir, familyName: r.familyName, category: r.category, supported: r.supported,\\n" +
"            country: r.country, countrySource: r.countrySource, mapName: r.mapName, description: (r.description || '').slice(0, 160),\\n" +
"            versionDir: r.versionDir, fileName: r.fileName, estimatedCount: r.estimatedCount, posX: posX, posY: posY };\\n" +
"    }), null, 1)); } catch (e) {}\\n";
fs.writeFileSync(path.join(tmp, "main-instr.js"), src.replace(marker, inject), "utf8");
require(path.join(tmp, "main-instr.js"));
setTimeout(function () {
  const p = path.join(tmp, "record/_diag/all-routes.json");
  if (fs.existsSync(p)) { fs.copyFileSync(p, process.argv[2]); console.log("OK " + p); }
  else { console.log("NO DUMP"); }
}, 4000);
`;
fs.writeFileSync(runner, code, "utf8");
const dumpPath = path.join(tmp, "all-routes.json");
execFileSync(process.execPath, [runner, dumpPath], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const routes = JSON.parse(fs.readFileSync(dumpPath, "utf8"));
fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(dumpPath, path.join(outDir, "all-routes.json"));

fs.mkdirSync(outDir, { recursive: true });
function tsv(rows, head) {
    const lines = [head.join("\t")];
    rows.forEach(function (r) { lines.push(r.join("\t")); });
    return lines.join("\r\n");
}
function esc(s) { return String(s === undefined || s === null ? "" : s).replace(/\t/g, " ").replace(/\r?\n/g, " "); }

const pending = routes.filter(function (r) { return r.category === "待核" || r.category === "混合"; });
const unknownCountry = routes.filter(function (r) { return r.country === "未识别地区"; });

fs.writeFileSync(path.join(outDir, "pending-review.tsv"), tsv(pending.map(function (r) {
    return [esc(r.path), esc(r.familyDir), esc(r.familyName), esc(r.category), esc(r.country), esc(r.mapName), esc(r.fileName), esc(r.description)];
}), ["path", "familyDir", "familyName", "category", "country", "mapName", "fileName", "description"]), "utf8");

fs.writeFileSync(path.join(outDir, "unknown-country.tsv"), tsv(unknownCountry.map(function (r) {
    return [esc(r.path), esc(r.familyDir), esc(r.familyName), esc(r.category), esc(r.countrySource), esc(r.mapName), esc(r.fileName), esc(r.description)];
}), ["path", "familyDir", "familyName", "category", "countrySource", "mapName", "fileName", "description"]), "utf8");

function topBy(list, keyFn) {
    const m = new Map();
    list.forEach(function (r) { const k = keyFn(r); m.set(k, (m.get(k) || 0) + 1); });
    return Array.from(m.entries()).sort(function (a, b) { return b[1] - a[1]; });
}

const lines = [];
lines.push("扫描路线总数：" + routes.length);
lines.push("待核：" + routes.filter(function (r) { return r.category === "待核"; }).length +
    "；混合：" + routes.filter(function (r) { return r.category === "混合"; }).length +
    "；未识别地区：" + unknownCountry.length);
lines.push("");
lines.push("== 待核/混合 按族目录 ==");
topBy(pending, function (r) { return r.familyDir; }).forEach(function (e) { lines.push(e[1] + "\t" + e[0]); });
lines.push("");
lines.push("== 待核/混合 按地区推断 ==");
topBy(pending, function (r) { return r.country; }).forEach(function (e) { lines.push(e[1] + "\t" + e[0]); });
lines.push("");
lines.push("== 未识别地区 按族目录 ==");
topBy(unknownCountry, function (r) { return r.familyDir; }).forEach(function (e) { lines.push(e[1] + "\t" + e[0]); });
lines.push("");
lines.push("== 未识别地区 按 map_name ==");
topBy(unknownCountry, function (r) { return r.mapName || "(空)"; }).forEach(function (e) { lines.push(e[1] + "\t" + e[0]); });

fs.writeFileSync(path.join(outDir, "summary.txt"), lines.join("\r\n") + "\r\n", "utf8");
console.log(lines.join("\n"));
