/**
 * 合成台平衡（怪物材料）
 *
 * 目标：把二星怪物材料按 3:1 转成三星、再把三星按 3:1 转成四星，
 * 避免 90+ 怪物大量掉落的二星材料先撞 9999 上限。
 *
 * 重要：三档目标必须分开。旧版「三级共用一个 TargetCount」在
 * 二星 9999 / 三星 2667 / 四星 667、T=1000 时算出的 doMed=0，
 * 二星根本不会被消耗，不能解决二星溢出的问题。
 *
 * 本模块只负责计算和执行，不负责寻路、不负责扫描背包。
 * 数量由 main.js 的 BGI 本体扫描结果传入。
 */
var Alchemy = (function () {
    var CATEGORY = "角色与武器培养素材";
    var COUNTRY = "璃月";

    function intValue(v, def) {
        var n = parseInt(v, 10);
        if (isNaN(n)) return def;
        return n;
    }

    function clampTarget(v, def) {
        var n = intValue(v, def);
        if (n < 0) n = 0;
        if (n > 9999) n = 9999;
        return n;
    }

    function normalizeOptions(opts) {
        opts = opts || {};
        return {
            lowKeep: clampTarget(opts.lowKeep, 3000),
            midKeep: clampTarget(opts.midKeep, 2000),
            highKeep: clampTarget(opts.highKeep, 2000)
        };
    }

    /**
     * 从 monster_drops.json 里收集去重后的三级材料组合。
     * @returns [{monster, low, med, high}]
     */
    function materialTriples(dropTable) {
        var out = [];
        var seen = {};
        if (!dropTable || typeof dropTable !== "object") return out;
        for (var monster in dropTable) {
            if (!dropTable.hasOwnProperty(monster)) continue;
            if (!monster || monster.charAt(0) === "_") continue;
            var mats = dropTable[monster];
            if (!mats || typeof mats.length !== "number" || mats.length < 3) continue;
            var low = String(mats[0] || "").trim();
            var med = String(mats[1] || "").trim();
            var high = String(mats[2] || "").trim();
            if (!low || !med || !high) continue;
            var key = low + "|" + med + "|" + high;
            if (seen[key]) continue;
            seen[key] = true;
            out.push({ monster: monster, low: low, med: med, high: high });
        }
        return out;
    }

    /**
     * 计算合成计划。
     * counts: {材料名: 数量}；missing/uncounted 的物品不要传进来。
     * 返回 { items, skipped, totalOps, options }
     * items 里每项包含 L/M/H（合成后预测）和 ops（实际要执行的合成）。
     */
    function buildPlan(dropTable, counts, opts) {
        var options = normalizeOptions(opts);
        var triples = materialTriples(dropTable);
        var items = [];
        var skipped = [];
        var totalOps = 0;

        for (var i = 0; i < triples.length; i++) {
            var t = triples[i];
            if (!counts || !counts.hasOwnProperty(t.low) || !counts.hasOwnProperty(t.med) || !counts.hasOwnProperty(t.high)) {
                skipped.push({ monster: t.monster, reason: "三档材料没有全部读到数量" });
                continue;
            }

            var L0 = intValue(counts[t.low], 0);
            var M0 = intValue(counts[t.med], 0);
            var H0 = intValue(counts[t.high], 0);

            // 常规顺序：先压二星，再用三星富余补四星。
            // 例外：三星已经接近 9999，二星再转三星会溢出时，
            // 先把三星富余合成四星腾出空间，再压二星，最后再补一次四星。
            var lowCraft = Math.floor(Math.max(0, L0 - options.lowKeep) / 3);
            var highCraft1 = 0;
            var M1 = M0;
            var H1 = H0;
            if (M0 + lowCraft > 9999) {
                highCraft1 = Math.min(
                    Math.max(0, options.highKeep - H0),
                    Math.floor(Math.max(0, M0 - options.midKeep) / 3)
                );
                M1 = M0 - highCraft1 * 3;
                H1 = H0 + highCraft1;
            }

            lowCraft = Math.min(lowCraft, Math.max(0, 9999 - M1));
            var L2 = L0 - lowCraft * 3;
            var M2 = M1 + lowCraft;

            // 第二步：用三星富余补四星，三星至少留 midKeep。
            var highGap = Math.max(0, options.highKeep - H1);
            var highCraft2 = Math.min(highGap, Math.floor(Math.max(0, M2 - options.midKeep) / 3));

            var M3 = M2 - highCraft2 * 3;
            var H3 = H1 + highCraft2;
            var highCraft = highCraft1 + highCraft2;

            var ops = [];
            if (highCraft1 > 0) {
                ops.push({ stage: 0, material: t.high, count: highCraft1, from: t.med });
            }
            if (lowCraft > 0) {
                ops.push({ stage: 1, material: t.med, count: lowCraft, from: t.low });
            }
            if (highCraft2 > 0) {
                ops.push({ stage: 2, material: t.high, count: highCraft2, from: t.med });
            }
            totalOps += ops.length;

            items.push({
                monster: t.monster,
                low: t.low,
                med: t.med,
                high: t.high,
                L0: L0, M0: M0, H0: H0,
                L: L2, M: M3, H: H3,
                lowCraft: lowCraft,
                highCraft: highCraft,
                highCraft1: highCraft1,
                highCraft2: highCraft2,
                ops: ops
            });
        }

        return { items: items, skipped: skipped, totalOps: totalOps, options: options };
    }

    /** 把预测数量写回 counts（用于路线上限判断/背包清单） */
    function applyProjection(counts, plan) {
        if (!counts || !plan || !plan.items) return;
        for (var i = 0; i < plan.items.length; i++) {
            var it = plan.items[i];
            counts[it.low] = it.L;
            counts[it.med] = it.M;
            counts[it.high] = it.H;
        }
    }

    /** 把同一种产物的合成操作合并，避免重复点合成 */
    function flattenOps(plan) {
        var out = [];
        var idx = {};
        if (!plan || !plan.items) return out;
        for (var i = 0; i < plan.items.length; i++) {
            var ops = plan.items[i].ops || [];
            for (var j = 0; j < ops.length; j++) {
                var op = ops[j];
                var key = op.stage + "|" + op.material;
                if (idx.hasOwnProperty(key)) {
                    out[idx[key]].count += op.count;
                } else {
                    idx[key] = out.length;
                    out.push({ stage: op.stage, material: op.material, count: op.count, from: op.from });
                }
            }
        }
        // 先二星→三星，再三→四
        out.sort(function (a, b) { return a.stage - b.stage; });
        return out;
    }

    function resultValue(res, names) {
        if (!res) return undefined;
        for (var i = 0; i < names.length; i++) {
            if (res[names[i]] !== undefined && res[names[i]] !== null) return res[names[i]];
        }
        return undefined;
    }

    /**
     * 执行合成计划。
     * 返回 { ok, total, executed, failed, error }
     */
    async function execute(plan) {
        var ops = flattenOps(plan);
        var total = 0;
        for (var i = 0; i < ops.length; i++) total += ops[i].count;

        if (ops.length === 0) {
            log.info("[合成台] 没有需要执行的合成");
            return { ok: true, total: 0, executed: 0, failed: 0 };
        }

        log.info("[合成台] 计划：{0} 组操作，共 {1} 次 3:1 合成", ops.length, total);
        for (var pi = 0; pi < ops.length; pi++) {
            log.info("[合成台]   {0} × {1}（由 {2} 合成）", ops[pi].material, ops[pi].count, ops[pi].from);
        }

        if (typeof genshin === "undefined" || !genshin) {
            log.error("[合成台] 当前环境没有 genshin 对象，跳过合成");
            return { ok: false, total: total, executed: 0, failed: ops.length, error: "no genshin" };
        }
        if (typeof genshin.goToCraftingBench !== "function") {
            log.error("[合成台] 当前 BGI 版本没有 genshin.goToCraftingBench，跳过合成");
            return { ok: false, total: total, executed: 0, failed: ops.length, error: "no goToCraftingBench" };
        }
        if (typeof genshin.craftMaterial !== "function") {
            log.error("[合成台] 当前 BGI 版本没有 genshin.craftMaterial，跳过合成");
            return { ok: false, total: total, executed: 0, failed: ops.length, error: "no craftMaterial" };
        }

        var executed = 0;
        var failed = 0;
        var entered = false;
        try {
            log.info("[合成台] 前往{0}合成台…", COUNTRY);
            await genshin.goToCraftingBench(COUNTRY);
            await sleep(1500);
            entered = true;
        } catch (eEnter) {
            log.error("[合成台] 前往合成台失败：{0}", String(eEnter));
            return { ok: false, total: total, executed: 0, failed: ops.length, error: String(eEnter) };
        }

        for (var oi = 0; oi < ops.length; oi++) {
            var op = ops[oi];
            if (!op.count || op.count <= 0) continue;
            try {
                log.info("[合成台] 合成 {0} × {1} …", op.material, op.count);
                var res = await genshin.craftMaterial(op.material, op.count, CATEGORY);
                var success = resultValue(res, ["Success", "success"]);
                if (success === false) {
                    failed++;
                    log.warn("[合成台] {0} × {1} 返回失败", op.material, op.count);
                } else {
                    executed++;
                    var actual = resultValue(res, ["ActualQuantity", "actualQuantity"]);
                    if (actual !== undefined) {
                        log.info("[合成台] {0} 完成，实际设置数量 {1}", op.material, actual);
                    } else {
                        log.info("[合成台] {0} 完成", op.material);
                    }
                }
            } catch (eCraft) {
                failed++;
                log.error("[合成台] {0} × {1} 合成失败：{2}", op.material, op.count, String(eCraft));
            }
        }

        try {
            await genshin.returnMainUi();
        } catch (eBack) {
            log.warn("[合成台] 返回主界面失败：{0}", String(eBack));
        }

        log.info("[合成台] 结束：成功 {0} 组，失败 {1} 组", executed, failed);
        return { ok: failed === 0, total: total, executed: executed, failed: failed, entered: entered };
    }

    return {
        materialTriples: materialTriples,
        buildPlan: buildPlan,
        applyProjection: applyProjection,
        flattenOps: flattenOps,
        execute: execute
    };
})();

