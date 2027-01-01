const COLOR_TOLERANCE = 20;
const PIXEL_SAMPLE_RADIUS = 2;
const STD_TOLERANCE = 20;
const AVG_TOLERANCE = 30;
const OUTLIER_THRESHOLD = 1.5;
const POSITION_TOLERANCE = 200;

// 3×3 分块颜色比对：每块取均值，逐块比最大通道差
const BLOCK_N = 3;              // 分块数
const BLOCK_MEAN_TOLERANCE = 20; // 9 块"最大通道差"的平均上限（实机：自身≤15，异色≥23）
const BLOCK_MAX_TOLERANCE = 32;  // 单块最差上限（实机：自身≤21，异色≥40）

// 取 Scalar 的第 i 个分量（不同绑定下字段名可能是 ItemN / ValN / 下标）
function scalarComponent(s, i) {
    if (!s) return null;
    const keys = ["Item" + i, "Val" + i, "V" + i, i];
    for (const k of keys) {
        try {
            const v = s[k];
            if (typeof v === "number" && isFinite(v)) return v;
        } catch (e) { }
    }
    return null;
}

// 取 mat 内 (x0,y0) 起 w×h 区域的 n×n 分块 BGR 均值
function getBlockMeans(mat, x0, y0, w, h, n = BLOCK_N) {
    const Cv = OpenCvSharp.OpenCvSharp;
    const bw = Math.floor(w / n);
    const bh = Math.floor(h / n);
    const out = [];
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
            let sub = null;
            try {
                sub = new Cv.Mat(mat, new Cv.Rect(x0 + j * bw, y0 + i * bh, bw, bh));
                const m = Cv.Cv2.Mean(sub);
                const b = scalarComponent(m, 0);
                const g = scalarComponent(m, 1);
                const r = scalarComponent(m, 2);
                if (b === null || g === null || r === null) return null;
                out.push([b, g, r]);
            } catch (e) {
                return null;
            } finally {
                if (sub) { try { sub.Dispose(); } catch (e) { } }
            }
        }
    }
    return out;
}

// 快速块均值：一次 Resize(INTER_AREA) 把区域缩成 n×n，等于各块像素均值，再读 n×n 个点
// 替代 9 次 Mat 子区分配 + Cv2.Mean，省掉大部分原生调用开销
function getBlockMeansResize(mat, x0, y0, w, h, n = BLOCK_N) {
    const Cv = OpenCvSharp.OpenCvSharp;
    let rectMat = null, dst = null;
    try {
        let src = mat;
        if (!(x0 === 0 && y0 === 0 && w === mat.cols && h === mat.rows)) {
            rectMat = new Cv.Mat(mat, new Cv.Rect(x0, y0, w, h));
            src = rectMat;
        }
        dst = new Cv.Mat();
        Cv.Cv2.Resize(src, dst, new Cv.Size(n, n), 0, 0, Cv.InterpolationFlags.Area);
        let ch = 3;
        try { ch = dst.Channels(); } catch (e) { ch = 3; }
        const out = [];
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
                if (ch >= 4) {
                    const p = dst.Get(Cv.Vec4b, i, j);
                    out.push([p.Item0, p.Item1, p.Item2]);
                } else {
                    const p = dst.Get(Cv.Vec3b, i, j);
                    out.push([p.Item0, p.Item1, p.Item2]);
                }
            }
        }
        return out;
    } catch (e) {
        return null;
    } finally {
        if (rectMat) { try { rectMat.Dispose(); } catch (e) { } }
        if (dst) { try { dst.Dispose(); } catch (e) { } }
    }
}

function compareColor(templateMat, cachedFrame, result, detectRange = null) {
    const regionMat = cachedFrame.SrcMat;
    const tw = templateMat.cols;
    const th = templateMat.rows;
    const x0 = Math.round(result.x + (result.width - tw) / 2);
    const y0 = Math.round(result.y + (result.height - th) / 2);

    if (x0 < 0 || y0 < 0 || x0 + tw > regionMat.cols || y0 + th > regionMat.rows) {
        return { isMatch: true, avgDiff: { b: 0, g: 0, r: 0 }, stdDiff: { b: 0, g: 0, r: 0 }, blockMean: 0, maxBlock: 0, skipped: true };
    }

    let tBlocks = getBlockMeansResize(templateMat, 0, 0, tw, th);
    if (!tBlocks) tBlocks = getBlockMeans(templateMat, 0, 0, tw, th);
    let rBlocks = getBlockMeansResize(regionMat, x0, y0, tw, th);
    if (!rBlocks) rBlocks = getBlockMeans(regionMat, x0, y0, tw, th);
    if (!tBlocks || !rBlocks || tBlocks.length !== rBlocks.length || tBlocks.length === 0) {
        return { isMatch: true, avgDiff: { b: 0, g: 0, r: 0 }, stdDiff: { b: 0, g: 0, r: 0 }, blockMean: 0, maxBlock: 0, skipped: true };
    }

    let sumB = 0, sumG = 0, sumR = 0, sumMax = 0, maxBlock = 0;
    for (let i = 0; i < tBlocks.length; i++) {
        const dB = Math.abs(tBlocks[i][0] - rBlocks[i][0]);
        const dG = Math.abs(tBlocks[i][1] - rBlocks[i][1]);
        const dR = Math.abs(tBlocks[i][2] - rBlocks[i][2]);
        sumB += dB; sumG += dG; sumR += dR;
        const m = Math.max(dB, dG, dR);
        sumMax += m;
        if (m > maxBlock) maxBlock = m;
    }
    const n = tBlocks.length;
    const blockMean = sumMax / n;

    if (!isFinite(blockMean) || !isFinite(maxBlock)) {
        return { isMatch: true, avgDiff: { b: 0, g: 0, r: 0 }, stdDiff: { b: 0, g: 0, r: 0 }, blockMean: 0, maxBlock: 0, skipped: true };
    }

    const isMatch = blockMean <= BLOCK_MEAN_TOLERANCE && maxBlock <= BLOCK_MAX_TOLERANCE;

    return {
        isMatch: isMatch,
        avgDiff: { b: sumB / n, g: sumG / n, r: sumR / n },
        stdDiff: { b: 0, g: 0, r: 0 },
        blockMean: blockMean,
        maxBlock: maxBlock,
        matchedCount: n,
        totalCount: n
    };
}

// 3×3 块均值色差：各块取最大通道差再求平均（与 compareColor 的 blockMean 同口径）
// 用于模板匹配前的颜色粗筛（只剪枝不判死）
function blockColorMeanDiff(tBlocks, rBlocks) {
    if (!tBlocks || !rBlocks || tBlocks.length !== rBlocks.length || tBlocks.length === 0) return null;
    let sum = 0;
    for (let i = 0; i < tBlocks.length; i++) {
        const dB = Math.abs(tBlocks[i][0] - rBlocks[i][0]);
        const dG = Math.abs(tBlocks[i][1] - rBlocks[i][1]);
        const dR = Math.abs(tBlocks[i][2] - rBlocks[i][2]);
        sum += Math.max(dB, dG, dR);
    }
    const mean = sum / tBlocks.length;
    return isFinite(mean) ? mean : null;
}

// 颜色占比：色相分布直方图（只统计亮部且有一定饱和度的像素，按饱和度加权，对整体明暗不敏感）
// 用于同格多候选冲突时挑“颜色最像”的模板；实测老旧↔制式 L1 距离 0.56
const HUE_HIST_BINS = 12;
function getHueHist(mat, x0, y0, w, h, step = 2) {
    if (!mat || w < 8 || h < 8) return null;
    const Cv = OpenCvSharp.OpenCvSharp;
    let ch = 3;
    try { ch = mat.Channels(); } catch (e) { ch = 3; }
    const useAlpha = ch >= 4;
    const hist = new Array(HUE_HIST_BINS).fill(0);
    let total = 0;
    const xs = Math.max(0, x0), ys = Math.max(0, y0);
    const xe = Math.min(mat.cols, x0 + w), ye = Math.min(mat.rows, y0 + h);
    for (let y = ys; y < ye; y += step) {
        for (let x = xs; x < xe; x += step) {
            let b, g, r, a = 255;
            try {
                if (useAlpha) {
                    const p = mat.Get(Cv.Vec4b, y, x);
                    b = p.Item0; g = p.Item1; r = p.Item2; a = p.Item3;
                } else {
                    const p = mat.Get(Cv.Vec3b, y, x);
                    b = p.Item0; g = p.Item1; r = p.Item2;
                }
            } catch (e) { continue; }
            if (useAlpha && a < 128) continue;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            const sat = mx - mn;
            if (lum < 70 || sat < 6) continue;
            let hue;
            if (mx === r) hue = ((g - b) / sat) * 60;
            else if (mx === g) hue = ((b - r) / sat + 2) * 60;
            else hue = ((r - g) / sat + 4) * 60;
            if (hue < 0) hue += 360;
            const bin = Math.min(HUE_HIST_BINS - 1, Math.floor(hue / (360 / HUE_HIST_BINS)));
            hist[bin] += sat;
            total += sat;
        }
    }
    if (total <= 0) return null;
    for (let i = 0; i < HUE_HIST_BINS; i++) hist[i] /= total;
    return hist;
}

function hueHistDistance(a, b) {
    if (!a || !b || a.length !== b.length) return null;
    let d = 0;
    for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
    return d;
}

function getPixelsAroundCenter(mat, centerX, centerY, radius) {
    const pixels = [];
    for (let y = centerY - radius; y <= centerY + radius; y++) {
        for (let x = centerX - radius; x <= centerX + radius; x++) {
            if (x >= 0 && y >= 0 && x < mat.cols && y < mat.rows) {
                try {
                    const pixel = mat.Get(OpenCvSharp.OpenCvSharp.Vec3b, y, x);
                    pixels.push(pixel);
                } catch (error) {
                    log.debug(`获取像素(${x}, ${y})失败: ${error.message}`);
                }
            }
        }
    }
    return pixels;
}

function getMatchedPixelsAroundCenter(templateMat, templateCenterX, templateCenterY, regionMat, regionCenterX, regionCenterY, radius, tolerance) {
    const templatePixels = [];
    const regionPixels = [];
    const matchedPixels = [];
    
    for (let y = -radius; y <= radius; y++) {
        for (let x = -radius; x <= radius; x++) {
            const tx = templateCenterX + x;
            const ty = templateCenterY + y;
            const rx = regionCenterX + x;
            const ry = regionCenterY + y;
            
            if (tx >= 0 && ty >= 0 && tx < templateMat.cols && ty < templateMat.rows &&
                rx >= 0 && ry >= 0 && rx < regionMat.cols && ry < regionMat.rows) {
                try {
                    const templatePixel = templateMat.Get(OpenCvSharp.OpenCvSharp.Vec3b, ty, tx);
                    const regionPixel = regionMat.Get(OpenCvSharp.OpenCvSharp.Vec3b, ry, rx);
                    
                    templatePixels.push(templatePixel);
                    regionPixels.push(regionPixel);
                    
                    const bDiff = Math.abs(templatePixel.Item0 - regionPixel.Item0);
                    const gDiff = Math.abs(templatePixel.Item1 - regionPixel.Item1);
                    const rDiff = Math.abs(templatePixel.Item2 - regionPixel.Item2);
                    
                    if (bDiff <= tolerance && gDiff <= tolerance && rDiff <= tolerance) {
                        matchedPixels.push({ template: templatePixel, region: regionPixel });
                    }
                } catch (error) {
                    log.debug(`获取像素失败: ${error.message}`);
                }
            }
        }
    }
    
    return { templatePixels, regionPixels, matchedPixels };
}

function removeOutliers(pixels, threshold) {
    if (pixels.length <= 1) return pixels;
    
    let sumB = 0, sumG = 0, sumR = 0;
    for (const pixel of pixels) {
        sumB += pixel.Item0;
        sumG += pixel.Item1;
        sumR += pixel.Item2;
    }
    const meanB = sumB / pixels.length;
    const meanG = sumG / pixels.length;
    const meanR = sumR / pixels.length;
    
    let sumSqB = 0, sumSqG = 0, sumSqR = 0;
    for (const pixel of pixels) {
        sumSqB += Math.pow(pixel.Item0 - meanB, 2);
        sumSqG += Math.pow(pixel.Item1 - meanG, 2);
        sumSqR += Math.pow(pixel.Item2 - meanR, 2);
    }
    const stdB = Math.sqrt(sumSqB / pixels.length);
    const stdG = Math.sqrt(sumSqG / pixels.length);
    const stdR = Math.sqrt(sumSqR / pixels.length);
    
    const filteredPixels = [];
    for (const pixel of pixels) {
        const bDiff = Math.abs(pixel.Item0 - meanB);
        const gDiff = Math.abs(pixel.Item1 - meanG);
        const rDiff = Math.abs(pixel.Item2 - meanR);
        
        if (bDiff <= threshold * stdB && gDiff <= threshold * stdG && rDiff <= threshold * stdR) {
            filteredPixels.push(pixel);
        }
    }
    
    return filteredPixels.length > 0 ? filteredPixels : pixels;
}

function calculateAverageColor(pixels) {
    if (pixels.length === 0) {
        return { Item0: 0, Item1: 0, Item2: 0 };
    }
    
    let sumB = 0, sumG = 0, sumR = 0;
    for (const pixel of pixels) {
        sumB += pixel.Item0;
        sumG += pixel.Item1;
        sumR += pixel.Item2;
    }
    
    return {
        Item0: Math.round(sumB / pixels.length),
        Item1: Math.round(sumG / pixels.length),
        Item2: Math.round(sumR / pixels.length)
    };
}

function analyzeColorDistribution(pixels) {
    if (pixels.length === 0) {
        return {
            count: 0,
            min: { Item0: 0, Item1: 0, Item2: 0 },
            max: { Item0: 0, Item1: 0, Item2: 0 },
            avg: { Item0: 0, Item1: 0, Item2: 0 },
            std: { Item0: 0, Item1: 0, Item2: 0 }
        };
    }
    
    let minB = 255, minG = 255, minR = 255;
    let maxB = 0, maxG = 0, maxR = 0;
    let sumB = 0, sumG = 0, sumR = 0;
    
    for (const pixel of pixels) {
        minB = Math.min(minB, pixel.Item0);
        minG = Math.min(minG, pixel.Item1);
        minR = Math.min(minR, pixel.Item2);
        
        maxB = Math.max(maxB, pixel.Item0);
        maxG = Math.max(maxG, pixel.Item1);
        maxR = Math.max(maxR, pixel.Item2);
        
        sumB += pixel.Item0;
        sumG += pixel.Item1;
        sumR += pixel.Item2;
    }
    
    const avgB = sumB / pixels.length;
    const avgG = sumG / pixels.length;
    const avgR = sumR / pixels.length;
    
    let sumSqB = 0, sumSqG = 0, sumSqR = 0;
    for (const pixel of pixels) {
        sumSqB += Math.pow(pixel.Item0 - avgB, 2);
        sumSqG += Math.pow(pixel.Item1 - avgG, 2);
        sumSqR += Math.pow(pixel.Item2 - avgR, 2);
    }
    
    const stdB = Math.sqrt(sumSqB / pixels.length);
    const stdG = Math.sqrt(sumSqG / pixels.length);
    const stdR = Math.sqrt(sumSqR / pixels.length);
    
    return {
        count: pixels.length,
        min: { Item0: minB, Item1: minG, Item2: minR },
        max: { Item0: maxB, Item1: maxG, Item2: maxR },
        avg: { Item0: Math.round(avgB), Item1: Math.round(avgG), Item2: Math.round(avgR) },
        std: { Item0: Math.round(stdB), Item1: Math.round(stdG), Item2: Math.round(stdR) }
    };
}

function analyzeRowColumnDifferences(templateMat, regionMat, centerX, centerY, radius, detectRect = null) {
    const templateRows = [];
    const regionRows = [];
    
    for (let y = -radius; y <= radius; y++) {
        const templateRow = [];
        const regionRow = [];
        
        for (let x = -radius; x <= radius; x++) {
            const templateX = Math.floor(templateMat.cols / 2) + x;
            const templateY = Math.floor(templateMat.rows / 2) + y;
            if (templateX >= 0 && templateY >= 0 && templateX < templateMat.cols && templateY < templateMat.rows) {
                try {
                    templateRow.push(templateMat.Get(OpenCvSharp.OpenCvSharp.Vec3b, templateY, templateX));
                } catch (e) {}
            }
            
            const regionX = centerX + x;
            const regionY = centerY + y;
            
            let isInDetectRange = true;
            if (detectRect) {
                if (regionX < detectRect.x || regionX >= detectRect.x + detectRect.width ||
                    regionY < detectRect.y || regionY >= detectRect.y + detectRect.height) {
                    isInDetectRange = false;
                }
            }
            
            if (isInDetectRange && regionX >= 0 && regionY >= 0 && regionX < regionMat.cols && regionY < regionMat.rows) {
                try {
                    regionRow.push(regionMat.Get(OpenCvSharp.OpenCvSharp.Vec3b, regionY, regionX));
                } catch (e) {}
            }
        }
        
        if (templateRow.length > 0 && regionRow.length > 0) {
            templateRows.push(templateRow);
            regionRows.push(regionRow);
        }
    }
    
    const rowDiffs = [];
    for (let i = 0; i < Math.min(templateRows.length, regionRows.length); i++) {
        const templateRow = templateRows[i];
        const regionRow = regionRows[i];
        
        let totalDiff = 0;
        const minLength = Math.min(templateRow.length, regionRow.length);
        
        for (let j = 0; j < minLength; j++) {
            const tPixel = templateRow[j];
            const rPixel = regionRow[j];
            totalDiff += Math.abs(tPixel.Item0 - rPixel.Item0) + 
                        Math.abs(tPixel.Item1 - rPixel.Item1) + 
                        Math.abs(tPixel.Item2 - rPixel.Item2);
        }
        
        rowDiffs.push(totalDiff / minLength);
    }
    
    const colDiffs = [];
    const maxCol = Math.min(
        templateRows[0]?.length || 0,
        regionRows[0]?.length || 0
    );
    
    for (let j = 0; j < maxCol; j++) {
        let totalDiff = 0;
        const minRow = Math.min(templateRows.length, regionRows.length);
        
        for (let i = 0; i < minRow; i++) {
            const tPixel = templateRows[i][j];
            const rPixel = regionRows[i][j];
            totalDiff += Math.abs(tPixel.Item0 - rPixel.Item0) + 
                        Math.abs(tPixel.Item1 - rPixel.Item1) + 
                        Math.abs(tPixel.Item2 - rPixel.Item2);
        }
        
        colDiffs.push(totalDiff / minRow);
    }
    
    return {
        rowDiffs,
        colDiffs,
        avgRowDiff: rowDiffs.length > 0 ? rowDiffs.reduce((a, b) => a + b, 0) / rowDiffs.length : 0,
        avgColDiff: colDiffs.length > 0 ? colDiffs.reduce((a, b) => a + b, 0) / colDiffs.length : 0
    };
}

function getBestRegionPosition(templateMat, regionMat, initialCenterX, initialCenterY, radius, detectRect = null, maxAttempts = 4) {
    const initialDiffs = analyzeRowColumnDifferences(templateMat, regionMat, initialCenterX, initialCenterY, radius, detectRect);
    
    let positions;
    if (initialDiffs.avgColDiff > initialDiffs.avgRowDiff) {
        const leftColDiff = initialDiffs.colDiffs[Math.floor(initialDiffs.colDiffs.length / 2) - 1] || 0;
        const rightColDiff = initialDiffs.colDiffs[Math.floor(initialDiffs.colDiffs.length / 2) + 1] || 0;
        
        if (leftColDiff > rightColDiff) {
            positions = [
                { x: initialCenterX, y: initialCenterY, name: "原始位置" },
                { x: initialCenterX - 1, y: initialCenterY, name: "左移1像素" },
                { x: initialCenterX - 1, y: initialCenterY - 1, name: "左上移1像素" },
                { x: initialCenterX, y: initialCenterY - 1, name: "上移1像素" },
                { x: initialCenterX + 1, y: initialCenterY - 1, name: "右上移1像素" },
                { x: initialCenterX + 1, y: initialCenterY, name: "右移1像素" },
                { x: initialCenterX + 1, y: initialCenterY + 1, name: "右下移1像素" },
                { x: initialCenterX, y: initialCenterY + 1, name: "下移1像素" },
                { x: initialCenterX - 1, y: initialCenterY + 1, name: "左下移1像素" }
            ];
        } else {
            positions = [
                { x: initialCenterX, y: initialCenterY, name: "原始位置" },
                { x: initialCenterX + 1, y: initialCenterY, name: "右移1像素" },
                { x: initialCenterX + 1, y: initialCenterY + 1, name: "右下移1像素" },
                { x: initialCenterX, y: initialCenterY + 1, name: "下移1像素" },
                { x: initialCenterX - 1, y: initialCenterY + 1, name: "左下移1像素" },
                { x: initialCenterX - 1, y: initialCenterY, name: "左移1像素" },
                { x: initialCenterX - 1, y: initialCenterY - 1, name: "左上移1像素" },
                { x: initialCenterX, y: initialCenterY - 1, name: "上移1像素" },
                { x: initialCenterX + 1, y: initialCenterY - 1, name: "右上移1像素" }
            ];
        }
    } else {
        const topRowDiff = initialDiffs.rowDiffs[Math.floor(initialDiffs.rowDiffs.length / 2) - 1] || 0;
        const bottomRowDiff = initialDiffs.rowDiffs[Math.floor(initialDiffs.rowDiffs.length / 2) + 1] || 0;
        
        if (topRowDiff > bottomRowDiff) {
            positions = [
                { x: initialCenterX, y: initialCenterY, name: "原始位置" },
                { x: initialCenterX, y: initialCenterY - 1, name: "上移1像素" },
                { x: initialCenterX + 1, y: initialCenterY - 1, name: "右上移1像素" },
                { x: initialCenterX + 1, y: initialCenterY, name: "右移1像素" },
                { x: initialCenterX + 1, y: initialCenterY + 1, name: "右下移1像素" },
                { x: initialCenterX, y: initialCenterY + 1, name: "下移1像素" },
                { x: initialCenterX - 1, y: initialCenterY + 1, name: "左下移1像素" },
                { x: initialCenterX - 1, y: initialCenterY, name: "左移1像素" },
                { x: initialCenterX - 1, y: initialCenterY - 1, name: "左上移1像素" }
            ];
        } else {
            positions = [
                { x: initialCenterX, y: initialCenterY, name: "原始位置" },
                { x: initialCenterX, y: initialCenterY + 1, name: "下移1像素" },
                { x: initialCenterX - 1, y: initialCenterY + 1, name: "左下移1像素" },
                { x: initialCenterX - 1, y: initialCenterY, name: "左移1像素" },
                { x: initialCenterX - 1, y: initialCenterY - 1, name: "左上移1像素" },
                { x: initialCenterX, y: initialCenterY - 1, name: "上移1像素" },
                { x: initialCenterX + 1, y: initialCenterY - 1, name: "右上移1像素" },
                { x: initialCenterX + 1, y: initialCenterY, name: "右移1像素" },
                { x: initialCenterX + 1, y: initialCenterY + 1, name: "右下移1像素" }
            ];
        }
    }
    
    let bestPosition = positions[0];
    let bestDiff = Infinity;
    
    const positionDiffs = [];
    
    for (const pos of positions) {
        const diffs = analyzeRowColumnDifferences(templateMat, regionMat, pos.x, pos.y, radius, detectRect);
        const totalDiff = diffs.avgRowDiff + diffs.avgColDiff;
        positionDiffs.push({ name: pos.name, diff: totalDiff });
        
        if (totalDiff < bestDiff) {
            bestDiff = totalDiff;
            bestPosition = pos;
        }
    }
    
    // log.debug(`位置调整分析: 原始位置行列差异 - 行: ${Math.round(initialDiffs.avgRowDiff)}, 列: ${Math.round(initialDiffs.avgColDiff)}`);
    // for (const pd of positionDiffs) {
    //     log.debug(`  ${pd.name}: 总差异 = ${Math.round(pd.diff)}`);
    // }
    
    return { bestPosition, bestDiff };
}