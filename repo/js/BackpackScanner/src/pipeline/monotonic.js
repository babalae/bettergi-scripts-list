import { trustedName, trustedCount } from "./dedupe.js";

// 从页首连续覆盖到可靠的序号前沿，预留之后的若干实物格作为缓冲。
export function monotonicFrontier(cells, orderOf, { ordered, startedAtTop, continuous, unconfirmedTruncation, buffer = 2 } = {}) {
    if (!ordered || !startedAtTop || !continuous || unconfirmedTruncation || !Number.isInteger(buffer) || buffer < 1) return null;
    const orders = [];
    for (const cell of cells) {
        if (cell.method === "empty") continue;
        if (!trustedName(cell)) return null;
        const order = orderOf(cell.name);
        if (!Number.isInteger(order) || order <= (orders[orders.length - 1] ?? 0)) return null;
        orders.push(order);
    }
    return orders.length > buffer ? orders[orders.length - buffer] : null;
}

export function evaluateEarlyStop(cells, targets, orderOf, options = {}) {
    const frontier = monotonicFrontier(cells, orderOf, options);
    const unique = new Set(targets), hits = new Map(), absent = new Set();
    for (const cell of cells) {
        if (!unique.has(cell.name)) continue;
        if (!hits.has(cell.name)) hits.set(cell.name, []);
        hits.get(cell.name).push(cell);
    }
    let resolved = 0;
    for (const name of unique) {
        const seen = hits.get(name) || [];
        if (seen.length === 1 && trustedName(seen[0]) && (!options.requireTrustedCount || trustedCount(seen[0]))) {
            resolved++;
        } else if (!seen.length && frontier !== null && Number.isInteger(orderOf(name)) && orderOf(name) < frontier) {
            absent.add(name);
            resolved++;
        }
    }
    return { stop: unique.size > 0 && resolved === unique.size, absent, frontier };
}
