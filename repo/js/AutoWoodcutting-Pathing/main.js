(async function () {
    // 用于求解 垂香木-萃华木-香柏木 路线次数的线性规划求解器, 暴力求解，加一点点剪枝.
    function lpsolve1(y1, y2, y3) {
        let x1max = Math.ceil(y1 / 48);
        let x2max = Math.ceil(y2 / 48);
        let x3max = Math.ceil(y2 / 15);
        let bestObjectiveValue = Infinity;
        let bestSolution;
        let x1, x2, x3, x4, v1, v2, v3, v4;
        for (x1 = 0, v1 = 57 * x1; x1 <= x1max && v1 < bestObjectiveValue; x1++, v1 += 57) {
            for (x2 = Math.max(Math.ceil((y1 - 48 * x1) / 9), 0), v2 = v1 + 191 * x2; x2 <= x2max && v2 < bestObjectiveValue; x2++, v2 += 191) {
                for (x3 = Math.max(Math.ceil((y2 - 6 * x1 - 48 * x2) / 15), 0), v3 = v2 + 59 * x3; x3 <= x3max && v3 < bestObjectiveValue; x3++, v3 += 59) {
                    x4 = Math.max(Math.ceil((y3 - 9 * x2 - 27 * x3) / 72), 0);
                    v4 = v3 + 49 * x4;
                    if (v4 < bestObjectiveValue) {
                        bestObjectiveValue = v4;
                        bestSolution = [x1, x2, x3, x4];
                        break;
                    }
                }
            }
        }
        return bestSolution;
    }

    // 求解 悬铃木-椴木 路线次数.
    function lpsolve2(y1, y2) {
        y1 = Math.max(y1, 0);
        y2 = Math.max(y2, 0);
        if (30 * y1 > 42 * y2) {
            return [Math.ceil(y1 / 42), 0];
        } else if (30 * y1 < 27 * y2) {
            return [0, Math.ceil(y2 / 30)];
        } else {
            return [Math.ceil((10 * y1 - 9 * y2) / 150), Math.ceil((14 * y2 - 10 * y1) / 150)];
        }
    }

    /**
     * 求解 燃爆木-白栗栎木 路线次数.
     * @param {number} targetB - 目标燃爆木数量
     * @param {number} targetO - 目标白栗栎木数量
     * @returns {object} 最优规划方案
     */
    function lpsolve3(targetB, targetO) {
        let minTotalRuns = Infinity;
        let bestScheme = { x1: 0, x2: 0, x3: 0, total: 0 };

        // x2 是桥梁，遍历 x2 的可能次数
        // 最大遍历范围可以设为两个目标中较大的一个除以 x2 对应的产量
        const maxX2 = Math.max(Math.ceil(targetB / 27), Math.ceil(targetO / 33));

        for (let x2 = 0; x2 <= maxX2; x2++) {
            // 计算 x2 产出后的剩余需求
            const remainingB = Math.max(0, targetB - x2 * 27);
            const remainingO = Math.max(0, targetO - x2 * 33);

            // x1 补齐剩下的燃爆木 (每单位产出 54)
            const x1 = Math.ceil(remainingB / 54);

            // x3 补齐剩下的白栗栎木 (每单位产出 36)
            const x3 = Math.ceil(remainingO / 36);

            const currentTotal = x1 + x2 + x3;

            // 如果当前方案总次数更少，则更新最优解
            if (currentTotal < minTotalRuns) {
                minTotalRuns = currentTotal;
                bestScheme = {
                    x1: x1,
                    x2: x2,
                    x3: x3,
                    total: currentTotal,
                    actualB: x1 * 54 + x2 * 27,
                    actualO: x2 * 33 + x3 * 36
                };
            }
        }
        return bestScheme;
    }

    function logRemainingItems() {
        let target = woodCountToStr(woodNumberMap);
        if (target === '') {
            log.info(`自动伐木运行结束, 本次估算获得${woodCountToStr(woodCollectedThisRun) || ' 0'}`);
        } else {
            log.info(`剩余${target}`);
        }
    }

    function woodCountToStr(woodCount) {
        let result = '';
        for (let [key, value] of woodCount) {
            if (value > 0) {
                result += ` ${key}:${Math.min(value, 2000)}`;
            }
        }
        return result;
    }

    // ===== 每日伐木进度持久化 =====
    const DAILY_WOOD_LIMIT = 2000;
    const WOOD_INVENTORY_LIMIT = 9999;
    const MIN_WOOD_PER_CYCLE = 36;
    const WOOD_PROGRESS_FILE = `records/${settings.username}.json`;
    const FULL_WOOD_DIRECTORY = 'blacklists';
    const FULL_WOOD_FILENAME = `${settings.username || 'default'}.json`;
    const FULL_WOOD_FILE = `${FULL_WOOD_DIRECTORY}/${FULL_WOOD_FILENAME}`;
    let dailyWoodProgress = null;
    const fullWoodBlacklist = new Set();
    let fullWoodBlacklistWritable = true;
    let fullWoodTemplate = null;
    let fullWoodOcr = null;
    let fullWoodScanWarned = false;
    let woodRouteRunning = false;

    function getGameDayKey() {
        // 原神每日 04:00 刷新。优先使用服务器时区，旧版环境则退回本机时间。
        let serverOffset = 0;
        try {
            serverOffset = Number(ServerTime.getServerTimeZoneOffset()) || 0;
        } catch (_) {
            serverOffset = 0;
        }

        const date = new Date(Date.now() + serverOffset - 4 * 60 * 60 * 1000);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function readTextCompat(path) {
        if (typeof file.readTextSync === 'function') {
            return file.readTextSync(path);
        }
        if (typeof file.ReadTextSync === 'function') {
            return file.ReadTextSync(path);
        }
        throw new Error('当前 BetterGI 版本不支持同步文本读取');
    }

    function writeTextCompat(path, content) {
        if (typeof file.writeTextSync === 'function') {
            return file.writeTextSync(path, content, false);
        }
        if (typeof file.WriteTextSync === 'function') {
            return file.WriteTextSync(path, content, false);
        }
        throw new Error('当前 BetterGI 版本不支持同步文本写入');
    }

    function loadFullWoodBlacklist() {
        try {
            if (!file.IsFolder(FULL_WOOD_DIRECTORY)) return;
            const exists = Array.from(file.ReadPathSync(FULL_WOOD_DIRECTORY)).some(path =>
                String(path).split(/[\\/]/).pop() === FULL_WOOD_FILENAME
            );
            if (!exists) return;

            const stored = JSON.parse(readTextCompat(FULL_WOOD_FILE));
            if (!Array.isArray(stored)) throw new Error('文件根节点不是数组');
            for (const wood of stored) {
                if (woodType.includes(wood)) fullWoodBlacklist.add(wood);
            }
        } catch (error) {
            fullWoodBlacklistWritable = false;
            log.warn(`读取木材满仓黑名单失败：${error.message}`);
        }
    }

    function saveFullWoodBlacklist() {
        if (!fullWoodBlacklistWritable) return;
        try {
            if (!file.IsFolder(FULL_WOOD_DIRECTORY)) file.CreateDirectory(FULL_WOOD_DIRECTORY);
            const content = JSON.stringify([...fullWoodBlacklist], null, 2);
            if (writeTextCompat(FULL_WOOD_FILE, content) === false) throw new Error('写入失败');
        } catch (error) {
            log.warn(`保存木材满仓黑名单失败：${error.message}`);
        }
    }

    function initializeFullWoodRecognition() {
        try {
            fullWoodOcr = RecognitionObject.ocr(560, 450, 800, 170);
            fullWoodTemplate = RecognitionObject.TemplateMatch(
                file.ReadImageMatSync('assets/RecognitionObject/itemFull.png'), 0, 0, 1920, 1080
            );
        } catch (error) {
            log.warn(`实时满仓识别初始化失败：${error.message}`);
        }
    }

    function matchFullWood(text) {
        const exactMatch = woodNamesByLength.find(wood => text.includes(wood));
        if (exactMatch) return exactMatch;

        let bestWood = null;
        let bestRatio = 0.75;
        for (const wood of woodType) {
            let maxMatches = 0;
            for (let start = 0; start <= text.length - wood.length; start++) {
                let matches = 0;
                for (let i = 0; i < wood.length; i++) {
                    if (text[start + i] === wood[i]) matches++;
                }
                maxMatches = Math.max(maxMatches, matches);
            }
            const ratio = maxMatches / wood.length;
            if (ratio > bestRatio) {
                bestWood = wood;
                bestRatio = ratio;
            } else if (ratio === bestRatio) {
                bestWood = null;
            }
        }
        return bestWood;
    }

    function checkFullWood() {
        if (!fullWoodTemplate) return;

        try {
            const region = captureGameRegion();
            try {
                if (!region.find(fullWoodTemplate).isExist()) return;
                const results = region.findMulti(fullWoodOcr);
                let text = '';
                for (let i = 0; i < results.count; i++) {
                    const candidate = results[i].text.replace(/[^\u4e00-\u9fa5]/g, '');
                    if (candidate.length > text.length) text = candidate;
                }
                const wood = matchFullWood(text);
                if (!wood || fullWoodBlacklist.has(wood)) return;

                fullWoodBlacklist.add(wood);
                woodNumberMap.set(wood, 0);
                log.warn(`背包已满：${wood}已加入黑名单，将跳过后续仅为该木材安排的路线`);
                saveFullWoodBlacklist();
            } finally {
                region.dispose();
            }
        } catch (error) {
            if (!fullWoodScanWarned) {
                fullWoodScanWarned = true;
                log.warn(`实时满仓检测异常：${error.message}`);
            }
        }
    }

    async function monitorFullWood(state) {
        while (state.running) {
            await sleep(500);
            if (state.running && woodRouteRunning) checkFullWood();
        }
    }

    function createEmptyDailyProgress() {
        const woods = {};
        for (const wood of woodType) {
            woods[wood] = 0;
        }
        return {
            gameDay: getGameDayKey(),
            woods,
            routes: {},
            updatedAt: new Date().toISOString()
        };
    }

    function saveDailyProgress() {
        if (!dailyWoodProgress) return false;

        try {
            dailyWoodProgress.updatedAt = new Date().toISOString();
            const ok = writeTextCompat(
                WOOD_PROGRESS_FILE,
                JSON.stringify(dailyWoodProgress, null, 2)
            );

            if (ok === false) {
                log.warn(`伐木进度写入失败: ${WOOD_PROGRESS_FILE}`);
                return false;
            }
            return true;
        } catch (error) {
            log.warn(`伐木进度保存失败: ${error}`);
            return false;
        }
    }

    function loadDailyProgress() {
        const gameDay = getGameDayKey();

        try {
            const parsed = JSON.parse(readTextCompat(WOOD_PROGRESS_FILE));

            if (
                parsed &&
                parsed.gameDay === gameDay &&
                parsed.woods &&
                typeof parsed.woods === 'object'
            ) {
                for (const wood of woodType) {
                    const value = Number(parsed.woods[wood] ?? 0);
                    parsed.woods[wood] = Number.isFinite(value)
                        ? Math.min(Math.max(value, 0), DAILY_WOOD_LIMIT)
                        : 0;
                }

                if (!parsed.routes || typeof parsed.routes !== 'object') {
                    parsed.routes = {};
                }

                dailyWoodProgress = parsed;
                return dailyWoodProgress;
            }
        } catch (_) {
            log.warn(`运行记录文件异常，正在新建。`)
            // 文件不存在、为空或损坏时，直接新建当天记录。
        }

        dailyWoodProgress = createEmptyDailyProgress();
        saveDailyProgress();
        return dailyWoodProgress;
    }

    function commitWoodProgress(woodCount, routeKey) {
        // 只有路径完整执行成功后才记账，避免路线失败时误记。
        for (const [wood, countRaw] of woodCount) {
            const count = Number(countRaw) || 0;
            if (count <= 0) continue;

            woodCollectedThisRun.set(wood, (woodCollectedThisRun.get(wood) ?? 0) + count);
            if (woodNumberMap.has(wood) && !fullWoodBlacklist.has(wood)) {
                woodNumberMap.set(wood, woodNumberMap.get(wood) - count);
            }

            if (dailyWoodProgress && Object.prototype.hasOwnProperty.call(dailyWoodProgress.woods, wood)) {
                const oldValue = Number(dailyWoodProgress.woods[wood] ?? 0) || 0;
                dailyWoodProgress.woods[wood] = Math.min(oldValue + count, DAILY_WOOD_LIMIT);
            }
        }

        if (dailyWoodProgress && routeKey) {
            const oldRuns = Number(dailyWoodProgress.routes[routeKey] ?? 0) || 0;
            dailyWoodProgress.routes[routeKey] = oldRuns + 1;
        }

        saveDailyProgress();
    }

    function applyDailyProgress(useInventoryDetection) {
        if (!dailyWoodProgress) {
            dailyWoodProgress = loadDailyProgress();
        }

        const resumed = new Map();

        for (const [wood, targetRaw] of woodNumberMap) {
            const target = Math.max(Number(targetRaw) || 0, 0);
            const doneToday = Math.min(
                Math.max(Number(dailyWoodProgress.woods[wood] ?? 0) || 0, 0),
                DAILY_WOOD_LIMIT
            );
            const remainingDaily = Math.max(DAILY_WOOD_LIMIT - doneToday, 0);

            let adjustedTarget;
            if (useInventoryDetection) {
                // 背包检测已经把“库存增加”反映进剩余需求，不能再次减去 doneToday，
                // 这里只限制当天剩余 2000 上限。
                adjustedTarget = Math.min(target, remainingDaily);
            } else {
                // 未启用背包检测时，配置数量视为“当天总目标”，重启后扣掉当天已完成量。
                adjustedTarget = Math.min(Math.max(target - doneToday, 0), remainingDaily);
            }

            woodNumberMap.set(wood, adjustedTarget);

            if (doneToday > 0) {
                resumed.set(wood, doneToday);
            }
        }

        if (resumed.size > 0) {
            log.info(`检测到今日伐木进度:${woodCountToStr(resumed)}`);
        }
    }

    async function runWoodRoute(filePath, name, woodCount, progress = '') {
        const logName = progress ? `${name}（${progress}）` : name;
        await fakeLog(logName, false, true, 0);
        woodRouteRunning = true;
        try {
            await pathingScript.runFile(filePath);
        } finally {
            woodRouteRunning = false;
            checkFullWood();
        }
        await fakeLog(logName, false, false, 0);
        await sleep(1);
        // 满仓提示无法确认该段实际拾取量，其他木材仍按路线的标称产量记账。
        return new Map([...woodCount].filter(([wood]) => !fullWoodBlacklist.has(wood)));
    }

    async function runPathingNTimes(pathingName, wood, runTimes = null, plannedWoods = [wood]) {
        if ((runTimes === null && woodNumberMap.get(wood) <= 0) || (runTimes !== null && runTimes <= 0)) {
            return;
        }

        const pathing = pathingMap[pathingName];
        const directory = pathing.folderName ? `assets/AutoPath/${pathing.folderName}` : 'assets/AutoPath';
        const hasIntro = pathing.fileName.length > 1 && pathing.fileName[0].includes('大循环');
        const loopFiles = pathing.fileName.slice(hasIntro ? 1 : 0);
        const loopRoutes = loopFiles.map(name => ({ name, woodCount: filenameToWoodCountMap(name) }));
        const usePlannedRuns = runTimes !== null;
        const plannedOutputs = plannedWoods.filter(name => loopRoutes.some(route => route.woodCount.has(name)));

        function getStopReason() {
            const targetsAreFull = usePlannedRuns
                ? plannedOutputs.some(name => fullWoodBlacklist.has(name))
                && !plannedOutputs.some(name => woodNumberMap.get(name) > 0)
                : fullWoodBlacklist.has(wood);
            if (targetsAreFull) return '没有剩余可采目标';

            let hasFullWood = false;
            let availableWood = 0;
            for (const route of loopRoutes) {
                for (const [name, count] of route.woodCount) {
                    if (fullWoodBlacklist.has(name)) {
                        hasFullWood = true;
                    } else {
                        availableWood += count;
                    }
                }
            }
            if (hasFullWood && availableWood < MIN_WOOD_PER_CYCLE) {
                return `满仓后每轮仅可采 ${availableWood} 个，低于刷新所需的 ${MIN_WOOD_PER_CYCLE} 个`;
            }
            return '';
        }

        const stopReason = getStopReason();
        if (stopReason) {
            log.info(`跳过 ${pathingName}：${stopReason}`);
            return;
        }
        log.info(`砍伐 ${pathingName}`);
        if (hasIntro) {
            try {
                const intro = pathing.fileName[0];
                log.info(`正在执行 ${pathingName} 大循环路径`);
                const collected = await runWoodRoute(`${directory}/${intro}.json`, intro, filenameToWoodCountMap(intro));
                log.info(`完成 ${pathingName} 大循环路径, 估算获得${woodCountToStr(collected) || ' 0'}`);
                commitWoodProgress(collected, `${pathingName}::大循环`);
            } catch (error) {
                log.error(`在砍伐 ${pathingName} 时发生错误: ${error}`);
            }
        }
        if (runTimes === null) {
            const countPerLoop = loopRoutes.reduce((sum, route) => sum + (route.woodCount.get(wood) ?? 0), 0);
            if (!countPerLoop) {
                log.info(`${wood} 路线设置或命名错误`);
                return;
            }
            runTimes = Math.ceil(woodNumberMap.get(wood) / countPerLoop);
        }
        await sleep(1);
        try {
            const currentWoodStartTime = Date.now();
            const totalCollected = new Map();
            for (let i = 0; i < runTimes && !getStopReason(); i++) {
                const progress = `第 ${i + 1}/${runTimes} 次循环`;
                log.info(`正在执行 ${pathingName} ${progress}`);
                const loopCollected = new Map();
                let executedFiles = 0;
                for (const { name, woodCount } of loopRoutes) {
                    if (getStopReason()) break;
                    const collected = await runWoodRoute(`${directory}/${name}.json`, name, woodCount, progress);
                    executedFiles++;
                    for (const [collectedWood, count] of collected) {
                        loopCollected.set(collectedWood, (loopCollected.get(collectedWood) ?? 0) + count);
                        totalCollected.set(collectedWood, (totalCollected.get(collectedWood) ?? 0) + count);
                    }
                }
                const completedLoop = executedFiles === loopRoutes.length;
                commitWoodProgress(loopCollected, completedLoop ? pathingName : null);
                if (!completedLoop || getStopReason()) break;

                const jsTimeTaken = logTimeTaken(startTime);
                const estimatedCompletion = calculateEstimatedCompletion(currentWoodStartTime, i + 1, runTimes);
                log.info(`${pathingName} ${progress}执行完成`);
                log.info(`${pathingName} 预计完成时间: ${estimatedCompletion}, ${jsTimeTaken}`)
            }
            const jsTimeTaken = logTimeTaken(startTime);
            const reason = getStopReason();
            const status = reason ? `停止（${reason}）` : '完成';
            log.info(`${pathingName} 循环路径${status}, 估算获得${woodCountToStr(totalCollected) || ' 0'}, ${jsTimeTaken}`);
            logRemainingItems();
        } catch (error) {
            log.error(`在砍伐 ${pathingName} 时发生错误: ${error}`);
        }
    }

    async function woodCutting() {
        logRemainingItems();
        await sleep(1000);
        if (woodNumberMap.get('萃华木') > 0 && woodNumberMap.get('香柏木') > 0) {
            const plannedWoods = ['垂香木', '萃华木', '香柏木'];
            let [x1, x2, x3, x4] = lpsolve1(woodNumberMap.get('垂香木'), woodNumberMap.get('萃华木'), woodNumberMap.get('香柏木'));
            await runPathingNTimes('垂香木', '垂香木', x1, plannedWoods);
            await runPathingNTimes('萃华木', '萃华木', x2, plannedWoods);
            await runPathingNTimes('香柏木-萃华木', '香柏木', x3, plannedWoods);
            await runPathingNTimes('香柏木', '香柏木', fullWoodBlacklist.has('萃华木') ? null : x4);
        } else {
            for (let wood of ['垂香木', '香柏木']) {
                await runPathingNTimes(wood, wood);
            }
        }

        // 椴木需要悬铃木凑数量，用||
        if (woodNumberMap.get('悬铃木') > 0 || woodNumberMap.get('椴木') > 0) {
            const plannedWoods = ['悬铃木', '椴木'];
            const fullRoute = '悬铃木-椴木-大循环';
            await runPathingNTimes(fullRoute, '', 1, plannedWoods);
            if (!plannedWoods.some(wood => fullWoodBlacklist.has(wood))) {
                const [x1, x2] = lpsolve2(woodNumberMap.get('悬铃木'), woodNumberMap.get('椴木'));
                await runPathingNTimes('悬铃木', '悬铃木', x1, plannedWoods);
                await runPathingNTimes('椴木', '椴木', x2, plannedWoods);
            }
            if (fullWoodBlacklist.has('悬铃木')) {
                await runPathingNTimes(fullRoute, '椴木');
            } else if (fullWoodBlacklist.has('椴木')) {
                await runPathingNTimes('悬铃木', '悬铃木');
            }
        }

        if (woodNumberMap.get('燃爆木') > 0 && woodNumberMap.get('白栗栎木') > 0) {
            let result = lpsolve3(woodNumberMap.get('燃爆木'), woodNumberMap.get('白栗栎木'));
            await runPathingNTimes('燃爆木', '燃爆木', result.x1);
            await runPathingNTimes('燃爆木-白栗栎木', '', result.x2, ['燃爆木', '白栗栎木']);
            await runPathingNTimes('白栗栎木', '白栗栎木', result.x3);
        }

        for (let wood of singleWoodType) {
            await runPathingNTimes(wood, wood);
        }
    }

    // 如果没有填木材数组默认是全部木材, 如果没有填数量数组默认 2000, 如果数量数组只填了一个数, 那么默认全都刷取这个数目. 
    // 如果木材数组有重复项，或木材数组与数量数组不匹配，都直接退出.
    function mapWoodsToNumbers(woods, numbers, hasItto) {
        if ((new Set(woods)).size !== woods.length) {
            log.error('木材数组存在重复项');
            return;
        }
        let num = numbers.length === 0 ? 2000 : numbers.length === 1 ? Math.min(Math.ceil(numbers[0] / (hasItto ? 1.2 : 1)), 2000) : null;
        if (woods.length === 0) {
            if (num === null) {
                log.error('请在自定义选项输入木材名，用空格隔开');
            } else {
                woodNumberMap.forEach((_, key) => {
                    woodNumberMap.set(key, num);
                });
            }
        } else {
            let unsupportedWoods = [];
            if (num === null) {
                if (woods.length !== numbers.length) {
                    log.error('木材数组长度与数量数组长度不匹配');
                } else {
                    woods.forEach((key, index) => {
                        if (woodNumberMap.has(key)) {
                            woodNumberMap.set(key, numbers[index]);
                        } else {
                            unsupportedWoods.push(key);
                        }
                    });
                }
            } else {
                woods.forEach(key => {
                    if (woodNumberMap.has(key)) {
                        woodNumberMap.set(key, num);
                    } else {
                        unsupportedWoods.push(key);
                    }
                });
            }
            if (unsupportedWoods.length !== 0) {
                log.warn(`${unsupportedWoods.join(", ")} 暂不支持`);
            }
        }
    }

    // 从路径名称中获取单次伐木数量
    function filenameToWoodCountMap(str) {
        const woodCount = new Map();
        let strArray = str.split("-").filter(str => str.trim() !== "");
        for (let i = 0; i < strArray.length - 1; i++) {
            if (woodType.includes(strArray[i])) {
                const count = Number(strArray[i + 1].replace(/[^\d]/g, ''));
                if (count !== 0) {
                    if (woodCount.has(strArray[i])) {
                        woodCount.set(strArray[i], count + woodCount.get(strArray[i]));
                    } else {
                        woodCount.set(strArray[i], count);
                    }
                    i++;
                }
            }
        }
        return woodCount;
    }

    async function theElderTree() {
        let theElderTreeStatus = false;
        click(960, 480);
        await genshin.returnMainUi();
        keyDown("VK_Z");
        await sleep(1500)
        keyUp("VK_Z");
        const ro = captureGameRegion();
        let theBoonOfTheElderTree = ro.find(RecognitionObject.TemplateMatch(file.ReadImageMatSync("Assets/RecognitionObject/The Boon of the Elder Tree.png"), 550, 450, 900, 300));
        ro.dispose();
        if (theBoonOfTheElderTree.isExist()) {
            log.info("识别到王树瑞佑");
            theBoonOfTheElderTree.click();
            theElderTreeStatus = true;
        }
        else {
            theElderTreeStatus = false;
            notification.error(`未装备有王树瑞佑，伐木结束`);
        }
        return theElderTreeStatus
    }

    // 调用BGI任务读取背包中的木材数量并返回
    async function woodInventory(woodsArray, numbersArray, woodInventoryNumber, targetInventoryNumber) {
        try {
            // 使用新的 CountInventoryItemParam 参数类
            const param = new CountInventoryItemParam();
            param.GridScreenName = GridScreenName.Materials;      // 背包“材料”页签
            const itemNames = woodsArray.length === 0 ? woodType : woodsArray;
            for (const name of itemNames) {
                param.ItemNames.Add(name);                        // 逐个添加物品名
            }
            param.IconRecognitionMode = ItemIconRecognitionMode.Item; // 按物品图标识别

            // 调用 BGI 任务接口
            const resultDict = await dispatcher.runCountInventoryItemTask(param);

            // 处理返回结果，计算还需砍伐的数量
            const keys = [];
            const values = [];
            let blacklistChanged = false;
            for (const name of itemNames) {
                // 背包中没有该木材时，BGI可能不会返回该key
                // 此时直接按库存0计算
                const reported = resultDict?.[name];
                const numValue = Number(reported ?? 0);
                if (isNaN(numValue)) continue;
                // 只有明确识别到库存数量时才更新满仓标记。
                if (reported != null && String(reported).trim() !== ''
                    && Number.isInteger(numValue) && numValue >= 0) {
                    if (numValue >= WOOD_INVENTORY_LIMIT) {
                        if (!fullWoodBlacklist.has(name)) {
                            fullWoodBlacklist.add(name);
                            blacklistChanged = true;
                            log.info(`背包库存已达上限：${name}检测到 ${numValue} 个，已加入满仓黑名单`);
                        }
                    } else if (fullWoodBlacklist.delete(name)) {
                        blacklistChanged = true;
                        log.info(`背包库存已低于上限：${name}检测到 ${numValue} 个，已移出满仓黑名单`);
                    }
                }
                const result = Math.min(Math.max(woodInventoryNumber, 0), 2000, Math.max(Math.min(targetInventoryNumber, WOOD_INVENTORY_LIMIT) - numValue, 0));
                keys.push(name);
                values.push(result);
            }
            if (blacklistChanged) saveFullWoodBlacklist();
            return [keys, values];

        } catch (err) {
            log.warn(`处理故障，使用预设数据，错误：${err}`);
            return [woodsArray, numbersArray];
        }
    }

    function logTimeTaken(startTime) {
        const currentTime = Date.now();
        const totalTimeInSeconds = (currentTime - startTime) / 1000;
        const minutes = Math.floor(totalTimeInSeconds / 60);
        const seconds = totalTimeInSeconds % 60;
        const formattedTime = `${minutes}分${seconds.toFixed(0).padStart(2, '0')}秒`;
        return `当前运行总时长: ${formattedTime}`;
    }

    function calculateEstimatedCompletion(startTime, current, total) {
        if (current === 0) return "计算中...";
        const elapsedTime = Date.now() - startTime;
        const timePerTask = elapsedTime / current;
        const remainingTasks = total - current;
        const remainingTime = timePerTask * remainingTasks;
        const completionDate = new Date(Date.now() + remainingTime);
        return `${completionDate.toLocaleTimeString()}, 约 ${Math.round(remainingTime / 60000)} 分钟`;
    }

    async function fakeLog(name, isJs, isStart, duration) {
        await sleep(10);
        const currentTime = Date.now();
        // 参数检查
        if (typeof name !== 'string') {
            log.error("参数 'name' 必须是字符串类型！");
            return;
        }
        if (typeof isJs !== 'boolean') {
            log.error("参数 'isJs' 必须是布尔型！");
            return;
        }
        if (typeof isStart !== 'boolean') {
            log.error("参数 'isStart' 必须是布尔型！");
            return;
        }
        if (typeof currentTime !== 'number' || !Number.isInteger(currentTime)) {
            log.error("参数 'currentTime' 必须是整数！");
            return;
        }
        if (typeof duration !== 'number' || !Number.isInteger(duration)) {
            log.error("参数 'duration' 必须是整数！");
            return;
        }

        // 将 currentTime 转换为 Date 对象并格式化为 HH:mm:ss.sss
        const date = new Date(currentTime);
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        const milliseconds = String(date.getMilliseconds()).padStart(3, '0');
        const formattedTime = `${hours}:${minutes}:${seconds}.${milliseconds}`;

        // 将 duration 转换为分钟和秒，并保留三位小数
        const durationInSeconds = duration / 1000; // 转换为秒
        const durationMinutes = Math.floor(durationInSeconds / 60);
        const durationSeconds = (durationInSeconds % 60).toFixed(3); // 保留三位小数

        // 使用四个独立的 if 语句处理四种情况
        if (isJs && isStart) {
            // 处理 isJs = true 且 isStart = true 的情况
            const logMessage = `正在伪造js开始的日志记录\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `------------------------------\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `→ 开始执行JS脚本: "${name}"`;
            log.debug(logMessage);
        }
        if (isJs && !isStart) {
            // 处理 isJs = true 且 isStart = false 的情况
            const logMessage = `正在伪造js结束的日志记录\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `→ 脚本执行结束: "${name}", 耗时: ${durationMinutes}分${durationSeconds}秒\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `------------------------------`;
            log.debug(logMessage);
        }
        if (!isJs && isStart) {
            // 处理 isJs = false 且 isStart = true 的情况
            const logMessage = `正在伪造地图追踪开始的日志记录\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `------------------------------\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `→ 开始执行地图追踪任务: "${name}"`;
            log.debug(logMessage);
        }
        if (!isJs && !isStart) {
            // 处理 isJs = false 且 isStart = false 的情况
            const logMessage = `正在伪造地图追踪结束的日志记录\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `→ 脚本执行结束: "${name}", 耗时: ${durationMinutes}分${durationSeconds}秒\n\n` +
                `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
                `------------------------------`;
            log.debug(logMessage);
        }
    }

    const woodType = ["桦木", "萃华木", "松木", "却砂木", "竹节", "垂香木", "杉木", "梦见木", "枫木", "孔雀木", "御伽木", "辉木", "业果木", "证悟木", "刺葵木", "柽木", "悬铃木", "椴木", "白梣木", "香柏木", "炬木", "白栗栎木", "灰灰楼林木", "燃爆木", "桃椰子木", "银冷杉木", "榛木", "夏栎木", "桤木", "雪杨木", "白桦木", "青榉木", "落叶松木"];
    const singleWoodType = ["桦木", "萃华木", "松木", "杉木", "竹节", "却砂木", "梦见木", "枫木", "孔雀木", "御伽木", "证悟木", "业果木", "辉木", "刺葵木", "柽木", "白梣木", "炬木", "白栗栎木", "燃爆木", "灰灰楼林木", "桃椰子木", "银冷杉木", "榛木", "夏栎木", "桤木", "雪杨木", "白桦木", "青榉木", "落叶松木"];

    const woodNamesByLength = [...woodType].sort((a, b) => b.length - a.length);
    const woodNumberMap = new Map(woodType.map(key => [key, 0]));
    const woodCollectedThisRun = new Map();

    // 修改路线：除了 垂香木-萃华木-香柏木，悬铃木-椴木 以外，其他木材基本都是单独路线，可以替换 \assets\AutoPath 中的路径追踪脚本，然后修改 pathingMap 中的文件名即可。
    // pathingMap 为木材路径追踪文件路径列表, 键名可以随意命名, 值的 fileName 属性为路线包含路径追踪文件名列表, 文件夹为'assets/AutoPath/', 如果还有子文件夹请添加 folderName 属性. 如果 fileName 数组中有两项以上, 并且第一个文件名包含 '大循环', 则会先执行一次大循环, 剩余的文件名视为循环路径, 将在每次循环中依次执行.
    // 因为要根据文件名来计算循环次数, 所以文件命名必须包含 '木材种类1-数量1-木材种类2-数量2-...', 说明此文件路线中采集的木材种类和数目. 如果没有采集木材(比如单纯跑路的大循环)也请至少添加一种类型, 数量可以填0.
    // 文件名中的木材种类见 woodType 数组, 与游戏保持一致, 数量可以只填数字, 地址和时间等其他信息可以不填, 分隔符用 '-'. 
    const pathingMap = {
        '桦木': { fileName: ['蒙德-星落湖-桦木-75个'] },
        '萃华木': { fileName: ['萃华木-48个-松木-3-垂香木-9-御伽木-9-香柏木-9'] },
        '松木': { fileName: ['蒙德-蒙德城-松木-0个(大循环)', '蒙德-蒙德城-松木-48个(循环)'], folderName: '蒙德-松木' },
        '却砂木': { fileName: ['璃月-归离原-却砂木-0个(大循环)', '璃月-归离原-却砂木-39个(循环)'], folderName: '璃月-却砂木' },
        '竹节': { fileName: ['璃月-轻策庄-竹节-0个(大循环)', '璃月-轻策庄-竹节-78个(循环)'], folderName: '璃月-竹节' },
        '垂香木': { fileName: ['蒙德-风起地-垂香木-48个-萃华木-6个'] },
        '杉木': { fileName: ['蒙德-达达乌帕谷-杉木-0个(大循环)', '蒙德-达达乌帕谷-杉木-69个(循环)'], folderName: '蒙德-杉木' },
        '梦见木': { fileName: ['稻妻-甘金岛-梦见木-0个(大循环)', '稻妻-甘金岛-梦见木-45个(循环)'], folderName: '稻妻-梦见木' },
        '枫木': { fileName: ['稻妻-绯木村-枫木-42个'] },
        '孔雀木': { fileName: ['稻妻-镇守之森-孔雀木-51个-御伽木-9个-萃华木-3个'] },
        '御伽木': { fileName: ['稻妻-水月池-御伽木-18个(大循环)', '稻妻-水月池-御伽木-57个(循环)'], folderName: '稻妻-御伽木' },
        '辉木': { fileName: ['须弥-禅那园-辉木-0个(大循环)', '须弥-禅那园-辉木-48个(循环)'], folderName: '须弥-辉木' },
        '业果木': { fileName: ['须弥-禅那园-业果木-12个-证悟木-3个(大循环)', '须弥-禅那园-业果木-42个-辉木-12个(循环)'], folderName: '须弥-业果木' },
        '证悟木': { fileName: ['须弥-禅那园-证悟木-3个-业果木-6个-辉木-3个(大循环)', '须弥-禅那园-证悟木-57个-业果木-24个(循环)'], folderName: '须弥-证悟木' },
        '刺葵木': { fileName: ['须弥-上下风蚀地-刺葵木-42个'] },
        '柽木': { fileName: ['须弥-阿如村-柽木-42个'] },
        '悬铃木-椴木-大循环': { fileName: ['枫丹-卡布狄斯堡遗迹-悬铃木-51个-椴木-33个(大循环)'], folderName: '枫丹-悬铃木-椴木' },
        '悬铃木': { fileName: ['枫丹-卡布狄斯堡遗迹-悬铃木-42个-椴木-30个(循环)'], folderName: '枫丹-悬铃木-椴木' },
        '椴木': { fileName: ['枫丹-卡布狄斯堡遗迹-悬铃木-27个-椴木-30个(小循环)'], folderName: '枫丹-悬铃木-椴木' },
        '白梣木': { fileName: ['枫丹-苍晶区-白梣木-0个(大循环)', '枫丹-苍晶区-白梣木-75个(循环)'], folderName: '枫丹-白梣木' },
        '香柏木': { fileName: ['枫丹-秋分山西侧-香柏木-0个(大循环)', '枫丹-秋分山西侧-香柏木-72个(循环)'], folderName: '枫丹-香柏木' },
        '香柏木-萃华木': { fileName: ['枫丹-枫丹廷-香柏木-9个(大循环)', '枫丹-枫丹廷-香柏木-27个-萃华木-15个(循环)'], folderName: '枫丹-香柏木-萃华木' },
        '炬木': { fileName: ['枫丹-很明亮的地方-炬木-36个'] },
        // '炬木': { fileName: ['枫丹-很明亮的地方-炬木-36个(大循环)', '枫丹-很明亮的地方-炬木-36个(循环)'], folderName: '枫丹-炬木' },
        '燃爆木-白栗栎木': { fileName: ['纳塔-回声之子-白栗栎木-33个-燃爆木-27个'], folderName: '纳塔-白栗栎木-燃爆木' },
        '白栗栎木': { fileName: ['纳塔-踞石山-白栗栎木-36个'], folderName: '纳塔-白栗栎木-燃爆木' },
        '灰灰楼林木': { fileName: ['纳塔-奥奇卡纳塔-灰灰楼林木-42个'] },
        '燃爆木': { fileName: ['纳塔-隆崛坡-燃爆木-54个'] },
        // '桃椰子木': { fileName: ['纳塔-浮土静界-桃椰子木-0个(大循环)', '纳塔-浮土静界-桃椰子木-36个(循环)'], folderName: '纳塔-桃椰子木' },
        '桃椰子木': { fileName: ['纳塔-浮土静界-桃椰子木-42个'], folderName: '纳塔-桃椰子木' },
        '银冷杉木': { fileName: ['挪德卡莱-霜月之坊-银冷杉木-54个'] },
        '榛木': { fileName: ['挪德卡莱-月矩力试验设计局-榛木-57个(稳定)'], folderName: '挪德卡莱-榛木' },
        // '榛木': { fileName: ['挪德卡莱-月矩力试验设计局-榛木-57个(月灵)'], folderName: '挪德卡莱-榛木' },
        // '榛木': { fileName: ['挪德卡莱-月矩力试验设计局-榛木-57个(月灵)', '挪德卡莱-月矩力试验设计局-榛木-57个(稳定)'], folderName: '挪德卡莱-榛木' },
        '夏栎木': { fileName: ['挪德卡莱-苔原之隙-夏栎木-0个(大循环)', '挪德卡莱-苔原之隙-夏栎木-36个(循环)'], folderName: '挪德卡莱-夏栎木' },
        '桤木': { fileName: ['挪德卡莱-伦波岛-桤木-87个'] },
        '雪杨木': { fileName: ['至冬-冰凝涷土-雪杨木-0个(大循环)', '至冬-冰凝涷土-雪杨木-48个(循环)'], folderName: '至冬-雪杨木' },
        '白桦木': { fileName: ['至冬-海屑镇北部-白桦木-102个'] },
        '青榉木': { fileName: ['至冬-焰羽谷-青榉木-39个'] },
        '落叶松木': { fileName: ['至冬-冰凝涷土-落叶松木-36个'] },
    };

    const messages = [
        '确保装备有[王树瑞佑]',
        '确保使用小道具快捷键为Z键',
    ];
    for (let message of messages) {
        log.info(message);
        await sleep(500);
    }

    const startTime = Date.now();
    // 分别将填入的木材名称和数量转成数组
    // let woodsArray = settings.woods ? settings.woods.split(/\s+/) : [];
    let woodsArray = settings.woodsMultiCheckbox ? Array.from(settings.woodsMultiCheckbox) : [];
    let numbersArray = settings.numbers ? settings.numbers.split(/\s+/).map(Number).map(num => isNaN(num) ? 0 : num) : [];
    let woodInventoryNumber = settings.woodInventoryNumber ? (isNaN(settings.woodInventoryNumber) ? 2000 : settings.woodInventoryNumber) : 2000;
    let targetInventoryNumber = settings.targetInventoryNumber && !isNaN(settings.targetInventoryNumber)
        ? settings.targetInventoryNumber : WOOD_INVENTORY_LIMIT;
    let hasItto = settings.hasItto ? settings.hasItto : false;
    let theBoonOfTheElderTreeStatus = settings.theBoonOfTheElderTree ? await theElderTree() : true;
    // 判断是否装备王树瑞佑，如果未装备则跳过伐木
    if (theBoonOfTheElderTreeStatus) {
        loadFullWoodBlacklist();
        // 判断是否开启背包检测，如果未开启或识别失败，则使用设置填入的数据或默认数据
        let [woodsInventory, woodCountInventory] = settings.woodInventory ? await woodInventory(woodsArray, numbersArray, woodInventoryNumber, targetInventoryNumber) : [woodsArray, numbersArray];

        // 将识别到的木材种类和所需数量转换为映射表，并计算需要砍伐的次数
        mapWoodsToNumbers(woodsInventory, woodCountInventory, hasItto);

        // 读取当天断点，并把目标限制为“今日剩余可伐数量”。
        loadDailyProgress();
        applyDailyProgress(Boolean(settings.woodInventory));
        if (fullWoodBlacklist.size > 0) {
            for (const wood of fullWoodBlacklist) woodNumberMap.set(wood, 0);
            log.info(`木材满仓黑名单：${[...fullWoodBlacklist].join('、')}`);
        }

        initializeFullWoodRecognition();
        log.info('自动伐木开始...');
        const monitorState = { running: true };
        const monitorTask = fullWoodTemplate ? monitorFullWood(monitorState).catch(error => {
            log.warn(`实时满仓监控结束：${error.message}`);
        }) : null;
        try {
            await woodCutting();
        } finally {
            monitorState.running = false;
            await monitorTask;
        }
    } else {
        log.error("未装备有王树瑞佑，伐木结束")
    }
})();
