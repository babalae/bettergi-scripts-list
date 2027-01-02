// 测量 V8/Node 事件循环 setTimeout 与 Atomics.wait 的调度偏差；只输出 JSON，不写文件。
// 用法: node tools/measure-scheduler.mjs [--samples=50]
const args = new Map(process.argv.slice(2).map((arg) => { const [k, v] = arg.replace(/^--/, '').split('='); return [k, v ?? 'true']; }));
const samples = Number(args.get('samples') || 50);
const asyncIntervals = [1, 5, 10, 25, 30, 50, 100];
const syncIntervals = [10, 30, 50];
const chainPlan = [{ interval: 10, count: 100 }, { interval: 30, count: 60 }];
const now = () => Number(process.hrtime.bigint()) / 1e6;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function stats(errors, target, actuals) {
    const sorted = [...errors].sort((a, b) => a - b);
    const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))];
    const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
    const variance = errors.reduce((a, b) => a + (b - mean) ** 2, 0) / errors.length;
    return {
        targetMs: target,
        samples: errors.length,
        meanActualMs: Number((actuals.reduce((a, b) => a + b, 0) / actuals.length).toFixed(3)),
        meanErrorMs: Number(mean.toFixed(3)),
        medianErrorMs: Number(pick(0.5).toFixed(3)),
        stdMs: Number(Math.sqrt(variance).toFixed(3)),
        p95ErrorMs: Number(pick(0.95).toFixed(3)),
        p99ErrorMs: Number(pick(0.99).toFixed(3)),
        minErrorMs: Number(Math.min(...errors).toFixed(3)),
        maxErrorMs: Number(Math.max(...errors).toFixed(3)),
        earlyRate: Number((errors.filter((e) => e < 0).length / errors.length).toFixed(3)),
        driftPer1000CallsMs: Number((mean * 1000).toFixed(1)),
    };
}

async function measureAsync(target) {
    for (let i = 0; i < 8; i += 1) await pause(target);
    const errors = [];
    const actuals = [];
    for (let i = 0; i < samples; i += 1) {
        const start = now();
        await pause(target);
        const actual = now() - start;
        actuals.push(actual);
        errors.push(actual - target);
    }
    return stats(errors, target, actuals);
}

function measureSync(target) {
    const buffer = new SharedArrayBuffer(4);
    const view = new Int32Array(buffer);
    const wait = (ms) => Atomics.wait(view, 0, 0, ms);
    for (let i = 0; i < 5; i += 1) wait(target);
    const errors = [];
    const actuals = [];
    for (let i = 0; i < Math.max(10, Math.floor(samples / 2)); i += 1) {
        const start = now();
        wait(target);
        const actual = now() - start;
        actuals.push(actual);
        errors.push(actual - target);
    }
    return stats(errors, target, actuals);
}

async function measureChain(interval, count) {
    const errors = [];
    const actuals = [];
    const startAll = now();
    for (let i = 0; i < count; i += 1) {
        const start = now();
        await pause(interval);
        const actual = now() - start;
        actuals.push(actual);
        errors.push(actual - interval);
    }
    const total = now() - startAll;
    return {
        ...stats(errors, interval, actuals),
        calls: count,
        targetTotalMs: interval * count,
        actualTotalMs: Number(total.toFixed(1)),
        cumulativeDriftMs: Number((total - interval * count).toFixed(1)),
        cumulativeDriftPerMinuteMs: Number((((total - interval * count) / total) * 60000).toFixed(1)),
    };
}

const result = {
    runtime: { node: process.version, platform: process.platform, arch: process.arch, v8: process.versions.v8 },
    method: {
        clock: 'process.hrtime.bigint()',
        async: 'setTimeout(resolve, target) awaited sequentially',
        sync: 'Atomics.wait on a dummy SharedArrayBuffer (proxy for native sleep)',
        warmup: '8 async / 5 sync calls per interval excluded',
        samples,
    },
    async: await Promise.all(asyncIntervals.map((ms) => measureAsync(ms))),
    nativeWaitProxy: syncIntervals.map(measureSync),
    chains: [],
};
for (const item of chainPlan) result.chains.push(await measureChain(item.interval, item.count));
console.log(JSON.stringify(result, null, 2));
