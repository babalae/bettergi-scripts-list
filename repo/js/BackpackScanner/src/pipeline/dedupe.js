import { dot } from "../vision/features.js";

export function trustedCount(cell) {
    return cell?.countOk === true && cell.countAmbiguous !== true && Number.isSafeInteger(cell.count) && cell.count >= 0;
}
export function trustedName(cell) {
    return !!cell?.name && !cell.uncertain;
}

function rowsOf({ cells }) {
    const rows = new Map();
    for (const cell of cells) {
        if (!rows.has(cell.row)) rows.set(cell.row, new Map());
        rows.get(cell.row).set(cell.col, cell);
    }
    return [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => row);
}

// 匹配上屏后缀与下屏前缀。可信公共列锚定整行，允许同一物理格的识别证据变化。
function matchingRow(a, b, ordered) {
    let anchors = 0, comparable = 0, disagreements = 0, weakConflicts = 0;
    for (const col of new Set([...a.keys(), ...b.keys()])) {
        const x = a.get(col), y = b.get(col);
        if (x?.method === "empty" && y?.name || y?.method === "empty" && x?.name) return false;
        if (!x?.name && !y?.name) continue;
        comparable++;
        if (x?.name && x.name === y?.name) {
            if (trustedName(x) || trustedName(y)) anchors++;
            if (trustedCount(x) && trustedCount(y) && x.count !== y.count) weakConflicts++;
            continue;
        }
        const visualMatch = x?.fingerprint && y?.fingerprint && dot(x.fingerprint, y.fingerprint) >= 0.97;
        if (trustedName(x) && trustedName(y) && !visualMatch) return false;
        disagreements++;
        if (!visualMatch) weakConflicts++;
    }
    if (comparable === 1) return anchors === 1 && disagreements === 0 && weakConflicts === 0
        && (ordered || [...a.values()].some(x => {
            const y = b.get(x.col);
            return x.name && x.name === y?.name && (trustedCount(x) && trustedCount(y) && x.count === y.count
                || x.fingerprint && y.fingerprint && dot(x.fingerprint, y.fingerprint) >= 0.97);
        }));
    return anchors >= 2 && anchors >= disagreements && weakConflicts < anchors;
}

function confidence(cell) {
    return (trustedName(cell) ? 4 : cell.name ? 2 : 0) + (trustedCount(cell) ? 1 : 0);
}

function prefer(a, b) {
    if (!a) return b;
    const diff = confidence(b) - confidence(a);
    const chosen = diff > 0 || (diff === 0 && (b.score ?? -1) > (a.score ?? -1)) ? b : a;
    // 始终保留首次观测槽位，避免后屏行号改变物理排序。
    return { ...chosen, screen: a.screen, row: a.row, col: a.col, y0: a.y0 };
}

export function dedupeScreens(screens, { ordered = false, orderOf = () => undefined } = {}) {
    const physical = [], overlaps = [], warnings = [];
    let previous = [], previousIndex = null;
    for (const screen of screens) {
        const next = rowsOf(screen);
        let overlap = 0;
        if (previousIndex !== null && screen.screenIndex === previousIndex + 1) {
            const visual = Number.isSafeInteger(screen.overlapRows) ? screen.overlapRows : 0;
            for (let k = Math.min(previous.length, next.length); k > 0; k--) {
                if (k === visual || next.slice(0, k).every((row, i) => matchingRow(previous[previous.length - k + i], row, ordered))) {
                    overlap = k;
                    break;
                }
            }
        }
        for (let i = 0; i < overlap; i++) {
            const row = previous[previous.length - overlap + i];
            for (const [col, cell] of next[i]) row.set(col, prefer(row.get(col), cell));
            next[i] = row;
        }
        if (overlap) overlaps.push({ screen: screen.screenIndex, rows: overlap });
        physical.push(...next.slice(overlap));
        previous = next;
        previousIndex = screen.screenIndex;
    }
    const cells = physical.flatMap(row => [...row.values()].sort((a, b) => a.col - b.col));
    if (ordered) {
        let last;
        for (const cell of cells) {
            if (!trustedName(cell)) continue;
            const order = orderOf(cell.name);
            if (!Number.isInteger(order)) continue;
            if (last && order <= last.order) warnings.push("单调序异常：" + last.name + " → " + cell.name);
            last = { name: cell.name, order };
        }
    }
    return { cells, overlaps, warnings };
}
