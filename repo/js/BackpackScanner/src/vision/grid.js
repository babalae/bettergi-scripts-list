import { BASE_WIDTH, BASE_HEIGHT, GRID } from "../config.js";

// 统一输入为 1080p 逻辑像素。宿主可直接提供逻辑坐标的取色与裁图。
export function createFrame(image, { colorTol = image.width === BASE_WIDTH && image.height === BASE_HEIGHT ? 0 : 4 } = {}) {
    const { width, height, data } = image;
    if (!data || data.length !== width * height * 3 || width < 2 || height < 2) throw Error("帧须为 BGR");
    const scaled = width !== BASE_WIDTH || height !== BASE_HEIGHT;
    const pixel = (x, y) => {
        if (x < 0 || x >= BASE_WIDTH || y < 0 || y >= BASE_HEIGHT) return null;
        if (!scaled) {
            const i = (y * width + x) * 3;
            return [data[i], data[i + 1], data[i + 2]];
        }
        const sx = Math.max(0, Math.min(width - 1, (x + 0.5) * width / BASE_WIDTH - 0.5));
        const sy = Math.max(0, Math.min(height - 1, (y + 0.5) * height / BASE_HEIGHT - 0.5));
        const ax = Math.floor(sx), ay = Math.floor(sy);
        const bx = Math.min(ax + 1, width - 1), by = Math.min(ay + 1, height - 1);
        const fx = sx - ax, fy = sy - ay;
        const out = [];
        for (let c = 0; c < 3; c++) {
            const a = data[(ay * width + ax) * 3 + c] * (1 - fx) + data[(ay * width + bx) * 3 + c] * fx;
            const b = data[(by * width + ax) * 3 + c] * (1 - fx) + data[(by * width + bx) * 3 + c] * fx;
            out.push(Math.round(a * (1 - fy) + b * fy));
        }
        return out;
    };
    const crop = ({ x, y, w, h }) => {
        if (x < 0 || y < 0 || x + w > BASE_WIDTH || y + h > BASE_HEIGHT || w <= 0 || h <= 0) return null;
        const out = new Uint8Array(w * h * 3);
        for (let dy = 0; dy < h; dy++) {
            const offset = dy * w * 3;
            if (!scaled) {
                const i = ((y + dy) * width + x) * 3;
                out.set(data.subarray(i, i + w * 3), offset);
            } else for (let dx = 0; dx < w; dx++) out.set(pixel(x + dx, y + dy), offset + dx * 3);
        }
        return out;
    };
    return { pixel, crop, colorTol };
}

// 保留读色失败证据，允许宿主适配器返回 null 或抛出取色异常。
export function readPixel(frame, x, y) {
    try {
        const p = frame.pixel(x, y);
        return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]) ? p : null;
    } catch {
        return null;
    }
}

function tolerance(frame) {
    return Math.max(0, Math.min(4, frame.colorTol || 0));
}
function hit(pixel, tol) {
    return pixel && GRID.color.every((value, i) => Math.abs(value - pixel[i]) <= tol);
}

// 连续名牌色用于锁定行。只补回紧邻色带、被重采样轻微削弱的首像素。
function recoverEdge(frame, x, start, tol) {
    if (tol && start > GRID.scanY0 && hit(readPixel(frame, x, start - 1), 2 * tol)) return start - 1;
    return start;
}

function scanColumnZones(frame, x, tol) {
    frame.cacheRect?.({ x, y: GRID.scanY0 - 1, w: 1, h: GRID.scanY1 - GRID.scanY0 + 2 });
    const zones = [];
    let start = null;
    const clipped = hit(readPixel(frame, x, GRID.scanY0 - 1), tol);
    for (let y = GRID.scanY0; y <= GRID.scanY1 + 1; y++) {
        if (y <= GRID.scanY1 && hit(readPixel(frame, x, y), tol)) {
            if (start === null) start = y;
        } else if (start !== null) {
            if (!(start === GRID.scanY0 && clipped) && y - start >= GRID.minZoneLen) {
                const y0 = recoverEdge(frame, x, start, tol);
                zones.push({ y0, y1: y - 1, len: y - y0 });
            }
            start = null;
        }
    }
    return zones;
}

export function findZones(frame) {
    const tol = tolerance(frame);
    const zones = scanColumnZones(frame, GRID.probeX, tol);
    if (!zones.length) return zones;
    // 若第 1 列单格因聚焦放大导致白条顶边下移 1–5px，则借用同排第 2 列未放大基准 y0，避免整行裁偏。
    const col2 = scanColumnZones(frame, GRID.columns[1] + 9, tol);
    return zones.map(z => {
        const peer = col2.find(p => p.y0 < z.y0 && z.y0 - p.y0 <= 5);
        return peer ? { ...peer } : z;
    });
}

export function rowOccupancy(frame, y0) {
    const tol = tolerance(frame);
    return GRID.columns.map((x, i) => {
        const bgr = readPixel(frame, x + 9, y0);
        const inside = !hit(bgr, tol) ? readPixel(frame, x + 9, y0 + 5) : bgr;
        const occupied = !bgr || !inside ? null : !!(hit(bgr, tol) || hit(inside, tol));
        return { col: i + 1, occupied, bgr, state: occupied === null ? "read_error" : occupied ? "occupied" : "empty" };
    });
}

export function cellRects(y0) {
    return GRID.columns.map((colL, i) => ({
        col: i + 1, colL, centerX: colL + 61,
        tpl: { x: colL + 31, y: y0 - 84, w: 60, h: 60 },
        digit: { x: colL + 25, y: y0 + 3, w: 73, h: 20 }
    }));
}
