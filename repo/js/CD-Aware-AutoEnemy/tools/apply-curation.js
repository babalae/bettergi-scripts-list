/**
 * 一次性数据整理脚本（人工核定）：根据公开攻略核对 6 个待核族名的类别，
 * 并给「单一地区」族名补 defaultCountry（地区兜底），
 * 并向国家关键词补已核实地名。运行后写回 assets/*.json。
 * 用法：node tools/apply-curation.js（可重复运行，幂等）
 */
const fs = require("fs");
const path = require("path");

const repo = path.resolve(__dirname, "..");
function readJ(rel) { return JSON.parse(fs.readFileSync(path.join(repo, rel), "utf8")); }
function writeJ(rel, obj) { fs.writeFileSync(path.join(repo, rel), JSON.stringify(obj, null, 2) + "\n", "utf8"); }

const countryCatalog = readJ("assets/country_catalog.json");
const addKeywords = {
    蒙德: ["誓言峡", "眠龙谷", "覆雪之路", "雪葬之都"],
    璃月: ["赤望台", "翠玦坡", "翠块坡"],
    稻妻: ["绯木村", "花然之庭", "刃连岛", "望泷村", "越石村", "石越村"],
    须弥: ["铁穆山", "阻勒隘", "聚香海岸", "荼泥黑渊", "茶泥黑渊", "亡者之城", "天臂池",
        "阿陀河谷", "甘露花海", "五绿洲", "饱饮之丘", "铄石之丘", "避让之丘", "舍身陷坑",
        "锋刃林泽", "拜达港", "河谷的黯道", "天碧池", "荒石苍漠", "镔铁沙丘", "鸡哥"],
    枫丹: ["秋分山", "研究院区域", "仆人周本", "仆人周本上"],
    纳塔: ["彩石顶", "柴薪之丘", "万火之瓯", "安饶之野", "踞石山", "隆堀坡", "祖遗庙宇", "采石顶", "溶水域"],
    至冬: ["曙光车站", "焰羽谷"],
    挪德卡莱: ["伦波岛", "帕哈岛", "星沙滩", "月星沙滩", "那夏镇", "西风戎垒", "银月之庭", "试验局", "设计局"]
};
countryCatalog.countries.forEach(function (c) {
    const extra = addKeywords[c.name] || [];
    extra.forEach(function (k) {
        if (c.keywords.indexOf(k) < 0) c.keywords.push(k);
    });
});
writeJ("assets/country_catalog.json", countryCatalog);

const familyCatalog = readJ("assets/family_catalog.json");
const familyByName = new Map();
familyCatalog.families.forEach(function (f) { familyByName.set(f.familyName, f); });

// 6 个待核/混合族名：类别 + 依据（公开攻略核对，2026-12-09）
const categoryFixes = {
    "原海异种": { category: "普通", verified: true, basis: "普通怪（摩拉不超过200）；来源：米游社/18183 枫丹原海异种攻略" },
    "秘源机兵": { category: "精英", verified: true, basis: "200摩拉精英怪；来源：9game/17173『原锄之旅 秘源机兵』攻略（纳塔）" },
    "大驮兽": { category: "普通", verified: true, basis: "须弥驮兽（掉落兽肉，普通动物）；来源：NGA 须弥大驮兽路线图" },
    "小驮兽(面具驮)": { category: "普通", verified: false, basis: "须弥驮兽（与戴面具的小驮兽同属普通动物），按大驮兽同族推定" },
    "雷火大蕈": { category: "普通", verified: false, basis: "须弥沙漠蕈类敌人（掉落基础素材），按普通蕈类推定" },
    "肌生晶石的妖精": { category: "普通", verified: false, basis: "至冬妖精，普通敌人；73+2只讨伐路线中地方传奇单独列出，非本族主体" }
};

// 单一地区族名默认地区（依据路线文件名中的地名与攻略核对）
const defaultCountry = {
    "秘源机兵": "纳塔",
    "深邃拟覆叶": "纳塔",
    "大灵显化身": "纳塔",
    "熔岩游像": "纳塔",
    "部族龙形武士": "纳塔",
    "愚人众特辖队": "挪德卡莱",
    "荒野狂猎": "挪德卡莱",
    "霜夜灵嗣": "挪德卡莱",
    "蕴光异兽": "挪德卡莱",
    "巡陆艇": "挪德卡莱",
    "大驮兽": "须弥",
    "小驮兽(面具驮)": "须弥",
    "雷火大蕈": "须弥",
    "丘丘游侠": "须弥",
    "圣骸兽": "须弥",
    "镀金旅团": "须弥",
    "元能构装体": "须弥",
    "遗迹龙兽": "须弥",
    "蕈兽": "须弥",
    "发条机关": "枫丹",
    "愚人众风役人": "枫丹",
    "原海异种": "枫丹",
    "野伏众": "稻妻",
    "飘浮灵": "稻妻",
    "玄文兽": "璃月",
    "肌生晶石的妖精": "至冬"
};

let changed = 0;
familyCatalog.families.forEach(function (f) {
    let touched = false;
    const fix = categoryFixes[f.familyName];
    if (fix) {
        if (f.categoryId !== fix.category) { f.categoryId = fix.category; f.supported = true; touched = true; }
        f.categoryBasis = fix.basis;
        f.verified = fix.verified === true;
    }
    if (defaultCountry[f.familyName]) {
        if (f.defaultCountry !== defaultCountry[f.familyName]) { f.defaultCountry = defaultCountry[f.familyName]; touched = true; }
    }
    if (touched) changed += 1;
});
familyCatalog.generatedAt = new Date().toISOString();
familyCatalog.source = "一级目录分类表 assets/family_table.json（人工核定 + monsterInfo 核对）；2026-12-09 增补公开攻略核对与单一地区族名默认地区";
writeJ("assets/family_catalog.json", familyCatalog);
console.log("families changed:", changed);
