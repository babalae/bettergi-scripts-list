/**
 * 统一判断复选框是否勾选。
 * BetterGI 里 checkbox 读取到的值可能是：布尔 true/false、字符串 "true"/"false"、
 * 或 C# List 对象（勾选=非空列表，未勾选=空列表），甚至字段不存在时为 undefined。
 * 直接用 `=== false` 或真值判断都可能误判，这里统一归一化。
 * @param {*} v - settings.xxx 的原始值
 * @returns {boolean} 是否勾选
 */
function isChecked(v) {
    if (v === undefined || v === null) return false;
    if (typeof v === "boolean") return v;
    if (typeof v === "string") return v.toLowerCase() === "true";
    if (typeof v === "number") return v !== 0;
    // C# List / JS Array：勾选后有元素，未勾选为空
    try {
        if (typeof v.count === "number") return v.count > 0;   // C# List
        if (Array.isArray(v)) return v.length > 0;              // JS Array
        return Array.from(v).length > 0;                        // 其它可枚举
    } catch (e) {
        return !!v;
    }
}

async function main() {

    // 检查配置是否存在
    if (!Object.keys(settings).includes("execute_Week")) {
        log.error("首次运行前请编辑JS脚本自定义配置");
        return;
    }

    // 检查是否应该运行
    const executeWeek = Array.from(settings.execute_Week || []);
    if (!shouldRunByWeekConfig(executeWeek)) {
        log.info(`不运行`);
        return;
    }

    // 检查是否应该执行 购买物品
    let shouldExchange = false;
    const exchange_Week = Array.from(settings.exchange_Week || []);

    // 先检查配置是否为空
    if (exchange_Week.length === 0) {
        log.info("未选择任何日期，不执行购买物品");
        shouldExchange = false;
    } else {
        shouldExchange = shouldRunByWeekConfig(exchange_Week);
        if (shouldExchange) {
            log.info("购买日，执行物品购买");
        }
    }

    // 注意：checkSettings 只校验尘歌壶相关配置（路线/好感/宝钱），
    // 放到确认要进尘歌壶之后才调用，未勾选尘歌壶时不触发。

    await genshin.returnMainUi();
    await sleep(1000);

    // 领取邮件
    if (isChecked(settings.claimMail)) {
        keyPress("Escape");
        await sleep(1000);
        click(50, 605);
        await sleep(500);
        click(150, 1015);
        await sleep(500);
        click(150, 1015);
        await sleep(500);
        await genshin.returnMainUi();
        log.info("已完成 领取邮件");
        await sleep(500);
    } else {
        log.info("跳过领取邮件");
    }

    //  合成浓缩树脂
    let teleportedToLiyue = false;
    if (isChecked(settings.craftResin)) {
        const resinResult = await runCondensedResinFlow();
        teleportedToLiyue = resinResult.teleported;
    } else {
        log.info("跳过合成浓缩树脂");
    }

    // 前往冒险家协会并领取每日委托奖励
    if (isChecked(settings.claimCommission)) {
        await genshin.goToAdventurersGuild("枫丹");
        await genshin.returnMainUi();
        log.info("已领取每日委托奖励");
        await sleep(500);
    } else {
        log.info("跳过领取每日委托奖励");
    }

    // 领取纪行奖励
    if (isChecked(settings.claimBattlePass)) {
        await genshin.claimBattlePassRewards();
        await genshin.returnMainUi();
        log.info("已领取纪行奖励");
        await sleep(500);
    } else {
        log.info("跳过领取纪行奖励");
    }

    //  尘歌壶流程（勾选才执行，未勾选直接结束）
    if (!isChecked(settings.enterSereniteaPot)) {
        log.info("跳过尘歌壶流程");
        return;
    }

    // 确认要进尘歌壶后，才校验尘歌壶相关配置（路线/好感/宝钱）
    checkSettings();

    // 未执行领取每日委托奖励且未合成浓缩树脂时，进壶前先传送到枫丹。
    if (!isChecked(settings.claimCommission)) {
        if (teleportedToLiyue) {
        } else {
            log.info("先传送到枫丹，再进尘歌壶");
            await genshin.tp(4509.25, 3624.5);
            await waitTp();
        }
    }

    // 移动朝向
    keyPress("S");
    await sleep(500);

    // 打开背包并切换到小道具
    await openBackpack();

    // 查找并使用尘歌壶
    await findAndUseSereniteaPot();

    // 等待进入尘歌壶
    await waitForEnteringSereniteaPot();

    // 找到阿圆
    await moveToTarget(settings.route);

    // 与阿圆对话
    keyPress("F");
    await sleep(2000);
    click(960, 540);
    await sleep(1000);

    // 领取好感度以及洞天宝钱
    await collectRewards();

    if (shouldExchange) {
        // 兑换物品（模板匹配 + OCR 判断是否已售罄）
        await exchangeItems();
    } else {
        log.info("今天不是购买日，跳过购买物品");
    }

    // 关闭与阿圆的对话
    keyPress("Escape");
    await sleep(2000);
    keyPress("Escape");
    await sleep(1500);
    keyPress("F");
    await sleep(2000);

    // 尘歌壶流程结束后传送回枫丹
    log.info("尘歌壶流程结束，传送回枫丹");
    await keyPress('M');
    await sleep(1000);
    await click(1845, 1015); await sleep(500);
    await click(1402, 420);  await sleep(500);
    await click(960, 540);
    await sleep(500);
    await click(1425, 715);
    await sleep(500);
    await keyPress('F');
}

// ===== 合成浓缩树脂 =====

/**
 * 是否使用「背包点击」模式读取浓缩树脂数量。
 * settings.resinCountMode 支持两种形态：
 * @returns {boolean} true =背包模式， false =大地图模式
 */
function isBackpackResinMode() {
    const v = settings.resinCountMode;
    if (v === undefined || v === null) return false;
    if (typeof v === "string") return v.includes("背包");
    return isChecked(v);
}

/**
 * 识别指定矩形区域的第一个数字（含 s/S 视为 5），识别不到返回 null
 * @param {number} x 左上角X  @param {number} y 左上角Y
 * @param {number} w 宽        @param {number} h 高
 */
function scanNumberInRect(x, y, w, h) {
    const cap = captureGameRegion();
    try {
        const region = cap.DeriveCrop(x, y, w, h);
        const ro = RecognitionObject.Ocr(0, 0, region.Width, region.Height);
        const res = region.find(ro);
        safeDispose(region);
        if (res.isEmpty()) return null;
        const m = (res.Text || "").match(/(\d|[sS])/);
        if (!m) return null;
        return /[sS]/.test(m[1]) ? 5 : parseInt(m[1], 10);
    } catch (e) {
        return null;
    } finally {
        safeDispose(cap);
    }
}

/** 以 (cx,cy) 为矩形中心，取 w×h 区域识别数字 */
function scanNumberAtCenter(cx, cy, w, h) {
    return scanNumberInRect(Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
}

/**
 * 通过地图传送到合成台
 * 先按配置读取浓缩树脂数量（大地图点击 / 背包点击两种模式），
 * 再读取原粹树脂数量，达到阈值才传送
 * @returns {boolean} 是否成功传送（树脂不足/识别失败返回 false）
 */
async function teleportToAlchemyByMap() {
    const useBackpack = isBackpackResinMode();
    let condensedOwn = null;

    if (useBackpack) {
        // ===== 背包点击模式：开背包 → 切页 → 模板匹配浓缩树脂图标 → OCR 图标下方数字 =====
        await genshin.returnMainUi();
        keyPress("B");
        await sleep(1000);
        click(1250, 50);
        await sleep(500);

        // 在 100,100,1180,710 区域用浓缩树脂.png 匹配图标中心
        const hit = findByTemplate("assets/浓缩树脂.png", 100, 100, 1180, 710, 0.8);
        if (hit) {
            // 以图标中心 y 向下 110 为矩形中心，取 130×30 区域识别数字
            condensedOwn = scanNumberAtCenter(hit.x, hit.y + 80, 130, 30);
            log.info(`背包模式识别到浓缩树脂数量: ${condensedOwn}`);
        } else {
            log.warn("背包模式未匹配到浓缩树脂图标");
        }
        // 关闭背包
        await genshin.returnMainUi();
        await sleep(500);
    } else {
        // ===== 大地图点击模式：开地图 → 点(1040,45) → OCR 900,890"当前拥有 N" =====
        await keyPress('M');
        await sleep(1000);

        const SX = 900, SY = 890, SW = 120, SH = 30;
        // 扫描浓缩树脂"当前拥有 N"区域，识别到返回文本，未识别到返回 null（可重复调用，供重试）
        const scanCondensedOwn = () => {
            const scanCap = captureGameRegion();
            const scanList = scanCap.findMulti(RecognitionObject.ocrThis);
            scanCap.dispose();
            for (let i = 0; i < scanList.count; i++) {
                const r = scanList[i];
                const cx = r.x + r.width / 2;
                const cy = r.y + r.height / 2;
                if (cx < SX || cx > SX + SW || cy < SY || cy > SY + SH) {
                    continue;
                }
                return scanList[i].text;
            }
            return null;
        };

        await click(1040, 45);
        await sleep(500);
        let scanText = scanCondensedOwn();

        if (scanText === null) {
            // 退出前先识别 1620,1020,180,30 区域是否出现"洞天"，出现则点掉后重试一次识别
            let hasDongtian = false;
            const dtCap = captureGameRegion();
            try {
                const dtRegion = dtCap.DeriveCrop(1620, 1020, 180, 30);
                const dtRo = RecognitionObject.Ocr(0, 0, dtRegion.Width, dtRegion.Height);
                const dtRes = dtRegion.find(dtRo);
                safeDispose(dtRegion);
                if (!dtRes.isEmpty() && (dtRes.Text || "").includes("洞天")) {
                    hasDongtian = true;
                }
            } catch (e) {
            } finally {
                safeDispose(dtCap);
            }

            if (hasDongtian) {
                log.info("识别到在尘歌壶，切换到提瓦特重试识别浓缩树脂");
                await click(1845, 1015); await sleep(500);
                await click(1552, 420);  await sleep(500);
                await click(1040, 45);
                await sleep(500);
                scanText = scanCondensedOwn();
            }

            if (scanText === null) {
                log.warn(`未能识别到内容，结束合成树脂`);
                await genshin.returnMainUi();
                return false;
            }
        }

        // 从"当前拥有 5"中提取浓缩树脂数量（数字或 s/S=5）
        const ownMatch = scanText.match(/(\d|[sS])/);
        if (!ownMatch) {
            log.warn(`未能从"${scanText}"中解析出数字，结束合成树脂`);
            await genshin.returnMainUi();
            return false;
        }
        condensedOwn = /[sS]/.test(ownMatch[1]) ? 5 : parseInt(ownMatch[1], 10);
        await click(1040, 45);
        await sleep(500);
    }

    // ===== 浓缩树脂数量判断（两种模式共用）=====
    if (condensedOwn === null || isNaN(condensedOwn)) {
        log.warn("未能识别浓缩树脂数量，结束合成树脂");
        await genshin.returnMainUi();
        return false;
    }
    if (condensedOwn >= 5) {
        log.info(`浓缩树脂 ≥ 5，已达上限，结束合成树脂`);
        await genshin.returnMainUi();
        return false;
    }
    log.info(`浓缩树脂 ${condensedOwn} < 5，继续执行`);

    // ===== 读取原粹树脂 N/200（需打开地图；背包模式此时还没开地图）=====
    if (useBackpack) {
        await keyPress('M');
        await sleep(1000);
    }
    const cap = captureGameRegion();

    // 识别 { x:1100, y:30, w:150, h:30 } 的原粹树脂数量，格式 "当前/200"，< 60 结束，>= 60 继续
    const RX = 1100, RY = 30, RW = 150, RH = 30; // 树脂显示区域
    let resinCur = null;
    const resList = cap.findMulti(RecognitionObject.ocrThis);
    cap.dispose();
    for (let i = 0; i < resList.count; i++) {
        const r = resList[i];
        const text = r.text;
        const cx = r.x + r.width / 2;
        const cy = r.y + r.height / 2;
        if (cx < RX || cx > RX + RW || cy < RY || cy > RY + RH) {
            continue;
        }
        const m = text.match(/(\d+)\s*\/\s*200/); // 匹配 "60/200" 中的 60
        if (m) {
            resinCur = parseInt(m[1], 10);
            break;
        }
    }
    // 未能识别到树脂数量，直接结束
    if (resinCur === null) {
        await genshin.returnMainUi();
        log.warn("未能识别到树脂数量，结束合成树脂");
        return false;
    }

    // /200 前的数字 < 60，树脂不足，结束脚本
    if (resinCur < 60) {
        await genshin.returnMainUi();
        log.info(`树脂 ${resinCur} < 60，不足以达到合成条件，结束合成树脂`);
        return false;
    }

    // /200 前的数字 >= 60，执行后续传送步骤（如 60/200）
    log.info(`树脂 ${resinCur} >= 60，继续执行传送`);
    await click(1845, 1015); await sleep(500);
    await click(1552, 420);  await sleep(500);
    await click(960, 540);
    await sleep(500);
    await click(1425, 715);
    await sleep(500);
    await keyPress('F');
    await waitTp();
    await pathingScript.runFile("assets/在枫丹到合成台.json");
    return true;
}

/**
 * 与合成台交互并合成浓缩树脂
 * 交互打开合成界面 → 识别"清除"并点击取消筛选 → 图像识别浓缩树脂并合成
 * @returns {boolean}
 */
async function condensedResin() {
    await keyPress('F');  await sleep(1000);
    await keyPress('F');  await sleep(500);

    const resinMat = file.readImageMatSync("assets/浓缩树脂.png");
    if (!resinMat || resinMat.width === 0 || resinMat.height === 0) {
        log.error("读取模板失败：assets/浓缩树脂.png 不存在或路径不对");
        await genshin.returnMainUi();
        return false;
    }

    const tryMatchResin = (threshold) => {
        const ro = RecognitionObject.templateMatch(resinMat, 40, 180, 140, 180);
        ro.threshold = threshold;
        const cap = captureGameRegion();
        const res = cap.find(ro);
        cap.dispose();
        return (res && !res.isEmpty()) ? res : null;
    };

    // ① 按阈值匹配
    let Resin = tryMatchResin(0.8)

    // ② 仍失败 → 尝试点"清除"取消筛选后再匹配一次
    if (!Resin) {
        const CX = 675, CY = 130, CW = 50, CH = 25;
        const clearCap = captureGameRegion();
        const clearList = clearCap.findMulti(RecognitionObject.ocrThis);
        clearCap.dispose();
        let clearTarget = null;
        for (let i = 0; i < clearList.count; i++) {
            const r = clearList[i];
            if (!r.text.includes("清除")) continue;
            const ccx = r.x + r.width / 2, ccy = r.y + r.height / 2;
            if (ccx < CX || ccx > CX + CW || ccy < CY || ccy > CY + CH) continue;
            clearTarget = r; break;
        }
        if (clearTarget) {
            log.info("取消筛选");
            clearTarget.click();
            await sleep(500);
            Resin = tryMatchResin(0.7);
        }
    }

    // ④ 匹配到 → 点中心 → 点数量 → F 合成
    click(Math.round(Resin.x + Resin.width / 2), Math.round(Resin.y + Resin.height / 2));
    await sleep(500);
    await click(1515, 670); await sleep(500);
    await keyPress('F');
    log.info("已合成树脂");
    await genshin.returnMainUi();
    return true;
}

/**
 * 合成浓缩树脂完整流程：传送到合成台 → 合成
 * @returns {boolean} 是否实际完成合成（供后续流程判断当前位置）
 */
async function runCondensedResinFlow() {
    // teleported：树脂>=60 已真正传送到璃月合成台；crafted：是否成功合成
    const result = { teleported: false, crafted: false };
    try {
        await genshin.returnMainUi();
        const ok = await teleportToAlchemyByMap();
        if (!ok) {
            // 树脂<60 / 浓缩树脂已满 / 识别失败 —— 未传送，人还在原地
            log.info("未满足合成树脂条件（树脂<60 或浓缩树脂已满），未传送，跳过合成");
            return result;
        }
        result.teleported = true;                 // 树脂>=60，已传送到璃月合成台
        result.crafted = await condensedResin();
        return result;
    } catch (e) {
        log.error(`合成浓缩树脂时发生异常: ${e.message}`);
        try { await genshin.returnMainUi(); } catch (e2) {}
        return result;
    }
}

/**
 * 根据星期配置判断是否运行脚本
 * @param {Array} weekSelection - 用户选择的星期数组（中文格式）
 * @returns {boolean} 是否符合运行条件
 */
const WEEK_DAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
let _adjustedDayCached = null;   // 缓存当天判定结果，保证"当前时间"日志只打印一次

// 取得调整后的星期（0-6，0=星期日）；凌晨 00:00~04:00 视为前一天
function getAdjustedDayOfWeek() {
    if (_adjustedDayCached !== null) return _adjustedDayCached;

    const now = new Date();
    let dayOfWeek = now.getDay(); // 0-6
    const hours = now.getHours();

    if (hours < 4) {
        dayOfWeek = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        log.info(`当前时间 ${now.getHours()}:${now.getMinutes()}，视为${WEEK_DAYS[dayOfWeek]}`);
    } else {
        log.info(`当前时间 ${now.getHours()}:${now.getMinutes()}，${WEEK_DAYS[dayOfWeek]}`);
    }

    _adjustedDayCached = dayOfWeek;
    return dayOfWeek;
}

function shouldRunByWeekConfig(weekSelection) {
    // 检查配置是否为空
    if (!Array.isArray(weekSelection) || weekSelection.length === 0) {
        return false;
    }

    const currentChineseDay = WEEK_DAYS[getAdjustedDayOfWeek()];

    // 检查是否在允许的星期范围内
    return weekSelection.includes(currentChineseDay);
}

// 检查配置
function checkSettings() {
    if (!settings.route) {
        log.warn("当前未配置进入尘歌壶以后的路线，脚本可能无法正常运行");
    }

    // 记录是否跳过领取角色好感和洞天宝钱
    if (settings.skipCharacterReward) {
        log.info("当前配置：不领取角色好感");
    }

    if (settings.skipTreasureReward) {
        log.info("当前配置：不领取洞天宝钱");
    }
}

// 打开背包并切换到小道具
async function openBackpack() {
    keyPress("B");
    await sleep(1000);
    click(1060, 50);
    await sleep(500);

    // 识别 600,450,300,200 区域是否出现"确认"，出现则点击其中心，否则继续下一步
    const cap = captureGameRegion();
    try {
        const region = cap.DeriveCrop(600, 450, 300, 200);
        const ro = RecognitionObject.Ocr(0, 0, region.Width, region.Height);
        const res = region.find(ro);
        safeDispose(region);
        if (!res.isEmpty() && (res.Text || "").includes("确认")) {
            const cx = Math.round(res.x + res.width / 2);
            const cy = Math.round(res.y + res.height / 2);
            log.info(`点击确认`);
            click(cx, cy);
            await sleep(500);
        }
    } catch (e) {
    } finally {
        safeDispose(cap);
    }
}

// 查找并使用尘歌壶
async function findAndUseSereniteaPot() {
    await findSereniteaPot();
    await sleep(500);
    keyPress("F");
}

// 等待尘歌壶传送结束
async function waitForEnteringSereniteaPot() {

    // 等待传送完成：指定区域出现数字（倒计时/进度）即视为传送成功
    let isEntering = true;
    while (isEntering) {
        let screen = captureGameRegion();
        // 传送时显示数字的区域（可按实际界面调整 x/y/w/h）
        let targetRegion = screen.DeriveCrop(850, 30, 200, 70);
        let ocrRo = RecognitionObject.Ocr(0, 0, targetRegion.Width, targetRegion.Height);
        let ocrResult = targetRegion.find(ocrRo);
        screen.dispose();
        targetRegion.dispose();
        // 只要识别文字里含任意数字 0-9 就判定传送完成
        if (!ocrResult.isEmpty() && /\d/.test(ocrResult.Text)) {
            log.info(`传送完成`);
            isEntering = false;
        }

        await sleep(1000);
    }

}

// 等待传送结束
async function waitTp() {

    // 等待传送完成：指定区域出现数字（倒计时/进度）即视为传送成功
    let isEntering = true;
    while (isEntering) {
        let screen = captureGameRegion();
        // 传送时显示数字的区域（可按实际界面调整 x/y/w/h）
        let targetRegion = screen.DeriveCrop(1850, 250, 50, 350);
        let ocrRo = RecognitionObject.Ocr(0, 0, targetRegion.Width, targetRegion.Height);
        let ocrResult = targetRegion.find(ocrRo);
        screen.dispose();
        targetRegion.dispose();
        // 只要识别文字里含任意数字 0-9 就判定传送完成
        if (!ocrResult.isEmpty() && /\d/.test(ocrResult.Text)) {
            isEntering = false;
        }
    }

}

// 移动到阿圆并领取奖励
async function collectRewards() {

    click(1370, 432);
    await sleep(1000);

    // 领取好感度
    if (!settings.skipCharacterReward) {
        log.info("领取角色好感度");
        click(1810, 715);
        log.info(`已领取`);
        await sleep(1000);

        // 关闭洞天赠礼弹窗
        click(1346, 300);
        await sleep(1000);
    } else {
        log.info("跳过领取角色好感度");
    }

    // 领取洞天宝钱
    if (!settings.skipTreasureReward) {
        log.info("领取洞天宝钱");
        click(1080, 929);
        log.info(`已领取`);
        await sleep(1000);

        // 关闭洞天财瓮弹窗
        click(1346, 300);
        await sleep(1000);
    } else {
        log.info("跳过领取洞天宝钱");
    }

    // 关闭对话
    keyPress("Escape");
    await sleep(3000);
}

// ===== 模板匹配图标 =====

var _matCache = {};
function getMat(path) {
    // 带缓存地读取模板图 mat，供模板匹配复用
    if (_matCache[path] === undefined) {
        try {
            var m = file.readImageMatSync(path);
            _matCache[path] = m && !m.empty() ? m : null;
        } catch (e) {
            _matCache[path] = null;
            log.warn(`读取模板失败(${path}): ${e.message}`);
        }
    }
    return _matCache[path];
}

function safeDispose(obj) { try { if (obj && obj.dispose) obj.dispose(); } catch (e) {} }

/**
 * 在屏幕指定区域做模板匹配，命中返回图标中心的屏幕绝对坐标 {x, y, width, height}，未命中返回 null
 * @param {string} templatePath - 模板图片路径（相对脚本目录，如 assets/尘歌壶.png）
 * @param {number} x - 搜索区域左上角X
 * @param {number} y - 搜索区域左上角Y
 * @param {number} w - 搜索区域宽度
 * @param {number} h - 搜索区域高度
 * @param {number} threshold - 相似度阈值 0~1，默认 0.8
 */
function findByTemplate(templatePath, x, y, w, h, threshold) {
    threshold = threshold || 0.8;
    var mat = getMat(templatePath);
    if (!mat) { log.warn(`模板不可用: ${templatePath}`); return null; }
    var cap = captureGameRegion();
    try {
        var ro = RecognitionObject.templateMatch(mat, x, y, w, h);
        try { ro.threshold = threshold; } catch (e) {}
        var res = cap.find(ro);
        if (res && !res.isEmpty()) {
            // res.x / res.y 已是屏幕绝对坐标，取命中框中心即为图标中心
            var cx = Math.round(res.x + res.width / 2);
            var cy = Math.round(res.y + res.height / 2);
            return { x: cx, y: cy, width: res.width, height: res.height };
        }
    } catch (e) {
        log.warn(`模板匹配异常(${templatePath}): ${e.message}`);
    } finally {
        safeDispose(cap);
    }
    return null;
}

// 在小道具列表里查找尘歌壶图标（模板匹配）
async function findSereniteaPot() {
    // 小道具列表第一格区域，图标从左到右排列
    const LIST_X = 100;
    const LIST_Y = 100;
    const LIST_W = 1200;
    const LIST_H = 200;
    const TEMPLATE = "assets/尘歌壶.png";
    const THRESHOLD = 0.8;

    const hit = await findByTemplate(TEMPLATE, LIST_X, LIST_Y, LIST_W, LIST_H, THRESHOLD);
    if (!hit) {
        throw new Error("未找到尘歌壶");
    }

    log.info(`选中尘歌壶`);
    // 点击图标选中，再点「放置」按钮
    click(hit.x, hit.y);
    await sleep(800);

    // 确认背包页面已退出，说明放置成功；否则可能是当前状态不允许放置
    const stillHere = await findByTemplate(TEMPLATE, LIST_X, LIST_Y, LIST_W, LIST_H, THRESHOLD);
    if (stillHere) {
        click(1690, 1020); // 再点一次放置按钮
        await sleep(1000);
        const retryCheck = await findByTemplate(TEMPLATE, LIST_X, LIST_Y, LIST_W, LIST_H, THRESHOLD);
        if (retryCheck) {
            throw new Error("当前无法放置尘歌壶");
        }
    }
}

async function moveToTarget(routeConfig) {
    if (!routeConfig) return;

    // 中英文逗号都作为分隔符；同时兼容全角/半角空格
    const routes = routeConfig.split(/[,，]/).map(r => r.trim());
    for (const route of routes) {
        if (!route) continue;
        // 兼容中英文逗号、全角/半角空格分隔「方向 时间」
        const parts = route.split(/[\s　]+/);
        const direction = parts[0];
        const time = parts[1];
        if (!direction || !time) continue;

        keyDown(direction);
        await sleep(parseInt(time, 10));
        keyUp(direction);
        await sleep(500);
    }
}

// ===== 洞天百宝 兑换物品：按商品名加载 assets/商品/<名字>.png 模板匹配 + OCR 判断「已售罄」 =====
// 约定：assets/商品 目录下放商品图标，图片文件名即商品名（如 布匹.png -> 商品名「布匹」）

const EXCHANGE_TPL_DIR = "assets/商品";                                // 商品图标模板目录
const EXCHANGE_MATCH_THRESHOLD = 0.95;                                  // 相似度阈值
const EXCHANGE_SEARCH_RECT = { x: 110, y: 110, w: 1160, h: 800 };      // 商品列表整体搜索区域

// 点击商品后，读取该区域文字判断是否「已售罄」
const SOLD_OUT_REGION = { x: 1500, y: 450, w: 100, h: 50 };
const SOLD_OUT_TEXT = "已售罄";

// 按商品名拼出模板路径，并用 getMat 探测图片是否存在；存在则返回 { name, path }
function resolveExchangeTemplate(name) {
    var key = String(name).trim();
    if (key.length === 0) return null;
    var p = `${EXCHANGE_TPL_DIR}/${key}.png`;
    var mat = getMat(p);           // 读不到会返回 null（getMat 内部已 try/catch）
    if (!mat) {
        log.warn(`assets/商品 下没有「${key}.png」，跳过该商品`);
        return null;
    }
    return { name: key, path: p };
}

// 识别指定区域是否出现「已售罄」
function isSoldOut() {
    const cap = captureGameRegion();
    try {
        const region = cap.DeriveCrop(SOLD_OUT_REGION.x, SOLD_OUT_REGION.y, SOLD_OUT_REGION.w, SOLD_OUT_REGION.h);
        const ro = RecognitionObject.Ocr(0, 0, region.Width, region.Height);
        const res = region.find(ro);
        safeDispose(region);
        if (res.isEmpty()) return false;
        const txt = res.Text || "";
        log.debug(`已售罄识别结果: ${txt.trim()}`);
        return txt.includes(SOLD_OUT_TEXT);
    } catch (e) {
        log.warn(`识别已售罄异常: ${e.message}`);
        return false;
    } finally {
        safeDispose(cap);
    }
}

async function exchangeItems() {
    // 兼容 input-text(逗号字符串) 与 multi-checkbox(数组) 两种存值形态
    const _raw = settings.itemsToBuy;
    const itemsToBuy = (function normalize(v) {
        if (v == null) return [];
        if (Array.isArray(v)) return v.map(it => String(it).trim()).filter(s => s.length > 0);
        var n = (typeof v.Count === "number") ? v.Count
              : (typeof v.length === "number" ? v.length : -1);
        if (n >= 0 && typeof v !== "string") {
            var out = [];
            for (var i = 0; i < n; i++) out.push(String(v[i]).trim());
            return out.filter(s => s.length > 0);
        }
        return String(v).split(",").map(it => it.trim()).filter(s => s.length > 0);
    })(_raw);

    if (itemsToBuy.length === 0) {
        log.warn("未配置要购买的物品");
        return;
    }

    // 按商品名直接解析出可用模板（名字 -> assets/商品/<名字>.png）
    const targets = itemsToBuy.map(resolveExchangeTemplate).filter(t => t !== null);
    if (targets.length === 0) {
        log.warn("assets/商品 下没有可匹配的商品模板，跳过购买");
        return;
    }
    log.info(`本次将兑换: ${targets.map(t => t.name).join(", ")}`);

    log.info("开始兑换物品");
    // 点击洞天百宝
    click(1386, 655);
    await sleep(1000);

    for (const tpl of targets) {
        // 1) 用该商品的图标模板在列表区域匹配，命中即点图标中心
        const hit = findByTemplate(tpl.path, EXCHANGE_SEARCH_RECT.x, EXCHANGE_SEARCH_RECT.y,
                                   EXCHANGE_SEARCH_RECT.w, EXCHANGE_SEARCH_RECT.h,
                                   EXCHANGE_MATCH_THRESHOLD);
        if (!hit) {
            log.info(`「${tpl.name}」，跳过`);
            continue;
        }
        click(hit.x, hit.y);
        await sleep(800);

        // 2) OCR 读取详情区：出现「已售罄」即视为已购买，不执行购买
        if (isSoldOut()) {
            log.info(`「${tpl.name}」已售罄，跳过`);
            continue;
        }

        // 点击购买数量到最大
        await click(1660, 692);
        await sleep(500);

        // 点击确认购买按钮
        await keyPress('F');
        await sleep(1000);
        // 关闭购买结果弹窗
        keyPress("Escape");
        await sleep(1000);

        log.info(`成功购买: ${tpl.name}`);
    }
}

main();
