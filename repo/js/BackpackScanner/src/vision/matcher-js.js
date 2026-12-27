import { dot, downGray10From30, downGray30, normalizeVector } from "./features.js";

// 固定容量插入粗筛，最后只计算前八个候选的完整 NCC。
export function matchJs(bgr, templates) {
    const gray = downGray30(bgr);
    const coarse = normalizeVector(downGray10From30(gray));
    const fine = normalizeVector(gray);
    const top = [], capacity = 8;
    for (const template of templates) {
        const score = dot(coarse, template.coarse);
        let pos = top.length;
        if (pos === capacity && score <= top[pos - 1].coarseScore) continue;
        if (pos === capacity) pos--;
        while (pos > 0 && score > top[pos - 1].coarseScore) {
            top[pos] = top[pos - 1];
            pos--;
        }
        top[pos] = { template, coarseScore: score };
    }
    let best = null, second = null;
    for (const candidate of top) {
        const scored = { ...candidate, score: dot(fine, candidate.template.fine) };
        if (!best || scored.score > best.score) { second = best; best = scored; }
        else if (!second || scored.score > second.score) second = scored;
    }
    if (!best) return null;
    return {
        name: best.template.name, score: best.score, coarseScore: best.coarseScore, fingerprint: coarse,
        secondName: second?.template.name ?? null, secondScore: second?.score ?? null,
        margin: second ? best.score - second.score : null
    };
}
