import { readPixel } from "../vision/grid.js";

const TABS = Object.freeze(["武器", "圣遗物", "养成道具", "食物", "材料", "小道具", "任务", "贵重道具", "摆设"]);
const UI = Object.freeze({
    bag: Object.freeze({ x: 45, y: 20, w: 62, h: 56 }),
    expire: Object.freeze({ x: 789, y: 735, w: 43, h: 43 }),
    active: Object.freeze({ x: 140, y: 33, w: 102, h: 28 }),
    strip: Object.freeze({ x: 550, y: 10, w: 829, h: 75 })
});

export function createBagNavigation(adapter) {
    const { sleep, checkCancelled } = adapter;
    async function moveSafe(lastCol, { click = false } = {}) {
        checkCancelled();
        // 默认停在更宽的左侧列间隙，刚点过左侧卡牌才移到右侧间隙。
        const x = lastCol <= 3 ? 1130 : 250, y = 546;
        if (click) adapter.click(x, y);
        else adapter.moveMouseTo(x, y);
        await sleep(80);
    }
    const locate = (frame, path, roi, threshold, mode) => adapter.locate(frame, "ui/" + path, roi, threshold, mode);
    const bagOpen = frame => !!locate(frame, "backpack.png", UI.bag, 0.90);

    async function clickHit(hit, delay) {
        checkCancelled();
        adapter.click(Math.round(hit.x + hit.w / 2), Math.round(hit.y + hit.h / 2));
        await sleep(delay);
    }

    async function open({ reuseBag = false } = {}) {
        if (reuseBag) {
            await moveSafe();
            if (await adapter.withFrame(bagOpen)) return { reused: true };
        }
        for (let attempt = 0; attempt < 2; attempt++) {
            checkCancelled();
            await adapter.returnMainUi();
            await sleep(350);
            adapter.keyPress("B");
            await sleep(350);
            // B 会把鼠标放在中央，第一次找背包和过期弹窗前便已移开。
            await moveSafe();
            for (let i = 0; i < 8; i++) {
                const state = await adapter.withFrame(frame => {
                    const expired = locate(frame, "expire.png", UI.expire, 0.90);
                    return { expired, opened: !expired && bagOpen(frame) };
                });
                if (state.expired) {
                    await clickHit(state.expired, 300);
                    await moveSafe();
                } else if (state.opened) return { reused: false };
                else await sleep(70);
            }
        }
        throw Error("背包打开确认失败");
    }

    function activeTab(frame) {
        let best = null;
        for (const tab of TABS) {
            const hit = locate(frame, "tab1/" + tab + ".png", UI.active, 0.90, "CCorrNormed");
            if (hit && (!best || hit.score > best.score)) best = { tab, score: hit.score };
        }
        return best?.tab ?? null;
    }

    async function detect() {
        for (let i = 0; i < 5; i++) {
            const active = await adapter.withFrame(activeTab);
            if (active) return active;
            await sleep(50);
        }
        return null;
    }
    async function verify(tab) {
        for (let i = 0; i < 4; i++) {
            const active = await adapter.withFrame(activeTab);
            if (active === tab) return true;
            await sleep(50);
        }
        return false;
    }

    async function switchTab(tab) {
        const initial = await detect();
        if (initial === tab) { await moveSafe(); return { same: true }; }
        const hit = await adapter.withFrame(frame => locate(frame, "tab2/" + tab + ".png", UI.strip, 0.80));
        if (hit) {
            await clickHit(hit, 50);
            await moveSafe();
            if (await verify(tab)) return { same: false };
        }
        const current = await detect();
        if (!current) throw Error("无法识别活动页签");
        const right = (TABS.indexOf(tab) - TABS.indexOf(current) + TABS.length) % TABS.length;
        const left = (TABS.length - right) % TABS.length;
        const steps = Math.min(left, right), key = left < right ? "Q" : "E";
        for (let i = 0; i < steps; i++) {
            checkCancelled();
            adapter.keyPress(key);
            await sleep(55);
        }
        await moveSafe();
        if (!await verify(tab)) throw Error("切换页签后复核失败：" + tab);
        return { same: false };
    }

    async function clearFoodFilter() {
        for (let i = 0; i < 4; i++) {
            const filtered = await adapter.withFrame(frame => {
                frame.cacheRect?.({ x: 177, y: 1023, w: 1, h: 6 });
                const colors = [1023, 1028].map(y => readPixel(frame, 177, y));
                if (!colors.every(Boolean)) throw Error("食物筛选状态读色失败");
                return colors.every(p => [85, 66, 59].every((v, k) => Math.abs(v - p[k]) <= frame.colorTol));
            });
            if (!filtered) return;
            if (i === 3) break;
            adapter.click(177, 1023);
            await sleep(75);
            await moveSafe();
        }
        throw Error("食物筛选未能清除");
    }

    async function dragBottom() {
        checkCancelled();
        adapter.moveMouseTo(1288, 930);
        await sleep(35);
        adapter.leftButtonDown();
        try {
            await sleep(35);
            for (let y = 935; y <= 955; y += 5) {
                checkCancelled();
                adapter.moveMouseTo(1288, y);
                await sleep(35);
            }
        } finally { adapter.leftButtonUp(); }
        await sleep(35);
        await moveSafe();
    }

    async function dragTop() {
        checkCancelled();
        adapter.moveMouseTo(1288, 130);
        await sleep(35);
        adapter.leftButtonDown();
        try {
            await sleep(35);
            for (let y = 125; y >= 115; y -= 5) {
                checkCancelled();
                adapter.moveMouseTo(1288, y);
                await sleep(35);
            }
        } finally { adapter.leftButtonUp(); }
        await sleep(35);
        await moveSafe();
    }

    async function close() {
        checkCancelled();
        adapter.keyPress("VK_ESCAPE");
        await sleep(300);
    }
    return { open, switchTab, clearFoodFilter, dragBottom, dragTop, moveSafe, close };
}
