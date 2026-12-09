/**
 * 离线冒烟：用假宿主把 main.js 完整跑一遍，覆盖
 * A) 0.67 bool 返回值分类（true=完成 / false 快=疑似 / false 慢=失败）+ 连续疑似中止
 * B) 全部路线都在 CD 内时仍输出完整报告（筛选条件 + 跳过清单）
 * C) 对象返回值 {success:true}、宿主抛取消异常
 * 用法：node test/sim-run.js
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const repo = path.resolve(__dirname, "..");
const mainSrc = path.join(repo, "main.js");
const assetsSrc = path.join(repo, "assets");

const routes = [
    "敌人与魔物\\盗宝团\\盗宝团-01璃沙郊左下-8只.json",
    "敌人与魔物\\盗宝团\\盗宝团-02璃沙郊右下-5只.json",
    "敌人与魔物\\盗宝团\\盗宝团-03天衡山左侧-6只.json",
    "敌人与魔物\\盗宝团\\盗宝团-04珉林北-3只.json"
];

function fnv1a(text) {
    let h = 0x811c9dc5;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = (h * 0x01000193) >>> 0;
    }
    return ("00000000" + h.toString(16)).slice(-8);
}

function runScenario(name, hostModes, assertFn, seedCooldown) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cdae-sim-"));
    fs.copyFileSync(mainSrc, path.join(tmp, "main.js"));
    fs.cpSync(assetsSrc, path.join(tmp, "assets"), { recursive: true });
    if (seedCooldown) {
        const dir = path.join(tmp, "record", "sim");
        fs.mkdirSync(dir, { recursive: true });
        const cd = { schemaVersion: 1, account: "sim", updatedAt: new Date().toISOString(), routes: {} };
        routes.forEach(function (p) {
            cd.routes[fnv1a(p)] = {
                nextAllowedAt: new Date(Date.now() + 5 * 3600000).toISOString(),
                lastRunAt: new Date().toISOString(),
                familyName: "盗宝团",
                routePath: p,
                lastResult: "completed"
            };
        });
        fs.writeFileSync(path.join(dir, "cooldown.json"), JSON.stringify(cd, null, 2), "utf8");
    }

    const script = path.join(tmp, "runner.js");
    const code = `
const fs = require("fs");
const path = require("path");
const tmp = ${JSON.stringify(tmp)};
const logs = [];
function emit(level) { return function () { logs.push(level + " " + Array.prototype.slice.call(arguments).join(" ")); }; }
const abs = function (rel) { return path.join(tmp, String(rel).replace(/\\\\/g, "/")); };
const routes = ${JSON.stringify(routes)};
const tree = {
  "敌人与魔物": ["敌人与魔物\\\\盗宝团"],
  "敌人与魔物\\\\盗宝团": routes
};
const docs = {};
routes.forEach(function (p, i) { docs[p] = JSON.stringify({ info: { name: "sim", author: "sim", description: "璃沙郊 " + (8 - i) + "只", map_name: "璃沙郊", bgi_version: "0.67.0" } }); });
const hostModes = ${JSON.stringify(hostModes)};
let hostCall = 0;
global.settings = {
  runMode: "执行自动讨伐",
  filterMode: "选择交集（同时命中才执行）",
  countries: [],
  categories: ["普通"],
  families: ["盗宝团"],
  targetMode: "不限数量",
  targetCount: "50",
  statPeriod: "每日累计",
  partyName: "",
  accountName: "sim",
  cooldownHours: "24"
};
global.file = {
  IsExists: function (p) { return fs.existsSync(abs(p)); },
  IsFolder: function (p) { return fs.existsSync(abs(p)) && fs.statSync(abs(p)).isDirectory(); },
  readTextSync: function (p) { try { return fs.readFileSync(abs(p), "utf8"); } catch (e) { return ""; } },
  writeTextSync: function (p, text, append) {
    const target = abs(p);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (append) fs.appendFileSync(target, text, "utf8");
    else fs.writeFileSync(target, text, "utf8");
  },
  createDirectory: function (p) { fs.mkdirSync(abs(p), { recursive: true }); }
};
global.pathingScript = {
  ReadPathSync: function (dir) { const k = String(dir).replace(/\\\\$/, ""); return tree[k] ? tree[k].slice() : []; },
  IsFolder: function (k) { return Object.prototype.hasOwnProperty.call(tree, String(k).replace(/\\\\$/, "")); },
  readTextSync: function (p) { return docs[p] || ""; },
  runFileFromUser: async function (p) {
    const mode = hostModes[hostCall++] || "true";
    if (mode === "true") return true;
    if (mode === "false") return false;
    if (mode === "object-true") return { success: true, message: "" };
    if (mode === "cancel") throw new Error("TaskCanceledException: 用户取消");
    if (mode === "error") throw new Error("截图器未初始化!");
    throw new Error("未知模式 " + mode);
  }
};
global.genshin = { switchParty: function () { return true; } };
global.log = { info: emit("INFO"), warn: emit("WARN"), error: emit("ERROR"), debug: emit("DBG") };
global.sleep = function () {};
global.notification = { send: function () {} };
const done = async function () {
  await globalThis.__CDAE_LAST__;
  const reportDir = path.join(tmp, "record", "sim", "reports");
  const files = fs.existsSync(reportDir) ? fs.readdirSync(reportDir).sort() : [];
  const last = files.length ? path.join(reportDir, files[files.length - 1]) : null;
  const text = last ? fs.readFileSync(last, "utf8") : "";
  console.log(JSON.stringify({ logs: logs, text: text }));
};
require(path.join(tmp, "main.js"));
done();
`;
    fs.writeFileSync(script, code, "utf8");
    const out = execFileSync(process.execPath, [script], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    const parsed = JSON.parse(out.trim().split("\n").pop());
    console.log("\n===== 场景 " + name + " =====");
    if (process.env.SIM_VERBOSE && parsed.text) {
        console.log(parsed.text);
    }
    const checks = assertFn(parsed);
    let bad = 0;
    for (const c of checks) {
        if (!c[1]) bad++;
        console.log((c[1] ? "PASS " : "FAIL ") + c[0]);
    }
    if (bad) {
        console.log("---- 报告 ----");
        console.log(parsed.text);
        console.log("---- 日志 ----");
        console.log(parsed.logs.join("\n"));
    }
    return bad;
}

let bad = 0;

bad += runScenario("A 混合返回值 + 连续疑似中止", ["true", "false", "false", "false"], function (r) {
    const t = r.text;
    return [
        ["报告含筛选条件段", t.indexOf("【筛选条件】") >= 0],
        ["报告含执行清单", t.indexOf("【执行清单】") >= 0],
        ["报告含跳过清单", t.indexOf("【跳过清单】") >= 0],
        ["true 判为 host 完成", t.indexOf("完成") >= 0 && t.indexOf("legacy") < 0],
        ["false 快速返回判疑似", t.indexOf("疑似未执行") >= 0],
        ["连续 3 次疑似中止", t.indexOf("连续 3 次疑似") >= 0],
        ["完成后写 CD", t.indexOf("CD →") >= 0]
    ];
});

bad += runScenario("B 全部在 CD 内", ["true"], function (r) {
    const t = r.text;
    return [
        ["仍写报告", t.length > 0],
        ["写明中止原因", t.indexOf("没有需要执行的路线") >= 0],
        ["跳过清单列出 CD 原因", t.indexOf("CD 未到") >= 0],
        ["进入执行队列 0 条", t.indexOf("进入执行队列：0 条") >= 0]
    ];
}, true);

bad += runScenario("C 对象返回成功 + 取消异常", ["object-true", "cancel"], function (r) {
    const t = r.text;
    return [
        ["object success=true 判完成", t.indexOf("完成") >= 0],
        ["取消被识别", t.indexOf("取消") >= 0 && t.indexOf("TaskCanceledException") >= 0],
        ["中止原因写明取消", t.indexOf("中止原因：用户取消") >= 0]
    ];
}, false);

console.log(bad === 0 ? "\n全部场景通过" : "\n失败 " + bad + " 项");
process.exitCode = bad === 0 ? 0 : 1;
