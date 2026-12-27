(async function () {
    setGameMetrics(1920, 1080, 1);

    const gadgetName = settings.gadgetName || "化种匣";
    const gadgetRo = RecognitionObject.TemplateMatch(
        file.ReadImageMatSync(`assets/RecognitionObject/${gadgetName}.png`),
        106,
        110,
        1171,
        845
    );

    function readActionText() {
        const frame = captureGameRegion();
        const result = frame.find(RecognitionObject.ocr(1600, 965, 260, 90));
        const text = result.text || "";
        frame.dispose();
        return text;
    }

    async function waitForActionText() {
        let actionText = "";
        for (let attempt = 0; attempt < 6; attempt++) {
            actionText = readActionText();
            if (actionText.includes("替换") || actionText.includes("装备") || actionText.includes("卸下")) {
                return actionText;
            }
            await sleep(300);
        }
        return actionText;
    }

    async function scrollToNextPage() {
        for (let round = 0; round < 3; round++) {
            verticalScroll(-2);
            await sleep(40);
        }
        await sleep(300);
        for (let round = 0; round < 32; round++) {
            verticalScroll(-2);
            await sleep(40);
        }
        await sleep(300);
    }

    async function waitPostClickState() {
        let state = { stillInBag: false, text: "" };
        for (let attempt = 0; attempt < 4; attempt++) {
            const frame = captureGameRegion();
            const stillInBag = frame.find(gadgetRo).isExist();
            const ocrResult = frame.find(RecognitionObject.ocr(1600, 965, 260, 90));
            const text = ocrResult.text || "";
            frame.dispose();
            state = { stillInBag, text };
            if (!stillInBag || text.includes("卸下") || text.includes("替换") || text.includes("装备")) {
                return state;
            }
            await sleep(250);
        }
        return state;
    }

    async function confirmEquipClicked() {
        await sleep(1000);
        let state = await waitPostClickState();
        if (state.stillInBag && (state.text.includes("替换") || state.text.includes("装备"))) {
            const latestText = readActionText();
            if (latestText.includes("替换") || latestText.includes("装备")) {
                log.warn(`小道具按钮仍为 ${latestText}，补点一次装备`);
                click(1730, 1010);
                await sleep(1000);
            }
            state = await waitPostClickState();
        }
        if (!state.stillInBag && !state.text.includes("替换") && !state.text.includes("装备")) {
            log.info("已自动退出背包，装备生效");
            return true;
        }
        if (state.text.includes("卸下")) {
            log.info(`装备状态确认：${state.text}`);
            return true;
        }
        log.warn(`未能确认装备状态：${state.text}`);
        return false;
    }

    async function findAndEquip() {
        const frame = captureGameRegion();
        const result = frame.find(gadgetRo);
        const found = result.isExist();
        if (found) {
            result.click();
        }
        frame.dispose();
        if (!found) {
            return { found: false, equipped: false };
        }

        log.info(`找到小道具：${gadgetName}`);
        await sleep(500);
        const actionText = await waitForActionText();
        if (actionText.includes("卸下")) {
            log.info(`小道具已经装备：${gadgetName}`);
            return { found: true, equipped: true };
        }
        if (actionText.includes("替换") || actionText.includes("装备")) {
            log.info(`小道具按钮状态：${actionText}`);
            click(1730, 1010);
            return { found: true, equipped: await confirmEquipClicked() };
        }
        log.warn(`无法确认小道具按钮：${actionText}`);
        return { found: true, equipped: false };
    }

    await genshin.returnMainUi();
    keyPress("B");
    await sleep(1500);
    click(1067, 57);
    await sleep(1000);
    moveMouseTo(1100, 800);
    verticalScroll(70);
    await sleep(500);

    let equipped = false;
    let foundGadget = false;
    for (let page = 0; page < 6; page++) {
        const step = await findAndEquip();
        if (step.found) {
            foundGadget = true;
            equipped = step.equipped;
            break;
        }
        if (page < 5) {
            await scrollToNextPage();
        }
    }

    await genshin.returnMainUi();
    await sleep(500);
    if (!equipped) {
        throw new Error(foundGadget ? `未能完成小道具装备：${gadgetName}` : `背包小道具中未找到：${gadgetName}`);
    }
    log.info(`已装备小道具：${gadgetName}`);
})();
