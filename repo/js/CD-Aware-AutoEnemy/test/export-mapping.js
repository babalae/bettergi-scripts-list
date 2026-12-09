/**
 * 生成 report-lists/mapping-applied.tsv：把本轮人工核定的映射落成表，方便复查。
 * 用法：node test/export-mapping.js
 */
const fs = require("fs");
const path = require("path");

const repo = path.resolve(__dirname, "..");
const catalog = JSON.parse(fs.readFileSync(path.join(repo, "assets", "family_catalog.json"), "utf8"));
const rows = [["familyName", "category", "supported", "verified", "defaultCountry", "categoryBasis"]];
catalog.families.forEach(function (f) {
    if (!f.defaultCountry) return;
    rows.push([f.familyName, f.categoryId, String(f.supported === true), String(f.verified === true), f.defaultCountry, (f.categoryBasis || "").replace(/\t/g, " ").replace(/\r?\n/g, " ")]);
});
fs.writeFileSync(path.join(repo, "report-lists", "mapping-applied.tsv"), rows.map(function (r) { return r.join("\t"); }).join("\r\n") + "\r\n", "utf8");
console.log("families with defaultCountry:", rows.length - 1);

const unresolved = ["丘丘王", "遗迹守卫", "冬国仕女", "史莱姆", "萤术士"];
const notes = [["familyName", "remainingRoutes", "reason"]];
const counts = { "丘丘王": 11, "遗迹守卫": 10, "冬国仕女": 1, "史莱姆": 1, "萤术士": 1 };
unresolved.forEach(function (n) { notes.push([n, String(counts[n]), "文件名只有编号/map_name 为空或 Teyvat，公开资料定位不到具体点位"]); });
fs.writeFileSync(path.join(repo, "report-lists", "unresolved-note.tsv"), notes.map(function (r) { return r.join("\t"); }).join("\r\n") + "\r\n", "utf8");
console.log("unresolved rows:", unresolved.length);
