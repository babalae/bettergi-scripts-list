const holdX = Math.min(1920, Math.max(0, Math.floor(Number(settings.HoldX) || 1130)));
const holdY = Math.min(1080, Math.max(0, Math.floor(Number(settings.HoldY) || 900)));
const _flipCalib = (() => {
    try {
        const raw = (typeof safeReadTextSync === 'function')
            ? safeReadTextSync('user/pageFlip.json', '')
            : (typeof file !== 'undefined' && file.readTextSync ? file.readTextSync('user/pageFlip.json') : '');
        return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
})();
// 翻页距离：设置项 PageScrollDistance 已填→用它；未填→用 user/pageFlip.json 实测；都没有→取默认 711
// 标定后可由 refreshTotalPageDistance() 重算，所以用 let
let totalPageDistance = Math.max(10, Math.floor(Number(settings.PageScrollDistance) || (_flipCalib && Number(_flipCalib.pageFlipDistance)) || 711));
// 每格滚轮的页面位移(px)：不写死，由【翻页标定】实测后写进 user/pageFlip.json 的 pxPerTick
let scrollTickPx = Number(_flipCalib && _flipCalib.pxPerTick) || 0;

// 读取 user/pageFlip.json 的标定结果（失败返回 null）
function readFlipCalib() {
    try {
        const raw = (typeof safeReadTextSync === 'function')
            ? safeReadTextSync('user/pageFlip.json', '')
            : (typeof file !== 'undefined' && file.readTextSync ? file.readTextSync('user/pageFlip.json') : '');
        return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
}

// 是否需要自动标定：没有实测“每格滚轮位移”，或翻页距离既没设置也没有有效标定
function needFlipCalib() {
    const calib = readFlipCalib();
    if (!(calib && Number(calib.pxPerTick) > 0)) return true;
    if (Number(settings.PageScrollDistance)) return false;
    return !(calib && Number(calib.pageFlipDistance));
}

// 标定完成后重算翻页距离与 px/格（settings 优先 → pageFlip.json → 默认 711）
function refreshTotalPageDistance(quiet = false) {
    const calib = readFlipCalib();
    totalPageDistance = Math.max(10, Math.floor(Number(settings.PageScrollDistance) || (calib && Number(calib.pageFlipDistance)) || 711));
    if (calib && Number(calib.pxPerTick) > 0) scrollTickPx = Number(calib.pxPerTick);
    // 距离按原值用（不再对齐整格）：整格走滚轮，不足一格的零头由 scrollPage 用 1px 拖动补
    if (!quiet) log.info(`【翻页标定】翻页距离已更新为 ${totalPageDistance}px${scrollTickPx > 0 ? `（${scrollTickPx}px/格 → ${Math.floor(totalPageDistance / scrollTickPx)} 格 + ${Math.round(totalPageDistance % scrollTickPx)}px 拖动）` : '（缺 px/格，翻页前需先标定）'}`);
    return totalPageDistance;
}
refreshTotalPageDistance(true); // 启动即读一次距离与 px/格
const imageDelay = Math.min(1000, Math.max(0, Math.floor(Number(settings.ImageDelay) || 0))); // 识图基准时长

// 全局图片缓存（避免重复加载）
const globalMaterialImageCache = {};

// 配置参数
const pageScrollCount = 22; // 最多滑页次数

// 材料分类映射表
const materialTypeMap = {
    "祝圣精华": "2",
    "锻造素材": "5",
    "怪物掉落素材": "3",
    "一般素材": "5",
    "周本素材": "3",
    "烹饪食材": "5",
    "角色突破素材": "3",
    "木材": "5",
    "宝石": "3",
    "鱼饵鱼类": "5",
    "角色天赋素材": "3",
    "武器突破素材": "3",
    "采集食物": "4",
    "料理": "4"
};

// 材料前位定义
const materialPriority = {
    "祝圣精华": 2, 
    "锻造素材": 1, 
    "怪物掉落素材": 1, 
    "采集食物": 1, 
    "一般素材": 2, 
    "周本素材": 2, 
    "料理": 2, 
    "烹饪食材": 3, 
    "角色突破素材": 3, 
    "木材": 4, 
    "宝石": 4, 
    "鱼饵鱼类": 5, 
    "角色天赋素材": 5, 
    "武器突破素材": 6
};

// ===== 页签总序：小分类拼接顺序 + 小分类内部顺序，均以 txt 为准 =====
// 仅涵盖两个材料页签（Materials=材料.txt / CultivationItems=养成道具.txt）
// 祝圣精华(XP页签)、采集食物/料理(食物页签) 不在这两份总序内，getSegment 返回 null → 整页全列扫描兜底
const materialOrderBlockMap = {
    "锻造素材": "材料",
    "一般素材": "材料",
    "烹饪食材": "材料",
    "木材": "材料",
    "鱼饵鱼类": "材料",
    "怪物掉落素材": "养成道具",
    "周本素材": "养成道具",
    "角色突破素材": "养成道具",
    "宝石": "养成道具",
    "角色天赋素材": "养成道具",
    "武器突破素材": "养成道具"
};

// 块名 → materialTypeMap 类型（用于将归类限制在同一页签内）
const materialOrderBlockType = { "材料": "5", "养成道具": "3" };

const materialOrder = { txtIdx: {}, category: {}, segments: {}, orderList: {} };

function loadMaterialOrder() {
    if (Object.keys(materialOrder.txtIdx).length > 0) return; // 已加载

    // 归类复用 file.js 现成的 matchImageAndGetCategory：图片所在文件夹即材料分类，
    // 只列目录文件名、不逐文件读图，不会产生 ReadImageMatSync 异常日志
    for (const block of ["材料", "养成道具"]) {
        const blockType = materialOrderBlockType[block];
        const content = safeReadTextSync(`assets/${block}.txt`);
        if (!content) {
            log.warn(`总序表缺失：assets/${block}.txt，行扫描定位不可用（将退回整页全列扫描）`);
            continue;
        }

        const lines = content.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const orderList = [];

        for (let i = 0; i < lines.length; i++) {
            const name = lines[i];
            const cat = matchImageAndGetCategory(name, "assets/images");

            if (!cat || materialTypeMap[cat] !== blockType) {
                orderList.push({ name, cat: null }); // 图库无图 / 不属于本页签：占位不归类
                continue;
            }

            orderList.push({ name, cat });
            if (materialOrder.txtIdx[name] === undefined) materialOrder.txtIdx[name] = i;
            if (materialOrder.category[name] === undefined) materialOrder.category[name] = cat;

            const seg = materialOrder.segments[cat];
            if (!seg) {
                materialOrder.segments[cat] = { startRow: i, endRow: i };
            } else if (seg.endRow !== i - 1) {
                if (i > seg.endRow) seg.endRow = i; // 同名材料二次出现：只放宽区间
            } else {
                seg.endRow = i;
            }
        }

        materialOrder.orderList[block] = orderList;
        log.info(`总序载入 ${block}：有效材料 ${orderList.filter(o => o.cat).length} / 共 ${lines.length} 行，小分类 ${Object.keys(materialTypeMap).filter(c => materialOrderBlockMap[c] === block).length} 个`);
    }
}

// 材料所在总序行（-1 = 总序表里没有，不可用于定位）
function lookupMaterialRow(name) {
    return materialOrder.txtIdx[name] !== undefined ? materialOrder.txtIdx[name] : -1;
}

// 目标小分类的总序区间
function getSegment(category) {
    const seg = materialOrder.segments[category];
    if (!seg) return null;
    const block = materialOrderBlockMap[category];
    return block ? { ...seg, block } : null;
}

// 相邻格子 y 间距：实测 user/pageFlip.json（m1.y=152 → m5.y=853，4 格差 701 → 单格 175）
const CELL_PITCH = 175;
const CELL_PITCH_MAX = 180; // 相邻命中 y 差超过它 → 中间有空档（有格子没命中）

// 第八列命中格 y → 行号：用固定格距换算（76 = 图标半高）
function rowFromY(y, startY) {
    return Math.max(0, Math.round((y - startY - 76) / CELL_PITCH));
}

/*
 * 由第八列命中格的实测 y 推出本次全列扫描要覆盖的 y 区间
 * hits: [{ name, y }]，seg: { startRow, endRow, block }
 * 行号由实测 y + 固定格距 175 换算；相邻命中 y 差 > CELL_PITCH_MAX 即判定中间空档
 * 有空档时从空档上沿开始扫，扫描区间一律落到实测 y，宁可多扫也不漏
 * 返回 null = 不可定，整页扫
 */
function computeScanRows(hits, seg, scroll, pageTop = 121, columnHeight = 710) {
    const orderList = materialOrder.orderList[seg.block];
    if (!orderList || hits.length === 0) return null;

    const pageBottom = pageTop + columnHeight;
    const cellH = 152; // 模板图高
    const halfCell = cellH / 2;
    const clampY = y => Math.max(pageTop, Math.min(pageBottom, y));

    const inSeg = [];
    const before = [];
    const after = [];
    for (const h of hits) {
        const r = lookupMaterialRow(h.name);
        if (r < 0) continue;
        if (r < seg.startRow) before.push(h);
        else if (r > seg.endRow) after.push(h);
        else inSeg.push(h);
    }

    // 命中按 y 排序：相邻 y 差超上限 → 中间有空档，记下空档上沿
    const sorted = [...hits].sort((a, b) => a.y - b.y);
    let gapTopY = null;
    let gapRows = 0;
    for (let i = 1; i < sorted.length; i++) {
        const d = sorted[i].y - sorted[i - 1].y;
        if (d > CELL_PITCH_MAX) {
            gapTopY = sorted[i - 1].y;
            gapRows = Math.max(1, Math.round(d / CELL_PITCH) - 1);
            break;
        }
    }
    const gapDesc = gapTopY === null ? "无空档" : `空档${gapRows}行(自y${gapTopY})`;
    // 有空档：空档及其以下都要扫；无空档：用传入的起算 y
    const pickStart = y => (gapTopY !== null ? Math.min(gapTopY + halfCell, clampY(y)) : clampY(y));

    if (inSeg.length > 0) {
        // 列8已落在目标段内：从最高命中格（或空档上沿）往下扫；
        // 若列8同时命中了“后位材料”，说明它下面那几行已超出目标段，下边界夹到该后位格上沿
        const topY = Math.min(...inSeg.map(h => h.y));
        const afterY = after.length > 0 ? Math.min(...after.map(h => h.y)) : null;
        const endY = (afterY !== null && afterY > topY) ? clampY(afterY + cellH) : pageBottom;
        return {
            yStart: pickStart(topY), yEnd: endY,
            reason: `列8命中目标段${afterY !== null && afterY > topY ? `，下端夹到后位格y${afterY}` : ''}，${gapDesc}`
        };
    }

    if (before.length > 0 && after.length > 0) {
        const lastBeforeY = Math.max(...before.map(h => h.y));
        const firstAfterY = Math.min(...after.map(h => h.y));
        if (lastBeforeY + halfCell < firstAfterY) {
            return { yStart: pickStart(lastBeforeY + halfCell), yEnd: clampY(firstAfterY + cellH), reason: `列8夹住目标段，${gapDesc}` };
        }
        return { yStart: pageTop, yEnd: pageBottom, reason: "同页段前段后冲突" };
    }

    if (before.length > 0) {
        // 只探到段前材料：从下一格（或空档上沿）一直扫到页底
        const lastBeforeY = Math.max(...before.map(h => h.y));
        return { yStart: pickStart(lastBeforeY + halfCell), yEnd: pageBottom, reason: `仅列8段前命中，扫到页底，${gapDesc}` };
    }

    if (after.length > 0) {
        // 列8命中全在目标段之后：目标段已整段翻过，本页整页扫一次后结束
        return { yStart: pageTop, yEnd: pageBottom, past: true, reason: "列8已翻过目标段" };
    }

    return { yStart: pageTop, yEnd: pageBottom, reason: "列8命中不可归类" };
}

/*
 * 由第八列命中格（带材料名）推本页每行材料的总序区间
 * 页内按行优先填充（8 格/行），第 8 列即本行最后一个：行内材料总序 < 本行第8列，> 上一命中行第8列
 * hits: [{ name, y }]，seg: { startRow, endRow, block }；返回 4 个 {lo, hi}（lo < 总序 < hi），无可用命中返回 null
 */
function computeRowOrderRanges(startY, hits, seg) {
    if (!seg || !hits || hits.length === 0) return null;
    // 同一行可能命中多个候选模板（同格冲突）：分别记下本行锚点的最小/最大总序，边界一律取保守侧
    const rowMin = {};
    const rowMax = {};
    let any = false;
    for (const h of hits) {
        const r = lookupMaterialRow(h.name);
        if (r < 0 || !h.result) continue;
        const row = Math.max(0, Math.min(CELL_SCAN_ROWS - 1, rowFromY(h.result.y, startY)));
        if (rowMin[row] === undefined || r < rowMin[row]) rowMin[row] = r;
        if (rowMax[row] === undefined || r > rowMax[row]) rowMax[row] = r;
        any = true;
    }
    if (!any) return null;
    const ranges = [];
    for (let row = 0; row < CELL_SCAN_ROWS; row++) {
        let lo = seg.startRow - 1;
        let hi = seg.endRow + 1;
        for (let j = 0; j < CELL_SCAN_ROWS; j++) {
            if (rowMin[j] === undefined) continue;
            if (j < row && rowMin[j] > lo) lo = rowMin[j];      // 上面的行第8列：取其最小可能位置当下界
            if (j === row && rowMax[j] < hi) hi = rowMax[j];    // 本行第8列：取其最大可能位置当上界
            if (j > row && rowMin[j] < hi) hi = rowMin[j];      // 下面的行第8列：必在本行之后，取最小可能位置当上界
        }
        ranges.push({ lo, hi });
    }
    return ranges;
}

// 提前计算所有动态坐标
// 物品区左顶处物品左上角坐标(117,121)
// 物品图片大小(123,152)
// 物品间隔(24,24)
// 第一点击区位置:123/2+117=178.5; 152/2+121=197
// const menuClickX = Math.round(575 + (Number(menuOffset) - 1) * 96.25); // 背包菜单的 X 坐标

// log.info(`材料分类: ${materialsCategory}, 菜单偏移值: ${menuOffset}, 计算出的点击 X 坐标: ${menuClickX}`);

// OCR识别文本
async function recognizeText(ocrRegion, timeout = 100, retryInterval = 20, maxAttempts = 10, maxFailures = 3, ra = null) {
    let startTime = Date.now();
    let retryCount = 0;
    let failureCount = 0; // 用于记录连续失败的次数
    // const results = [];
    const frequencyMap = {}; // 用于记录每个结果的出现次数

    while (Date.now() - startTime < timeout && retryCount < maxAttempts) {
        let ocrObject = RecognitionObject.Ocr(ocrRegion.x, ocrRegion.y, ocrRegion.width, ocrRegion.height);
        ocrObject.threshold = 0.85; // 适当降低阈值以提高速度
        let resList = ra.findMulti(ocrObject);

        if (resList.count === 0) {
            failureCount++;
            if (failureCount >= maxFailures) {
                ocrRegion.x += 3; // 每次缩小6像素
                ocrRegion.width -= 6; // 每次缩小6像素
                retryInterval += 10;

                if (ocrRegion.width <= 12) {
                    if (debugLog) log.debug(`OCR区域过小，放弃识别: 宽度=${ocrRegion.width}`);
                    return false;
                }
            }
            retryCount++;
            await sleep(retryInterval);
            continue;
        }

        for (let res of resList) {
            let text = res.text;
            text = text.split('').map(char => numberReplaceMap[char] || char).join('');
            // results.push(text);

            if (!frequencyMap[text]) {
                frequencyMap[text] = 0;
            }
            frequencyMap[text]++;

            if (frequencyMap[text] >= 2) {
                return text;
            }
        }

        await sleep(retryInterval);
    }

    const sortedResults = Object.keys(frequencyMap).sort((a, b) => frequencyMap[b] - frequencyMap[a]);
    if (sortedResults.length === 0) {
        const templateMatchResult = await recognizeNumberByTemplate(ra, ocrRegion);
        if (templateMatchResult) {
            return templateMatchResult;
        }
        if (debugLog) log.warn(`OCR识别失败 - 区域: x=${ocrRegion.x}, y=${ocrRegion.y}, 宽=${ocrRegion.width}, 高=${ocrRegion.height}`);
        saveFailedOcrRegion(ra, ocrRegion);
    } else {
        if (debugLog) log.debug(`OCR识别结果: ${sortedResults[0]} (出现${frequencyMap[sortedResults[0]]}次)`);
    }
    return sortedResults.length > 0 ? sortedResults[0] : false;
}

// 模板匹配识别数字
async function recognizeNumberByTemplate(ra, ocrRegion) {
    const regionDir = "assets/regions";
    const numberFiles = readAllFilePaths(regionDir, 0, 1, ['.png']);

    // 先把模板全部读入并按宽度降序：长数字模板优先，避免 4 位被 5 位、1~2 位被长数字抢先命中
    const templates = [];
    for (const filePath of numberFiles) {
        const num = parseInt(basename(filePath).replace('.png', ''), 10);
        if (isNaN(num)) continue;

        const templateMat = file.readImageMatSync(filePath);
        if (templateMat.empty()) continue;

        templates.push({ num, templateMat, width: templateMat.cols });
    }
    templates.sort((a, b) => b.width - a.width);

    for (const { num, templateMat } of templates) {
        const expandPx = 5;
        const matchX = ocrRegion.x;
        const matchY = ocrRegion.y - expandPx;
        const matchW = ocrRegion.width;
        const matchH = ocrRegion.height + 2 * expandPx;
        
        const matchRo = RecognitionObject.TemplateMatch(
            templateMat,
            matchX,
            matchY,
            matchW,
            matchH
        );
        matchRo.threshold = 0.8;
        
        const result = ra.find(matchRo);
        if (result.isExist()) {
            if (debugLog) log.info(`[模板匹配] ${num}.png 识别成功`);
            return String(num);
        }
    }
    
    return null;
}

// 优化后的滑动页面函数：整格走滚轮（verticalScroll 一格一格发），不足一格的零头用 1px 步进拖动补
// totalDistance 仍按像素传，且按原值生效：702 / 703 / 704 都会真的差 1px
async function scrollPage(totalDistance, stepDistance = 10, delayMs = 5, waitAfterMs = 500, fast = false) {
    if (!(scrollTickPx > 0)) {
        const msg = '【翻页】缺少每格滚轮位移实测值，请先完成【翻页标定】';
        log.error(msg);
        throw new Error(msg);
    }
    const dist = Math.abs(totalDistance);
    const direction = totalDistance > 0 ? 1 : -1; // 正=下滑，负=上滑
    const ticks = Math.floor(dist / scrollTickPx);   // 整格部分
    const rest = Math.round(dist - ticks * scrollTickPx); // 零头(px)，拖动补，保证 1px 粒度
    moveMouseTo(holdX, holdY);
    if (!fast) await sleep(10);
    for (let i = 0; i < ticks; i++) {
        verticalScroll(direction);
        if (!fast && (i + 1) % stepDistance === 0) await sleep(delayMs); // 每 stepDistance 格停 delayMs
    }
    if (rest >= 1) {
        if (!fast) await sleep(120); // 等滚轮滚定再补零头，避免被合并掉
        await mouseDrag({
            holdMouseX: holdX, holdMouseY: holdY,
            totalDistance: direction * rest, // 与滚轮同方向
            stepDistance: 1, stepInterval: 5,
            waitBefore: 20, waitAfter: 50, repeat: 1
        });
    }
    if (!fast) await sleep(waitAfterMs); // 标定路径保持 500，主扫描路径传 0
}

// 滑条顶端颜色检测：最高值点(1288,182) 2×2 均值接近按住时的 #ece5d8（RGB 236,229,216，米黄白，每通道容错 ±25）即滑条在顶端
const SLIDER_TOP_X = 1288, SLIDER_TOP_Y = 182, SLIDER_SAMPLE_SIZE = 2;
const SLIDER_TOP_BGR = [216, 229, 236]; // #ece5d8 的 BGR
const SLIDER_TOP_TOL = 25;
function checkSliderAtTop(frame, tol = SLIDER_TOP_TOL) {
    let sub = null;
    try {
        const mat = frame && frame.SrcMat ? frame.SrcMat : null;
        if (!mat) return { atTop: false, rgb: null };
        const Cv = OpenCvSharp.OpenCvSharp;
        sub = new Cv.Mat(mat, new Cv.Rect(SLIDER_TOP_X, SLIDER_TOP_Y, SLIDER_SAMPLE_SIZE, SLIDER_SAMPLE_SIZE));
        const m = Cv.Cv2.Mean(sub);
        const b = scalarComponent(m, 0), g = scalarComponent(m, 1), r = scalarComponent(m, 2);
        if (b === null || g === null || r === null) return { atTop: false, rgb: null };
        const atTop = Math.abs(b - SLIDER_TOP_BGR[0]) <= tol && Math.abs(g - SLIDER_TOP_BGR[1]) <= tol && Math.abs(r - SLIDER_TOP_BGR[2]) <= tol;
        return { atTop, rgb: [Math.round(r), Math.round(g), Math.round(b)] };
    } catch (e) {
        return { atTop: false, rgb: null };
    } finally {
        if (sub) { try { sub.Dispose(); } catch (e) { } }
    }
}
// 等滑条回到顶端（颜色确认），超时返回 false
async function waitSliderAtTop(timeoutMs = 600, intervalMs = 50) {
    const t0 = Date.now();
    while (true) {
        let r = { atTop: false, rgb: null };
        const frame = captureGameRegion();
        try { r = checkSliderAtTop(frame); } catch (e) { } finally { if (frame && typeof frame.dispose === "function") { try { frame.dispose(); } catch (e) { } } }
        if (r.atTop) {
            log.info(`滑条已回到顶端 rgb=${JSON.stringify(r.rgb)}`);
            return true;
        }
        if (Date.now() - t0 >= timeoutMs) {
            log.warn(`滑条未确认回到顶端 rgb=${JSON.stringify(r.rgb)}`);
            return false;
        }
        await sleep(intervalMs);
    }
}

// 滑条底端检测：(1288,936) 2×2 采样，先判米黄色大致RGB区间，再比翻页前后的亮度差
const SLIDER_BOTTOM_X = 1288, SLIDER_BOTTOM_Y = 936;
const SLIDER_BOTTOM_RGB_MIN = [200, 205, 185]; // R,G,B 下限
const SLIDER_BOTTOM_RGB_MAX = [235, 230, 220]; // R,G,B 上限
const SLIDER_BOTTOM_DIFF = 10;
function readSliderBottomSample(frame) {
    let sub = null;
    try {
        const mat = frame && frame.SrcMat ? frame.SrcMat : null;
        if (!mat) return null;
        const Cv = OpenCvSharp.OpenCvSharp;
        sub = new Cv.Mat(mat, new Cv.Rect(SLIDER_BOTTOM_X, SLIDER_BOTTOM_Y, SLIDER_SAMPLE_SIZE, SLIDER_SAMPLE_SIZE));
        const m = Cv.Cv2.Mean(sub);
        const b = scalarComponent(m, 0), g = scalarComponent(m, 1), r = scalarComponent(m, 2);
        if (b === null || g === null || r === null) return null;
        const rgb = [Math.round(r), Math.round(g), Math.round(b)];
        const colorOk = rgb[0] >= SLIDER_BOTTOM_RGB_MIN[0] && rgb[0] <= SLIDER_BOTTOM_RGB_MAX[0]
            && rgb[1] >= SLIDER_BOTTOM_RGB_MIN[1] && rgb[1] <= SLIDER_BOTTOM_RGB_MAX[1]
            && rgb[2] >= SLIDER_BOTTOM_RGB_MIN[2] && rgb[2] <= SLIDER_BOTTOM_RGB_MAX[2];
        return { rgb, lum: (rgb[0] + rgb[1] + rgb[2]) / 3, colorOk };
    } catch (e) {
        return null;
    } finally {
        if (sub) { try { sub.Dispose(); } catch (e) { } }
    }
}
function checkSliderAtBottom(frame, prevSample = null) {
    const cur = readSliderBottomSample(frame);
    if (!cur) return { atBottom: false, rgb: null, prevRgb: null, diff: null, colorOk: false, sample: null };
    if (!cur.colorOk || !prevSample) {
        return { atBottom: false, rgb: cur.rgb, prevRgb: prevSample ? prevSample.rgb : null, diff: null, colorOk: cur.colorOk, sample: cur };
    }
    const diff = Math.round(cur.lum - prevSample.lum);
    return { atBottom: diff >= SLIDER_BOTTOM_DIFF, rgb: cur.rgb, prevRgb: prevSample.rgb, diff, colorOk: cur.colorOk, sample: cur };
}

// 重置材料滑条到顶端（复用扫描里长按滑条顶部的动作）
async function resetMaterialSlider() {
    await moveMouseTo(1288, 124);
    await sleep(200);
    leftButtonDown();
    try {
        await waitSliderAtTop(600, 50); // 按住不放，检测到滑条到顶或超时才松手
    } finally {
        leftButtonUp();
    }
}

// 载入“养成道具”页（materialTypeMap 值="3" 的 6 类）全部材料模板到 globalMaterialImageCache，返回 [{name, mat}]
function loadCultivationTemplates() {
    const cats = Object.keys(materialTypeMap).filter(c => materialTypeMap[c] === '3');
    const list = [];
    const seen = new Set();
    for (const cat of cats) {
        let paths = [];
        try { paths = file.ReadPathSync(`assets/images/${cat}`); } catch (e) { continue; }
        for (const fp of paths) {
            const name = basename(fp).replace('.png', '');
            if (seen.has(name)) continue;
            if (!globalMaterialImageCache[name]) {
                const mat = getCachedImageMat(fp);
                if (!mat || mat.empty()) continue;
                globalMaterialImageCache[name] = mat;
            }
            seen.add(name);
            list.push({ name, mat: globalMaterialImageCache[name] });
        }
    }
    return list;
}

// 扫列 1 并按 y 升序返回 [{name, x, y}]（region: x=startX, y=startY, w=columnWidth, 底到 y=950）
// 列内行距约 175px，同一格被两个模板重复命中时 60px 内会出现两条，只留最上面那条
async function scanColumn1(ra, templates, x, y, w, bottom) {
    const res = await parallelTemplateMatch(ra, templates, x, y, w, bottom - y, 0.8);
    const hits = res.filter(r => r.result).map(r => ({ name: r.name, x: r.result.x, y: r.result.y })).sort((a, b) => a.y - b.y);
    const out = [];
    for (const h of hits) {
        const last = out[out.length - 1];
        if (last && h.y - last.y < 60) {  // 同一格重复命中（不是新的一行）
            log.info(`【翻页标定】忽略重复命中 ${h.name}@y${h.y}（已计 ${last.name}@y${last.y}）`);
            continue;
        }
        out.push(h);
    }
    return out;
}

// 背包翻页标定（快速版）：开背包→养成页→扫列1取第1/第5材料→滚 1 格实测 px/格→gap÷px/格 直接算整格数
//   →滚一次验落点（不准再按误差格数校正一次）→写 user/pageFlip.json，不再一格一格试
async function runBagFlipCalib() {
    const COL_X = 117, COL_Y = 121, COL_W = 123, COL_BOTTOM = 950; // 列1几何(同 scanMaterials)
    let TOL = 6;          // 命中容差(px)，测出 px/格 后放宽到半格（滚轮只能整格走）
    const MAX_TRIES = 3;  // 探针 1 次 + 精修后验 1~2 次，测完就走
    const prevScrollTickPx = scrollTickPx;

    log.info('【翻页标定】开始：进入背包→养成道具页…');
    await genshin.returnMainUi();
    await sleep(600);
    keyPress('B');
    await sleep(900);
    let ra = captureGameRegion();
    const bag = await recognizeImage(BagpackRo, ra, 2000, 500, true, '背包');
    ra?.dispose();
    if (!bag.isDetected) { log.error('【翻页标定】未识别到背包图标，终止'); return; }

    click(Math.round(575 + (3 - 1) * 96.25), 75);  // 养成道具页(offset=3)
    await sleep(600);
    await resetMaterialSlider();                    // 重置滑条

    ra = captureGameRegion();
    const templates = loadCultivationTemplates();
    if (!templates.length) { ra?.dispose(); log.error('【翻页标定】养成类材料模板为空，终止'); return; }
    const base = await scanColumn1(ra, templates, COL_X, COL_Y, COL_W, COL_BOTTOM);
    ra?.dispose();
    log.info(`【翻页标定】列1命中 ${base.length} 个材料`);
    if (base.length < 5) { log.error('【翻页标定】列1不足 5 个材料，无法标定（请确认已在有≥5个材料的养成页）'); return; }

    const m1 = base[0], m5 = base[base.length - 1]; // m5=列1命中里 y 最大(最底)那个，非写死下标
    const baseY = m1.y;          // 原第一个材料位置（目标落点）
    const gap = m5.y - m1.y;     // 理论 1 页滚动量
    const m5mat = templates.find(t => t.name === m5.name);
    log.info(`【翻页标定】m1=${m1.name}@y${m1.y}  m5=${m5.name}@y${m5.y}  gap=${gap}`);

    // ① 测“每格滚轮平均位移”：连发 10 格（节奏同实际翻页），看一个居中材料上移了多少
    //    单发 1 格测不准（连发有加速/丢格），必须用接近整页的连发测平均
    const PROBE_TICKS = 10;
    const probeItem = base.reduce((a, b) => Math.abs(b.y - 620) < Math.abs(a.y - 620) ? b : a, base[0]);
    const probeMat = templates.find(t => t.name === probeItem.name);
    moveMouseTo(holdX, holdY);
    await sleep(50);
    for (let i = 0; i < PROBE_TICKS; i++) {
        verticalScroll(-1);
        if ((i + 1) % 10 === 0) await sleep(5); // 每 10 格停 5ms（沿用拖动单元 10px/5ms 的节奏）
    }
    await sleep(400);
    let measuredPxPerTick = 0, probeY0 = probeItem.y, probeY1 = null, probeShift = 0;
    {
        let r = captureGameRegion();
        const res = probeMat ? await parallelTemplateMatch(r, [probeMat], COL_X, COL_Y - 60, COL_W, COL_BOTTOM - (COL_Y - 60), 0.8) : [];
        r?.dispose();
        const hit = res.find(x => x.result);
        if (hit) {
            probeY1 = hit.result.y;
            probeShift = Math.abs(probeY1 - probeY0);
            measuredPxPerTick = probeShift / PROBE_TICKS;
        }
    }
    if (!(measuredPxPerTick > 0)) { log.error(`【翻页标定】测不出每格滚轮位移（探针材料 ${probeItem.name} 未复现），终止`); return; }
    scrollTickPx = measuredPxPerTick; // 本次标定起用实测值换算格数
    TOL = Math.max(TOL, Math.round(measuredPxPerTick / 2)); // 半格以内就算落位（整格滚动的最好结果）
    log.info(`【翻页标定】探针 ${probeItem.name}: y${probeY0}→y${probeY1} 位移 ${probeShift}px ÷ ${PROBE_TICKS} 格 = ${measuredPxPerTick.toFixed(2)}px/格（容差 ${TOL}px）`);

    // ② 先按 gap ÷ 实测 px/格 算整格数滚一次，再用这一整页的实际位移反推 px/格 精修（比 10 格探针更贴真实翻页）
    let pxTick = measuredPxPerTick;                       // 用于换算的 px/格，精修后就地更新
    let steps = Math.max(1, Math.round(gap / pxTick));
    let bestSteps = null, bestDelta = null;
    const attempts = [];

    for (let i = 0; i < MAX_TRIES; i++) {
        const triedSteps = steps;
        const D = steps * pxTick;  // 距离始终是整格，几何换算和真实位移一致
        await resetMaterialSlider();
        await scrollPage(-D, 10, 5);
        await sleep(400);
        let r = captureGameRegion();
        const res = m5mat ? await parallelTemplateMatch(r, [m5mat], COL_X, COL_Y - 60, COL_W, COL_BOTTOM - (COL_Y - 60), 0.8) : [];
        r?.dispose();
        const hit = res.find(x => x.result);
        let outcome, delta;
        if (!hit) { outcome = 'notfound'; delta = null; }   // 顶出可视区＝已过冲
        else {
            delta = hit.result.y - baseY;
            outcome = (Math.abs(delta) <= TOL) ? 'hit' : (delta > TOL ? 'under' : 'over');
        }
        attempts.push({ try: i + 1, steps, D, pxTick, outcome, delta });
        log.info(`【翻页标定】第${i + 1}次 ${steps} 格(${D}px, ${pxTick.toFixed(2)}px/格) → ${outcome}${delta === null ? '' : ` (Δ=${delta})`}`);

        if (outcome === 'hit') {
            bestSteps = steps;
            bestDelta = delta;
            break;
        }

        // 用这整整一页的真实位移（gap-Δ）反推 px/格，把丢格/加速的误差一起吸收掉
        if (delta !== null && steps > 0) {
            const shift = gap - delta;   // 这次实际滚了多少 px
            if (shift > 0) pxTick = shift / steps;
            scrollTickPx = pxTick;       // 换算用的 px/格 同步更新，保证下一轮 ticks 恰好等于 steps
            steps = Math.max(1, Math.round(gap / pxTick));
            if (steps === triedSteps) steps = Math.max(1, steps + (outcome === 'under' ? 1 : -1)); // 至少动一格
        } else {
            steps = Math.max(1, steps - 1);   // m5 顶出可视区＝过冲，退一格
        }
    }

    if (bestSteps === null) {
        scrollTickPx = prevScrollTickPx;
        log.error('【翻页标定】未得到有效落位，不写 user/pageFlip.json，保留原标定');
        await resetMaterialSlider();
        return false;
    }

    const pageTicks = Math.max(1, bestSteps);
    const pageFlipDistance = Math.round(pageTicks * pxTick);

    const payload = {
        pageFlipDistance, pageTicks, pxPerTick: pxTick, probePxPerTick: measuredPxPerTick, gap, holdX, holdY, baseY, tol: TOL,
        probe: { name: probeItem.name, ticks: PROBE_TICKS, y0: probeY0, y1: probeY1, shift: probeShift },
        m1: { name: m1.name, y: m1.y }, m5: { name: m5.name, y: m5.y },
        delta: bestDelta, attempts, time: new Date().toString()
    };
    try {
        writeFile('user/pageFlip.json', JSON.stringify(payload, null, 2), false);
        log.info(`【翻页标定】完成：1页=${pageFlipDistance}px（${pageTicks} 格 × ${pxTick.toFixed(2)}px/格，gap=${gap}，Δ=${bestDelta}）已写 user/pageFlip.json`);
    } catch (e) { log.error('【翻页标定】写文件失败: ' + e.message); }
    refreshTotalPageDistance(); // 让本次进程立刻用上新的 px/格 与 1 页距离

    await resetMaterialSlider(); // 收尾复位
}

// 回退翻页函数（用于后续优先级材料扫描）：同上，整格滚轮 + 零头拖动，方向相反
async function scrollBackPage(totalDistance, stepDistance = 10, delayMs = 5) {
    const backHoldY = holdY; // 回退翻页的Y值（与翻页同点，避开图标区）
    if (!(scrollTickPx > 0)) {
        const msg = '【翻页】缺少每格滚轮位移实测值，请先完成【翻页标定】';
        log.error(msg);
        throw new Error(msg);
    }
    const dist = Math.abs(totalDistance);
    const direction = totalDistance > 0 ? 1 : -1; // 正=下滑，负=上滑
    const ticks = Math.floor(dist / scrollTickPx);   // 整格部分
    const rest = Math.round(dist - ticks * scrollTickPx); // 零头(px)
    moveMouseTo(holdX, backHoldY);
    for (let i = 0; i < ticks; i++) {
        verticalScroll(direction);
    }
    if (rest >= 1) {
        await mouseDrag({
            holdMouseX: holdX, holdMouseY: backHoldY,
            totalDistance: direction * rest, // 与滚轮同方向
            stepDistance: 1, stepInterval: 5,
            waitBefore: 20, waitAfter: 50, repeat: 1
        });
    }
}

// 滚轮点已落在格子外空白区（1200,900），截图不再挪鼠标
async function captureClean() {
    return captureGameRegion();
}

// 等画面滚动动画停稳：每 50ms 截一次，相邻两帧（中部长条）一致即返回，最长 maxWaitMs
async function waitScreenSettled(maxWaitMs = 500, intervalMs = 50) {
    const t0 = Date.now();
    let prev = null;
    try {
        let prevMat = captureGameRegion().DeriveCrop(400, 400, 600, 100).SrcMat;
        prev = prevMat;
        await sleep(60);
        while (Date.now() - t0 < maxWaitMs) {
            const cur = captureGameRegion();
            let same = false;
            try {
                const ro = RecognitionObject.TemplateMatch(prevMat, 399, 399, 602, 102);
                ro.threshold = 0.98;
                same = cur.find(ro).isExist();
            } catch (e) { } finally { try { cur.dispose(); } catch (e) { } }
            if (same) return;
            prevMat = captureGameRegion().DeriveCrop(400, 400, 600, 100).SrcMat;
            try { prev.dispose(); } catch (e) { }
            prev = prevMat;
            await sleep(intervalMs);
        }
    } finally {
        try { if (prev) prev.dispose(); } catch (e) { }
    }
}

async function parallelTemplateMatch(ra, materials, x, y, width, height, threshold = 0.8, enableMouseMove = false, enableColorCheck = true) {
    const matchPromises = materials.map(({ name, mat }) => {
        return new Promise((resolve) => {
            try {
                const recognitionObject = RecognitionObject.TemplateMatch(mat, x, y, width, height);
                recognitionObject.threshold = threshold;
                // recognitionObject.Use3Channels = true;
                
                const result = ra.find(recognitionObject);
                if (result.isExist() && result.x !== 0 && result.y !== 0) {
                    if (enableColorCheck && typeof compareColor === 'function') {
                        const _ct0 = Date.now();
                        const colorCheck = compareColor(mat, ra, result);
                        globalThis.__colorMs = (globalThis.__colorMs || 0) + (Date.now() - _ct0);
                        globalThis.__colorCalls = (globalThis.__colorCalls || 0) + 1;
                        if (!colorCheck.isMatch) {
                            if (debugLog) log.debug(`颜色验证失败 [${name}]: blockMean=${colorCheck.blockMean.toFixed(1)} maxBlock=${colorCheck.maxBlock.toFixed(1)} avgDiff=${JSON.stringify(colorCheck.avgDiff)}`);
                            resolve({ name, result: null, failureReason: '颜色验证失败' });
                            return;
                        }
                    }
                    if (enableMouseMove) {
                        moveMouseTo(result.x, result.y);
                    }
                    resolve({ name, result, failureReason: null });
                } else {
                    resolve({ name, result: null, failureReason: '模板匹配未找到' });
                }
            } catch (error) {
                log.error(`并行模板匹配错误: ${name} - ${error.message}`);
                resolve({ name, result: null, failureReason: `异常: ${error.message}` });
            }
        });
    });
    
    return await Promise.all(matchPromises);
}

// ================= 数量识别：0-9 数字模板优先（findMulti），OCR 兜底 =================
const DIGIT_DIR = "assets/物品数字";
const DIGIT_THRESHOLD = 0.80;
const DIGIT_ENABLE = true;   // 数字模板开关：true=优先数字模板，识别不出再回退 OCR
let _digitMats = null;
let _digitTried = false;

function _loadDigitMats() {
    if (_digitTried) return _digitMats;
    _digitTried = true;
    const mats = new Array(10).fill(null);
    let ok = 0;
    for (let d = 0; d <= 9; d++) {
        try {
            const m = file.readImageMatSync(DIGIT_DIR + "/" + d + ".png");
            if (m) { mats[d] = m; ok++; }
        } catch (e) { }
    }
    _digitMats = mats;
    if (debugLog) log.debug(`数字模板加载 ${ok}/10`);
    return mats;
}

function _pickNum(obj, keys, def) {
    for (let i = 0; i < keys.length; i++) {
        try {
            const v = obj[keys[i]];
            if (typeof v === "number" && isFinite(v)) return v;
        } catch (e) { }
    }
    return def;
}

function _disposeRo(ro) {
    if (!ro) return;
    try { if (typeof ro.dispose === "function") { ro.dispose(); return; } } catch (e) { }
    try { if (typeof ro.Dispose === "function") ro.Dispose(); } catch (e) { }
}

function _findAllRects(ra, ro) {
    const out = [];
    let raw = null;
    try {
        if (typeof ra.findMulti === "function") raw = ra.findMulti(ro);
        else if (typeof ra.FindMulti === "function") raw = ra.FindMulti(ro);
        else return out;
    } catch (e) { return out; }
    if (!raw) return out;
    let arr = null;
    try { arr = (typeof raw.length === "number") ? raw : Array.from(raw); } catch (e) { arr = null; }
    if (!arr) return out;
    for (let i = 0; i < arr.length; i++) {
        const rg = arr[i];
        if (!rg) continue;
        out.push({
            x: _pickNum(rg, ["x", "X"], 0),
            y: _pickNum(rg, ["y", "Y"], 0),
            w: _pickNum(rg, ["width", "Width", "w"], 0),
            h: _pickNum(rg, ["height", "Height", "h"], 0),
            score: _pickNum(rg, ["matchScore", "MatchScore", "score", "Score"], null)
        });
    }
    return out;
}

// 数字命中列表 → 数值（去重叠 + 按 x 排序拼接），单格匹配与条带整行匹配共用
function _digitsToValue(all) {
    if (!all || !all.length) return null;
    all.sort(function (a, b) { return b.score - a.score; });
    const kept = [];
    for (let i = 0; i < all.length; i++) {
        const c = all[i];
        let dup = false;
        for (let j = 0; j < kept.length; j++) {
            const k = kept[j];
            const ox = Math.min(c.x + c.w, k.x + k.w) - Math.max(c.x, k.x);
            const oy = Math.min(c.y + c.h, k.y + k.h) - Math.max(c.y, k.y);
            if (ox > 2 && oy > 2) { dup = true; break; }
        }
        if (!dup) kept.push(c);
    }
    if (!kept.length) return null;
    kept.sort(function (a, b) { return a.x - b.x; });
    for (let i = 1; i < kept.length; i++) {
        const gap = kept[i].x - (kept[i - 1].x + kept[i - 1].w);
        if (gap > 4) return null; // 相邻数字间明显空档＝有数字模板未命中，视为不完整回退 OCR
    }
    let text = "";
    for (let i = 0; i < kept.length; i++) text += String(kept[i].d);
    const v = parseInt(text, 10);
    if (!isFinite(v)) return null;
    return { value: v, text: text };
}

// 数量区按行拼成条带，每个数字模板整带 findMulti 一次（原来每格 10 次），再按 x 归回各格
// 返回与 ocrRegions 对齐的数组（未识别的格子为 null，交给单格模板/OCR 回退）
function readCountsByDigitsStrip(ra, ocrRegions) {
    const mats = _loadDigitMats();
    if (!mats) return null;
    const out = new Array(ocrRegions.length).fill(null);
    const idx = ocrRegions.map((_, i) => i).sort((a, b) => ocrRegions[a].region.y - ocrRegions[b].region.y);
    const rows = [];
    for (const i of idx) {
        const r = ocrRegions[i].region;
        const last = rows[rows.length - 1];
        if (last && Math.abs(r.y - last.refY) <= 12) last.items.push(i);
        else rows.push({ refY: r.y, items: [i] });
    }
    for (const row of rows) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const i of row.items) {
            const r = ocrRegions[i].region;
            if (r.x < x0) x0 = r.x;
            if (r.y < y0) y0 = r.y;
            if (r.x + r.width > x1) x1 = r.x + r.width;
            if (r.y + r.height > y1) y1 = r.y + r.height;
        }
        const w = x1 - x0, h = y1 - y0;
        if (w < 6 || h < 8) continue;
        const hitsByRegion = row.items.map(() => []);
        for (let d = 0; d <= 9; d++) {
            if (!mats[d]) continue;
            let ro = null;
            try {
                ro = RecognitionObject.TemplateMatch(mats[d], x0, y0, w, h);
                ro.threshold = DIGIT_THRESHOLD;
                const hits = _findAllRects(ra, ro);
                for (const it of hits) {
                    if (!(it.w > 0) || !(it.h > 0)) continue;
                    if (it.score !== null && it.score < DIGIT_THRESHOLD) continue;
                    const cx = it.x + it.w / 2;
                    let owner = -1;
                    for (let k = 0; k < row.items.length; k++) {
                        const r = ocrRegions[row.items[k]].region;
                        if (cx >= r.x - 2 && cx <= r.x + r.width + 2) { owner = k; break; }
                    }
                    if (owner < 0) continue;
                    hitsByRegion[owner].push({ d: d, x: it.x, y: it.y, w: it.w, h: it.h, score: (it.score === null ? 1 : it.score) });
                }
            } catch (e) {
            } finally {
                _disposeRo(ro);
            }
        }
        for (let k = 0; k < row.items.length; k++) {
            const v = _digitsToValue(hitsByRegion[k]);
            if (v) out[row.items[k]] = v;
        }
    }
    return out;
}

// 数量区用 10 个数字模板 findMulti，去重叠后按 x 排序拼成数值
function readCountByDigits(ra, region) {
    const mats = _loadDigitMats();
    if (!mats) return null;
    if (!region || region.width < 6 || region.height < 8) return null;
    const x = region.x, y = region.y, w = region.width, h = region.height;
    const all = [];
    for (let d = 0; d <= 9; d++) {
        if (!mats[d]) continue;
        let ro = null;
        try {
            ro = RecognitionObject.TemplateMatch(mats[d], x, y, w, h);
            ro.threshold = DIGIT_THRESHOLD;
            const hits = _findAllRects(ra, ro);
            for (let i = 0; i < hits.length; i++) {
                const it = hits[i];
                if (!(it.w > 0) || !(it.h > 0)) continue;
                if (it.score !== null && it.score < DIGIT_THRESHOLD) continue;
                all.push({ d: d, x: it.x, y: it.y, w: it.w, h: it.h, score: (it.score === null ? 1 : it.score) });
            }
        } catch (e) {
        } finally {
            _disposeRo(ro);
        }
    }
    if (!all.length) return null;
    return _digitsToValue(all);
}

// 智能OCR识别函数（数字模板优先，模板没结果才走 OCR）
async function smartRecognizeText(ocrRegion, ra, quickMode = true) {
    try {
        const t = DIGIT_ENABLE ? readCountByDigits(ra, ocrRegion) : null;
        if (t && t.value !== null) {
            if (debugLog) log.debug(`数量模板识别: ${t.value}`);
            return String(t.value);
        }
    } catch (e) {
        if (debugLog) log.debug("数量模板识别异常，回退 OCR: " + e);
    }
    if (quickMode) {
        // 快速模式：超时50ms，只尝试1次
        return await recognizeText(ocrRegion, 50, 10, 1, 1, ra);
    } else {
        // 正常模式：超时100ms，尝试3次
        return await recognizeText(ocrRegion, 100, 20, 3, 2, ra);
    }
}

// 批量OCR处理函数
async function batchRecognizeText(ocrRegions, ra, timeout = 200, retryInterval = 10, maxAttempts = 5, maxFailures = 2, quickMode = true) {
    const _ocrT0 = Date.now();
    // 数字模板优先走整行条带批量匹配（10 次 findMulti/行），条带没认出的格子再单格模板+OCR 回退
    let stripDigits = null;
    if (DIGIT_ENABLE) {
        try { stripDigits = readCountsByDigitsStrip(ra, ocrRegions); } catch (e) { stripDigits = null; }
    }
    const ocrPromises = ocrRegions.map(({ region, name }, idx) => {
        return new Promise((resolve) => {
            const pre = stripDigits ? stripDigits[idx] : null;
            if (pre) {
                if (debugLog) log.debug(`数量模板识别: ${pre.value}`);
                resolve({ name, result: String(pre.value) });
                return;
            }
            smartRecognizeText(region, ra, quickMode)
                .then(result => {
                    if (result === false && debugLog) {
                        log.debug(`批量OCR失败: ${name} - 区域: x=${region.x}, y=${region.y}`);
                    }
                    resolve({ name, result });
                })
                .catch(error => {
                    log.error(`批量OCR错误: ${name} - ${error.message}`);
                    resolve({ name, result: false });
                });
        });
    });
    
    const _ocrResults = await Promise.all(ocrPromises);
    if (debugLog) log.info(`【OCR计时】一页 ${ocrRegions.length} 个区域 总耗时 ${Date.now() - _ocrT0}ms`);
    return _ocrResults;
}

// 合并OCR区域函数（用于密集区域的批量处理）
function mergeOcrRegions(regions) {
    if (regions.length === 0) return [];
    
    // 按y坐标排序
    regions.sort((a, b) => a.region.y - b.region.y);
    
    const merged = [];
    let currentMerge = { ...regions[0] };
    
    for (let i = 1; i < regions.length; i++) {
        const region = regions[i];
        // 检查是否可以合并（垂直距离小于阈值）
        if (region.region.y - (currentMerge.region.y + currentMerge.region.height) < 20) {
            // 合并区域
            currentMerge.region.width = Math.max(currentMerge.region.width, region.region.width);
            currentMerge.region.height = region.region.y + region.region.height - currentMerge.region.y;
            currentMerge.name += `,${region.name}`;
        } else {
            merged.push(currentMerge);
            currentMerge = { ...region };
        }
    }
    merged.push(currentMerge);
    
    return merged;
}

// 通用鼠标拖动函数（提取重复逻辑）
/**
 * 通用鼠标拖动工具函数
 * @param {Object} options 拖动参数
 * @param {number} [options.holdX] 拖动起点X坐标（默认当前鼠标位置）
 * @param {number} [options.holdY] 拖动起点Y坐标（默认当前鼠标位置）
 * @param {number} options.totalDistance 总拖动距离（垂直方向，正数向下，负数向上）
 * @param {number} [options.stepDistance=10] 每步拖动距离
 * @param {number} [options.stepInterval=20] 步间隔时间(ms)
 * @param {number} [options.waitBefore=50] 按下左键前的等待时间(ms)
 * @param {number} [options.waitAfter=100] 拖动结束后的等待时间(ms)
 * @param {number} [options.repeat=1] 重复拖动次数
 * @param {Object} [options.state] 状态对象（用于外部控制中断）
 */
async function mouseDrag({
    holdMouseX,
    holdMouseY,
    totalDistance,
    stepDistance = 10,
    stepInterval = 20,
    waitBefore = 50,
    waitAfter = 100,
    repeat = 1,
    state = { isRunning: true }
}) {
    try {
        // 移动到起点（如果指定了起点）
        if (holdMouseX !== undefined && holdMouseY !== undefined) {
            moveMouseTo(holdMouseX, holdMouseY);
            await sleep(waitBefore);
        }

        leftButtonDown();
        await sleep(waitBefore); // 按下后短暂等待

        for (let r = 0; r < repeat; r++) {
            if (!state.isRunning) break;

            const steps = Math.ceil(Math.abs(totalDistance) / stepDistance);
            const direction = totalDistance > 0 ? 1 : -1; // 方向：正向下，负向上

            for (let s = 0; s < steps; s++) {
                if (!state.isRunning) break;
                // 计算当前步实际移动距离（最后一步可能不足stepDistance）
                const remaining = Math.abs(totalDistance) - s * stepDistance;
                const move = Math.min(stepDistance, remaining) * direction;
                moveMouseBy(0, move); // 垂直拖动
                await sleep(stepInterval);
            }

            // 更新进度（如果有状态对象）
            if (state) {
                state.progress = Math.min(100, Math.round((r + 1) / repeat * 100));
            }
            await sleep(waitAfter);
        }

        leftButtonUp();
        await sleep(waitBefore); // 松开后等待稳定
    } catch (e) {
        log.error(`拖动出错: ${e.message}`);
        leftButtonUp(); // 确保鼠标抬起，避免卡死
    }
}

function filterMaterialsByPriority(materialsCategory) {
    const currentPriority = materialPriority[materialsCategory];
    if (currentPriority === undefined) {
        throw new Error(`Invalid materialsCategory: ${materialsCategory}`);
    }

    const currentType = materialTypeMap[materialsCategory];
    if (currentType === undefined) {
        throw new Error(`Invalid materialTypeMap for: ${materialsCategory}`);
    }

    const allSameTypeMaterials = Object.keys(materialPriority)
        .filter(mat => materialTypeMap[mat] === currentType);

    const finalFilteredMaterials = allSameTypeMaterials.sort((a, b) => materialPriority[a] - materialPriority[b]);
    return finalFilteredMaterials
}

// 由第八列命中反推整页格位锚点：图标相对格子的固定偏移 dx/dy
const CELL_SCAN_PAD = 3;   // 格位匹配窗口在图标四周留的余量(px)
const CELL_SCAN_ROWS = 4;  // 一页 4 行
const CELL_MATCH_MAX = 8;      // 逐格补扫时，按颜色取前几个模板在本格窗口内比对
const CLICK_COLOR_MAX = 30;    // 点击取名兜底的门槛：本格颜色与最近模板颜色差超过它就不点
const CLICK_MAX_PER_PAGE = 4;  // 每页最多点几次（每次约 0.5 秒，防拖慢整局）
const NAME_OCR_X = 1332;       // 右侧信息栏材料名 OCR 区域（同 背包材料裁图）
const NAME_OCR_Y = 125;
const NAME_OCR_W = 275;
const NAME_OCR_H = 45;
let _lastClickName = null;     // 上一次点击取到的名字，用于判断面板有没有刷新
let _lastCellAnchor = null;    // 上一次整页扫描算出的格位锚点（dy/dx），供跳过探路的页沿用
let _lastScannedPageInfo = null; // 本分类最后一页有内容的扫描记录（已占行 + 格位锚点），供下个小分类回翻后直接定位目标行

// 颜色粗筛：模板匹配前按分块均值剪掉颜色明显不符的模板（只剪枝不判死，命中仍由模板分/颜色验证裁决）
// 用 2×2 块（每块 32×32，对 1~3px 错位不敏感）；逐列无锚点页竖向可能有滚动残留，按多个 dy 偏移各取一次
const PRESCREEN_MEAN_MAX = 32;   // 粗筛阈值：只比块均值；maxBlock 不参与（画面噪声易误杀，如自身格曾到 35）
const PRESCREEN_SIZE = 64;       // 粗筛取色窗口边长（与图标模板同尺寸）
const PRESCREEN_ICON_OFFSET_X = 30; // 格子左上角→图标(64×64模板)左上角偏移（同 writeImage 裁图 x+29.5）
const PRESCREEN_ICON_OFFSET_Y = 30; // 同上，y+30（星级行 y-85 = 图标顶，首行 151-121=30）
const PRESCREEN_BLOCK_N = 2;     // 2×2 分块
const PRESCREEN_DY_OFFSETS = [-9, -3, 3, 9]; // 无锚点逐列页的竖向偏移（覆盖滚动残留 ±9px，最近偏移误差≤3px）
const PRESCREEN_MIN_TPL = 12;    // 剩余待识别模板数不超过它就不筛（尾部收益小，避免误剪）
const PRESCREEN_PROBE_MEAN_MAX = 45; // 第八列探路专用阈值（比整页 32 宽：探路决定扫不扫/停不停，宁可少剪不可误剪）
const _tplBlockCache = new Map(); // 模板名 → 分块均值（首次用时算一次）
const _tplHueHistCache = new Map(); // 模板名 → 色相直方图（同格冲突消歧用）
function _getTemplateBlocks(name, mat) {
    if (_tplBlockCache.has(name)) return _tplBlockCache.get(name);
    let blocks = null;
    try {
        if (typeof getBlockMeans === 'function' && mat && mat.cols === PRESCREEN_SIZE && mat.rows === PRESCREEN_SIZE) {
            blocks = getBlockMeans(mat, 0, 0, mat.cols, mat.rows, PRESCREEN_BLOCK_N);
        }
    } catch (e) { blocks = null; }
    _tplBlockCache.set(name, blocks);
    return blocks;
}
// cells: 本区域内各图标左上角预计位置 [{x,y}]；dyOffsets: 竖向采样偏移；任一采样点 blockMean ≤ PRESCREEN_MEAN_MAX 即保留
function prescreenMaterialsByColor(frameMat, cells, materials, dyOffsets = [0], meanMax = PRESCREEN_MEAN_MAX) {
    if (typeof getBlockMeans !== 'function' || typeof blockColorMeanDiff !== 'function' || !cells || cells.length === 0) {
        return { kept: materials, pruned: [] };
    }
    const cellBlocks = [];
    for (const c of cells) {
        for (const dy of dyOffsets) {
            const b = getBlockMeans(frameMat, Math.round(c.x), Math.round(c.y + dy), PRESCREEN_SIZE, PRESCREEN_SIZE, PRESCREEN_BLOCK_N);
            if (b) cellBlocks.push(b);
        }
    }
    if (cellBlocks.length === 0) return { kept: materials, pruned: [] };
    const kept = [];
    const pruned = [];
    for (const it of materials) {
        const tb = _getTemplateBlocks(it.name, it.mat);
        if (!tb) { kept.push(it); continue; } // 色块算不出来的模板不剪，保底
        let minDiff = Infinity;
        for (const rb of cellBlocks) {
            const d = blockColorMeanDiff(tb, rb);
            if (d !== null && d < minDiff) minDiff = d;
        }
        if (minDiff <= meanMax) kept.push(it); else pruned.push(it);
    }
    return { kept, pruned };
}

// 取 mat 上某点的 BGR（3 通道读不到时按 4 通道读）
function _sampleMatColor(mat, x, y) {
    try {
        const p = mat.Get(OpenCvSharp.OpenCvSharp.Vec3b, y, x);
        return [p.Item0, p.Item1, p.Item2];
    } catch (e) {
        try {
            const p = mat.Get(OpenCvSharp.OpenCvSharp.Vec4b, y, x);
            return [p.Item0, p.Item1, p.Item2];
        } catch (e2) {
            return null;
        }
    }
}

function _colorDistance(a, b) {
    if (!a || !b) return 999;
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

function computePageCellAnchor(anchorHits, startX, startY, OffsetWidth, maxColumns) {
    if (!anchorHits || anchorHits.length === 0) return null;
    const col8X = Math.round(startX + (maxColumns - 1) * OffsetWidth);
    let dxSum = 0, dySum = 0, n = 0;
    for (const h of anchorHits) {
        if (!h.result) continue;
        const row = rowFromY(h.result.y, startY);
        dxSum += h.result.x - col8X;
        dySum += h.result.y - (startY + row * CELL_PITCH);
        n++;
    }
    if (n === 0) return null;
    return { dx: Math.round(dxSum / n), dy: Math.round(dySum / n) };
}

    // 扫描材料
async function performFullColumnScan(ra, materialCategories, materialImages, recognizedMaterials, startX, startY, columnWidth, columnHeight, maxColumns, OffsetWidth, tolerance, unmatchedReasons, yStart = null, yEnd = null, anchorHits = [], allowClicks = true, orderSeg = null, skipPrescreen = false, reportNames = null, orderFloor = 0) {
    // 总序水位：前几页已经翻过的低总序模板（含背包里没有的）不再参与本页候选，避免候选池越扫越重
    const isAfterFloor = (name) => {
        if (orderFloor <= 0) return true;
        const r = lookupMaterialRow(name);
        return r < 0 || r >= orderFloor;
    };
    const ocrRegions = [];
    const cellHeight = 152;
    const pageBottom = startY + columnHeight;
    // 扫描区间一律用第八列实测 y（yStart/yEnd），不按行号乘行距
    const scanYStart = Math.max(startY, Math.min(pageBottom, yStart === null ? startY : yStart));
    const scanYEnd = Math.max(scanYStart, Math.min(pageBottom, yEnd === null ? pageBottom : yEnd));
    const colLimit = maxColumns;
    // 由第八列命中（带材料名）推本页每行总序区间 {lo,hi}：行内材料必在 (上一命中, 本行第八列) 之间
    let rowRanges = (orderSeg && anchorHits && anchorHits.length > 0) ? computeRowOrderRanges(startY, anchorHits, orderSeg) : null;
    let matchMs = 0;      // 纯模板匹配累计耗时（不含 OCR）
    let matchCalls = 0;   // ra.find 调用次数 = 区域数 × 未识别模板数
    let prescreenMs = 0;  // 颜色粗筛累计耗时
    let prescreenPruned = 0; // 颜色粗筛剪掉的模板次数
    let regionCount = 0;  // scanRegion 实际调用次数
    const colorMs0 = globalThis.__colorMs || 0;
    const colorCalls0 = globalThis.__colorCalls || 0;

    // 单块区域的匹配 + 去重 + OCR 区生成（行带扫描与列扫描共用）
    // orderRange: 本行材料的总序区间 {lo,hi}（只留 lo < 总序 < hi 的模板；区间内一个都没有就退回全量）
    async function scanRegion(rx, ry, rw, rh, cells = null, dyOffsets = [0], orderRange = null) {
        regionCount++;
        let materialsToMatch = materialCategories
            .filter(({ name }) => !recognizedMaterials.has(name) && isAfterFloor(name))
            .map(({ name }) => {
                const mat = materialImages[name];
                return mat ? { name, mat } : null;
            })
            .filter(Boolean);
        if (materialsToMatch.length === 0) return [];
        if (orderRange) {
            const ranged = materialsToMatch.filter(({ name }) => {
                const r = lookupMaterialRow(name);
                return r >= 0 && r > orderRange.lo && r < orderRange.hi;
            });
            if (ranged.length > 0 && ranged.length < materialsToMatch.length) materialsToMatch = ranged;
        }

        // 颜色粗筛：先按本区域各格的 2×2 块均值剪掉明显不符的模板，再对留下的做模板匹配
        let candidates = materialsToMatch;
        if (!skipPrescreen && cells && cells.length > 0 && materialsToMatch.length > PRESCREEN_MIN_TPL) {
            const _ps0 = Date.now();
            const pre = prescreenMaterialsByColor(ra.SrcMat, cells, materialsToMatch, dyOffsets);
            candidates = pre.kept;
            prescreenMs += Date.now() - _ps0;
            prescreenPruned += pre.pruned.length;
            for (const { name } of pre.pruned) {
                if (!unmatchedReasons.has(name)) unmatchedReasons.set(name, '颜色粗筛未通过');
            }
            if (candidates.length === 0) return [];
        }

        const _mt0 = Date.now();
        const matchResults = await parallelTemplateMatch(ra, candidates, rx, ry, rw, rh, 0.8);
        matchMs += Date.now() - _mt0;
        matchCalls += candidates.length;

        const positionGroups = new Map();
        for (const { name, result, failureReason } of matchResults) {
            if (result) {
                const positionKey = `${Math.floor(result.x / 10)},${Math.floor(result.y / 10)}`;
                if (!positionGroups.has(positionKey)) {
                    positionGroups.set(positionKey, []);
                }
                positionGroups.get(positionKey).push({ name, result, failureReason });
            }
        }

        const regionHits = [];
        for (const group of positionGroups.values()) {
            let chosen = group[0];
            if (group.length > 1) {
                const frameMat = ra && ra.SrcMat ? ra.SrcMat : null;
                let bestD = Infinity;
                for (const g of group) {
                    const mat = materialImages[g.name];
                    if (!mat || !frameMat) continue;
                    let th = _tplHueHistCache.get(g.name);
                    if (th === undefined) {
                        th = getHueHist(mat, 0, 0, mat.cols, mat.rows, 2);
                        _tplHueHistCache.set(g.name, th);
                    }
                    if (!th) continue;
                    const fx = Math.round(g.result.x + (g.result.width - mat.cols) / 2);
                    const fy = Math.round(g.result.y + (g.result.height - mat.rows) / 2);
                    const fh = getHueHist(frameMat, fx, fy, mat.cols, mat.rows, 2);
                    const d = hueHistDistance(th, fh);
                    if (d !== null && d < bestD) { bestD = d; chosen = g; }
                }
                if (debugLog) log.debug(`位置冲突: ${group.map(g => g.name).join(', ')}, 只保留 ${chosen.name}（色相距离 ${isFinite(bestD) ? bestD.toFixed(3) : '无'}）`);
            }
            const { name, result } = chosen;
            recognizedMaterials.add(name);
            regionHits.push({ name, result });
            const ocrRegion = {
                x: result.x - tolerance,
                y: result.y + 97 - tolerance,
                width: 66 + 2 * tolerance,
                height: 22 + 2 * tolerance
            };
            ocrRegions.push({ region: ocrRegion, name });
        }

        for (const { name, result, failureReason } of matchResults) {
            if (!result && failureReason && !unmatchedReasons.has(name)) {
                unmatchedReasons.set(name, failureReason);
            }
        }
        return regionHits;
    }

    // 有第八列锚点：按行带扫描，一行 8 格合成一条横带，一页 4 次调用
    const cellAnchor = computePageCellAnchor(anchorHits, startX, startY, OffsetWidth, maxColumns);
    _lastCellAnchor = cellAnchor; // 记下本页锚点：下一页若跳过探路就沿用这个 dy
    let probedRows = null; // 试识别第8列已登记的行（第8列复扫不再匹配）
    if (cellAnchor) {
        const pad = CELL_SCAN_PAD;
        const bandWidth = Math.round((maxColumns - 1) * OffsetWidth) + columnWidth;
        const materialMats = materialCategories
            .filter(({ name }) => !recognizedMaterials.has(name) && isAfterFloor(name))
            .map(({ name }) => materialImages[name])
            .filter(Boolean);
        if (materialMats.length === 0) return ocrRegions;
        let maxH = 0;
        for (const mat of materialMats) {
            if (mat.rows > maxH) maxH = mat.rows;
        }
        const bandHeight = maxH + 2 * pad;
        if (debugLog) log.info(`行带扫描: dy=${cellAnchor.dy} 行1-${CELL_SCAN_ROWS} 高${bandHeight}`);
        // 沿用上一页锚点（跳探路页）没有本页第八列材料名 → 先对第八列做一次试识别拿锚点，拿来收窄每行候选
        if (!rowRanges && orderSeg) {
            const c8baseX = Math.round(startX + (maxColumns - 1) * OffsetWidth);
            const c8iconX = Math.round(startX + (maxColumns - 1) * OffsetWidth + cellAnchor.dx);
            const c8cells = [];
            for (let row = 0; row < CELL_SCAN_ROWS; row++) {
                const iconY = startY + row * CELL_PITCH + cellAnchor.dy;
                if (iconY + PRESCREEN_SIZE < scanYStart || iconY > scanYEnd) continue;
                c8cells.push({ x: c8iconX, y: iconY });
            }
            if (c8cells.length > 0) {
                // 已沿用上一页锚点，竖向只差 1~3px：探路粗筛偏移收窄为 [-3,0,3]，省掉多余采样
                const c8hits = await probeAnchorCol8(c8baseX, c8cells, [-3, 0, 3]);
                if (c8hits.length > 0) {
                    rowRanges = computeRowOrderRanges(startY, c8hits, orderSeg);
                    if (rowRanges) {
                        probedRows = claimProbeHits(c8hits, cellAnchor.dy);
                        updateAnchorFromProbeHits(c8hits, c8baseX, cellAnchor.dy);
                        if (debugLog) log.info(`行带页试识别第8列得锚点 ${c8hits.map(h => h.name).join(', ')} → 按总序收窄各行候选`);
                    }
                }
            }
        }
        const restCols = rowRanges ? maxColumns - 1 : maxColumns;
        const restBandWidth = Math.round((restCols - 1) * OffsetWidth) + columnWidth;
        for (let row = 0; row < CELL_SCAN_ROWS; row++) {
            const iconY = startY + row * CELL_PITCH + cellAnchor.dy;
            if (iconY + 64 < scanYStart) continue;
            if (iconY > scanYEnd) continue;
            const bandCells = [];
            for (let col = 0; col < restCols; col++) {
                bandCells.push({ x: Math.round(startX + col * OffsetWidth + cellAnchor.dx), y: iconY });
            }
            await scanRegion(startX - pad, iconY - pad, restBandWidth + 2 * pad, bandHeight, bandCells, [0], rowRanges ? rowRanges[row] : null);
        }
        // 按总序收窄时行带只扫 0~6 列（第8列不在任何行区间内），第8列最后整列单独扫；试识别已登记的行不再重复匹配
        if (rowRanges) {
            const c8baseX = Math.round(startX + (maxColumns - 1) * OffsetWidth);
            const c8iconX = Math.round(startX + (maxColumns - 1) * OffsetWidth + cellAnchor.dx);
            const c8cells = [];
            for (let row = 0; row < CELL_SCAN_ROWS; row++) {
                if (probedRows && probedRows.has(row)) continue;
                const iconY = startY + row * CELL_PITCH + cellAnchor.dy;
                if (iconY + PRESCREEN_SIZE < scanYStart || iconY > scanYEnd) continue;
                c8cells.push({ x: c8iconX, y: iconY });
            }
            if (c8cells.length > 0) {
                await scanRegion(c8baseX, scanYStart, columnWidth, Math.max(cellHeight, scanYEnd - scanYStart), c8cells, PRESCREEN_DY_OFFSETS, null);
            }
        }
        if (debugLog) log.info(`【匹配计时】行带扫描 ${CELL_SCAN_ROWS} 个区域 ra.find ${matchCalls} 次 匹配 ${matchMs}ms 粗筛 ${prescreenMs}ms 剪掉 ${prescreenPruned} 其中颜色 ${(globalThis.__colorCalls || 0) - colorCalls0} 次 ${Math.round((globalThis.__colorMs || 0) - colorMs0)}ms 命中 ${ocrRegions.length}`);

        // ===== 行带没认领的格子：先在本格窗口内逐格比对同色候选，仍失败则点击该格 OCR 取名兜底 =====
        const claimedCells = new Set();
        for (const it of ocrRegions) {
            const iX = it.region.x + tolerance;
            const iY = it.region.y + tolerance - 97;
            const col = Math.round((iX - startX - cellAnchor.dx) / OffsetWidth);
            const row = Math.round((iY - startY - cellAnchor.dy) / CELL_PITCH);
            if (col >= 0 && col < maxColumns && row >= 0 && row < CELL_SCAN_ROWS) claimedCells.add(row + "_" + col);
        }
        let cellCalls = 0;
        let cellMs = 0;
        let cellHits = 0;
        let clickHits = 0;
        let clicks = 0;
        let skipClicks = 0;
        let clickStop = false; // 点到非本分类材料后，本页后面不再点（同一页里非本分类格子是连续的）
        // 前位未勾选分类页（本页识别到的材料全不在勾选分类里）：不做点击取名，只有出现目标分类后才允许点击兜底
        const pageHasReport = !reportNames || ocrRegions.some(it => reportNames.has(it.name));
        for (let row = 0; row < CELL_SCAN_ROWS; row++) {
            const iconY = startY + row * CELL_PITCH + cellAnchor.dy;
            if (iconY + 64 < scanYStart) continue;
            if (iconY > scanYEnd) continue;
            for (let col = 0; col < maxColumns; col++) {
                if (claimedCells.has(row + "_" + col)) continue;
                const iconX = Math.round(startX + col * OffsetWidth + cellAnchor.dx);
                const cellW = columnWidth + 2 * pad;
                const cellH = maxH + 2 * pad;
                let cellName = null;

                const remain = materialCategories
                    .filter(({ name }) => !recognizedMaterials.has(name) && isAfterFloor(name))
                    .map(({ name }) => (materialImages[name] ? { name, mat: materialImages[name] } : null))
                    .filter(Boolean);
                let nearestColorDist = 999;

                // 1) 逐格比对：只在本格窗口内比，候选按“颜色最接近”排序取前几个
                if (remain.length > 0) {
                    const cellColor = _sampleMatColor(ra.SrcMat, iconX + 32, iconY + 32);
                    const ranked = remain
                        .map(it => ({ it, d: _colorDistance(_sampleMatColor(it.mat, Math.floor(it.mat.cols / 2), Math.floor(it.mat.rows / 2)), cellColor) }))
                        .sort((a, b) => a.d - b.d);
                    nearestColorDist = ranked[0].d;
                    const cands = ranked.slice(0, CELL_MATCH_MAX).map(it => it.it);
                    const _ct1 = Date.now();
                    const cellRes = await parallelTemplateMatch(ra, cands, iconX - pad, iconY - pad, cellW, cellH, 0.8);
                    cellMs += Date.now() - _ct1;
                    cellCalls += cands.length;
                    const hit = cellRes.find(r => r.result);
                    if (hit) {
                        cellName = hit.name;
                        cellHits++;
                        if (debugLog) log.info(`逐格补扫命中: ${cellName} 第${row + 1}行第${col + 1}列`);
                    }
                }

                // 2) 本格仍没命中：颜色明显不像本分类的格子不点（避免每页大量空点），点了就 OCR 右侧面板名字
                if (!cellName && allowClicks && pageHasReport && !clickStop && nearestColorDist <= CLICK_COLOR_MAX && clicks < CLICK_MAX_PER_PAGE) {
                    clicks++;
                    click(iconX + 32, iconY + 32);
                    // 轮询等右侧面板刷新出新名字（每 60ms 一查，最长 400ms），读到就继续
                    let text = null;
                    const _namePollT0 = Date.now();
                    while (true) {
                        const nameRa = captureGameRegion();
                        let cur = null;
                        try {
                            const ro = RecognitionObject.Ocr(NAME_OCR_X, NAME_OCR_Y, NAME_OCR_W, NAME_OCR_H);
                            const res = nameRa.find(ro);
                            if (res && res.isExist()) cur = String(res.text || '').replace(/[\s　]/g, '');
                        } catch (e) {
                            if (debugLog) log.debug(`点击取名OCR异常: ${e.message}`);
                        } finally {
                            try { nameRa.dispose(); } catch (e) { }
                        }
                        if (cur && cur !== _lastClickName) { text = cur; break; }
                        if (Date.now() - _namePollT0 >= 400) break;
                        await sleep(60);
                    }
                    if (text) _lastClickName = text;
                    if (text) {
                        const matched = materialCategories.find(({ name }) => name.replace(/[\s　]/g, '') === text);
                        if (matched && !recognizedMaterials.has(matched.name)) {
                            cellName = matched.name;
                            clickHits++;
                            if (debugLog) log.info(`点击取名命中: ${cellName} 第${row + 1}行第${col + 1}列`);
                        } else if (debugLog) {
                            log.debug(`点击取名未收录: ${text} 第${row + 1}行第${col + 1}列(色距${nearestColorDist})`);
                        }
                        if (!matched) {
                            clickStop = true; // 非本分类材料 → 本页后面不再点
                            if (debugLog) log.info(`点到非本分类材料（${text}），本页停止点击取名`);
                        }
                    }
                    moveMouseTo(holdX, holdY);
                } else if (!cellName && remain.length > 0) {
                    skipClicks++;
                    if (debugLog) log.debug(`跳过点击: 第${row + 1}行第${col + 1}列 色距${nearestColorDist}${clicks >= CLICK_MAX_PER_PAGE ? " 已达本页点击上限" : ""}`);
                }

                if (!cellName) continue;
                recognizedMaterials.add(cellName);
                ocrRegions.push({
                    region: { x: iconX - tolerance, y: iconY + 97 - tolerance, width: 66 + 2 * tolerance, height: 22 + 2 * tolerance },
                    name: cellName
                });
            }
        }
        if (cellCalls > 0 || clicks > 0) log.info(`【补扫计时】逐格比对 ${cellCalls} 次 ${cellMs}ms 命中 ${cellHits}，点击取名 ${clicks} 次命中 ${clickHits}，跳过点击 ${skipClicks}，补扫后共 ${ocrRegions.length} 个`);
        matchCalls += cellCalls;
        matchMs += cellMs;
        return ocrRegions;
    }

    // 无锚点页：对第8列做“试识别”拿锚点（只返回命中名，不登记已识别、不写未匹配原因）
    async function probeAnchorCol8(c8x, c8cells, dyOffsets = PRESCREEN_DY_OFFSETS) {
        let mats = materialCategories
            .filter(({ name }) => !recognizedMaterials.has(name) && isAfterFloor(name))
            .map(({ name }) => (materialImages[name] ? { name, mat: materialImages[name] } : null))
            .filter(Boolean);
        if (mats.length === 0) return [];
        if (mats.length > PRESCREEN_MIN_TPL) {
            const _p0 = Date.now();
            const pre = prescreenMaterialsByColor(ra.SrcMat, c8cells, mats, dyOffsets);
            prescreenMs += Date.now() - _p0;
            mats = pre.kept;
            if (mats.length === 0) return [];
        }
        const _m0 = Date.now();
        const res = await parallelTemplateMatch(ra, mats, c8x, scanYStart, columnWidth, Math.max(cellHeight, scanYEnd - scanYStart), 0.8);
        matchMs += Date.now() - _m0;
        matchCalls += mats.length;
        return res.filter(r => r.result).map(r => ({ name: r.name, result: r.result }));
    }

    // 试识别命中的第8列材料直接登记（名字+数量区域），并返回已覆盖的行号，之后第8列复扫不再重复匹配这些行
    // 同一格有多个候选（如 老旧/制式 互串同格）不登记也不覆盖该行，留给第8列正式扫描去消歧
    function claimProbeHits(hits, dy) {
        const rows = new Set();
        const groups = new Map();
        for (const h of hits) {
            const row = Math.round((h.result.y - (startY + PRESCREEN_ICON_OFFSET_Y + dy)) / CELL_PITCH);
            if (row < 0 || row >= CELL_SCAN_ROWS) continue;
            if (!groups.has(row)) groups.set(row, []);
            groups.get(row).push(h);
        }
        for (const [row, group] of groups.entries()) {
            if (group.length > 1) {
                if (debugLog) log.debug(`试识别同格冲突: ${group.map(g => g.name).join(', ')}, 交给第8列正式扫描消歧`);
                continue;
            }
            const h = group[0];
            if (recognizedMaterials.has(h.name)) continue;
            recognizedMaterials.add(h.name);
            ocrRegions.push({
                region: {
                    x: h.result.x - tolerance,
                    y: h.result.y + 97 - tolerance,
                    width: 66 + 2 * tolerance,
                    height: 22 + 2 * tolerance
                },
                name: h.name
            });
            rows.add(row);
        }
        return rows;
    }

    // 第8列试识别命中后，用实测命中的第8列坐标更新下一页要沿用的格位锚点（修复原来 _lastCellAnchor 一直为空、每页都“沿用上一页 dy无”的问题）
    function updateAnchorFromProbeHits(hits, c8x, dyGuess) {
        let sx = 0, sy = 0, n = 0;
        for (const h of hits) {
            if (!h.result) continue;
            const row = Math.max(0, Math.min(CELL_SCAN_ROWS - 1, Math.round((h.result.y - startY - dyGuess) / CELL_PITCH)));
            sx += h.result.x - c8x;
            sy += h.result.y - (startY + row * CELL_PITCH);
            n++;
        }
        if (n > 0) _lastCellAnchor = { dx: Math.round(sx / n), dy: Math.round(sy / n) };
    }

    // 没有锚点：先试识别第8列当锚点；认出材料名就按总序给每行收窄候选，先按行扫 0~6 列，最后再正常扫第8列
    // （第8列最后扫：此时别的格子已认领，同格冲突不会再误留错名，避免量被串格）
    let dyShift = 0;
    if (!rowRanges && orderSeg && colLimit > 1) {
        const c8x = Math.round(startX + (colLimit - 1) * OffsetWidth);
        const c8cells = [];
        for (let row = 0; row < CELL_SCAN_ROWS; row++) {
            const iconY = startY + row * CELL_PITCH + PRESCREEN_ICON_OFFSET_Y;
            if (iconY + PRESCREEN_SIZE < scanYStart || iconY > scanYEnd) continue;
            c8cells.push({ x: c8x + PRESCREEN_ICON_OFFSET_X, y: iconY });
        }
        if (c8cells.length > 0) {
            const c8hits = await probeAnchorCol8(c8x, c8cells);
            if (c8hits.length > 0) {
                rowRanges = computeRowOrderRanges(startY, c8hits, orderSeg);
                // 用第8列命中格的实测 y 校正整页竖向偏移（滚动残留 ±9px）
                let sumDy = 0, nDy = 0;
                for (const h of c8hits) {
                    const rr = Math.max(0, Math.min(CELL_SCAN_ROWS - 1, rowFromY(h.result.y, startY)));
                    sumDy += h.result.y - (startY + rr * CELL_PITCH + PRESCREEN_ICON_OFFSET_Y);
                    nDy++;
                }
                if (nDy > 0) dyShift = Math.round(sumDy / nDy);
                if (rowRanges) {
                    probedRows = claimProbeHits(c8hits, dyShift);
                    updateAnchorFromProbeHits(c8hits, c8x, PRESCREEN_ICON_OFFSET_Y + dyShift);
                    if (debugLog) log.info(`无锚点页试识别第8列得锚点 ${c8hits.map(h => h.name).join(', ')} (dy偏移${dyShift}) → 按总序收窄各行候选`);
                }
            }
        }
    }
    if (rowRanges) {
        // 其余 7 列按行带扫：一行一条横带，候选只留本行总序区间内的未识别模板
        const pad = CELL_SCAN_PAD;
        const padY = 10;
        const restCols = colLimit - 1;
        const bandWidth = Math.round((restCols - 1) * OffsetWidth) + columnWidth;
        for (let row = 0; row < CELL_SCAN_ROWS; row++) {
            const iconY = startY + row * CELL_PITCH + PRESCREEN_ICON_OFFSET_Y + dyShift;
            if (iconY + PRESCREEN_SIZE < scanYStart || iconY > scanYEnd) continue;
            const cells = [];
            for (let col = 0; col < restCols; col++) {
                cells.push({ x: Math.round(startX + col * OffsetWidth) + PRESCREEN_ICON_OFFSET_X, y: iconY });
            }
            await scanRegion(startX - pad, iconY - padY, bandWidth + 2 * pad, PRESCREEN_SIZE + 2 * padY, cells, [0], rowRanges[row]);
        }
        // 最后正常扫第8列（整列区域、全候选剩余模板；试识别已登记的行跳过，不再重复匹配）
        const c8x = Math.round(startX + (colLimit - 1) * OffsetWidth);
        const c8cells = [];
        for (let row = 0; row < CELL_SCAN_ROWS; row++) {
            if (probedRows && probedRows.has(row)) continue;
            const iconY = startY + row * CELL_PITCH + PRESCREEN_ICON_OFFSET_Y + dyShift;
            if (iconY + PRESCREEN_SIZE < scanYStart || iconY > scanYEnd) continue;
            c8cells.push({ x: c8x + PRESCREEN_ICON_OFFSET_X, y: iconY });
        }
        if (c8cells.length > 0) {
            await scanRegion(c8x, scanYStart, columnWidth, Math.max(cellHeight, scanYEnd - scanYStart), c8cells, PRESCREEN_DY_OFFSETS, null);
        }
    } else {
        for (let column = 0; column < colLimit; column++) {
            const scanX = Math.round(startX + column * OffsetWidth);
            // 按实测 y 裁剪：只在已定位的区间内匹配
            const matchHeight = Math.max(cellHeight, scanYEnd - scanYStart);
            const colCells = [];
            for (let row = 0; row < CELL_SCAN_ROWS; row++) {
                const iconY = startY + row * CELL_PITCH + PRESCREEN_ICON_OFFSET_Y;
                if (iconY + PRESCREEN_SIZE < scanYStart || iconY > scanYEnd) continue;
                colCells.push({ x: scanX + PRESCREEN_ICON_OFFSET_X, y: iconY });
            }
            await scanRegion(scanX, scanYStart, columnWidth, matchHeight, colCells, PRESCREEN_DY_OFFSETS);
        }
    }

    if (debugLog) log.info(`【匹配计时】逐列扫描 ${regionCount} 个区域 ra.find ${matchCalls} 次 匹配 ${matchMs}ms 粗筛 ${prescreenMs}ms 剪掉 ${prescreenPruned} 其中颜色 ${(globalThis.__colorCalls || 0) - colorCalls0} 次 ${Math.round((globalThis.__colorMs || 0) - colorMs0)}ms 命中 ${ocrRegions.length}`);
    return ocrRegions;
}

async function scanMaterials(materialsCategory, materialCategoryMap, isPostPriority = false, pathingMode = null, mergedCategories = null, reportCategories = null) {
    // 使用全局图片缓存
    const materialImages = globalMaterialImageCache;
    const scanCats = (mergedCategories && mergedCategories.length > 0) ? mergedCategories : [materialsCategory];
    const mergedSet = new Set(scanCats);
    const scanLabel = scanCats.join('+');
    const reportCats = (reportCategories && reportCategories.length > 0) ? reportCategories : scanCats;
    const reportSet = new Set(reportCats);
    const reportLabel = reportCats.join('+');

    // 如果没有传入pathingMode，使用全局变量（向后兼容）
    const mode = pathingMode || globalThis.pathingMode;
    // onlyPathing 只有一个分类时，目标材料少且稀疏：探第八列/前位后位经常 0 命中还要整页扫，直接每页整页扫更快
    const directFullScan = !!(mode && mode.onlyPathing && scanCats.length === 1);

    const currentType = materialTypeMap[materialsCategory];
    const currentPriority = Math.min(...scanCats.map(c => materialPriority[c]));
    // 同一大类里已经完整扫完的小分类（小分类按总序先后依次扫描），切到后位分类时不再重复探它们的前位材料
    const completedScanCategories = globalThis.__completedScanCategories || new Set();
    
    const priorityMaterialNames = [];
    const finalFilteredMaterials = await filterMaterialsByPriority(materialsCategory);
    
    const currentTypeMaterials = finalFilteredMaterials.filter(category => materialTypeMap[category] === currentType);
    
    for (const category of currentTypeMaterials) {
        const materialIconDir = `assets/images/${category}`;
        const materialIconFilePaths = file.ReadPathSync(materialIconDir);
        for (const filePath of materialIconFilePaths) {
            const name = basename(filePath).replace(".png", "");
            priorityMaterialNames.push({ category, name });
            
            if (!materialImages[name]) {
                const mat = getCachedImageMat(filePath);
                if (!mat.empty()) {
                    materialImages[name] = mat;
                }
            }
        }
    }

    // 根据材料分类获取对应的材料图片文件夹路径（合并段 = 多个小分类并集）
    const materialCategories = [];
    const allMaterials = new Set(); // 用于记录所有需要扫描的材料名称
    const nameToCat = new Map(); // 材料名 → 所属小分类

    for (const scanCat of scanCats) {
        const materialIconDir = `assets/images/${scanCat}`;
        const materialIconFilePaths = file.ReadPathSync(materialIconDir);
        // 检查 materialCategoryMap 中当前分类的数组是否为空
        const categoryMaterials = materialCategoryMap[scanCat] || [];
        const shouldScanAllMaterials = categoryMaterials.length === 0; // 如果为空，则扫描所有材料
        for (const filePath of materialIconFilePaths) {
            const name = basename(filePath).replace(".png", ""); // 去掉文件扩展名

            // 如果 materialCategoryMap 中当前分类的数组不为空
            // 且当前材料名称不在指定的材料列表中，则跳过加载
            if (mode.onlyPathing && !shouldScanAllMaterials && !categoryMaterials.includes(name)) {
                continue;
            }

            const mat = getCachedImageMat(filePath);
            if (mat.empty()) {
                log.error(`加载图标失败：${filePath}`);
                continue; // 跳过当前文件
            }

            materialCategories.push({ name, filePath });
            allMaterials.add(name); // 将材料名称添加到集合中
            materialImages[name] = mat; // 缓存图片
            nameToCat.set(name, scanCat);
        }
    }
    const shouldScanAllMaterials = scanCats.every(c => (materialCategoryMap[c] || []).length === 0);

    // 已识别的材料集合，避免重复扫描
    const recognizedMaterials = new Set();
    const unmatchedMaterialNames = new Set(); // 未匹配的材料名称
    const materialInfo = []; // 存储材料名称和数量
    const unmatchedReasons = new Map(); // 记录未匹配材料的原因

    // 扫描参数
    const tolerance = 1;
    const startX = 117;
    const startY = 121;
    const OffsetWidth = 146.428; // 146.428
    const columnWidth = 123;
    const columnHeight = 710;
    const maxColumns = 8;

    // 载入页签总序，并取目标小分类在总序中的连续区间
    loadMaterialOrder();
    let targetSegment = null;
    if (scanCats.length > 1) {
        const segs = scanCats.map(c => getSegment(c));
        if (segs.every(s => s && s.block === segs[0].block)) {
            targetSegment = {
                startRow: Math.min(...segs.map(s => s.startRow)),
                endRow: Math.max(...segs.map(s => s.endRow)),
                block: segs[0].block
            };
        }
    } else {
        targetSegment = getSegment(materialsCategory);
    }
    if (!targetSegment) {
        log.warn(`总序中未能定位分类 ${scanLabel} 的区间，全列扫描将保持整页范围`);
    }
    // 跟踪已截图的区域（避免重复）
    const capturedRegions = new Set(); 

    // 扫描状态
    let hasFoundFirstMaterial = false;
    let lastFoundTime = null;
    let shouldEndScan = false;
    let foundPriorityMaterial = false;
    let isEighthColumnScan = false; // 当前是否为第八列扫描（用于跳过5秒超时终止）
    let hasStartedFullColumnScan = false; // 是否已经开始过全列扫描（用于开启5秒翻页终止检测）
    let probeReuseAllTarget = false; // 上一页第八列4行全是本分类 → 本页可跳过探路
    let atListEnd = false; // 跳探路页需要整页重扫说明这页滚不满（清单到底了），后续探路 0 格就直接收尾
    _lastCellAnchor = null; // 每个分类重新起步，别沿用上个分类的 dy
    _lastScannedPageInfo = null;
    const prevCategoryTail = globalThis.__prevCategoryTail || null; // 上个小分类最后一页的扫描记录（回翻一页后就是这一页）
    if (debugLog && prevCategoryTail) log.info(`读到上分类尾页记录: 已占行[${(prevCategoryTail.occupiedRows || []).map(r => r + 1).join(',')}] 锚点${JSON.stringify(prevCategoryTail.anchor)}`);
    let forcedScanRange = null; // 复用上分类记录得到的本页目标行 y 区间

    // 第八列探路：先颜色粗筛（阈值放宽到 45）再模板匹配；当前目标分类粗筛 0 命中则退回全量匹配复检，其余分类只走粗筛+模板
    async function probeColumn8(categoryMaterials, frame, allowFullRecheck = true, skipPrescreen = false) {
        if (!categoryMaterials || categoryMaterials.length === 0) return [];
        let cands = categoryMaterials;
        const frameMat = frame && frame.SrcMat ? frame.SrcMat : null;
        if (!skipPrescreen && categoryMaterials.length > PRESCREEN_MIN_TPL && frameMat) {
            // 粗筛采样格位用当前已知锚点的 dy 对齐（没有锚点才退回默认偏移），避免画面偏了十几像素时粗筛全剪掉再全量复检
            const probeDy = _lastCellAnchor ? _lastCellAnchor.dy : PRESCREEN_ICON_OFFSET_Y;
            const probeCells = [];
            for (let row = 0; row < CELL_SCAN_ROWS; row++) {
                probeCells.push({ x: 1142 + PRESCREEN_ICON_OFFSET_X, y: startY + row * CELL_PITCH + probeDy });
            }
            const pre = prescreenMaterialsByColor(frameMat, probeCells, categoryMaterials, PRESCREEN_DY_OFFSETS, PRESCREEN_PROBE_MEAN_MAX);
            cands = pre.kept;
        }
        let res = [];
        if (cands.length > 0) {
            res = await parallelTemplateMatch(frame, cands, 1142, startY, columnWidth, columnHeight, 0.8);
        }
        if (!res.some(r => r.result) && allowFullRecheck && cands.length < categoryMaterials.length) {
            if (debugLog) log.info(`探路粗筛后 0 命中，全量复检 ${categoryMaterials.length} 个模板`);
            res = await parallelTemplateMatch(frame, categoryMaterials, 1142, startY, columnWidth, columnHeight, 0.8);
        }
        return res;
    }

    // 俏皮话逻辑
    const scanPhrases = [
        "... 太好啦，有这么多素材！",
        "... 不错的珍宝！",
        "... 侦查骑士，发现目标！",
        "... 嗯哼，意外之喜！",
        "... 嗯？",
        "... 很好，没有放过任何角落！",
        "... 会有烟花材料嘛？",
        "... 嗯，这是什么？",
        "... 这些宝藏积灰了，先清洗一下",
        "... 哇！都是好东西！",
        "... 不虚此行！",
        "... 瑰丽的珍宝，令人欣喜。",
        "... 是对长高有帮助的东西吗？",
        "... 嗯！品相卓越！",
        "... 虽无法比拟黄金，但终有价值。",
        "... 收获不少，可以拿去换几瓶好酒啦。",
        "... 房租和伙食费，都有着落啦！",
        "... 还不赖。",
        "... 荒芜的世界，竟藏有这等瑰宝。",
        "... 运气还不错。",
    ];

    let tempPhrases = [...scanPhrases];
    tempPhrases.sort(() => Math.random() - 0.5); // 打乱数组顺序，确保随机性
    let phrasesStartTime = Date.now();
    let previousScreenshot = null; // 用于存储上一次翻页前的截图
    
    // 后续优先级材料扫描：同大类小分类按总序先后依次往下扫，当前画面就在前位分类的段尾页，不需要回翻也不需要重探前位材料
    const skipLowerCheck = isPostPriority;
    if (isPostPriority && debugLog) log.info(`后续优先级材料扫描：回翻一页后直接整页扫描边界页（不重探前位材料）`);
    
    // 延迟OCR：当前页数量识别不立刻跑，等翻页发出滚轮后、页面滚动动画期间再跑（同步CPU正好盖住等待）
    let pendingOcr = null;
    // 只有勾选汇总的分类才需要做数量 OCR；前位未勾选分类页只识别名字用于连续推进，不跑数字识别
    const reportNameSet = reportCats.length < scanCats.length
        ? new Set(materialCategories.filter(({ name }) => reportSet.has(nameToCat.get(name))).map(({ name }) => name))
        : null;
    // 总序水位：已识别材料里的最大总序 + 1；列表按总序递增翻页，下一页不再考虑更低总序的模板
    let orderFloor = 0;
    const refreshOrderFloor = () => {
        let maxRow = orderFloor - 1;
        for (const name of recognizedMaterials) {
            const r = lookupMaterialRow(name);
            if (r > maxRow) maxRow = r;
        }
        orderFloor = maxRow + 1;
    };

    const flushPendingOcr = async () => {
        if (!pendingOcr) return 0;
        const { ocrRegions, ra: frame } = pendingOcr;
        pendingOcr = null;
        const needOcr = reportNameSet ? ocrRegions.filter(it => reportNameSet.has(it.name)) : ocrRegions;
        if (needOcr.length === 0) return 0;
        const _t0 = Date.now();
        const ocrResults = await batchRecognizeText(needOcr, frame);
        for (const { name, result } of ocrResults) {
            materialInfo.push({ name, count: result || "?" });
        }
        return Date.now() - _t0;
    };

    // 扫描背包中的材料
    let prevSliderBottomSample = null;
    for (let scroll = 0; scroll <= pageScrollCount; scroll++) {
        refreshOrderFloor();
        const ra = await captureClean();
        const bottomCheck = checkSliderAtBottom(ra, prevSliderBottomSample);
        prevSliderBottomSample = bottomCheck.sample;
        const sliderAtBottom = bottomCheck.atBottom; // 滑条已到最低值 → 列表已滚到底
        if (debugLog) log.info(`滑条到底检测: rgb=${JSON.stringify(bottomCheck.rgb)} 上页rgb=${JSON.stringify(bottomCheck.prevRgb)} 亮度差=${bottomCheck.diff} colorOk=${bottomCheck.colorOk} 结果=${sliderAtBottom}`);
        foundPriorityMaterial = false;
        
        const finalFilteredMaterials = await filterMaterialsByPriority(materialsCategory);
        
        const currentTypeMaterials = finalFilteredMaterials.filter(category => materialTypeMap[category] === currentType);
        
        if (debugLog) log.info(`第八列扫描 - 当前分类: ${scanLabel}, 优先级: ${currentPriority}`);
        isEighthColumnScan = true; // 标记当前为第八列扫描
        const eighthHits = []; // 第八列命中格（带 y），用于推出目标段所在行

        // 探路复用：上一页第八列4行全是本分类时，本页必然仍在本段内，跳过探路直接整页扫
        // 例外：滑条已到底=最后一页滚不满，格位偏移会跳变，不能沿用旧 dy → 强制重新探路拿真实 Y
        const skipProbe = !directFullScan && probeReuseAllTarget && hasStartedFullColumnScan;
        if (!directFullScan && probeReuseAllTarget && hasStartedFullColumnScan && sliderAtBottom) {
            log.info(`滑条已到底：最后一页滚不满，跳过探路并整页逐列重扫（不粗筛）`);
        }
        if (directFullScan) {
            foundPriorityMaterial = true;
        } else if (skipProbe) {
            if (debugLog) log.info(`上一页第八列4行全是本分类，跳过探路直接整页扫描`);
            foundPriorityMaterial = true;
        } else if (scroll === 0 && skipLowerCheck) {
            // 同大类前位分类已扫完、回翻一页回到它最后一页：沿用那页的记录，直接定位没被前位材料占用的行 = 本分类目标行
            foundPriorityMaterial = true;
            if (prevCategoryTail && prevCategoryTail.anchor && Array.isArray(prevCategoryTail.occupiedRows)) {
                const occupied = new Set(prevCategoryTail.occupiedRows);
                const targetRows = [];
                for (let r = 0; r < CELL_SCAN_ROWS; r++) if (!occupied.has(r)) targetRows.push(r);
                if (targetRows.length > 0 && targetRows.length < CELL_SCAN_ROWS) {
                    const { dx, dy } = prevCategoryTail.anchor;
                    _lastCellAnchor = { dx, dy };
                    const y0 = Math.max(startY, startY + Math.min(...targetRows) * CELL_PITCH + dy);
                    const y1 = Math.min(startY + columnHeight, startY + Math.max(...targetRows) * CELL_PITCH + dy + 152);
                    forcedScanRange = { yStart: y0, yEnd: y1, reason: `沿用上分类该页记录，只扫第${targetRows.map(r => r + 1).join('/')}行` };
                    if (debugLog) log.info(`同大类后位分类起步：沿用上分类该页记录，跳过探路，只扫第${targetRows.map(r => r + 1).join('/')}行`);
                } else if (debugLog) {
                    log.info(`同大类后位分类起步：上分类该页已占满或无空行，整页扫描当前边界页`);
                }
            } else if (debugLog) {
                log.info(`同大类后位分类起步：无上分类记录，直接整页扫描当前边界页`);
            }
        } else if (currentPriority <= 2 && !isPostPriority) {
            const lowerPriorityMaterials = currentTypeMaterials.filter(category => materialPriority[category] < currentPriority && !completedScanCategories.has(category));
            if (debugLog) log.info(`检查前位材料分类: ${lowerPriorityMaterials.map(c => `${c}(优先级${materialPriority[c]})`).join(', ')}`);
            const lowerPriorityMatches = [];
            
            for (const category of lowerPriorityMaterials) {
                const categoryMaterials = priorityMaterialNames
                    .filter(({ name, category: cat }) => cat === category && !recognizedMaterials.has(name) && (orderFloor <= 0 || lookupMaterialRow(name) < 0 || lookupMaterialRow(name) >= orderFloor))
                    .map(({ name }) => {
                        const mat = materialImages[name];
                        return mat ? { name, mat } : null;
                    })
                    .filter(Boolean);

                if (categoryMaterials.length > 0) {
                    const matchResults = await probeColumn8(categoryMaterials, ra, (hasStartedFullColumnScan || sliderAtBottom) && mergedSet.has(category), sliderAtBottom);
                    const foundMaterials = matchResults.filter(r => r.result).map(r => r.name);
                    if (foundMaterials.length > 0 && debugLog) {
                        if (debugLog) log.info(`第八列识别到前位材料 [${category}]: ${foundMaterials.join(', ')}`);
                    }
                    const hits = matchResults.filter(r => r.result);
                    lowerPriorityMatches.push(...hits);
                    eighthHits.push(...hits.map(r => ({ name: r.name, y: r.result.y, row: rowFromY(r.result.y, startY), result: r.result })));
                }
            }

            // 已进入全列扫描后，追加同页签后位材料命中，用于判断是否已翻过目标段（提前结束）
            // 只需要紧挨着目标段的第一个后位分类作为“翻过目标段”的标记，不重复探后面所有分类
            if (hasStartedFullColumnScan) {
                let higherPriorityMaterials = currentTypeMaterials.filter(c => materialPriority[c] > currentPriority);
                if (targetSegment) {
                    higherPriorityMaterials = higherPriorityMaterials
                        .filter(c => {
                            const s = getSegment(c);
                            return s && s.block === targetSegment.block && s.startRow > targetSegment.endRow;
                        })
                        .sort((a, b) => getSegment(a).startRow - getSegment(b).startRow)
                        .slice(0, 1);
                }
                for (const category of higherPriorityMaterials) {
                    const categoryMaterials = priorityMaterialNames
                        .filter(({ name, category: cat }) => cat === category && !recognizedMaterials.has(name) && (orderFloor <= 0 || lookupMaterialRow(name) < 0 || lookupMaterialRow(name) >= orderFloor))
                        .map(({ name }) => {
                            const mat = materialImages[name];
                            return mat ? { name, mat } : null;
                        })
                        .filter(Boolean);
                    if (categoryMaterials.length > 0) {
                    const matchResults = await probeColumn8(categoryMaterials, ra, (hasStartedFullColumnScan || sliderAtBottom) && mergedSet.has(category), sliderAtBottom);
                        const hits = matchResults.filter(r => r.result);
                        eighthHits.push(...hits.map(r => ({ name: r.name, y: r.result.y, row: rowFromY(r.result.y, startY), result: r.result })));
                    }
                }
            }

            if (debugLog) log.info(`第八列前位材料总数: ${lowerPriorityMatches.length}`);
            if (lowerPriorityMatches.length < 4) {
                if (debugLog) log.info(`前位材料少于4张，触发全列扫描`);
                foundPriorityMaterial = true;
            } else {
                if (debugLog) log.info(`4张都是前位材料，继续翻页`);
            }
        } else {
            const currentOrHigherPriorityMaterials = currentTypeMaterials.filter(category => materialPriority[category] >= currentPriority);
            if (debugLog) log.info(`检查同位/后位材料分类: ${currentOrHigherPriorityMaterials.map(c => `${c}(优先级${materialPriority[c]})`).join(', ')}`);
            const currentOrHigherMatches = [];
            
            for (const category of currentOrHigherPriorityMaterials) {
                const categoryMaterials = priorityMaterialNames
                    .filter(({ name, category: cat }) => cat === category && !recognizedMaterials.has(name) && (orderFloor <= 0 || lookupMaterialRow(name) < 0 || lookupMaterialRow(name) >= orderFloor))
                    .map(({ name }) => {
                        const mat = materialImages[name];
                        return mat ? { name, mat } : null;
                    })
                    .filter(Boolean);

                if (categoryMaterials.length > 0) {
                    const matchResults = await probeColumn8(categoryMaterials, ra, (hasStartedFullColumnScan || sliderAtBottom) && mergedSet.has(category), sliderAtBottom);
                    const foundMaterials = matchResults.filter(r => r.result).map(r => r.name);
                    if (foundMaterials.length > 0 && debugLog) {
                        if (debugLog) log.info(`第八列识别到同位/后位材料 [${category}]: ${foundMaterials.join(', ')}`);
                    }
                    const hits = matchResults.filter(r => r.result);
                    currentOrHigherMatches.push(...hits);
                    eighthHits.push(...hits.map(r => ({ name: r.name, y: r.result.y, row: rowFromY(r.result.y, startY), result: r.result })));
                    // 当前分类已经在第八列命中 → 不用再探后位分类（后位探路只用于判断是否翻过目标段）
                    if (mergedSet.has(category) && hits.length > 0) break;
                }
            }
            
            if (debugLog) log.info(`第八列同位/后位材料总数: ${currentOrHigherMatches.length}`);
            if (currentOrHigherMatches.length > 0) {
                if (debugLog) log.info(`发现同位/后位材料，触发全列扫描`);
                foundPriorityMaterial = true;
            } else {
                if (debugLog) log.info(`未发现同位/后位材料，继续翻页`);
            }
        }
    
    // 上一页已是清单末尾（滚不满、需整页重扫才补到），本页探路 0 格就说明真到顶了，直接收尾不再空转
    if (!skipProbe && atListEnd && hasStartedFullColumnScan && eighthHits.length === 0) {
        log.info(`已到清单末尾（上页滚不满）且本页第八列无命中，结束扫描`);
        shouldEndScan = true;
        break;
    }

    // 只有发现目标材料时，才执行全列扫描
    let scanRows = null;
    if (foundPriorityMaterial) {
        // 用第八列命中格的实测 y + 总序，推出本次要扫的 y 区间
        if (targetSegment && eighthHits.length > 0) {
            scanRows = computeScanRows(eighthHits, targetSegment, scroll, startY, columnHeight);
        }
        if (!scanRows && forcedScanRange && scroll === 0) scanRows = forcedScanRange;

        if (scanRows && scanRows.yEnd <= scanRows.yStart) {
            // 区间为空，本页无需扫描
            if (debugLog) log.info(`扫描区间为空（y ${scanRows.yStart}~${scanRows.yEnd}），本页跳过`);
        } else {
            const scanYStart = scanRows ? scanRows.yStart : null;
            const scanYEnd = scanRows ? scanRows.yEnd : null;
            if (debugLog) {
                const hitDesc = eighthHits.map(h => `${h.name}@y${h.y}(第${rowFromY(h.y, startY) + 1}行)`).join(', ');
                log.info(skipProbe
                    ? `跳过探路（沿用上一页 dy${_lastCellAnchor ? _lastCellAnchor.dy : '无'}） -> 扫描整页`
                    : `列8命中 ${eighthHits.length} 格 [${hitDesc}] -> ${scanRows ? `扫描 y ${scanYStart}-${scanYEnd} (${scanRows.reason})` : `扫描整页 (总序不可定)`}`);
            }
            if (debugLog) log.info(`开始整页扫描`);
            hasStartedFullColumnScan = true; // 标记已经开始全列扫描（后续所有翻页都执行终止检测）
            // 跳过探路的页：沿用上一页的格位锚点，让行带扫描仍能定位行
            const synthAnchor = (skipProbe || (forcedScanRange && scroll === 0)) && _lastCellAnchor
                ? [0, 1, 2, 3].map(r => ({ name: "__prevCol8", y: startY + r * CELL_PITCH + _lastCellAnchor.dy, row: r,
                    result: { x: Math.round(startX + (maxColumns - 1) * OffsetWidth) + _lastCellAnchor.dx, y: startY + r * CELL_PITCH + _lastCellAnchor.dy } }))
                : eighthHits;
            let ocrRegions = [];
            const bottomPartial = sliderAtBottom; // 滑条到底=最后一页滚不满，格位可能整体错位，直接整页逐列重扫（不粗筛）
            const skipNoAnchorPrescreen = !!(mode && mode.onlyPathing && scanCats.length > 1 && (!synthAnchor || synthAnchor.length === 0));
            if (!bottomPartial) {
                ocrRegions = await performFullColumnScan(ra, materialCategories, materialImages, recognizedMaterials, startX, startY, columnWidth, columnHeight, maxColumns, OffsetWidth, tolerance, unmatchedReasons, scanYStart, scanYEnd, synthAnchor, !skipProbe, targetSegment, skipNoAnchorPrescreen, reportNameSet, orderFloor);
            }
            // 跳探路的页沿用上一页 dy，段尾那种只滚零头的页会整体错开 80~100px；滑条已到底 or 命中明显偏少 → 整页逐列重扫兜住（不粗筛）
            if (bottomPartial || (!(mode && mode.onlyPathing) && skipProbe && ocrRegions.length < 20)) {
                if (bottomPartial) { if (debugLog) log.info(`滑条已到底（最后一页滚不满），跳过沿用 dy 的行带扫描，直接整页逐列重扫（不粗筛）`); }
                else if (debugLog) log.info(`跳过探路的页只命中 ${ocrRegions.length} 个（疑似段尾整页偏移），整页逐列重扫一次`);
                const extra = await performFullColumnScan(ra, materialCategories, materialImages, recognizedMaterials, startX, startY, columnWidth, columnHeight, maxColumns, OffsetWidth, tolerance, unmatchedReasons, null, null, [], false, targetSegment, true, reportNameSet, orderFloor); // 段尾页整页下移，格位偏移可能远超粗筛±9px → 本次跳过颜色粗筛避免整页被误剪
                ocrRegions = ocrRegions.concat(extra);
                if (extra.length > 0) atListEnd = true; // 行带错位+逐列能补到 → 这页滚不满，清单已到底
            }

            // 批量处理OCR：挂起到翻页后再跑（与滚动动画等待重叠）
            if (ocrRegions.length > 0) {
                pendingOcr = { ocrRegions, ra };

                // 记录本页已占用的行与格位锚点（供下个小分类回翻后直接定位哪几行是目标）
                const occupiedRows = new Set();
                for (const it of ocrRegions) {
                    const rr = rowFromY(it.region.y + tolerance - 97, startY);
                    if (rr >= 0 && rr < CELL_SCAN_ROWS) occupiedRows.add(rr);
                }
                // 锚点：优先用本页扫描算出的 _lastCellAnchor；逐列无锚点扫描时从各格 OCR 区位置反推
                let anchorInfo = _lastCellAnchor ? { dx: _lastCellAnchor.dx, dy: _lastCellAnchor.dy } : null;
                if (!anchorInfo) {
                    let sumDx = 0, sumDy = 0, n = 0;
                    for (const it of ocrRegions) {
                        const iX = it.region.x + tolerance;
                        const iY = it.region.y + tolerance - 97;
                        const col = Math.round((iX - startX) / OffsetWidth);
                        const row = rowFromY(iY, startY);
                        if (col < 0 || col >= maxColumns || row < 0 || row >= CELL_SCAN_ROWS) continue;
                        sumDx += iX - (startX + col * OffsetWidth);
                        sumDy += iY - (startY + row * CELL_PITCH);
                        n++;
                    }
                    if (n > 0) anchorInfo = { dx: Math.round(sumDx / n), dy: Math.round(sumDy / n) };
                }
                _lastScannedPageInfo = {
                    occupiedRows: Array.from(occupiedRows),
                    anchor: anchorInfo
                };

                // 更新最后发现材料的时间
                hasFoundFirstMaterial = true;
                lastFoundTime = Date.now();
            }

            // 记下本页第八列命中了哪几行（4 行全中 → 下一页可跳探路）
            const rows8 = new Set();
            for (const it of ocrRegions) {
                if (it.region.x + tolerance < startX + 6.5 * OffsetWidth) continue;
                rows8.add(rowFromY(it.region.y + tolerance - 97, startY));
            }
            probeReuseAllTarget = rows8.size >= CELL_SCAN_ROWS || (ocrRegions.length >= 20 && !!_lastCellAnchor); // 满整页且锚点已知：下一页滚距固定，可省掉主探路（行带分支会用锚点对齐后再按总序探第8列收窄）

            // 滑条已到最低值 = 列表滚到底 → 本页（最后一页，可能滚不满）扫完就结束
            if (sliderAtBottom) {
                log.info(`滑条已到底，本页扫完（命中 ${ocrRegions.length} 个）结束扫描`);
                probeReuseAllTarget = false;
                shouldEndScan = true;
                break;
            }
        }
    } else {
        if (debugLog) log.info(`未发现目标材料，跳过`);
        if (sliderAtBottom) {
            // 到底页探路没命中（比如本分类材料都不在第八列/探路偏色）：整页逐列重扫（不粗筛）兜底后直接收尾
            log.info(`滑条已到底且探路无命中，整页逐列重扫（不粗筛）兜底`);
            const extraRegions = await performFullColumnScan(ra, materialCategories, materialImages, recognizedMaterials, startX, startY, columnWidth, columnHeight, maxColumns, OffsetWidth, tolerance, unmatchedReasons, null, null, [], false, targetSegment, true, reportNameSet, orderFloor);
            if (extraRegions.length > 0) {
                pendingOcr = { ocrRegions: extraRegions, ra };
                hasFoundFirstMaterial = true;
                lastFoundTime = Date.now();
            }
            shouldEndScan = true;
            break;
        }
    }

    // 列8已出现后位材料（目标段整段翻过）→ 本页扫完立即结束，省去后续翻页与5秒超时等待
    if (scanRows && scanRows.past) {
        log.info(`列8已翻过目标段，提前结束扫描`);
        shouldEndScan = true;
        break;
    }

        // 每5秒输出一句俏皮话
        const phrasesTime = Date.now();
        if (phrasesTime - phrasesStartTime >= 5000) {
            const selectedPhrase = tempPhrases.shift();
            log.info(selectedPhrase);
            if (tempPhrases.length === 0) {
                tempPhrases = [...scanPhrases];
                tempPhrases.sort(() => Math.random() - 0.5);
            }
            phrasesStartTime = phrasesTime;
        }

        // 检查是否结束扫描
        if (recognizedMaterials.size === allMaterials.size) {
            log.info("所有材料均已识别！");
            shouldEndScan = true;
            break;
        }

        // 检查是否需要启动画面比较兜底逻辑
        let useScreenComparison = false;
        if (!shouldEndScan && scroll < pageScrollCount && previousScreenshot) {
            // 检查是否满足兜底条件：
            // 1. 已找到至少一个材料，但长时间未发现新材料
            // 2. 或连续多次未发现任何材料
            // 注意：第八列扫描时不触发兜底逻辑
            if (recognizedMaterials.size > 0) {
                const noNewMaterialTime = Date.now() - lastFoundTime;
                if (noNewMaterialTime > 5000 && !isEighthColumnScan) { // 5秒未发现新材料，且不是第八列扫描
                    useScreenComparison = true;
                    log.info(`5秒未发现新材料，启动画面比较兜底逻辑`);
                }
            } else if (scroll > 2 && !isEighthColumnScan) { // 连续翻页2次以上仍未发现任何材料，且不是第八列扫描
                useScreenComparison = true;
                log.info(`连续翻页${scroll}次未发现任何材料，启动画面比较兜底逻辑`);
            }
        }

        isEighthColumnScan = false; // 第八列扫描结束，重置标志

        // 5秒未发现新材料时结束扫描，只有开始全列扫描后才允许执行此检测
        if (hasStartedFullColumnScan && hasFoundFirstMaterial && Date.now() - lastFoundTime > 5000) {
            log.info("全列扫描模式下未发现新的材料，结束扫描");
            shouldEndScan = true;
            break;
        }

        // 检查是否到达最后一页（使用画面比较替代滑条检测）
        // 注：画面比较逻辑已集成到翻页操作中


        // 捕获当前翻页前的截图（用于与下一次翻页前的截图比较）
        const currentScreenshot = {
            region: { x: 400, y: 400, width: 600, height: 100 }, // 长条形状比较区域
            mat: ra.DeriveCrop(400, 400, 600, 100).SrcMat // 外扩1像素
        };
        
        // 滑动到下一页
        if (scroll < pageScrollCount && !shouldEndScan) {
            if (useScreenComparison && previousScreenshot) {
                // 使用模板匹配比较两次翻页前的截图（兜底机制）
                const matchRo = RecognitionObject.TemplateMatch(
                    previousScreenshot.mat,
                    previousScreenshot.region.x - 1,
                    previousScreenshot.region.y - 1,
                    previousScreenshot.region.width + 2,
                    previousScreenshot.region.height + 2
                );
                matchRo.threshold = 0.85; // 高阈值，确保区域变化足够明显
                // matchRo.Use3Channels = true;
                
                const matchResult = ra.find(matchRo);
                if (matchResult.isExist()) {
                    log.info("连续翻页画面无明显变化，执行最后一次全列扫描");
                    
                    const ocrRegions = await performFullColumnScan(ra, materialCategories, materialImages, recognizedMaterials, startX, startY, columnWidth, columnHeight, maxColumns, OffsetWidth, tolerance, unmatchedReasons, null, null, [], true, targetSegment, false, reportNameSet, orderFloor);
                    
                    if (ocrRegions.length > 0) {
                        const ocrResults = await batchRecognizeText(ocrRegions, ra);
                        for (const { name, result } of ocrResults) {
                            materialInfo.push({ name, count: result || "?" });
                        }
                        
                        // 更新最后发现材料的时间
                        hasFoundFirstMaterial = true;
                        lastFoundTime = Date.now();
                    }
                    
                    log.info("最后一次全列扫描完成，结束扫描");
                    await flushPendingOcr();
                    shouldEndScan = true;
                    break;
                } else {
                    log.info("连续翻页画面有变化，继续扫描");
                }
            }
            
            // 执行翻页：滚轮发完不干等，趁页面滚动动画把上一页的数量 OCR 跑掉（同步CPU正好盖住动画等待）
            const _wheelT0 = Date.now();
            await scrollPage(-totalPageDistance, 10, 5, 0, true);
            if (debugLog) log.info(`【翻页计时】滚轮发送 ${Date.now() - _wheelT0}ms`);
            const _settleTarget = useScreenComparison ? 500 : 120;
            const _ocrCost = pendingOcr ? await flushPendingOcr() : 0;
            const _settleLeft = _settleTarget - _ocrCost;
            if (_settleLeft > 0) await sleep(_settleLeft);
        }
        
        // 更新上一次的截图
        previousScreenshot = currentScreenshot;
    }

    await flushPendingOcr();

    // 处理未匹配的材料（只统计勾选上报的分类）
    for (const name of allMaterials) {
        if (!reportSet.has(nameToCat.get(name))) continue;
        if (!recognizedMaterials.has(name)) {
            unmatchedMaterialNames.add(name);
            if (!unmatchedReasons.has(name)) {
                unmatchedReasons.set(name, '未在扫描区域发现');
            }
        }
    }

    // 将未匹配的材料添加到结果中，数量设为0
    for (const name of unmatchedMaterialNames) {
        materialInfo.push({ name, count: 0 });
    }

    // 统计未匹配原因（只统计最终未匹配的材料）
    const failureReasonStats = {};
    for (const name of unmatchedMaterialNames) {
        const reason = unmatchedReasons.get(name) || '未在扫描区域发现';
        if (!failureReasonStats[reason]) {
            failureReasonStats[reason] = [];
        }
        failureReasonStats[reason].push(name);
    }

    // 日志记录
    const now = new Date();
    const formattedTime = now.toLocaleString();
    const scanMode = shouldScanAllMaterials ? "全材料扫描" : "指定材料扫描";
    
    // 构建未匹配原因详细日志
    let failureReasonLog = "";
    if (unmatchedMaterialNames.size > 0) {
        failureReasonLog = "\n未匹配原因分析:\n";
        for (const [reason, materials] of Object.entries(failureReasonStats)) {
            failureReasonLog += `  ${reason}: ${materials.length}个 (${materials.slice(0, 5).join(', ')}${materials.length > 5 ? '...' : ''})\n`;
        }
    }
    
    // 标注每条材料所属小分类（合并段按分类拆结果用）
    for (const item of materialInfo) {
        if (!item.category) item.category = nameToCat.get(item.name) || materialOrder.category[item.name] || materialsCategory;
    }
    const reportItems = reportSet.size === scanCats.length ? materialInfo : materialInfo.filter(item => reportSet.has(item.category));
    const reportUnmatched = reportItems.filter(item => item.count === 0).map(item => item.name);

    const logContent = `
${formattedTime}
${scanMode} - ${reportLabel} 种类: ${reportItems.length - reportUnmatched.length} 数量: 
${reportItems.map(item => `${item.name}: ${item.count}`).join(",")}
未匹配的材料 种类: ${reportUnmatched.length} 数量: 
${reportUnmatched.join(",")}
${failureReasonLog}
`;

    const latestFilePath = "latest_record.txt"; // 所有的历史记录集集合
    if (reportCats.length > 1 || scanCats.length > 1) {
        for (const cat of reportCats) {
            const catItems = materialInfo.filter(item => item.category === cat);
            const catUnmatched = catItems.filter(item => item.count === 0).map(item => item.name);
            const catLog = `
${formattedTime}
${scanMode} - ${cat} 种类: ${catItems.length - catUnmatched.length} 数量: 
${catItems.map(item => `${item.name}: ${item.count}`).join(",")}
未匹配的材料 种类: ${catUnmatched.length} 数量: 
${catUnmatched.join(",")}
`;
            if (pathingMode.onlyCategory) writeFile(`history_record/${cat}.txt`, catLog);
            writeFile(`overwrite_record/${cat}.txt`, catLog);
        }
    } else {
        const categoryFilePath = `history_record/${materialsCategory}.txt`; // 勾选【材料分类】的历史记录
        const overwriteFilePath = `overwrite_record/${materialsCategory}.txt`; // 所有的历史记录分类储存
        if (pathingMode.onlyCategory) {
            writeFile(categoryFilePath, logContent);
        }
        writeFile(overwriteFilePath, logContent);
    }
    writeFile(latestFilePath, logContent); // 覆盖模式？

    // 控制台输出未匹配原因摘要
    if (unmatchedMaterialNames.size > 0) {
        log.info(`未匹配材料统计 - 总计: ${unmatchedMaterialNames.size}个`);
        for (const [reason, materials] of Object.entries(failureReasonStats)) {
            log.warn(`  ${reason}: ${materials.length}个材料`);
            const displayMaterials = materials.slice(0, 10);
            const materialList = displayMaterials.join(', ') + (materials.length > 10 ? `... 等${materials.length}个` : '');
            log.warn(`    材料: ${materialList}`);
        }
    }

    // 导出本分类最后一页有内容的扫描记录，下个同大类小分类回翻一页后直接复用
    globalThis.__prevCategoryTail = _lastScannedPageInfo;
    if (debugLog) log.info(`本分类尾页记录: ${_lastScannedPageInfo ? `已占行[${_lastScannedPageInfo.occupiedRows.map(r => r + 1).join(',')}] 锚点${JSON.stringify(_lastScannedPageInfo.anchor)}` : '无'}`);

    // 返回结果（只返回勾选上报分类）
    return reportItems;
}

// 定义所有图标的图像识别对象，每个图片都有自己的识别区域
const BagpackRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/Bagpack.png"), 58, 31, 38, 38);
const XPRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/XP.png"), 653, 29, 38, 38);
const MaterialsRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/Materials.png"), 941, 29, 38, 38);
const CultivationItemsRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/CultivationItems.png"), 749, 30, 38, 38);
const FoodRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/Food.png"), 845, 31, 38, 38);

/**
 * 获取材料分类对应的CategoryObject
 * @param {string} materialsCategory - 材料分类名称
 * @returns {Object|null} 对应的CategoryObject或null
 */
function getCategoryObject(materialsCategory) {
    switch (materialsCategory) {
        case "祝圣精华":
            return XPRo;
        case "锻造素材":
        case "一般素材":
        case "烹饪食材":
        case "木材":
        case "鱼饵鱼类":
            return MaterialsRo;
        case "采集食物":
        case "料理":
            return FoodRo;
        case "怪物掉落素材":
        case "周本素材":
        case "角色突破素材":
        case "宝石":
        case "角色天赋素材":
        case "武器突破素材":
            return CultivationItemsRo;
        default:
            return null;
    }
}

// 同大类勾选任意小分类时，从该类第一个小分类起连续细扫到最后一个勾选分类（与全分类同一套连续扫法）：
// 不再逐分类探路/重扫，扫到最后一个勾选分类后停止，后面的分类不扫；结果只汇总勾选分类
function buildPrefixRuns(group) {
    loadMaterialOrder();
    const allTypeCats = Object.keys(materialTypeMap)
        .filter(c => String(materialTypeMap[c]) === String(group.type))
        .filter(c => getSegment(c))
        .sort((a, b) => getSegment(a).startRow - getSegment(b).startRow);
    const pos = new Map();
    allTypeCats.forEach((c, i) => pos.set(c, i));
    const runs = new Map();
    if (allTypeCats.length === 0 || group.categories.length === 0) return runs;
    let maxPos = -1;
    for (const cat of group.categories) {
        if (pos.has(cat) && pos.get(cat) > maxPos) maxPos = pos.get(cat);
    }
    if (maxPos < 0) return runs;
    const firstSelected = group.categories[0];
    runs.set(firstSelected, { run: allTypeCats.slice(0, maxPos + 1), report: group.categories.filter(c => getSegment(c)) });
    return runs;
}

function dynamicMaterialGrouping(materialCategoryMap) {
    // 初始化动态分组对象
    const dynamicMaterialGroups = {};

    // 遍历 materialCategoryMap 的 entries
    for (const category in materialCategoryMap) {
        const type = materialTypeMap[category]; // 获取材料分类对应的组编号（3、4、5）
        if (!dynamicMaterialGroups[type]) {
            dynamicMaterialGroups[type] = []; // 初始化组
        }
        dynamicMaterialGroups[type].push(category); // 将分类加入对应组
    }

    // 对每组内的材料分类按照 materialPriority 排序
    for (const type in dynamicMaterialGroups) {
        dynamicMaterialGroups[type].sort((a, b) => materialPriority[a] - materialPriority[b]);
    }

    // 将分组结果转换为数组并按类型排序（3, 4, 5）
    const sortedGroups = Object.entries(dynamicMaterialGroups)
        .map(([type, categories]) => ({ type: parseInt(type), categories }))
        .sort((a, b) => a.type - b.type);

    // 返回分组结果
    return sortedGroups;
}

// 主逻辑函数
async function MaterialPath(materialCategoryMap, cachedFrame = null, pathingMode = null) {
    try {
    // 如果没有传入pathingMode，使用全局变量（向后兼容）
    const mode = pathingMode || globalThis.pathingMode;
    
    // 1. 先记录原始名称与别名的映射关系（用于最后反向转换）
    const nameMap = new Map();
    Object.values(materialCategoryMap).flat().forEach(originalName => {
        const aliasName = MATERIAL_ALIAS[originalName] || originalName;
        nameMap.set(aliasName, originalName); // 存储：别名→原始名
    });

    // 2. 转换materialCategoryMap为别名（用于内部处理）
    const processedMap = {};
    Object.entries(materialCategoryMap).forEach(([category, names]) => {
        processedMap[category] = names.map(name => MATERIAL_ALIAS[name] || name);
    });
    materialCategoryMap = processedMap;

    const maxStage = 4; // 最大阶段数
    let stage = 0; // 当前阶段
    let currentGroupIndex = 0; // 当前处理的分组索引
    let currentCategoryIndex = 0; // 当前处理的分类索引
    let materialsCategory = ""; // 当前处理的材料分类名称
    const allLowCountMaterials = []; // 用于存储所有识别到的低数量材料信息
    
    // 添加状态变量，记录上一个分类的信息
    let prevCategory = null;
    let prevCategoryObject = null;
    let prevPriority = null;
    let prevGroup = null;
    let skipSliderReset = false; // 是否跳过滑条重置
    let prevMenuType = null;     // 上一次点过的顶部菜单页签（同页签不再重复点）
    
    const sortedGroups = dynamicMaterialGrouping(materialCategoryMap);
    const mergedRunsByStart = new Map(); // 首个勾选小分类 → 从大类首类起的连续扫描段
    sortedGroups.forEach(g => {
        const runs = buildPrefixRuns(g);
        runs.forEach((info, first) => mergedRunsByStart.set(first, info));
    });
    globalThis.__completedScanCategories = new Set(); // 本次扫描流程内已扫完的小分类（同大类切换时跳过重复探路）
    globalThis.__prevCategoryTail = null; // 上个分类最后一页的扫描记录
// log.info("材料 动态[分组]结果:");
    sortedGroups.forEach(group => {
    log.info(`类型 ${group.type} | 包含分类: ${group.categories.join(', ')}`);
});

    let loopCount = 0;
    const maxLoopCount = 200; // 合理阈值，正常流程约50-100次循环

    while (stage <= maxStage && loopCount <= maxLoopCount) { // ===== 补充优化：加入循环次数限制 =====
        loopCount++;
        switch (stage) {
            case 0: // 返回主界面
                // log.info("返回主界面");
                await genshin.returnMainUi();
                await sleep(500);
                stage = 1; // 进入下一阶段
                break;

            case 1: // 打开背包界面
                // log.info("打开背包界面");
                keyPress("B"); // 打开背包界面
                // 暂时注释掉OCR暂停逻辑
                // state.ocrPaused = true;
                // log.info("背包扫描开始，已暂停OCR拾取任务");
                await sleep(800); // 减少等待时间

                cachedFrame?.dispose();
                cachedFrame = captureGameRegion();

                const backpackResult = await recognizeImage(BagpackRo, cachedFrame, 2000, 500, true, "背包");
                if (backpackResult.isDetected) {
                    // log.info("成功识别背包图标");
                    stage = 2; // 进入下一阶段
                } else {
                    log.warn("未识别到背包图标，重新尝试");
                    // ===== 补充优化：连续回退时释放资源 =====
                    cachedFrame?.dispose();
                    stage = 0; // 回退
                }
                break;

            case 2: // 按分组处理材料分类
                if (currentGroupIndex < sortedGroups.length) {
                    const group = sortedGroups[currentGroupIndex];

                    if (currentCategoryIndex < group.categories.length) {
                        materialsCategory = group.categories[currentCategoryIndex];
                        const offset = materialTypeMap[materialsCategory];
                        // 同一菜单页签下的连续小分类，不用重复点分类（点了也只是同一页）
                        if (offset !== prevMenuType) {
                            const menuClickX = Math.round(575 + (offset - 1) * 96.25);
                            // log.info(`点击坐标 (${menuClickX},75)`);
                            click(menuClickX, 75);
                            await sleep(500);
                            prevMenuType = offset;
                        } else if (debugLog) {
                            log.info(`同一菜单页签，跳过分类点击：${materialsCategory}`);
                        }

                        cachedFrame?.dispose();
                        cachedFrame = captureGameRegion();

                        stage = 3; // 进入下一阶段
                    } else {
                        currentGroupIndex++;
                        currentCategoryIndex = 0; // 重置分类索引
                        stage = 2; // 继续处理下一组
                    }
                } else {
                    stage = 5; // 跳出循环
                }
                break;

            case 3: // 识别材料分类
                let CategoryObject = getCategoryObject(materialsCategory);
                if (!CategoryObject) {
                    log.error("未知的材料分类");
                    // ===== 补充优化：异常时释放资源并退出 =====
                    cachedFrame?.dispose();
                    stage = 0; // 回退到阶段0
                    return;
                }

                const CategoryResult = await recognizeImage(CategoryObject, cachedFrame, 2000, 500, true, materialsCategory);
                if (CategoryResult.isDetected) {
                    log.info(`识别到${materialsCategory} 所在分类。`);
                    stage = 4; // 进入下一阶段
                } else {
                    log.warn("未识别到材料分类图标，重新尝试");
                    // log.warn(`识别结果：${JSON.stringify(CategoryResult)}`);
                    // ===== 补充优化：连续回退时释放资源 =====
                    cachedFrame?.dispose();
                    stage = 2; // 回退到阶段2
                }
                break;

            case 4: // 扫描材料
                log.info("芭芭拉，冲鸭！");
                
                // 判断是否需要重置滑条
                if (!skipSliderReset) {
                    await moveMouseTo(1288, 124); // 移动鼠标至滑条顶端
                    await sleep(200);
                    leftButtonDown(); // 长按左键重置材料滑条
                    try {
                        await waitSliderAtTop(600, 50); // 按住不放，检测到滑条到顶或超时才松手
                    } finally {
                        leftButtonUp();
                    }
                } else {
                    log.info("同一大类且为后位材料，跳过滑条重置");
                    // 不重置滑条，直接从当前位置开始检查第八列
                }

                // 判断是否是后续优先级材料（优先级高于前一个分类）
                const currentPriority = materialPriority[materialsCategory];
                const isPostPriority = prevPriority !== null && currentPriority > prevPriority;
                if (isPostPriority) {
                    log.info(`后续优先级材料扫描 - 当前优先级: ${currentPriority}, 前位优先级: ${prevPriority}`);
                    log.info(`后位小分类起步：上一分类收尾多翻了一页，回翻一页接回边界`);
                    await scrollBackPage(totalPageDistance, 10, 5);
                    await waitScreenSettled(500, 50); // 回翻动画停稳即走，最长 500ms
                }

                // 同一大类从前位分类起连续扫到最后一个勾选分类，记录只保留勾选分类
                const runInfo = mergedRunsByStart.get(materialsCategory);
                const runCats = runInfo ? runInfo.run : [materialsCategory];
                const reportCats = runInfo ? runInfo.report : [materialsCategory];
                if (runCats.length > 1) log.info(`从大类首分类起连续扫描: ${runCats.join(' + ')}（仅汇总: ${reportCats.join(', ')}）`);

                // 扫描材料并获取低于目标数量的材料
                const lowCountMaterials = await scanMaterials(runCats[0], materialCategoryMap, isPostPriority, mode, runCats, reportCats);
                if (runCats.length > 1 || reportCats.length !== 1) {
                    for (const cat of reportCats) {
                        allLowCountMaterials.push(lowCountMaterials.filter(item => (item.category || materialsCategory) === cat));
                        if (globalThis.__completedScanCategories) globalThis.__completedScanCategories.add(cat); // 本小分类已完整扫完
                    }
                } else {
                    allLowCountMaterials.push(lowCountMaterials);
                    if (globalThis.__completedScanCategories) globalThis.__completedScanCategories.add(materialsCategory); // 本小分类已完整扫完
                }

                // 保存当前分类信息，用于下一个分类的判断
                const lastRunCat = reportCats[reportCats.length - 1];
                prevCategory = lastRunCat;
                prevPriority = materialPriority[lastRunCat];
                
                // 获取当前分类的CategoryObject
                const currentCategoryObject = getCategoryObject(materialsCategory);
                prevCategoryObject = currentCategoryObject;
                prevGroup = sortedGroups[currentGroupIndex];

                currentCategoryIndex += reportCats.length;
                
                // 判断下一个分类是否是同一个大类CategoryObject下的后位材料
                let nextCategory = null;
                let nextCategoryObject = null;
                let nextPriority = null;
                
                // 检查是否还有下一个分类
                if (currentGroupIndex < sortedGroups.length) {
                    const group = sortedGroups[currentGroupIndex];
                    if (currentCategoryIndex < group.categories.length) {
                        nextCategory = group.categories[currentCategoryIndex];
                        
                        // 获取下一个分类的CategoryObject
                        nextCategoryObject = getCategoryObject(nextCategory);
                        
                        // 获取下一个分类的优先级
                        nextPriority = materialPriority[nextCategory];
                    }
                }
                
                // 判断是否跳过滑条重置：同一大类且为后位材料
                if (nextCategory && 
                    nextCategoryObject === prevCategoryObject && 
                    nextPriority > prevPriority) {
                    skipSliderReset = true;
                } else {
                    skipSliderReset = false;
                }
                
                stage = 2; // 返回阶段2处理下一个分类
                break;

            case 5: // 所有分组处理完毕
                log.info("所有分组处理完毕，返回主界面");
                await genshin.returnMainUi();
                stage = maxStage + 1; // 确保退出循环
                break;
        }
    }

    // ===== 补充优化：循环超限处理，防止卡死 =====
    if (loopCount > maxLoopCount) {
        log.error(`主循环次数超限（${maxLoopCount}次），强制退出`);
        cachedFrame?.dispose();
        await genshin.returnMainUi();
        return [];
    }

    await genshin.returnMainUi(); // 返回主界面
    log.info("扫描流程结束");


    // 3. 处理完成后，将输出结果转换回原始名称
    const finalResult = allLowCountMaterials.map(categoryMaterials => {
        return categoryMaterials.map(material => {
            // 假设material包含name属性，将别名转回原始名
            return {
                ...material,
                name: nameMap.get(material.name) || material.name // 反向映射
            };
        });
    });

    cachedFrame?.dispose();
    return finalResult; // 返回转换后的结果（如"晶蝶"）
    } finally {
        // 暂时注释掉OCR恢复逻辑
        // state.ocrPaused = false;
        // log.info("背包扫描结束，已恢复OCR拾取任务");
    }
}


