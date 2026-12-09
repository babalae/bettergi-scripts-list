/**
 * 离线地理推断：用已识别国家路线的坐标包围盒，给「未识别地区」路线补国家候选。
 * 只读 record/_diag/all-routes.json（由 test/diag-lists.js 生成），不改任何游戏数据。
 * 用法：node test/geo-classify.js
 * 输出：控制台统计 + report-lists/geo-suggest.tsv
 */
const fs = require("fs");
const path = require("path");

const repo = path.resolve(__dirname, "..");
const dumpPath = path.join(process.env.TEMP || ".", "cdae-lists-*");
// dump 路径在压缩里不稳定，改为直接读取上次 diag 生成到仓库文件（diag-lists 复制到 report-lists 下要新增）
const dataPath = path.join(repo, "report-lists", "all-routes.json");
const routes = JSON.parse(fs.readFileSync(dataPath, "utf8"));

const known = routes.filter(function (r) { return r.country && r.country !== "未识别地区" && r.posX !== null; });
const boxes = new Map();
known.forEach(function (r) {
    const b = boxes.get(r.country) || { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, n: 0 };
    b.minX = Math.min(b.minX, r.posX); b.maxX = Math.max(b.maxX, r.posX);
    b.minY = Math.min(b.minY, r.posY); b.maxY = Math.max(b.maxY, r.posY);
    b.n += 1;
    boxes.set(r.country, b);
});

const MARGIN = 200;
function inside(b, x, y) {
    return x >= b.minX - MARGIN && x <= b.maxX + MARGIN && y >= b.minY - MARGIN && y <= b.maxY + MARGIN;
}

console.log("== 已识别国家的坐标包围盒 ==");
boxes.forEach(function (b, c) {
    console.log(c + "\tn=" + b.n + "\tx[" + Math.round(b.minX) + "," + Math.round(b.maxX) + "]\ty[" + Math.round(b.minY) + "," + Math.round(b.maxY) + "]");
});

const unknown = routes.filter(function (r) { return r.country === "未识别地区"; });
const rows = [];
const familyVotes = new Map();
unknown.forEach(function (r) {
    if (r.posX === null) { rows.push([r.path, r.familyDir, r.fileName, "(无坐标)", ""]); return; }
    const hits = [];
    boxes.forEach(function (b, c) { if (inside(b, r.posX, r.posY)) hits.push(c); });
    rows.push([r.path, r.familyDir, r.fileName, hits.join("|") || "(不在任何盒)", r.posX + "," + r.posY]);
    if (hits.length === 1) {
        const key = r.familyDir;
        if (!familyVotes.has(key)) familyVotes.set(key, new Map());
        const m = familyVotes.get(key);
        m.set(hits[0], (m.get(hits[0]) || 0) + 1);
    }
});

const outDir = path.join(repo, "report-lists");
const lines = ["path\tfamilyDir\tfileName\tgeoHits\tpos"];
rows.forEach(function (x) { lines.push(x.join("\t")); });
fs.writeFileSync(path.join(outDir, "geo-suggest.tsv"), lines.join("\r\n"), "utf8");

console.log("\n== 未识别 197 条按族的地理候选（唯一命中数）==");
const fams = new Map();
rows.forEach(function (x) {
    if (!fams.has(x[1])) fams.set(x[1], { total: 0, hits: new Map() });
    const f = fams.get(x[1]);
    f.total += 1;
    const k = x[3] || "(无)";
    f.hits.set(k, (f.hits.get(k) || 0) + 1);
});
Array.from(fams.entries()).sort(function (a, b) { return b[1].total - a[1].total; }).forEach(function (e) {
    const parts = Array.from(e[1].hits.entries()).map(function (h) { return h[0] + "×" + h[1]; });
    console.log(e[0] + "\t" + e[1].total + "\t" + parts.join(", "));
});
