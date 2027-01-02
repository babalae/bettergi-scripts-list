(async function () {
    // ===== 1. 预处理部分 =====

    // 人机验证
    if (!settings.ifCheck) { log.error("请阅读readme文件并做好相关设置后再运行此脚本！"); return; }

    //初始化配置
    var Material = settings.Material;
    const actiontime = 180;//最大等待时间，单位秒
    const BH = `assets/RecognitionObject/${Material}.png`;
    const ZHIBIANYI = "assets/RecognitionObject/zhibian.png";
    const CHA = "assets/RecognitionObject/cha.png";
    const xingChen = "assets/RecognitionObject/星尘.png";
    const BATTLE_PASS_LEVEL_50 = "assets/RecognitionObject/纪行等级50.png";
    const battlePassLevel50Ro = RecognitionObject.TemplateMatch(
        file.ReadImageMatSync(BATTLE_PASS_LEVEL_50),
        0,
        0,
        1920,
        1080
    );
    const ifAkf = settings.ifAkf;
    const zbyChargingMethod = settings.zbyChargingMethod || settings.chargingMethod || "电气水晶充能";
    const akfChargingMethod = settings.akfChargingMethod || settings.chargingMethod || "电气水晶充能";
    const zbyTeam = settings.ZBYTeamName || settings.TEAMname;
    const akfTeam = settings.AKFTeamName || settings.TEAMname;
    const ifCooking = settings.ifCooking;
    const ifduanZao = settings.ifduanZao;
    const ifShouling = settings.ifShouling;
    const ifMijing = settings.ifMijing;
    const skipCookingWhenBattlePassFull = settings.skipCookingWhenBattlePassFull;
    const skipForgingWhenBattlePassFull = settings.skipForgingWhenBattlePassFull;
    const skipBossWhenBattlePassFull = settings.skipBossWhenBattlePassFull;
    const skipDomainWhenBattlePassFull = settings.skipDomainWhenBattlePassFull;
    const ifbuyNet = settings.ifbuyNet;
    const ifbuyTzq = settings.ifbuyTzq;
    const ifPink = settings.ifPink;
    const ifBlue = settings.ifBlue;
    const ifChange = ifPink || ifBlue;
    const ifLixing = settings.ifLixing;// 领取砺行修远阶段奖励
    const ifLixingFuli = settings.ifLixingFuli;// 领取砺行复礼
    const ifZBY = settings.ifZBY;
    const food = settings.food; // 要烹饪的食物
    const cookCount = settings.cookCount;//烹饪数量
    const mineral = settings.mineral;// 矿石种类
    const mineralFile = `assets/RecognitionObject/${mineral}.png`;// 矿石模板路径
    const BossPartyName = settings.BossPartyName;// 战斗队伍
    let mijingCount = 1;// 自动秘境计数
    // OCR对象用于检测战斗文本
    const ocrRo2 = RecognitionObject.Ocr(0, 0, 1920, 1080);

    // 创建材质到ITEM的映射表
    // 养成道具=1，食物=2，材料=3
    const materialToItemMap = {
        "牛角": 1,
        "苹果": 2, "日落果": 2, "泡泡桔": 2,
        "白铁块": 3, "水晶块": 3, "薄荷": 3, "菜": 3,
        "鸡腿": 3, "蘑菇": 3, "鸟蛋": 3, "兽肉": 3, "甜甜花": 3
    };

    // 直接通过映射获取ITEM值（未匹配时默认0）
    const ITEM = materialToItemMap[Material] || 0;

    if (ifZBY && zbyChargingMethod == "法器角色充能" && (!zbyTeam || zbyTeam.trim() === "")) {
        log.error("您选择了法器角色充能，请在配置页面填写包含法器角色的队伍名称！！！");
        return;// 没选就报错后停止
    }

    // 爱可菲任务始终需要切换到包含爱可菲的队伍
    if (ifAkf && (!akfTeam || akfTeam.trim() === "")) {
        log.error("您选择了拥有爱可菲，请在配置页面填写包含爱可菲的队伍名称！！！");
        return;// 没选就报错后停止
    }

    const username = settings.username || "默认账户";
    const cdRecordPath = `record/${username}_cd.txt`;// 修改CD记录文件路径，包含用户名

    // 定义任务列表
    const tasks = [
        { condition: ifZBY, func: autoZhibian, name: "质变仪" },
        { condition: ifAkf, func: autoAkf, name: "爱可菲" },
        { condition: ifCooking, func: Cooking, name: "做菜", cdRouteName: "每周做菜", skipWhenBattlePassFull: skipCookingWhenBattlePassFull },
        { condition: ifduanZao, func: duanZao, name: "锻造", cdRouteName: "每周锻造", skipWhenBattlePassFull: skipForgingWhenBattlePassFull },
        { condition: ifShouling, func: hitBoss, name: "首领", cdRouteName: "每周首领", skipWhenBattlePassFull: skipBossWhenBattlePassFull },
        { condition: ifMijing, func: AutoDomain, name: "秘境", cdRouteName: "每周秘境", skipWhenBattlePassFull: skipDomainWhenBattlePassFull },
        { condition: ifbuyNet, func: buyNet, name: "购买四方八方之网" },
        { condition: ifbuyTzq, func: buyTzq, name: "购买投资券" },
        { condition: ifChange, func: getPinkandBlue, name: "粉球篮球兑换" },
        { condition: ifLixing, func: claimLixingStageRewards, name: "砺行阶段奖励" },
        { condition: ifLixingFuli, func: claimLixingFuli, name: "砺行复礼" }
    ];

    // ===== 2. 子函数定义部分 =====

    /**
     * 封装函数，执行图片识别及点击操作（测试中，未封装完成，后续会优化逻辑）
     * @param {string} imagefilePath - 模板图片路径
     * @param {number} timeout - 超时时间(秒)
     * @param {number} afterBehavior - 识别后行为(0:无,1:点击,2:按F键)
     * @param {number} debugmodel - 调试模式(0:关闭,1:详细日志)
     * @param {number} xa - 识别区域X坐标
     * @param {number} ya - 识别区域Y坐标
     * @param {number} wa - 识别区域宽度
     * @param {number} ha - 识别区域高度
     * @param {boolean} clickCenter - 是否点击目标中心
     * @param {number} clickOffsetX - 点击位置X轴偏移量
     * @param {number} clickOffsetY - 点击位置Y轴偏移量
     * @param {number} tt - 匹配阈值(0-1)
     */
    async function imageRecognitionEnhanced(
        imagefilePath = "空参数",
        timeout = 10,
        afterBehavior = 0,
        debugmodel = 0,
        xa = 0,
        ya = 0,
        wa = 1920,
        ha = 1080,
        clickCenter = false,  // 新增：是否点击中心
        clickOffsetX = 0,    // 新增：X轴偏移量
        clickOffsetY = 0,    // 新增：Y轴偏移量
        tt = 0.8
    ) {
        // 参数验证
        if (xa + wa > 1920 || ya + ha > 1080) {
            log.info("图片区域超出屏幕范围");
            return { found: false, error: "区域超出屏幕范围" };
        }

        const startTime = Date.now();
        let captureRegion = null;
        let result = { found: false };

        try {
            // 读取模板图像
            const templateImage = file.ReadImageMatSync(imagefilePath);
            if (!templateImage) {
                throw new Error("无法读取模板图像");
            }

            const Imagidentify = RecognitionObject.TemplateMatch(templateImage, true);
            if (tt !== 0.8) {
                Imagidentify.Threshold = tt;
                Imagidentify.InitTemplate();
            }

            // 循环尝试识别
            for (let attempt = 0; attempt < 10; attempt++) {
                if (Date.now() - startTime > timeout * 1000) {
                    if (debugmodel === 1) {
                        log.info(`${timeout}秒超时退出，未找到图片`);
                    }
                    break;
                }

                captureRegion = captureGameRegion();
                if (!captureRegion) {
                    await sleep(200);
                    continue;
                }

                try {
                    const croppedRegion = captureRegion.DeriveCrop(xa, ya, wa, ha);
                    const res = croppedRegion.Find(Imagidentify);

                    if (res.isEmpty()) {
                        if (debugmodel === 1) {
                            log.info("识别图片中...");
                        }
                    } else {
                        // 计算基准点击位置（目标的左上角）
                        let clickX = res.x + xa;
                        let clickY = res.y + ya;

                        // 如果要求点击中心，计算中心点坐标
                        if (clickCenter) {
                            clickX += Math.floor(res.width / 2);
                            clickY += Math.floor(res.height / 2);
                        }

                        // 应用自定义偏移量
                        clickX += clickOffsetX;
                        clickY += clickOffsetY;

                        if (debugmodel === 1) {
                            log.info("计算后点击位置：({x},{y})", clickX, clickY);
                        }

                        // 执行识别后行为
                        if (afterBehavior === 1) {
                            await sleep(1000);
                            click(clickX, clickY);
                        } else if (afterBehavior === 2) {
                            await sleep(1000);
                            keyPress("F");
                        }

                        result = {
                            x: clickX,
                            y: clickY,
                            w: res.width,
                            h: res.height,
                            found: true
                        };
                        break;
                    }
                } finally {
                    if (captureRegion) {
                        captureRegion.dispose();
                        captureRegion = null;
                    }
                }

                await sleep(200);
            }
        } catch (error) {
            log.info(`图像识别错误: ${error.message}`);
            result.error = error.message;
        }

        return result;
    }

    /**
     * 文字OCR识别封装函数（支持空文本匹配任意文字）
     * @param {string} text - 要识别的文字，默认为"空参数"，空字符串会匹配任意文字
     * @param {number} timeout - 超时时间，单位为秒，默认为10秒
     * @param {number} afterBehavior - 点击模式，0=不点击，1=点击文字位置，2=按F键，默认为0
     * @param {number} debugmodel - 调试模式，0=无输出，1=基础日志，2=详细输出，3=立即返回，默认为0
     * @param {number} x - OCR识别区域起始X坐标，默认为0
     * @param {number} y - OCR识别区域起始Y坐标，默认为0
     * @param {number} w - OCR识别区域宽度，默认为1920
     * @param {number} h - OCR识别区域高度，默认为1080
     * @param {number} matchMode - 匹配模式，0=包含匹配，1=精确匹配，默认为0
     * @returns {object} 包含识别结果的对象 {text, x, y, found}
     */
    async function textOCREnhanced(
        text = "空参数",
        timeout = 10,
        afterBehavior = 0,
        debugmodel = 0,
        x = 0,
        y = 0,
        w = 1920,
        h = 1080,
        matchMode = 0
    ) {
        const startTime = Date.now();
        const timeoutMs = timeout * 1000;
        let lastResult = null;
        let captureRegion = null; // 用于存储截图对象

        // 只在调试模式1下输出基本信息
        if (debugmodel === 1) {
            if (text === "") {
                log.info(`OCR: 空文本模式 - 匹配任意文字`);
            } else if (text === "空参数") {
                log.warn(`OCR: 使用默认参数"空参数"`);
            }
        }

        while (Date.now() - startTime < timeoutMs) {
            try {
                // 获取截图并进行OCR识别
                captureRegion = captureGameRegion();
                const resList = captureRegion.findMulti(RecognitionObject.ocr(x, y, w, h));

                // 遍历识别结果
                for (let i = 0; i < resList.count; i++) {
                    const res = resList[i];

                    // 检查是否匹配
                    let isMatched = false;
                    if (text === "") {
                        // 空文本匹配任意文字
                        isMatched = true;
                    } else if (matchMode === 1) {
                        // 精确匹配
                        isMatched = res.text === text;
                    } else {
                        // 包含匹配（默认）
                        isMatched = res.text.includes(text);
                    }

                    if (isMatched) {
                        // 只在调试模式1下输出匹配成功信息
                        if (debugmodel === 1) {
                            log.info(`OCR成功: "${res.text}" 位置(${res.x},${res.y})`);
                        }

                        // 调试模式3: 立即返回
                        if (debugmodel === 3) {
                            // 释放内存
                            if (captureRegion) {
                                captureRegion.dispose();
                            }
                            return { text: res.text, x: res.x, y: res.y, found: true };
                        }

                        // 执行后续行为
                        switch (afterBehavior) {
                            case 1: // 点击文字位置
                                await sleep(1000);
                                click(res.x, res.y);
                                break;
                            case 2: // 按F键
                                await sleep(100);
                                keyPress("F");
                                break;
                            default:
                                // 不执行任何操作
                                break;
                        }

                        // 记录最后一个匹配结果但不立即返回
                        lastResult = { text: res.text, x: res.x, y: res.y, found: true };
                    }
                }

                // 释放截图对象内存
                if (captureRegion) {
                    captureRegion.dispose();
                }

                // 如果找到匹配结果，根据调试模式决定是否立即返回
                if (lastResult && debugmodel !== 2) {
                    return lastResult;
                }

                // 短暂延迟后继续下一轮识别
                await sleep(100);

            } catch (error) {
                // 发生异常时释放内存
                if (captureRegion) {
                    captureRegion.dispose();
                }
                log.error(`OCR异常: ${error.message}`);
                await sleep(100);
            }
        }

        if (debugmodel === 1) {
            // 超时处理
            if (text === "") {
                log.info(`OCR超时: ${timeout}秒内未找到任何文字`);
            } else {
                log.info(`OCR超时: ${timeout}秒内未找到"${text}"`);
            }
        }

        // 返回最后一个结果或未找到
        return lastResult || { found: false };
    }

    //判断队内角色
    async function includes(characterName) {
        var avatars = getAvatars();
        for (let i = 0; i < avatars.length; i++) {
            if (avatars[i] === characterName) {
                await keyPress(String(i + 1));
                await sleep(1500);
                return true;
            }
        }
        return false;
    }

    //兑换功能函数，用于自动完成兑换操作
    async function Exchange(exchangeObject, objName) {
        try {
            await sleep(1000);
            moveMouseTo(1900, 205);
            await leftButtonDown();
            await sleep(1500);
            await leftButtonUp();
            let object = await imageRecognitionEnhanced(exchangeObject, 5, 1, 0, 496, 224, 556, 221, true);
            if (!object.found) {
                log.warn("未找到物品：{objName}，可能本月已兑换", objName);
                moveMouseTo(1900, 210);
                await sleep(800);
                await leftButtonDown();
                await sleep(800);
                moveMouseTo(1900, 960);
                await sleep(800);
                await leftButtonUp();
                let waitObj = await imageRecognitionEnhanced(`assets/RecognitionObject/待刷新${objName}.png`, 5, 0, 0, 441, 163, 1350, 829, true);
                if (waitObj.found) {
                    log.info("在已兑换的物品中找到了{objName}", objName);
                    return true;
                } else {
                    log.error("经过查找仍未找到物品：{objName}", objName);
                    return false;
                }
            }
            await sleep(1000);

            // 识别"兑换"文字按钮的位置
            let duiHuan = await textOCREnhanced("兑换", 5, 0, 0, 1123, 762, 115, 40, 1);

            // 如果找到"兑换"按钮，则执行点击操作
            if (duiHuan.found) {
                // 连续点击指定位置4次，每次间隔150毫秒
                for (let i = 0; i < 4; i++) {
                    await click(1290, 600);
                    await sleep(150);
                }

                // 最后点击"兑换"按钮
                await click(duiHuan.x, duiHuan.y);

                log.info("本月{objName}已完成兑换", objName);

                await sleep(1000);

                await keyPress("VK_ESCAPE");

                return true;
            } else {
                log.warn("未找到兑换按钮，请重试");
                return false;
            }
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行粉球篮球兑换过程中出现错误: {error}", error.message);
        }

    }

    // 等待质变仪完成提示出现。 若超时则强制结束流程。
    async function waitTransformer(deployed) {
        var startTime = new Date();
        await sleep(500);
        var NowTime = new Date();

        // 质变仪判断逻辑
        if (deployed) {
            await sleep(800);

            await keyDown("S");
            await sleep(500);
            await keyUp("S");

            if (zbyChargingMethod == "法器角色充能") {
                const ifbblIn = await includes("芭芭拉");
                if (!ifbblIn) { throw new Error("队伍中未包含角色：芭芭拉"); }
            }
            while ((NowTime - startTime) < actiontime * 1000) {
                const ocrRes = await textOCREnhanced("质变产生了以下物质", 0.7, 1, 0, 539, 251, 800, 425);
                if (ocrRes.found) {
                    click(970, 760);
                    return true;
                }
                if (zbyChargingMethod == "法器角色充能") {
                    leftButtonClick();
                    await sleep(150);
                }
                NowTime = new Date();
            }
        }
        await genshin.returnMainUi();
        log.error(`${actiontime}秒超时，结束质变仪流程！`);
        return false;
    }

    // 独立执行爱可菲厨艺机关并等待获得10份料理
    async function runAkfMachine() {
        var startTime = new Date();
        var NowTime = new Date();
        var getFood = 0;
        var lastIncrementTime = 0;
        const intervalTime = 3000;

        if (akfChargingMethod == "电气水晶充能") {
            const pathCompleted = await AutoPath("全自动爱可菲");
            if (!pathCompleted) {
                throw new Error("爱可菲未能到达电气水晶");
            }
        } else if (akfChargingMethod == "法器角色充能") {
            const ifakfIn = await includes("爱可菲");
            if (!ifakfIn) { throw new Error("队伍中未包含角色:爱可菲"); }

            keyDown("E");
            await sleep(1000);
            keyUp("E");

            await sleep(800);
            await includes("芭芭拉");
        }
        while ((NowTime - startTime) < actiontime * 1000) {
            const ifEarn = await textOCREnhanced("获得", 0.2, 0, 3, 159, 494, 75, 44);
            if (ifEarn.found) {
                const currentTime = new Date().getTime();
                if (currentTime - lastIncrementTime >= intervalTime) {
                    getFood++;
                    lastIncrementTime = currentTime;
                    log.warn(`获得料理数量: ${getFood}`);
                    if (getFood >= 10) {
                        log.warn("获得料理数量已达10，结束流程！");
                        await genshin.returnMainUi();
                        return true;
                    }
                }
            }
            if (akfChargingMethod == "法器角色充能") {
                leftButtonClick();
                await sleep(150);
            }
            await sleep(50);
            NowTime = new Date();
        }
        await genshin.returnMainUi();
        log.error(`${actiontime}秒超时，结束爱可菲流程！`);
        return false;
    }

    //放置质变仪
    async function deployTransformer() {
        //放置质变仪
        await sleep(500);
        await keyPress("B");
        await sleep(1000);

        await handleExpiredItems(); //处理过期物品

        await sleep(1000);
        await click(1067, 57);//点开背包,可做图像识别优化

        const bagOk = await textOCREnhanced("小道具", 3, 0, 3, 126, 17, 99, 53); if (!bagOk.found) { throw new Error("未打开'小道具'页面,请确保背包已正确打开并切换到小道具标签页"); }//确认在小道具界面
        await sleep(500);
        const ZbyResult = await imageRecognitionEnhanced(ZHIBIANYI, 1, 1, 0);//识别质变仪图片
        if (!ZbyResult.found) {
            await genshin.returnMainUi();
            log.warn("'质变仪CD中'或'未找到质变仪!'");
            return false;//质变仪找不到就直接退出
        } else {
            await sleep(1000);
            await click(1699, 1004);
            await sleep(1000);//点击部署操作
            await genshin.returnMainUi();
        }
        return true;
    }

    //参量质变仪放入“薄荷”交互流程
    async function insertMaterial() {
        log.info("请确保所选材料足够，现在开始部署！！");
        //检测并进入质变仪界面
        await middleButtonClick();
        await sleep(1000);
        let Fmeun = await textOCREnhanced("参量质变仪", 2, 2, 0, 1205, 508, 140, 53);//单条F检测
        await keyPress("F");
        let CHAx = await imageRecognitionEnhanced(CHA, 3, 0, 0, 1766, 3, 140, 90);
        if (!Fmeun.found && !CHAx.found) { return false; }

        //检测是否到达材料页面
        const startTransform = await textOCREnhanced("进行质变", 3, 0, 3, 1675, 994, 150, 50); if (!startTransform.found) { throw new Error("质变仪页面未打开"); }//单条F检测
        await sleep(500);
        let itemResult;
        switch (ITEM) {
            case 1:
                await click(863, 47); // 初始化与'1养成道具'相关的设置或资源
                itemResult = await textOCREnhanced("养成道具", 3, 0, 3, 120, 19, 240, 50); if (!itemResult.found) { throw new Error("'养成道具'页面未打开"); }
                break;
            case 2:
                await click(959, 45);// 初始化与'2食物'相关的设置或资源
                itemResult = await textOCREnhanced("食物", 3, 0, 3, 124, 16, 93, 63); if (!itemResult.found) { throw new Error("'食物'页面未打开"); }
                break;
            case 3:
                await click(1050, 50); // 初始化与'3材料'相关的设置或资源
                itemResult = await textOCREnhanced("材料", 3, 0, 3, 124, 16, 93, 63); if (!itemResult.found) { throw new Error("'材料'页面未打开"); }
                break;
            default:
                // 处理未知ITEM值的情况
                break;
        }

        //滚轮预操作
        await moveMouseTo(1287, 131);
        await sleep(100);
        await leftButtonDown();
        await sleep(100);
        await moveMouseTo(1287, 161);
        // 薄荷图片检测
        let YOffset = 0; // Y轴偏移量，根据需要调整
        const maxRetries = 20; // 最大重试次数
        let retries = 0; // 当前重试次数
        while (retries < maxRetries) {
            const ifBh = await imageRecognitionEnhanced(BH, 1, 0, 0, 115, 115, 1155, 845);
            if (ifBh.found) {
                await leftButtonUp();
                await sleep(500);
                await click(ifBh.x, ifBh.y);
                await sleep(1000);
                await click(440, 1008);  //选择最大数量
                await sleep(1000);
                await click(1792, 1019); //质变按钮
                const zbPanel = await textOCREnhanced("参量质变仪", 3, 0, 3, 828, 253, 265, 73); if (!zbPanel.found) { log.error("单种材料不足，退出！"); }
                await sleep(1000);
                await click(1183, 764); //确认 ;
                await sleep(1000);
                await genshin.returnMainUi();
                return true
            }
            retries++; // 重试次数加1
            //滚轮操作
            YOffset += 50;
            await sleep(500);
            if (retries === maxRetries || 161 + YOffset > 1080) {
                await leftButtonUp();
                await sleep(100);
                await moveMouseTo(1287, 131);
                await genshin.returnMainUi();
                log.error("未找到材料！");
            }
            await moveMouseTo(1287, 161 + YOffset);
            await sleep(300);
        }
        log.info("材料准备完成，开始任务！！！");
    }

    //切换队伍
    async function switchPartyIfNeeded(partyName) {
        if (!partyName) {
            await genshin.returnMainUi();
            return;
        }
        try {
            log.info("正在尝试切换至" + partyName);
            if (!await genshin.switchParty(partyName)) {
                log.info("切换队伍失败，前往七天神像重试");
                await genshin.tpToStatueOfTheSeven();
                await genshin.switchParty(partyName);
            }
        } catch {
            log.error("队伍切换失败，可能处于联机模式或其他不可切换状态");
            notification.error(`队伍切换失败，可能处于联机模式或其他不可切换状态`);
            await genshin.returnMainUi();
        }
    }

    //寻路函数
    async function AutoPath(locationName) {
        try {
            let filePath = `assets/${locationName}.json`;
            await pathingScript.runFile(filePath);
            return true;
        } catch (error) {
            log.error(`执行 ${locationName} 路径时发生错误: ${error.message}`);
            return false;
        }
    }

    // 背包过期物品识别
    async function handleExpiredItems() {
        const ifGuoqi = await textOCREnhanced("物品过期", 1.5, 0, 3, 870, 280, 170, 40);
        if (ifGuoqi.found) {
            log.info("检测到过期物品，正在处理...");
            await sleep(500);
            await click(980, 750); // 点击确认按钮，关闭提示
        } else {
            log.info("未检测到过期物品");
        }
    }

    // 获取当前时间七天后的时间戳
    function getSevenDaysLater() {
        const now = new Date();
        const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 当前时间 + 7天
        return sevenDaysLater.toISOString();
    }

    // 游戏服务器刷新时间按 UTC+8 计算，避免运行环境时区不同造成偏差
    const SERVER_TIMEZONE_OFFSET_MS = 8 * 60 * 60 * 1000;

    // 返回“下一次周一 04:00（UTC+8）”的时间戳。
    // 周一 04:00 前运行时，目标应是“当天 04:00”，而不是再下一周。
    function getNextMonday4AMISO() {
        const nowMs = Date.now();
        const serverNowMs = nowMs + SERVER_TIMEZONE_OFFSET_MS;
        const serverNow = new Date(serverNowMs);

        const currentDay = serverNow.getUTCDay();
        const daysUntilMonday = (1 - currentDay + 7) % 7;

        let targetServerMs = Date.UTC(
            serverNow.getUTCFullYear(),
            serverNow.getUTCMonth(),
            serverNow.getUTCDate() + daysUntilMonday,
            4, 0, 0, 0
        );

        // 如果本周一 04:00 已经过了，才进入下一周
        if (targetServerMs <= serverNowMs) {
            targetServerMs += 7 * 24 * 60 * 60 * 1000;
        }

        return new Date(targetServerMs - SERVER_TIMEZONE_OFFSET_MS).toISOString();
    }

    // 返回“下一次周五 04:00（UTC+8）”的时间戳（砺行修远阶段奖励 / 砺行复礼的CD）。
    // 周五 04:00 前运行时，目标应是“当天 04:00”。
    function getNextFriday4AMISO() {
        const nowMs = Date.now();
        const serverNowMs = nowMs + SERVER_TIMEZONE_OFFSET_MS;
        const serverNow = new Date(serverNowMs);

        const currentDay = serverNow.getUTCDay();
        const daysUntilFriday = (5 - currentDay + 7) % 7;

        let targetServerMs = Date.UTC(
            serverNow.getUTCFullYear(),
            serverNow.getUTCMonth(),
            serverNow.getUTCDate() + daysUntilFriday,
            4, 0, 0, 0
        );

        // 如果本周五 04:00 已经过了，才进入下一周
        if (targetServerMs <= serverNowMs) {
            targetServerMs += 7 * 24 * 60 * 60 * 1000;
        }

        return new Date(targetServerMs - SERVER_TIMEZONE_OFFSET_MS).toISOString();
    }

    // 返回“下一次每月 1 日 04:00（UTC+8）”的时间戳。
    // 1 日 04:00 前运行时，目标应是“当天 04:00”。
    function getNextMonthFirst4AMISO() {
        const nowMs = Date.now();
        const serverNowMs = nowMs + SERVER_TIMEZONE_OFFSET_MS;
        const serverNow = new Date(serverNowMs);

        let targetServerMs = Date.UTC(
            serverNow.getUTCFullYear(),
            serverNow.getUTCMonth(),
            1, 4, 0, 0, 0
        );

        if (targetServerMs <= serverNowMs) {
            targetServerMs = Date.UTC(
                serverNow.getUTCFullYear(),
                serverNow.getUTCMonth() + 1,
                1, 4, 0, 0, 0
            );
        }

        return new Date(targetServerMs - SERVER_TIMEZONE_OFFSET_MS).toISOString();
    }

    // 检查文件是否存在
    async function checkFileExists(filePath) {
        try {
            // 尝试读取文件，如果成功则文件存在
            await file.readText(filePath);
            return true;
        } catch (e) {
            // 如果读取失败，则文件可能不存在
            return false;
        }
    }

    // 读取CD记录
    async function readCDRecords() {
        let records = {};

        // 使用基础方法检查文件是否存在
        const fileExists = await checkFileExists(cdRecordPath);
        if (fileExists) {
            try {
                const content = await file.readText(cdRecordPath);
                const lines = content.split('\n');

                for (const line of lines) {
                    const cleanLine = line.trim();
                    if (!cleanLine) continue;

                    // 只按第一个 :: 分隔，并清理 Windows CRLF 残留的 \r / 空格。
                    const separatorIndex = cleanLine.indexOf('::');
                    if (separatorIndex < 0) {
                        log.warn(`忽略格式错误的CD记录：${cleanLine}`);
                        continue;
                    }

                    const name = cleanLine.slice(0, separatorIndex).trim();
                    const timestamp = cleanLine.slice(separatorIndex + 2).trim();
                    if (name && timestamp) {
                        records[name] = timestamp;
                    }
                }

                // 迁移旧版本共用的“质变仪&爱可菲”CD记录。
                // 已存在的新记录优先，避免迁移时覆盖较新的独立CD。
                const legacyRouteName = "质变仪&爱可菲";
                if (records[legacyRouteName]) {
                    if (!records["质变仪"]) {
                        records["质变仪"] = records[legacyRouteName];
                    }
                    if (!records["爱可菲"]) {
                        records["爱可菲"] = records[legacyRouteName];
                    }
                    delete records[legacyRouteName];
                    await writeCDRecords(records);
                    log.info("已迁移并移除旧版质变仪&爱可菲CD记录");
                }
            } catch (e) {
                log.error(`读取CD记录失败: ${e}`);
            }
        }

        return records;
    }

    // 写入CD记录
    async function writeCDRecords(records) {
        let content = '';

        for (const name in records) {
            content += `${name}::${records[name]}\n`;
        }

        // 发布包中会携带 record 目录；这里仍为旧安装或目录被删除的情况兜底。
        if (typeof file.mkdir === 'function') {
            try {
                await file.mkdir('record');
            } catch (e) {
                // 目录已存在时部分运行环境也会抛错，交给实际写入结果判断。
            }
        }

        try {
            await file.writeText(cdRecordPath, content);
        } catch (e) {
            log.error(`写入CD记录失败，任务下次仍会执行: ${e}`);
            throw new Error(`无法保存CD记录 ${cdRecordPath}: ${e.message || e}`);
        }
    }

    // 检查路线是否可执行（CD是否已刷新）
    function isRouteAvailable(routeName, cdRecords) {
        // 如果记录中没有该路线，说明是第一次执行，可以执行
        if (!cdRecords[routeName]) {
            return true;
        }

        const rawTimestamp = String(cdRecords[routeName]).trim();

        // 兼容 ISO 时间字符串，也兼容以后可能改成的毫秒时间戳。
        let cdTimeMs;
        if (/^\d+$/.test(rawTimestamp)) {
            cdTimeMs = Number(rawTimestamp);
        } else {
            cdTimeMs = Date.parse(rawTimestamp);
        }

        // 记录损坏时不能让任务永久锁死：警告后允许重新执行并覆盖旧记录。
        if (!Number.isFinite(cdTimeMs)) {
            log.warn(`${routeName}的CD记录时间无效：${rawTimestamp}，本次按已刷新处理`);
            return true;
        }

        const nowMs = Date.now();
        if (nowMs >= cdTimeMs) {
            log.info(`${routeName}CD已到期，允许执行`);
            return true;
        }

        const remainingMinutes = Math.ceil((cdTimeMs - nowMs) / 60000);
        const displayTime = new Date(cdTimeMs + SERVER_TIMEZONE_OFFSET_MS)
            .toISOString()
            .replace('T', ' ')
            .slice(0, 19);
        log.info(`${routeName}下次刷新：${displayTime} (UTC+8)，剩余约${remainingMinutes}分钟`);
        return false;
    }

    // 自动战斗函数
    async function autoFight(timeout) {
        const cts = new CancellationTokenSource();
        dispatcher.runTask(new SoloTask("AutoFight"), cts);

        const startTime = Date.now();
        let fightResult = false;

        while (Date.now() - startTime < timeout) {
            let captureRegion = null;
            try {
                captureRegion = captureGameRegion();
                if (recognizeFightText(captureRegion)) {
                    fightResult = true;
                    break;
                }
            } finally {
                // 确保捕获的区域被正确释放
                if (captureRegion) {
                    captureRegion.dispose();
                    captureRegion = null;
                }
            }
            await sleep(1000);
        }

        cts.cancel();
        return fightResult;
    }

    // 战斗文本识别函数
    function recognizeFightText(captureRegion) {
        try {
            const result = captureRegion.find(ocrRo2);
            const text = result.text;
            const keywords = ["挑战成功", "达成", "挑战达成"];

            for (const keyword of keywords) {
                if (text.includes(keyword)) {
                    return true;
                }
            }
            return false;
        } catch (error) {
            log.error("OCR识别出错: {0}", error);
            return false;
        }
    }

    // 自动秘境
    async function fuben() {
        await genshin.tp(1167.9833984375, 662.7353515625);// 太山府

        await sleep(1500);
        keyPress("F");

        await textOCREnhanced("单人挑战", 8, 1, 0, 1615, 990, 220, 50);// 等待“单人挑战”出现
        await sleep(10);
        await textOCREnhanced("开始挑战", 8, 1, 0, 1615, 990, 220, 50);// 等待“开始挑战”出现
        await sleep(10);
        await textOCREnhanced("地脉异常", 10, 1, 0, 840, 405, 180, 55);// 等待“地脉异常”出现

        await sleep(1000);

        let success;
        for (let attempt = 0; attempt < 10; attempt++) {
            success = await textOCREnhanced("启动", 0.5, 0, 3, 1210, 500, 85, 85);
            if (success.found) {
                keyPress("F");
                break;
            } else {
                keyDown("W");
                await sleep(2500);
                keyUp("W");
            }
        }

        if (!success.found) {
            log.warn("未找到秘境启动按钮！");
            return false;
        }
    }

    // 质变仪
    async function autoZhibian() {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            const routeName = "质变仪";

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await sleep(500);
            await keyPress("B");
            await sleep(1000);

            await handleExpiredItems(); //处理过期物品

            await sleep(1000);
            await click(1067, 57);//点开背包,可做图像识别优化

            const ifXdj = await textOCREnhanced("小道具", 3, 0, 3, 126, 17, 99, 53); if (!ifXdj.found) { throw new Error("未打开'小道具'页面,请确保背包已正确打开并切换到小道具标签页"); }//确认在小道具界面
            await sleep(500);
            const res1 = await imageRecognitionEnhanced(ZHIBIANYI, 1, 1, 0);//识别质变仪图片
            if (res1.found) {
                await genshin.returnMainUi();
                log.info("质变仪CD已刷新！");
            } else {
                log.warn("'质变仪CD中'或'未找到质变仪!'");
                await genshin.returnMainUi();
                return;
            }

            await switchPartyIfNeeded(zbyTeam); //切换到指定队伍

            if (zbyChargingMethod == "电气水晶充能") {
                await AutoPath("全自动质变仪");
            } else if (zbyChargingMethod == "法器角色充能") {
                await genshin.tp(-874.724609375, 2276.950439453125);
                await genshin.returnMainUi();
                await sleep(1000);
            }

            const deployed = await deployTransformer();//部署质变仪
            if (!deployed) {
                log.error("质变仪未找到或在cd中");
            } else {
                await insertMaterial();//放入材料并开始质变流程
            }

            const completed = await waitTransformer(deployed);//等待质变完成
            if (!completed) { return; }
            log.info("任务执行完成！！！");

            // 更新CD记录（设置为6天22小时后）
            const now = new Date();
            const sevenDaysLater = new Date(now.getTime() + ((6 * 24 + 22) * 3600000)); // 当前时间 + 6天22小时
            updatedRecords[routeName] = sevenDaysLater.toISOString();
            await writeCDRecords(updatedRecords);
            log.info("本周质变仪任务已完成！");
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行质变仪任务过程中出现错误: {error}", error.message);
        }
    }

    // 爱可菲
    async function autoAkf() {
        try {
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };
            const routeName = "爱可菲";

            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await switchPartyIfNeeded(akfTeam);
            const completed = await runAkfMachine();
            if (!completed) {
                // 爱可菲流程已启动但在等待奖励时超时。按周一 4 点刷新规则写入保护性 CD，
                // 避免奖励 OCR 偶发失败时每天重复执行。
                updatedRecords[routeName] = getNextMonday4AMISO();
                await writeCDRecords(updatedRecords);
                log.warn("爱可菲流程超时，已记录至下周一4点CD，避免重复执行");
                return;
            }

            updatedRecords[routeName] = getNextMonday4AMISO();
            await writeCDRecords(updatedRecords);
            log.info("本周爱可菲任务已完成！");
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行爱可菲任务过程中出现错误: {error}", error.message);
        }
    }

    // 每周做菜
    async function Cooking() {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            const routeName = "每周做菜";

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await AutoPath("每周做菜");
            await sleep(10);
            keyDown("VK_MENU");
            await sleep(500);

            const res1 = await textOCREnhanced("烹饪", 5, 0, 3, 1150, 460, 155, 155);
            if (res1.found) {
                click(res1.x + 15, res1.y + 15);
            }

            await sleep(800);
            keyUp("VK_MENU");
            await sleep(1000);

            click(145, 1015);// 筛选
            await sleep(800);

            click(195, 1015);// 重置
            await sleep(800);

            click(500, 1020);// 确认筛选
            await sleep(800);

            //滚轮预操作
            await moveMouseTo(1287, 131);
            await sleep(100);
            await leftButtonDown();
            await sleep(100);
            await moveMouseTo(1287, 161);

            let YOffset = 0; // Y轴偏移量，根据需要调整
            const maxRetries = 20; // 最大重试次数
            let retries = 0; // 当前重试次数
            while (retries < maxRetries) {
                const res2 = await textOCREnhanced(food, 1, 0, 3, 116, 116, 1165, 880);
                if (res2.found) {
                    await leftButtonUp();
                    await sleep(500);
                    await click(res2.x + 50, res2.y - 60);
                    await sleep(1000);

                    await sleep(1000);
                    click(1700, 1020);// 制作
                    await sleep(1000);

                    await textOCREnhanced("自动烹饪", 5, 1, 0, 725, 1000, 130, 45);
                    await sleep(800);
                    click(960, 460);
                    await sleep(800);
                    inputText(cookCount);
                    await sleep(800);
                    click(1190, 755);
                    await sleep(2500); // 等待烹饪完成

                    await genshin.returnMainUi();
                    log.info("本周烹饪任务已完成！");

                    // 更新CD记录
                    updatedRecords[routeName] = getNextMonday4AMISO();
                    await writeCDRecords(updatedRecords);

                    return;
                }
                retries++; // 重试次数加1
                //滚轮操作
                YOffset += 50;
                await sleep(500);
                if (retries === maxRetries || 161 + YOffset > 1080) {
                    await leftButtonUp();
                    await sleep(100);
                    await moveMouseTo(1287, 131);
                    await genshin.returnMainUi();
                    log.error("料理未找到！");
                }
                await moveMouseTo(1287, 161 + YOffset);
                await sleep(300);
            }
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行烹饪任务过程中出现错误: {error}", error.message);
        }
    }

    // 每周锻造
    async function duanZao() {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            const routeName = "每周锻造";

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await AutoPath("瓦格纳");
            keyDown("VK_MENU");
            await textOCREnhanced("瓦格纳", 5, 1, 0, 1150, 460, 155, 155);
            await sleep(800);
            keyUp("VK_MENU");

            click(960, 540);// 对话
            await sleep(1000);

            await textOCREnhanced("委托锻造", 5, 1, 0, 1150, 400, 300, 300);
            await sleep(1500);

            click(960, 540);// 对话
            await sleep(1500);

            const res1 = await textOCREnhanced("可收取", 1, 0, 3, 625, 265, 130, 50);
            if (res1.found) {
                click(180, 1015);// 全部领取
                await sleep(1500);

                click(980, 900);// 确认按钮
                await sleep(1500);

                click(220, 145);// 点击配方
                await sleep(1000);
            }

            click(360, 1015);// 筛选按钮
            await sleep(1500);
            await textOCREnhanced("武器升级材料", 5, 1, 0, 30, 170, 410, 60);
            await sleep(1500);

            await imageRecognitionEnhanced(mineralFile, 10, 1, 0, 40, 210, 720, 770)
            await sleep(1500);

            for (let i = 0; i < 4; i++) {
                click(1760, 1015);// 开始锻造
                await sleep(300);
            }

            await genshin.returnMainUi();
            log.info("本周锻造任务已完成！");

            // 更新CD记录
            updatedRecords[routeName] = getNextMonday4AMISO();
            await writeCDRecords(updatedRecords);
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行锻造任务过程中出现错误: {error}", error.message);
        }
    }

    // 每周首领
    async function hitBoss() {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            const routeName = "每周首领";

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await genshin.tpToStatueOfTheSeven();// 先去神像确保状态和队伍切换
            await switchPartyIfNeeded(BossPartyName);
            await sleep(5000);

            for (let i = 1; i <= 10; i++) {
                if (i % 2 == 0) { await AutoPath("爆炎树"); }
                else if (i % 2 != 0) { await AutoPath("急冻树"); }
                await sleep(10);
                log.info("第" + i + "次首领已击败！")
            }

            log.info("本周首领击败任务已完成！");

            // 更新CD记录
            updatedRecords[routeName] = getNextMonday4AMISO();
            await writeCDRecords(updatedRecords);
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行首领任务过程中出现错误: {error}", error.message);
        }
    }

    // 每周秘境
    async function AutoDomain() {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            const routeName = "每周秘境";

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await genshin.tpToStatueOfTheSeven();// 先去神像确保状态和队伍切换
            await switchPartyIfNeeded(BossPartyName);
            await sleep(5000);

            while (mijingCount <= 10) {
                log.info(`正在进行第${mijingCount}次秘境挑战`);
                await fuben();
                // 开始自动战斗
                log.info("开始自动战斗");
                const fightResult = await autoFight(120000); // 120秒战斗超时

                if (fightResult) {
                    log.info(`战斗成功！当前完成 ${mijingCount} 次`);
                } else {
                    log.error("战斗失败，终止脚本");
                    break;
                }
                await sleep(1500);
                mijingCount++;
            }
            log.info("本周秘境任务已完成！");

            // 更新CD记录
            updatedRecords[routeName] = getNextMonday4AMISO();
            await writeCDRecords(updatedRecords);

            await genshin.tpToStatueOfTheSeven();// 回一次神像
            await sleep(5000);
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行秘境任务过程中出现错误: {error}", error.message);
        }
    }

    // 购买四方八方之网
    async function buyNet() {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            const routeName = "购买四方网";

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await AutoPath("四方八方之网");
            await sleep(800);

            keyPress("F");
            await sleep(1300);

            click(960, 540);// 对话
            await sleep(1000);

            await textOCREnhanced("购买", 3, 1, 0, 1320, 630, 130, 60);// 对话：购买四方八方之网
            await sleep(1000);

            const res1 = await textOCREnhanced("已售罄", 1, 0, 3, 1515, 920, 90, 35);
            if (!res1.found) {
                click(1670, 1015);
                await sleep(800);

                for (let i = 0; i < 7; i++) {// 拉满拉满，TMD全部拉满
                    click(1290, 600);
                    await sleep(150);
                }

                click(1175, 780);// 点击购买
                await sleep(300);
                await genshin.returnMainUi();

                log.info("本周四方网购买任务已完成！");

                // 更新CD记录
                updatedRecords[routeName] = getNextMonday4AMISO();
                await writeCDRecords(updatedRecords);
            } else {
                log.warn("四方网CD未刷新！！！");
            }
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行四方网任务过程中出现错误: {error}", error.message);
        }
    }

    // 购买投资券
    async function buyTzq() {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            const routeName = "投资券";

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            await AutoPath("投资券");

            await sleep(1000);
            keyPress("F");
            await sleep(1000);
            click(960, 540);
            await sleep(2000);

            await textOCREnhanced("我要结算", 3, 1, 0, 1325, 550, 250, 55);

            await sleep(1000);
            click(960, 540);
            await sleep(1000);

            const notHave = await textOCREnhanced("没有投资券", 3, 0, 3, 830, 925, 160, 50);
            if (notHave.found) {
                click(960, 540);
                await sleep(1500);

                click(960, 540);
                await sleep(1500);

                click(1700, 1000);
                await sleep(1000);

                for (let i = 0; i < 8; i++) {
                    click(1295, 600);
                    await sleep(100);
                }
                click(1180, 780);
                await sleep(1000);

                await genshin.returnMainUi();

                await sleep(1000);
                keyPress("F");
                await sleep(1000);
                click(960, 540);
                await sleep(1500);

                await textOCREnhanced("我要结算", 3, 1, 0, 1325, 500, 250, 80);

                await sleep(1000);
                click(960, 540);
                await sleep(1000);
            }
            keyPress("F");
            await sleep(1000);

            click(110, 185);
            await sleep(1000);
            click(1235, 815);
            await sleep(1000);
            click(1620, 1020);
            await sleep(2500);

            click(1620, 1020);

            log.info("本周投资券已提交！");

            // 更新CD记录
            updatedRecords[routeName] = getNextMonday4AMISO();
            await writeCDRecords(updatedRecords);
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行投资券过程中出现错误: {error}", error.message);
        }
    }

    // 粉球蓝球入口
    async function getPinkandBlue() {
        if (ifPink) { await stardustExchange("纠缠之缘"); }
        if (ifBlue) { await stardustExchange("相遇之缘"); }
        await genshin.returnMainUi();
    }

    // 粉球蓝球兑换
    async function stardustExchange(routeName) {
        try {
            // 读取CD记录
            const cdRecords = await readCDRecords();
            let updatedRecords = { ...cdRecords };

            // 检查CD
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info(routeName + "CD未刷新，跳过本次执行");
                return;
            }

            log.info("正在进行本月{routeName}兑换……", routeName);
            let ifXingChen = await imageRecognitionEnhanced(xingChen, 5, 0, 0, 1130, 355, 315, 300);
            if (!ifXingChen.found) {
                await genshin.returnMainUi();
                await sleep(1000);
                await keyPress("VK_ESCAPE");
                await sleep(1000);
                await textOCREnhanced("祈愿", 10, 1, 0, 318, 863, 65, 30, 1);
                await textOCREnhanced("尘辉兑换", 10, 1, 0, 100, 1005, 110, 35, 1);
                await textOCREnhanced("星尘兑换", 10, 1, 0, 768, 104, 260, 46, 1);
                ifXingChen = await imageRecognitionEnhanced(xingChen, 5, 0, 0, 1226, 451, 100, 60);
                if (!ifXingChen.found) {
                    await textOCREnhanced("星尘兑换", 10, 1, 0, 768, 104, 260, 46, 1);
                }
                await sleep(1000);
            }

            let getIt = await Exchange(`assets/RecognitionObject/${routeName}.png`, routeName);

            if (getIt) {
                // 更新CD记录
                updatedRecords[routeName] = getNextMonthFirst4AMISO();
                await writeCDRecords(updatedRecords);
            }
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行粉球篮球兑换过程中出现错误: {error}", error.message);
        }
    }

    // ===== 砺行修远：阶段奖励 / 砺行复礼（两个独立任务） =====
    // 两者任务、CD 记录与失败处理完全独立：
    //   「砺行修远」阶段奖励 —— CD 记录名 砺行修远
    //   「砺行复礼」         —— CD 记录名 砺行复礼
    // 任一任务出错或跳过都不会影响另一个任务。
    // 两个都启用时只按一次 F1：后执行的任务通过 lixingSession 复用已打开的领取页。

    // 仅在每周五、六、日可领取（0=周日，5=周五，6=周六）
    function isLixingClaimDay() {
        // 与 CD 计算保持同一套时区：按 UTC+8 的星期判断（0=周日，5=周五，6=周六）
        const serverNow = new Date(Date.now() + SERVER_TIMEZONE_OFFSET_MS);
        const today = serverNow.getUTCDay();
        return today === 5 || today === 6 || today === 0;
    }

    // 打开「冒险之证 → 委托 → 查看详情」领取页，并读取本周完成进度
    // 成功返回 { ok: true, progressCount }，失败返回 { ok: false, reason }
    // 本次运行内共享砺行领取页，两个字段职责分开：
    //   pageOpened —— 页面是否已按 F1 打开过，只决定要不要重新导航
    //   page       —— 已确认的页面结论（只有确定的结果才会写入）
    // 识别失败（OCR 未命中、进度解析失败）不写入 page，这样后执行的砺行任务会在
    // 同一个页面上重新识别，不会因为一次 OCR 失误被连带跳过，也不需要再次按 F1。
    const lixingSession = { pageOpened: false, page: null };

    async function openLixingClaimPage() {
        // 本次运行已经拿到过确定的页面结论：直接复用，不再进入
        if (lixingSession.page) {
            const cached = lixingSession.page;
            log.info(cached.ok
                ? `复用本次运行已打开的领取页（完成进度 ${cached.progressCount}/8），不再重复按 F1`
                : `复用本次运行已打开的领取页（${cached.reason}），不再重复按 F1`);
            return cached;
        }

        // 页面只进一次：若上一次进来过但没读到结果（例如 OCR 失败），这里只重新识别
        if (!lixingSession.pageOpened) {
            await genshin.returnMainUi();
            await sleep(1000);
            await keyPress("F1");
            await sleep(1500);
            click(288, 348); // 委托
            await sleep(1500);
            click(547, 477); // 查看详情
            await sleep(2500);
            lixingSession.pageOpened = true;
        }

        // 只有确定的结果才写入共享状态，失败结果一律不缓存
        const rememberConfirmed = (result) => {
            lixingSession.page = result;
            return result;
        };

        // 先识别本周砺行目标状态：没识别到“已完成”一律视为未完成
        // “本周进度 已完成”的文字在 y=382～404，识别区域上下要留出余量，不能切到文字
        const finished = await textOCREnhanced("已完成", 3, 0, 0, 520, 360, 260, 60);
        if (!finished.found) {
            // 这里分不出“本周确实未完成”和“OCR 没认出来”，属于不确定结果，不写缓存：
            // 保留 pageOpened，后执行的砺行任务会在同一页面重新识别，不会被这一次失败连带跳过
            log.warn("未识别到本周砺行目标状态（已完成），本次不领取；页面已打开，后续砺行任务会在同一页面重试识别");
            return { ok: false, reason: "未识别到本周砺行目标状态（已完成）" };
        }

        // 读取“完成进度：X/8”，区域为 (1245,552) 到 (1409,581)
        let progressResult = await textOCREnhanced("完成进度", 2, 0, 3, 1245, 552, 164, 29);
        if (!progressResult.found) {
            progressResult = await textOCREnhanced("", 2, 0, 3, 1245, 552, 164, 29);
        }

        const progressText = (progressResult.text || "")
            .replace(/\s/g, "")
            .replace(/[：:]/g, "")
            .replace(/／/g, "/");

        // 进度取“/”前面的数字；若识别成“X/8”这种没有数字的情况则视为识别失败
        const slashIndex = progressText.indexOf("/");
        const numberMatched = slashIndex >= 0
            ? progressText.slice(0, slashIndex).match(/(\d+)/)
            : progressText.match(/(\d+)/);

        if (!numberMatched) {
            // 同样属于识别失败：不写缓存，后执行的砺行任务在同一页面重新识别
            log.warn(`未能识别到“完成进度：X/8”（当前识别结果：“${progressText}”），本次不领取；页面已打开，后续砺行任务会在同一页面重试识别`);
            return { ok: false, reason: `未能识别到“完成进度：X/8”（当前识别结果：“${progressText}”）` };
        }

        return rememberConfirmed({ ok: true, progressCount: Number(numberMatched[1]) });
    }

    // 记录指定路线 CD 到下周五 4 点
    async function recordLixingCD(routeName) {
        const records = await readCDRecords();
        records[routeName] = getNextFriday4AMISO();
        await writeCDRecords(records);
        log.info(`${routeName}：已记录冷却，下次可领取时间 ${records[routeName]}`);
    }

    // 领取砺行修远阶段奖励
    async function claimLixingStageRewards() {
        const routeName = "砺行修远";
        // 奖励 1~7 的点击坐标与对应名称（名称只用于日志，便于对照排查）
        const rewardPoints = [
            { no: 1, name: "精锻用魔矿", x: 1074, y: 530 },
            { no: 2, name: "智识之冕", x: 1161, y: 644 },
            { no: 3, name: "大英雄的经验", x: 1289, y: 704 },
            { no: 4, name: "祝圣之霜", x: 1424, y: 686 },
            { no: 5, name: "摩拉", x: 1562, y: 602 },
            { no: 6, name: "启圣之尘", x: 1603, y: 470 },
            { no: 7, name: "祝圣精华", x: 1513, y: 343 }
        ];
        const CHECKMARK_IMG = "assets/RecognitionObject/打勾.png";

        try {
            // 读取CD记录（仅本任务自己的记录）
            const cdRecords = await readCDRecords();
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info("砺行阶段奖励本周已领取，跳过本次执行");
                return;
            }

            if (!isLixingClaimDay()) {
                log.info("砺行阶段奖励仅在每周五、六、日可领取，今日跳过");
                return;
            }

            const page = await openLixingClaimPage();
            if (!page.ok) {
                log.info(`砺行阶段奖励：${page.reason}，本次不领取`);
                return;
            }

            const progressCount = page.progressCount;
            log.info(`砺行修远完成进度：${progressCount}/8`);
            notification.send(`砺行阶段奖励：完成进度 ${progressCount}/8，开始检查`);

            if (progressCount <= 0) {
                log.info("当前完成进度为 0，没有可领取的阶段奖励");
                return;
            }

            // 匹配打勾图片，统计已领取的奖励（需要多匹配，这里直接内联识别）
            const checkmarks = [];
            let captureRegion = null;
            try {
                captureRegion = captureGameRegion();
                if (captureRegion) {
                    const resList = captureRegion.findMulti(RecognitionObject.TemplateMatch(file.ReadImageMatSync(CHECKMARK_IMG)));
                    for (let i = 0; i < resList.count; i++) {
                        const res = resList[i];
                        checkmarks.push({
                            x: res.x + Math.floor((res.width || 0) / 2),
                            y: res.y + Math.floor((res.height || 0) / 2)
                        });
                    }
                }
            } finally {
                if (captureRegion) {
                    captureRegion.dispose();
                    captureRegion = null;
                }
            }
            // 只有 7 个可点击的阶段奖励，进度超过 7 的部分（命座）不参与领取
            const claimableCount = Math.min(progressCount, rewardPoints.length);
            // 阶段奖励的打勾固定挂在奖励图标的左下方，实测偏移 dx∈[-51,-23]、dy∈[34,52]
            // 命座的打勾虽然也可能落在某个奖励点的左下方，但偏移量远大于此（相对7号约 dx=-264、dy=183）
            // 因此用“方向 + 范围”的矩形框判定，比单纯比较距离更稳
            const MARK_OFFSET_X_MIN = -90;
            const MARK_OFFSET_X_MAX = 0;
            const MARK_OFFSET_Y_MIN = 15;
            const MARK_OFFSET_Y_MAX = 85;

            // 先为每个打勾找出偏移量落在矩形框内的奖励坐标，框外的直接忽略（命座）
            const markPairs = [];
            for (const mark of checkmarks) {
                let nearestIndex = -1;
                let nearestDistance = Number.MAX_VALUE;
                let nearestDx = 0;
                let nearestDy = 0;

                for (let i = 0; i < rewardPoints.length; i++) {
                    const dx = mark.x - rewardPoints[i].x;
                    const dy = mark.y - rewardPoints[i].y;
                    // 偏移量必须落在阶段奖励的实测范围内
                    if (dx < MARK_OFFSET_X_MIN || dx > MARK_OFFSET_X_MAX) { continue; }
                    if (dy < MARK_OFFSET_Y_MIN || dy > MARK_OFFSET_Y_MAX) { continue; }

                    const distance = Math.sqrt(dx * dx + dy * dy);
                    if (distance < nearestDistance) {
                        nearestDistance = distance;
                        nearestIndex = i;
                        nearestDx = dx;
                        nearestDy = dy;
                    }
                }

                if (nearestIndex < 0) {
                    // 未落在任何奖励点左下方偏移范围内的标记（如命座），直接忽略，不输出日志
                    continue;
                }

                markPairs.push({ index: nearestIndex, distance: nearestDistance, dx: nearestDx, dy: nearestDy, mark });
            }

            // 按距离从近到远一一对应，避免靠得远的标记抢占坐标
            markPairs.sort((a, b) => a.distance - b.distance);
            const claimedIndexes = new Set();
            for (const pair of markPairs) {
                if (claimedIndexes.has(pair.index)) { continue; }
                claimedIndexes.add(pair.index);
            }

            if (claimedIndexes.size >= claimableCount) {
                // 可领取范围内的阶段奖励都已领取，无需再点击，静默跳过
            } else {
                // 点击编号在进度以内且尚未领取的奖励
                let clicked = 0;
                const clickedNames = [];
                for (let i = 0; i < rewardPoints.length; i++) {
                    const point = rewardPoints[i];
                    if (point.no > claimableCount) { continue; }
                    if (claimedIndexes.has(i)) { continue; }

                    log.info(`领取奖励${point.no}（${point.name}）：点击 (${point.x},${point.y})`);
                    click(point.x, point.y);
                    clicked++;
                    clickedNames.push(point.name);
                    // 等“获得”窗口弹出后再发通知，通知截图才能拍到领到的东西；发完再关窗口
                    await sleep(1200);
                    notification.send(`已领取阶段奖励 ${point.no}/7：${point.name}`);
                    // 领取后若弹出“获得”窗口，点掉后继续
                    // 区域 (400,150,1120,800) 覆盖“获得”标题（约 962,297）与底部提示行
                    // 用包含匹配（matchMode=0），标题两侧的星光装饰可能被一并识别，精确匹配会漏判
                    await textOCREnhanced("获得", 2, 1, 0, 400, 150, 1120, 800);
                }
                notification.send(`砺行阶段奖励完成：共领取 ${clicked} 个（${clickedNames.join("、")}）`);
            }

            await recordLixingCD(routeName);
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行砺行阶段奖励领取过程中出现错误: {error}", error.message);
        } finally {
            // 复礼任务还启用时先不退出界面，让它复用同一个领取页（省掉第二次 F1）
            if (!ifLixingFuli) {
                lixingSession.page = null;
                lixingSession.pageOpened = false;
                await genshin.returnMainUi();
            }
        }
    }

    // 领取砺行复礼（完成进度 8/8 后每周可领）
    async function claimLixingFuli() {
        const routeName = "砺行复礼";
        // 左下角“本周可领取”文字识别区域 (633,791) 到 (800,830)，领取点击坐标 (582,770)
        const FULI_TEXT_X = 633;
        const FULI_TEXT_Y = 791;
        const FULI_TEXT_W = 167;
        const FULI_TEXT_H = 39;
        const FULI_CLICK_X = 582;
        const FULI_CLICK_Y = 770;

        try {
            // 读取CD记录（仅本任务自己的记录）
            const cdRecords = await readCDRecords();
            if (!isRouteAvailable(routeName, cdRecords)) {
                log.info("砺行复礼本周已领取，跳过本次执行");
                return;
            }

            if (!isLixingClaimDay()) {
                log.info("砺行复礼仅在每周五、六、日可领取，今日跳过");
                return;
            }

            const page = await openLixingClaimPage();
            if (!page.ok) {
                log.info(`砺行复礼：${page.reason}，本次不领取`);
                return;
            }

            const progressCount = page.progressCount;
            log.info(`砺行修远完成进度：${progressCount}/8`);

            // 复礼在完成进度达到 8/8 之后才解锁
            if (progressCount < 8) {
                // 进度没满不一定只是没到周数（也可能漏做了周常），因此仍然每周检查一次：
                // 未解锁就把CD记到下周，避免同一天反复进页面
                log.info(`完成进度未达 8/8（当前 ${progressCount}/8），砺行复礼尚未解锁，CD 记到下周`);
                await recordLixingCD(routeName);
                return;
            }

            // 左下角文字为“本周可领取”时才可领取
            const fuliAvailable = await textOCREnhanced("本周可领取", 3, 0, 0, FULI_TEXT_X, FULI_TEXT_Y, FULI_TEXT_W, FULI_TEXT_H);
            if (fuliAvailable.found) {
                log.info(`检测到“本周可领取”，领取砺行复礼：点击 (${FULI_CLICK_X},${FULI_CLICK_Y})`);
                click(FULI_CLICK_X, FULI_CLICK_Y);
                await sleep(1500);

                // 通知必须在“获得”窗口还在的时候发：通知渠道（Webhook/邮件等）会附带发送当刻的游戏截图，
                // 先点掉窗口就只剩空页面了
                notification.send("砺行复礼：已领取本周复礼");

                // 关闭“获得”窗口
                await textOCREnhanced("获得", 2, 1, 0, 400, 150, 1120, 800);
                await recordLixingCD(routeName);
                return;
            }

            // 读一下实际文字便于排查（可能是“已领取”“次周解锁”或界面未就绪）
            const fuliText = await textOCREnhanced("", 1, 0, 3, FULI_TEXT_X, FULI_TEXT_Y, FULI_TEXT_W, FULI_TEXT_H);
            const fuliRaw = (fuliText.text || "").replace(/\s/g, "");
            const fuliClaimed = fuliRaw.indexOf("已领取") >= 0;
            const fuliNextWeek = fuliRaw.indexOf("次周解锁") >= 0;
            if (fuliClaimed || fuliNextWeek) {
                // 已领取 / 次周解锁都记录CD，避免重复进入界面
                const reason = fuliClaimed ? "本周已领取" : "次周解锁";
                log.info(`砺行复礼${reason}（识别结果：“${fuliRaw}”），记录冷却`);
                notification.send(`砺行复礼：${reason}，仅记录冷却`);
                await recordLixingCD(routeName);
            } else {
                log.warn(`未识别到“本周可领取”（当前识别结果：“${fuliRaw}”），本次不领取砺行复礼，也不记录CD`);
                notification.send(`砺行复礼：未识别到“本周可领取”（识别结果：${fuliRaw || "空"}），本次跳过`);
            }
        } catch (error) {
            if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
            log.error("执行砺行复礼领取过程中出现错误: {error}", error.message);
        } finally {
            // 砺行任务是最后执行的，这里统一收尾退出领取界面
            lixingSession.page = null;
            lixingSession.pageOpened = false;
            await genshin.returnMainUi();
        }
    }

    // 版本信息
    async function outputVersion() {
        let scriptVersion, scriptname;
        const manifestContent = file.readTextSync("manifest.json");
        const manifest = JSON.parse(manifestContent);
        scriptVersion = manifest.version;
        scriptname = manifest.name;

        log.warn(`${scriptname}：V${scriptVersion}`);
    }

    // 检查本期纪行是否已达到50级
    async function isBattlePassFull() {
        try {
            await genshin.returnMainUi();
            await keyPress("F4");
            await sleep(1500);

            const battlePassPage = await textOCREnhanced("纪行", 3, 0, 3);
            if (!battlePassPage.found) {
                log.warn("未能打开纪行页面，本次不跳过纪行任务");
                return false;
            }

            // 模板匹配“纪行等级 50”
            for (let attempt = 0; attempt < 3; attempt++) {
                let captureRegion = null;
                try {
                    captureRegion = captureGameRegion();
                    const level50Result = captureRegion.Find(battlePassLevel50Ro);
                    if (!level50Result.isEmpty()) {
                        log.info(
                            "模板匹配到“纪行等级 50”，位置({x},{y},{w},{h})",
                            level50Result.x,
                            level50Result.y,
                            level50Result.width,
                            level50Result.height
                        );
                        return true;
                    }
                } finally {
                    if (captureRegion) {
                        captureRegion.dispose();
                    }
                }
                await sleep(300);
            }

            // OCR“纪行等级 50”
            const levelLabel = await textOCREnhanced("纪行等级", 1, 0, 3);
            if (levelLabel.found) {
                const levelX = Math.max(0, levelLabel.x - 120);
                const levelY = Math.max(0, levelLabel.y - 100);
                const levelW = Math.min(500, 1920 - levelX);
                const levelH = Math.min(220, 1080 - levelY);
                const level50 = await textOCREnhanced("50", 1, 0, 3, levelX, levelY, levelW, levelH, 1);
                if (level50.found) {
                    log.info("检测到本期纪行等级为50级");
                    return true;
                }
            }

            log.info("本期纪行未满，继续执行已启用的纪行任务");
            return false;
        } catch (error) {
            log.warn(`检测纪行等级失败，本次不跳过纪行任务：${error.message}`);
            return false;
        } finally {
            await genshin.returnMainUi();
        }
    }

    // ===== 3. 主函数执行部分 =====

    try {
        //设置分辨率和缩放
        setGameMetrics(1920, 1080, 1);
        await genshin.returnMainUi();

        await outputVersion(); // 输出版本信息

        const shouldCheckBattlePass = tasks.some(task =>
            task.condition && task.skipWhenBattlePassFull
        );
        const battlePassFull = shouldCheckBattlePass
            ? await isBattlePassFull()
            : false;

        // 执行所有启用的任务
        for (const task of tasks) {
            if (task.condition) {
                if (battlePassFull && task.skipWhenBattlePassFull) {
                    log.info("本期纪行已满，按配置跳过任务：{name}", task.name);
                    const cdRecords = await readCDRecords();
                    cdRecords[task.cdRouteName] = getNextMonday4AMISO();
                    await writeCDRecords(cdRecords);
                    continue;
                }
                log.info("开始执行任务：{name}", task.name);
                await task.func();
                await sleep(10);
            }
        }
    } catch (error) {
        if (error.message === "A task was canceled." || error.message === "取消自动任务") { throw error; }
        log.error(`执行过程中发生错误：${error.message}`);
    } finally {
        await genshin.returnMainUi();
    }

})();
