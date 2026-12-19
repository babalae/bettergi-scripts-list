(async function () {
    // ===== 路径与可调参数 =====
    const ICON_DIR = "assets/icon";
    const TRAP_ICON = `${ICON_DIR}/晶蝶诱捕装置.png`;

    // 调试截图开关（正式版本为 false；排查问题时临时改为 true，会在 debug/ 下保存关键画面）
    const DEBUG_DUMP = false;

    // 图标目录中不属于“可选材料”的图标（文件名去掉 .png）
    const NON_MATERIAL_ICONS = ["晶蝶诱捕装置"];

    // 必不选择的材料（文件名去掉 .png），例如不想被消耗的高价值矿石
    const MATERIAL_BLACKLIST = [];

    // 启动一次装置所需的最少材料数量
    const MATERIAL_MIN_COUNT = 30;

    // 材料图标搜索区域（1920x1080 基准坐标系）
    const MATERIAL_GRID = { x: 80, y: 60, w: 1760, h: 560 };

    // 数量 OCR 区域相对图标矩形的偏移（以图标下边缘为基准）
    // 按 1920×1080 实机截图校准：材料卡片 123×125，数量条在卡片下方 28px；
    // 图标是卡片内 50×50 的局部窗口（各材料的窗口位置差 19~42px），
    // 所以这里取能覆盖全部材料的区域：图标下边缘 +18px 起，宽 130、高 56。
    const COUNT_OCR = { dx: -40, dy: 18, w: 130, h: 56 };

    // 收获奖励弹窗的 OCR 区域与关键字
    // 收获后中央会显示：晶蝶诱捕装置 / 获得 / 15 / 晶核 / 点击空白区域继续
    // 只用「晶核 / 点击空白」判定奖励界面；「获得」太通用，容易误判
    const REWARD_REGION = { x: 200, y: 150, w: 1500, h: 750 };
    const REWARD_KEYWORDS = ["晶核", "点击空白"];
    // 「诱捕未完成」提示在画面中上方（不是正中间），1920×1080 实测文字范围约 x 897~1052、y 170~226，
    // 按 F 后约 0.4~2.0 秒出现。单独用一个小区域 OCR，速度快、也不容易漏。
    const NOT_READY_REGION = { x: 850, y: 140, w: 270, h: 110 };
    const NOT_READY_KEYWORD = "未完成";

    // 关闭奖励弹窗时可点击的空白坐标（按顺序尝试，点完会 OCR 确认弹窗消失）
    const BLANK_CLICK_POINTS = [
        { x: 240, y: 940 },
        { x: 1680, y: 940 },
        { x: 240, y: 300 },
        { x: 1680, y: 300 }
    ];

    // 右下角「部署 / 取消布置 / 启动」按钮的 OCR 区域
    const ACTION_BTN_REGION = { x: 1450, y: 930, w: 400, h: 150 };

    // 左下角「最大」按钮的 OCR 区域
    const MAX_BTN_REGION = { x: 200, y: 930, w: 500, h: 150 };

    function ocrTexts(x, y, w, h) {
        let cap = captureGameRegion();
        const list = [];
        try {
            const res = cap.findMulti(RecognitionObject.ocr(x, y, w, h));
            for (let i = 0; i < res.count; i++) {
                list.push({
                    text: res[i].text,
                    x: res[i].x,
                    y: res[i].y,
                    w: res[i].width,
                    h: res[i].height,
                    region: res[i]
                });
            }
        } finally {
            cap.dispose();
        }
        return list;
    }

    function findText(x, y, w, h, keyword) {
        const list = ocrTexts(x, y, w, h);
        for (const item of list) {
            if (item.text.includes(keyword)) {
                return item;
            }
        }
        return null;
    }

    function hasAnyKeyword(list, keywords) {
        for (const item of list) {
            for (const keyword of keywords) {
                if (item.text.includes(keyword)) {
                    return true;
                }
            }
        }
        return false;
    }

    // 在指定区域内反复 OCR，直到出现任一关键字；返回命中的列表或 null
    async function waitForKeywords(region, keywords, attempts, interval) {
        for (let i = 0; i < attempts; i++) {
            const list = ocrTexts(region.x, region.y, region.w, region.h);
            if (hasAnyKeyword(list, keywords)) {
                return list;
            }
            if (i < attempts - 1) {
                await sleep(interval);
            }
        }
        return null;
    }

    // 调试截图：保存当前画面到 debug 目录，便于核对界面与坐标
    function dumpFrame(tag) {
        if (!DEBUG_DUMP) {
            return;
        }
        try {
            const cap = captureGameRegion();
            try {
                const name = `debug/${tag}.png`;
                file.writeImageSync(name, cap.SrcMat);
                log.info(`[调试] 已保存截图：${name}`);
            } finally {
                cap.dispose();
            }
        } catch (e) {
            log.warn(`[调试] 保存截图失败：${e.message}`);
        }
    }

    // 读取用户在设置中预先指定的材料名（「自动选择」或留空表示自动选择）
    function getPresetMaterial() {
        try {
            if (typeof settings === "undefined" || !settings) {
                return "";
            }
            const ore = String(settings.ore || "").trim();
            return ore === "自动选择" ? "" : ore;
        } catch (e) {
            log.warn(`读取脚本设置失败：${e.message}`);
            return "";
        }
    }

    // 列出可用于自动匹配的材料图标（自动跳过非材料图标与禁用清单）
    function listMaterialIcons() {
        let paths = [];
        try {
            paths = Array.from(file.readPathSync(ICON_DIR) || []);
        } catch (e) {
            log.error(`读取图标目录 ${ICON_DIR} 失败：${e.message}`);
            return [];
        }

        const list = [];
        for (const item of paths) {
            const base = String(item).split(/[\\/]/).pop() || "";
            if (!/\.png$/i.test(base)) {
                continue;
            }
            const name = base.replace(/\.png$/i, "");
            if (NON_MATERIAL_ICONS.includes(name)) {
                continue;
            }
            if (MATERIAL_BLACKLIST.includes(name)) {
                log.info(`跳过禁用材料：${name}`);
                continue;
            }
            list.push({ name: name, path: String(item) });
        }
        log.info(`可识别材料图标：${list.map((item) => item.name).join("、") || "（无）"}`);
        return list;
    }

    // 从 OCR 文本里解析数量
    function parseCount(text) {
        const digits = String(text || "").replace(/[^\d]/g, "");
        if (!digits) {
            return null;
        }
        const val = parseInt(digits, 10);
        return Number.isFinite(val) ? val : null;
    }

    // 识别图标矩形下边缘处的数量
    function readCountUnderIcon(hit) {
        const x = Math.max(0, Math.round(hit.x + COUNT_OCR.dx));
        const y = Math.max(0, Math.round(hit.y + hit.height + COUNT_OCR.dy));
        const list = ocrTexts(x, y, COUNT_OCR.w, COUNT_OCR.h);
        const text = list.map((item) => item.text).join("");
        return { text: text, count: parseCount(text) };
    }

    // 按名称查找材料图标，并读取其数量
    function findMaterialIcon(name) {
        const path = `${ICON_DIR}/${name}.png`;
        let mat = null;
        try {
            mat = file.ReadImageMatSync(path);
        } catch (e) {
            log.error(`读取材料图标失败 ${path}：${e.message}`);
            return null;
        }

        const cap = captureGameRegion();
        try {
            const hit = cap.find(RecognitionObject.TemplateMatch(mat, MATERIAL_GRID.x, MATERIAL_GRID.y, MATERIAL_GRID.w, MATERIAL_GRID.h));
            if (!hit || !hit.isExist()) {
                return null;
            }
            const cnt = readCountUnderIcon(hit);
            return {
                name: name,
                x: hit.x + hit.width / 2,
                y: hit.y + hit.height / 2,
                text: cnt.text,
                count: cnt.count
            };
        } finally {
            cap.dispose();
        }
    }

    // 扫描材料界面上所有可识别材料，返回 {name, x, y, count}
    function scanMaterialCandidates() {
        const found = [];
        const icons = listMaterialIcons();
        if (!icons.length) {
            return found;
        }

        // 只截一次图，多个图标复用，避免反复截图拖慢流程
        const cap = captureGameRegion();
        try {
            for (const icon of icons) {
                let mat = null;
                try {
                    mat = file.ReadImageMatSync(icon.path);
                } catch (e) {
                    log.warn(`读取材料图标失败 ${icon.name}：${e.message}`);
                    continue;
                }

                const hit = cap.find(RecognitionObject.TemplateMatch(mat, MATERIAL_GRID.x, MATERIAL_GRID.y, MATERIAL_GRID.w, MATERIAL_GRID.h));
                if (!hit || !hit.isExist()) {
                    log.info(`材料 ${icon.name}：界面上未找到`);
                    continue;
                }
                const cnt = readCountUnderIcon(hit);
                log.info(`材料 ${icon.name}：位置(${Math.round(hit.x)},${Math.round(hit.y)}) 数量识别="${cnt.text}" → ${cnt.count}`);
                found.push({
                    name: icon.name,
                    x: hit.x + hit.width / 2,
                    y: hit.y + hit.height / 2,
                    text: cnt.text,
                    count: cnt.count
                });
            }
        } finally {
            cap.dispose();
        }
        return found;
    }

    // 找到并点击数量最大的材料；失败返回 false
    function selectMaterialByRule(presetName) {
        if (presetName) {
            // 优先使用用户在设置中预先指定的材料
            log.info(`使用预先配置的材料：${presetName}`);
            const found = findMaterialIcon(presetName);
            if (!found) {
                log.error(`材料界面中未找到 ${presetName}，无法启动`);
                dumpFrame("材料界面-预选材料未找到");
                return false;
            }
            if (found.count !== null && found.count < MATERIAL_MIN_COUNT) {
                log.error(`${presetName} 数量不足 ${MATERIAL_MIN_COUNT}（识别到 ${found.count}），无法启动`);
                dumpFrame("材料界面-预选材料数量不足");
                return false;
            }
            if (found.count === null) {
                log.warn(`未能识别 ${presetName} 的数量，请确认该材料 ≥ ${MATERIAL_MIN_COUNT} 个`);
            }
            log.info(`预选材料 ${presetName} 数量识别="${found.text}" → ${found.count}`);
            return found;
        }

        // 未配置预选材料：图标匹配 + 图标下边缘数量 OCR，选择数量够的材料
        log.info("未配置预选材料，自动选择材料");
        const candidates = scanMaterialCandidates();
        // 材料选取日志：把识别到的每种材料数量都打出来
        const summary = candidates
            .map((item) => `${item.name}=${item.count === null ? "未识别" : item.count}`)
            .join("、");
        log.info(`材料选取：识别到 ${candidates.length} 种材料（${summary || "无"}）`);
        const usable = candidates.filter((item) => item.count !== null && item.count >= MATERIAL_MIN_COUNT);
        if (!usable.length) {
            log.error("所有材料数量均不足30个，本次不启动");
            dumpFrame("材料界面-无可用材料");
            return false;
        }
        usable.sort((a, b) => b.count - a.count);
        const chosen = usable[0];
        log.info(`材料选取：过滤 ≥${MATERIAL_MIN_COUNT} 后可用 ${usable.map((item) => `${item.name}=${item.count}`).join("、")}；选择数量最多的 ${chosen.name}（${chosen.count}）`);
        return chosen;
    }

    // 在材料界面选择材料并启动装置；返回是否成功启动
    async function chooseMaterialAndStart(presetName) {
        dumpFrame("材料界面-进入");

        // 收获之后第一次打开材料界面时，游戏会自动预选上次用过的材料。
        // 若检测到「最大」已经出现，说明界面带着预选：退出后重新按 F 打开（第二次打开不再预选），
        // 再按正常逻辑重新选材料，避免在已选中的材料上再点一次导致取消选中。
        let maxBtn = findText(MAX_BTN_REGION.x, MAX_BTN_REGION.y, MAX_BTN_REGION.w, MAX_BTN_REGION.h, "最大");
        if (maxBtn) {
            log.warn("材料界面已自动预选材料，退出后重新打开以取消预选");
            keyPress("ESCAPE");
            await sleep(1000);
            const prompt = findText(900, 400, 700, 300, "晶蝶") || findText(900, 400, 700, 300, "诱捕");
            if (prompt) {
                keyPress("F");
            } else {
                log.warn("退出后未找到装置交互提示，直接尝试按 F 重新打开");
                keyPress("F");
            }
            await sleep(1200);
            maxBtn = findText(MAX_BTN_REGION.x, MAX_BTN_REGION.y, MAX_BTN_REGION.w, MAX_BTN_REGION.h, "最大");
            if (maxBtn) {
                log.warn("重新打开后仍带预选，直接使用「最大」");
            }
        }

        if (!maxBtn) {
            const chosen = selectMaterialByRule(presetName);
            if (!chosen) {
                return false;
            }
            log.info(`点击材料：${chosen.name} (${Math.round(chosen.x)}, ${Math.round(chosen.y)})`);
            click(Math.round(chosen.x), Math.round(chosen.y));
            await sleep(800);
            dumpFrame(`材料界面-已选-${chosen.name}`);

            // 正常情况点一次材料图标（无论数量多少）都会出现「最大」，最多尝试 5 次
            for (let i = 0; i < 5; i++) {
                maxBtn = findText(MAX_BTN_REGION.x, MAX_BTN_REGION.y, MAX_BTN_REGION.w, MAX_BTN_REGION.h, "最大");
                if (maxBtn) {
                    break;
                }
                await sleep(250);
            }
            if (!maxBtn) {
                log.error("未识别到最大按钮");
                dumpFrame("材料界面-未出现最大");
                return false;
            }
        }

        log.info("点击“最大”");
        maxBtn.region.click();
        await sleep(500);
        dumpFrame("材料界面-数量拉满");

        log.info("启动！");
        click(1750, 1020);
        await sleep(1000);
        log.info("启动！！！");
        click(1200, 750);
        await sleep(3000);
        return true;
    }

    // 关闭收获后的奖励弹窗：识别「晶核 / 点击空白区域继续」，点空白直到界面消失
    async function closeRewardPopup(detectedList) {
        let list = detectedList || null;
        if (!list) {
            list = await waitForKeywords(REWARD_REGION, REWARD_KEYWORDS, 8, 300);
        }
        if (!list) {
            return false;
        }
        log.info(`识别到收获奖励界面：${list.map((item) => item.text).join(" | ")}`);

        for (const point of BLANK_CLICK_POINTS) {
            log.info(`点击空白区域 (${point.x}, ${point.y}) 继续`);
            click(point.x, point.y);
            await sleep(900);
            const still = ocrTexts(REWARD_REGION.x, REWARD_REGION.y, REWARD_REGION.w, REWARD_REGION.h);
            if (!hasAnyKeyword(still, ["点击空白", "晶核"])) {
                log.info("奖励界面已关闭");
                return true;
            }
        }

        // 兜底再点一次屏幕下方空白处
        click(960, 1000);
        await sleep(900);
        const still = ocrTexts(REWARD_REGION.x, REWARD_REGION.y, REWARD_REGION.w, REWARD_REGION.h);
        if (!hasAnyKeyword(still, ["点击空白"])) {
            log.info("奖励界面已关闭");
            return true;
        }
        log.warn("奖励界面可能仍未关闭，请人工确认");
        return false;
    }

    // 收获后装置会留在原地不回收；游戏在这次收获后的「第一次」打开材料界面时
    // 会自动预选上次用过的材料，第二次打开则没有预选。
    // 这里主动打开一次再退出，把这个一次性预选消耗掉。
    async function consumeAutoPreselect() {
        log.info("消耗收获后的一次性自动预选：按 F 打开材料界面后直接返回");
        keyPress("F");
        await sleep(1500);
        dumpFrame("收获后-首次打开材料界面");
        keyPress("ESCAPE");
        await sleep(1000);
        log.info("已退出材料界面（自动预选已取消）");
    }

    // 在材料界面完成「选材料 → 最大 → 启动」
    async function startTrapWithMaterials(presetName) {
        const ok = await chooseMaterialAndStart(presetName);
        if (!ok) {
            log.error("重新投放材料失败");
            return false;
        }
        log.info("已重新投放材料并启动");
        return true;
    }

    // 收获 + 消耗自动预选之后：直接再按一次 F 打开材料界面（第二次打开无预选），
    // 走「右下角出现启动（装置已空置）」的识别与投放材料流程。
    async function redeployAfterHarvest(presetName) {
        log.info("重新按 F 打开材料界面（第二次打开，无自动预选）");
        keyPress("F");
        await sleep(1200);
        const startBtn = findText(ACTION_BTN_REGION.x, ACTION_BTN_REGION.y, ACTION_BTN_REGION.w, ACTION_BTN_REGION.h, "启动");
        if (startBtn) {
            log.info("右下角检测到「启动」：装置已空置，重新投放材料");
            dumpFrame("收取-装置空置");
        } else {
            log.warn("未检测到「启动」按钮，仍按材料选择流程继续尝试");
        }
        return await startTrapWithMaterials(presetName);
    }

    // 打开背包 → 切到「小道具」页 → 点击晶蝶诱捕装置 → 返回右下角按钮文字
    async function openBackpackAndSelectTrap() {
        keyPress("B");
        await sleep(1000);
        let foundGadgetTab = false;
        for (let i = 0; i < 20; i++) {
            const title = ocrTexts(0, 0, 400, 100).map((item) => item.text).join("");
            if (title.includes("小道具") || title.includes("小道")) {
                foundGadgetTab = true;
                break;
            }
            keyPress("E");
            await sleep(300);
        }
        if (!foundGadgetTab) {
            throw new Error("背包内未找到“小道具”页签");
        }

        // 找并点击晶蝶诱捕装置
        let trapCap = captureGameRegion();
        let trap = null;
        try {
            trap = trapCap.find(
                RecognitionObject.TemplateMatch(file.ReadImageMatSync(TRAP_ICON))
            );
        } finally {
            trapCap.dispose();
        }
        if (!trap || !trap.isExist()) {
            throw new Error("背包内未找到晶蝶诱捕装置");
        }
        log.info("选择晶蝶诱捕装置");
        trap.click();
        await sleep(1000);

        const buttonText = ocrTexts(ACTION_BTN_REGION.x, ACTION_BTN_REGION.y, ACTION_BTN_REGION.w, ACTION_BTN_REGION.h)
            .map((item) => item.text)
            .join("");
        log.info(`右下角按钮识别：${buttonText}`);
        return buttonText;
    }

    // 收取流程：按 F 后可能是「空置（启动）」「收获奖励」「诱捕未完成」，
    // 或者提示消失得太快没抓到（unknown，按正常结束处理）
    // 返回值：collected（收到晶核，装置空置）/ redeployed（已重新投放材料）/
    //         notReady（未成熟）/ unknown（未识别到提示，正常结束）/ failed（失败）
    async function collectTrap(presetName) {
        log.info("开始收取晶蝶诱捕装置");
        let prompt = findText(900, 400, 700, 300, "晶蝶");
        if (!prompt) {
            prompt = findText(900, 400, 700, 300, "诱捕");
        }
        if (!prompt) {
            throw new Error("未找到晶蝶诱捕装置的交互提示");
        }
        keyPress("F");
        await sleep(500);

        // 按 F 后结果可能瞬间出现又消失（「诱捕未完成」提示只显示一两秒），
        // 所以立刻轮询三个可能的结果：
        //   ① 画面中上方出现「未完成」→ 还没成熟，正常结束
        //   ② 右下角出现「启动」→ 装置已空置，重新投放材料
        //   ③ 屏幕中央出现「晶核 / 点击空白」→ 收获成功，关闭奖励界面
        let startBtn = null;
        let notReady = false;
        let rewardList = null;
        for (let attempt = 0; attempt < 12; attempt++) {
            // ① 未成熟提示出现时间最短，优先查
            if (findText(NOT_READY_REGION.x, NOT_READY_REGION.y, NOT_READY_REGION.w, NOT_READY_REGION.h, NOT_READY_KEYWORD)) {
                notReady = true;
                break;
            }
            // ② 装置已空置时右下角直接出现「启动」
            startBtn = findText(ACTION_BTN_REGION.x, ACTION_BTN_REGION.y, ACTION_BTN_REGION.w, ACTION_BTN_REGION.h, "启动");
            if (startBtn) {
                break;
            }
            // ③ 收获奖励界面
            const list = ocrTexts(REWARD_REGION.x, REWARD_REGION.y, REWARD_REGION.w, REWARD_REGION.h);
            if (hasAnyKeyword(list, REWARD_KEYWORDS)) {
                rewardList = list;
                break;
            }
            await sleep(200);
        }

        // 情况一：装置已空置（右下角直接出现「启动」），只需重新投放材料
        if (startBtn) {
            log.info("右下角检测到「启动」：装置已空置，重新投放材料");
            dumpFrame("收取-装置空置");
            return (await startTrapWithMaterials(presetName)) ? "redeployed" : "failed";
        }

        // 情况二：诱捕未完成（还没成熟）
        if (notReady) {
            log.info("诱捕未完成，装置仍在运转，本次不收取");
            await sleep(1500);
            return "notReady";
        }

        // 情况三：收获奖励弹窗（获得 / 15 / 晶核 / 点击空白区域继续）
        if (rewardList) {
            const closed = await closeRewardPopup(rewardList);
            if (closed) {
                log.info("收取成功");
                // 装置不回收、留在原地：先消耗掉一次性自动预选；
                // 之后由外面的 redeployAfterHarvest 直接按「启动」流程重新投放材料
                await consumeAutoPreselect();
                return "collected";
            }
        }

        // 没抓到明确提示（提示消失太快等）：按正常结束处理，不报错
        log.info("未识别到晶核 / 诱捕未完成提示，按正常结束处理");
        dumpFrame("收取-未识别提示");
        return "unknown";
    }

    // 放置流程：点「部署」→ 回到大世界 → 按 F 打开材料界面 → 选材料并启动
    async function placeTrap(presetName) {
        log.info("装置未部署，进入放置流程");
        click(1700, 1010);
        try {
            await genshin.returnMainUi();
        } catch (e) {
            log.info(`returnMainUi 失败，继续尝试：${e.message}`);
        }
        await sleep(1000);

        const worldPrompt = findText(900, 400, 700, 300, "晶蝶");
        if (!worldPrompt) {
            throw new Error("放置后未找到晶蝶诱捕装置的交互提示");
        }
        keyPress("F");
        await sleep(1200);

        const started = await chooseMaterialAndStart(presetName);
        if (!started) {
            throw new Error("未选择到数量足够的材料，装置未启动");
        }

        log.info("放置完成");
    }

    try {
        // 分辨率适配：BetterGI 会把画面缩放到 1920x1080 的基准坐标系，
        // 16:9 的 1080p/1440p/4K 均通用；非 16:9 比例会导致坐标失效。
        // 第三个参数是系统 DPI 缩放比例，不能写死 1，否则高缩放比例下点击会偏移。
        let dpiScale = 1;
        try {
            if (typeof genshin !== "undefined" && Number(genshin.ScreenDpiScale) > 0) {
                dpiScale = Number(genshin.ScreenDpiScale);
            }
        } catch (e) {
            dpiScale = 1;
        }
        log.info(`使用 DPI 缩放：${dpiScale}`);
        setGameMetrics(1920, 1080, dpiScale);

        await genshin.returnMainUi();

        const presetName = getPresetMaterial();
        log.info(`预选材料：${presetName || "（未配置，自动选择）"}`);

        log.info("传送到枫丹冒险家协会锚点");
        await genshin.tp(4509, 3631);
        await sleep(1000);

        // 先按背包右下角按钮判断真实状态：已部署 → 收取；未部署 → 放置
        const buttonText = await openBackpackAndSelectTrap();

        if (buttonText.includes("取消")) {
            log.info("装置已经部署，进入收取流程");
            keyPress("ESCAPE");
            await sleep(800);

            const result = await collectTrap(presetName);
            if (result === "collected") {
                // 收获后直接按「启动」流程重新投放材料（不再回背包重新判断）
                log.info("收取完成，重新打开材料界面并投放材料开启下一轮");
                await redeployAfterHarvest(presetName);
            } else if (result === "redeployed") {
                log.info("已重新投放材料并启动");
            }
            // notReady（未成熟）/ unknown（没抓到提示）/ failed 已在 collectTrap 内输出日志，直接结束
        } else if (buttonText.includes("部署")) {
            await placeTrap(presetName);
        } else {
            throw new Error(`无法识别部署状态：${buttonText}`);
        }
    } catch (e) {
        log.error(`执行脚本时出错：${e}`, e.message);
    }
})();
