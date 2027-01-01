/* ========================================================================================================= */
/* ============================================== 全局常量与变量定义区 ======================================= */
/* ========================================================================================================= */
/* ==================== 游戏对话区域坐标范围 ==================== */
const dialogZone = { x: { min: 900, max: 1700 }, y: { min: 450, max: 880 } };

/* ==================== 脚本数据存储对象 ====================== */
let record = {};
// 最大运行次数
let retryCount = 0;
const maxRetry = 3;

/* ==================== 每日任务冷却状态标记 ==================== */
let recordsTime = {
    "waterTime": false,         // 取水任务冷却状态
    "sticksTime": false,        // 上香任务冷却状态
    "lotsTime": false,          // 抽签任务冷却状态
    "conchsTime": false,        // 拾螺任务冷却状态
    "mealTime": false,          // 探监任务冷却状态
    "eggsTime": false,          // 拾龙蛋任务冷却状态
    "turntableTime": false,     // 转盘任务冷却状态
    "todayLuckTime": false,     // 每日运势领取冷却状态
    "sweetStatueTime": false,   // 糖雕奖励领取冷却状态
    "iceCreamTime": false,       // 甜筒奖励领取冷却状态
    "snacksTime": false         // 茶点盒子领取冷却状态
};

/* ==================== 纳塔六枚龙蛋采集点位坐标 ==================== */
const eggCoordinates = [
    [565, 150],                 // 山之血
    [568, 723],                 // 飞澜鲨鲨
    [1088, 161],                // 圣龙君临
    [874, 335],                 // 太阳的轰鸣
    [468, 574],                 // 献给小酒杯
    [1339, 358]                 // 菲耶蒂娜
];



/* ========================================================================================================= */
/* ============================================== 通用封装函数功能区 ========================================= */
/* ========================================================================================================= */

/*  ==================== 队伍自动切换 ==================== */
/**
 * 根据配置自动切换队伍
 * 未配置队伍名 → 直接返回主界面
 * 配置队伍名 → 尝试切换，失败则传送七天神像重试
 * 异常捕获 → 联机/特殊状态无法切换时提示并返回主界面
 */
async function switchPartyIfNeeded(partyName) {
    // 未配置目标队伍，直接返回主界面
    if (!partyName) {
        await genshin.returnMainUi();
        return;
    }

    try {
        log.info(`"正在尝试切换至" + "${partyName}"`);

        // 尝试切换队伍，失败则传送七天神像重试
        if (!await genshin.switchParty(partyName)) {
            log.info("切换队伍失败，前往七天神像重试");
            await genshin.tpToStatueOfTheSeven();
            await genshin.switchParty(partyName);
        }
    } catch {
        // 异常处理：联机状态 / 特殊场景无法切换队伍
        log.error("队伍切换失败，可能处于联机模式或其他不可切换状态");
        notification.error(`队伍切换失败，可能处于联机模式或其他不可切换状态`);
        await genshin.returnMainUi();
    }
}

/* ============ fakeLog 脚本日志伪装 =============== */
/**
 * 工具函数：fakeLog 脚本日志伪装
 * @调用规范 所有调用必须添加 await 关键字，防止V8引擎异步阻塞、界面白屏报错
 * @入参说明
 * @param {string}  name     任务名称（字符串），脚本内部展示用
 * @param {boolean} isJs     类型标记：true=JS自定义脚本，false=原生地图追踪任务
 * @param {boolean} isStart  阶段标记：true=任务开始日志，false=任务结束日志
 * @param {number}  duration 执行耗时(毫秒)，仅结束日志使用，开始日志固定传 0
 * @调用示例
 *  JS脚本启动日志：await fakeLog("任务名", true, true, 0);
 *  JS脚本结束日志：await fakeLog("任务名", true, false, 执行耗时);
 *  地图任务启动日志：await fakeLog("地图追踪.json", false, true, 0);
 *  地图任务结束日志：await fakeLog("地图追踪.json", false, false, 0);
 * @函数作用 完全模拟 BetterGenshinImpact 原生日志格式输出，实现日志伪装、后台运行无痕化，
 *          统一日志时间格式、耗时换算，用于日志记录展示与运行溯源。
 */
async function fakeLog(name, isJs, isStart, duration) {
    // 固定10ms延迟，避免日志输出过快造成乱序、引擎异常报错
    await sleep(10);

    // 获取当前设备毫秒级时间戳
    const currentTime = Date.now();

    // ========== 入参合法性校验 ==========
    if (typeof name !== 'string') {
        log.error("参数 'name' 必须为字符串类型！");
        return;
    }
    if (typeof isJs !== 'boolean') {
        log.error("参数 'isJs' 必须为布尔类型！");
        return;
    }
    if (typeof isStart !== 'boolean') {
        log.error("参数 'isStart' 必须为布尔类型！");
        return;
    }
    if (typeof currentTime !== 'number' || !Number.isInteger(currentTime)) {
        log.error("时间戳 'currentTime' 必须为整数！");
        return;
    }
    if (typeof duration !== 'number' || !Number.isInteger(duration)) {
        log.error("耗时参数 'duration' 必须为整数！");
        return;
    }

    // ========== 时间戳格式化：时:分:秒.毫秒 ==========
    const date = new Date(currentTime);
    const hours = String(date.getHours()).padStart(2, '0');                   // 小时（不足两位自动补0）
    const minutes = String(date.getMinutes()).padStart(2, '0');              // 分钟（不足两位自动补0）
    const seconds = String(date.getSeconds()).padStart(2, '0');             // 秒数（不足两位自动补0）
    const milliseconds = String(date.getMilliseconds()).padStart(3, '0');   // 毫秒（不足三位自动补0）
    const formattedTime = `${hours}:${minutes}:${seconds}.${milliseconds}`;

    // ========== 耗时单位换算：毫秒自动转为 分:秒格式 ==========
    const durationInSeconds = duration / 1000;                              // 毫秒转秒
    const durationMinutes = Math.floor(durationInSeconds / 60);             // 提取整数分钟
    const durationSeconds = (durationInSeconds % 60).toFixed(3);            // 剩余秒数，保留三位小数

    // ========== 四类日志场景统一输出 ==========
    // 场景1：JS自定义脚本 - 运行开始
    if (isJs && isStart) {
        const logMessage = `正在伪造js开始的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 开始执行JS脚本: "${name}"`;
        log.debug(logMessage);
    }

    // 场景2：JS自定义脚本 - 运行结束
    if (isJs && !isStart) {
        const logMessage = `正在伪造js结束的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 脚本执行结束: "${name}", 耗时: ${durationMinutes}分${durationSeconds}秒\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------`;
        log.debug(logMessage);
    }

    // 场景3：原生地图任务 - 运行开始
    if (!isJs && isStart) {
        const logMessage = `正在伪造地图追踪开始的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 开始执行地图追踪任务: "${name}"`;
        log.debug(logMessage);
    }

    // 场景4：原生地图任务 - 运行结束
    if (!isJs && !isStart) {
        const logMessage = `正在伪造地图追踪结束的日志记录\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `→ 脚本执行结束: "${name}", 耗时: ${durationMinutes}分${durationSeconds}秒\n\n` +
            `[${formattedTime}] [INF] BetterGenshinImpact.Service.ScriptService\n` +
            `------------------------------`;
        log.debug(logMessage);
    }
}

/* ==================== 存档读取与脚本初始化函数 ==================== */
/**
 * 本地存档文件加载初始化
 * 流程：账号合法性校验 → 读取本地存档数据 → 解析历史时间记录 → 更新每日任务冷却状态
 */
async function readAndInitRecord() {
    // Windows系统文件名禁止包含的特殊字符正则
    const illegalCharacters = /[\\/:*?"<>|]/;
    // Windows系统系统保留关键字，不可作为文件名使用
    const reservedNames = [
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"
    ];

    // 获取用户配置账号名，无配置则使用默认账号
    let accountName = settings.accountName || "默认账户";

    // ==================== 游戏账号名称合法性校验 ====================
    // 校验规则：空名称、首尾空格、非法符号、系统保留名、超长名称均判定无效
    if (accountName === "" ||
        accountName.startsWith(" ") ||
        accountName.endsWith(" ") ||
        illegalCharacters.test(accountName) ||
        reservedNames.includes(accountName.toUpperCase()) ||
        accountName.length > 255
    ) {
        log.error(`账号名 "${accountName}" 格式非法，自动切换为默认账号`);
        accountName = "默认账户"; // 不合法则使用默认账户名
        await sleep(5000);       // 延时停留，方便用户查看报错日志
    } else {
        log.info(`账号名校验通过: "${accountName}"`);
    }

    // ==================== 本地存档路径定义 ====================
    const recordFolderPath = "records/";
    let recordFilePath = `records/${accountName}.txt`;

    // 遍历目录，判断当前账号存档文件是否存在
    const filesInSubFolder = file.ReadPathSync(recordFolderPath);
    let fileExists = false;
    for (const filePath of filesInSubFolder) {
        if (filePath === `records\\${accountName}.txt`) {
            fileExists = true; // 文件存在
            break;
        }
    }

    // ==================== 存档数据默认初始化 ====================
    record = {
        lastRunDate: new Date("1970-01-01 20:00:00"),           // 脚本上次运行日期
        lastWaterTime: new Date("1970-01-01 20:00:00"),         // 上次取水完成时间
        lastSticksTime: new Date("1970-01-01 20:00:00"),        // 上次上香完成时间
        lastLotsTime: new Date("1970-01-01 20:00:00"),          // 上次抽签完成时间
        lastConchsTime: new Date("1970-01-01 20:00:00"),        // 上次拾螺完成时间
        lastMealTime: new Date("1970-01-01 20:00:00"),          // 上次探监完成时间
        lastEggsTime: new Date("1970-01-01 20:00:00"),          // 上次龙蛋完成时间
        lastTurntableTime: new Date("1970-01-01 20:00:00"),     // 上次转盘完成时间
        lastTodayLuckTime: new Date("1970-01-01 20:00:00"),     // 上次运势领取时间
        lastSweetStatueTime: new Date("1970-01-01 20:00:00"),   // 上次糖雕领取时间
        lastIceCreamTime: new Date("1970-01-01 20:00:00"),      // 上次甜筒领取时间
        lastSnacksTime: new Date("1970-01-01 20:00:00"),        // 上次茶点领取时间
        lastDragonEggsNum: "【山之血：0，飞澜鲨鲨：0，圣龙君临：0，太阳的轰鸣：0，献给小酒杯：0，菲耶蒂娜：0】",
        records: new Array(51).fill(""), // 历史事件记录缓存数组
    };

    let recordIndex = 0; // 历史记录写入下标

    // 存档文件不存在，直接使用默认初始数据
    if (!fileExists) {
        log.warn(`未检测到对应账号存档，加载默认初始数据`);
    }
    log.info(`账号存档文件已加载: ${recordFilePath}`);

    // 读取存档文本内容并按换行分割
    let content = await file.readText(recordFilePath);
    let lines = content.split("\n");

    // ==================== 逐行解析存档内时间数据 ====================
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue; // 自动过滤空行

        // 批量解析所有任务上次执行时间
        parseTime(line, "上次运行日期:", "lastRunDate");
        parseTime(line, "上次取水时间:", "lastWaterTime");
        parseTime(line, "上次上香时间:", "lastSticksTime");
        parseTime(line, "上次抽签时间:", "lastLotsTime");
        parseTime(line, "上次拾螺时间:", "lastConchsTime");
        parseTime(line, "上次探监时间:", "lastMealTime");
        parseTime(line, "上次拾蛋时间:", "lastEggsTime");
        parseTime(line, "上次转盘时间:", "lastTurntableTime");
        parseTime(line, "上次领菜时间:", "lastTodayLuckTime");
        parseTime(line, "上次领糖时间:", "lastSweetStatueTime");
        parseTime(line, "上次甜筒时间:", "lastIceCreamTime");
        parseTime(line, "上次茶点时间:", "lastSnacksTime");

        // 解析存档内龙蛋背包数量信息
        if (line.startsWith("背包龙蛋数目:")) {
            record.lastDragonEggsNum = line.slice("背包龙蛋数目:".length).trim();
        }

        // 解析存档内所有历史运行事件记录
        if (line.startsWith(">>>>>>>>>> ") && recordIndex < record.records.length) {
            record.records[recordIndex++] = line;
        } else if (line.startsWith("抽签的结果: ") && recordIndex < record.records.length) {
            record.records[recordIndex++] = line;
        } else if (line.startsWith("获得的食物: ") && recordIndex < record.records.length) {
            record.records[recordIndex++] = line;
        } else if (line.startsWith("幸运签内容: ") && recordIndex < record.records.length) {
            record.records[recordIndex++] = line;
        } else if (line.startsWith("获得的龙蛋: ") && recordIndex < record.records.length) {
            record.records[recordIndex++] = line;
        } else if (line.startsWith("转盘的运势: ") && recordIndex < record.records.length)  {
            record.records[recordIndex++] = line;
        } else if (line.startsWith("获得的茶点: ") && recordIndex < record.records.length){
            record.records[recordIndex++] = line;
        }
    }

    log.info(`脚本上次运行日期: ${formatDateTime(record.lastRunDate)}`);

    // ==================== 批量判定每日任务冷却是否刷新 ====================
    checkRefreshTime('water', 'lastWaterTime', '取水');
    checkRefreshTime('sticks', 'lastSticksTime', '上香');
    checkRefreshTime('lots', 'lastLotsTime', '抽签');
    checkRefreshTime('conchs', 'lastConchsTime', '拾螺');
    checkRefreshTime('meal', 'lastMealTime', '探监');
    checkRefreshTime('eggs', 'lastEggsTime', '拾蛋');
    checkRefreshTime('turntable', 'lastTurntableTime', '转盘');
    checkRefreshTime('todayLuck', 'lastTodayLuckTime', '收获');
    checkRefreshTime('sweetStatue', 'lastSweetStatueTime', '糖雕');
    checkRefreshTime('iceCream', 'lastIceCreamTime', '甜筒');
    checkRefreshTime('snacks', 'lastSnacksTime', '茶点');
}

/* ==================== 通用文本时间解析函数 ==================== */
/**
 * 从存档行文本中提取时间并覆盖更新全局记录
 * @param {string} line      存档单行文本
 * @param {string} prefix    文本匹配前缀标识
 * @param {string} recordKey record对象内对应的时间字段名
 */
function parseTime(line, prefix, recordKey) {
    if (!line.startsWith(prefix)) return; // 不匹配直接退出，不做任何赋值
    const timeStr = line.slice(prefix.length).trim();
    if (!timeStr) return;

    const date = new Date(timeStr);
    if (!isNaN(date.getTime())) {
        record[recordKey] = date;
    }
}

/**
 * Date对象 → "yyyy‑MM‑dd HH:mm:ss" 格式字符串
 * @param {Date} dateObj
 * @returns {string}
 */
function formatDateTime(dateObj) {
    const d = new Date(dateObj);
    if (isNaN(d.getTime())) {
        return "1970-01-01 20:00:00";
    }
    const year = String(d.getFullYear()).padStart(4, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hh}:${mm}:${ss}`;
}

/* ==================== 每日刷新冷却检测函数 ==================== */
/**
 * 原神每日4点服务器刷新判定
 * 对比上次执行时间与今日刷新节点，更新任务可执行状态
 * @param {string} settingsKey  配置面板任务开关键名
 * @param {string} recordKey   存档内上次执行时间键名
 * @param {string} taskName    任务中文名称（日志输出用）
 */
function checkRefreshTime(settingsKey, recordKey, taskName) {
  // 配置未开启的任务直接跳过冷却检测
  const arr = toJsArray(settings[settingsKey]);
  if (arr.length === 0) return;

  const now = Date.now();
  const lastTime = new Date(record[recordKey]).getTime();

  // 构建当日服务器刷新时间：凌晨4:00:00
  const today4am = new Date();
  today4am.setHours(4, 0, 0, 0);
  const today4amTime = today4am.getTime();
  const ONE_DAY = 24 * 60 * 60 * 1000; // 一天毫秒常量

  // 判断当前时间所属刷新周期
  const baseTime = now < today4amTime ? today4amTime - ONE_DAY : today4amTime;

  // 计算任务下一次可执行时间
  const aimTime = lastTime < baseTime ? baseTime : baseTime + ONE_DAY;

  // 更新全局任务冷却状态标记
  const isTimeUp = aimTime - now <= 0;
  recordsTime[`${settingsKey}Time`] = isTimeUp;

  // 控制台日志反馈
  isTimeUp
    ? log.info(`${taskName}冷却已刷新，可执行任务！`)
    : log.info(`${taskName}冷却未结束，暂不可执行！`);
}

/* ==================== 本地存档数据写入保存函数 ==================== */
/**
 * 全局数据持久化保存
 * 账号校验 → 拼接所有存档字段文本 → 写入本地txt存档文件
 */
async function writeRecord() {
    // Windows文件名非法字符校验正则
    const illegalCharacters = /[\\/:*?"<>|]/;
    // Windows系统保留文件名关键字
    const reservedNames = [
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"
    ];

    // 账号名合法性二次校验
    let accountName = settings.accountName || "默认账户";
    if (accountName === "" ||
        accountName.startsWith(" ") ||
        accountName.endsWith(" ") ||
        illegalCharacters.test(accountName) ||
        reservedNames.includes(accountName.toUpperCase()) ||
        accountName.length > 255
    ) {
        accountName = "默认账户"; // 不合法则使用默认名
    }

    // 存档文件保存路径
    let recordFilePath = `records/${accountName}.txt`;

    // ==================== 拼接完整存档文本内容 ====================
    let lines = [
        `上次运行日期: ${formatDateTime(record.lastRunDate)}`,
        `上次取水时间: ${formatDateTime(record.lastWaterTime)}`,
        `上次上香时间: ${formatDateTime(record.lastSticksTime)}`,
        `上次抽签时间: ${formatDateTime(record.lastLotsTime)}`,
        `上次拾螺时间: ${formatDateTime(record.lastConchsTime)}`,
        `上次探监时间: ${formatDateTime(record.lastMealTime)}`,
        `上次拾蛋时间: ${formatDateTime(record.lastEggsTime)}`,
        `上次转盘时间: ${formatDateTime(record.lastTurntableTime)}`,
        `上次领菜时间: ${formatDateTime(record.lastTodayLuckTime)}`,
        `上次领糖时间: ${formatDateTime(record.lastSweetStatueTime)}`,
        `上次甜筒时间: ${formatDateTime(record.lastIceCreamTime)}`,
        `上次茶点时间: ${formatDateTime(record.lastSnacksTime)}`,
        `背包龙蛋数目: ${record.lastDragonEggsNum}`,
        ...record.records.filter(Boolean) // 过滤空记录，仅保存有效历史数据
    ];

    // ==================== 写入本地存档文件 ====================
    try {
        await file.writeText(recordFilePath, lines.join('\n'), false);
        log.info(`账号存档已成功保存至: ${recordFilePath}`);
    } catch (e) {
        log.error(`存档写入失败:`, e);
    }
}

/* ==================== 数字识别（模板匹配） ==================== */
/**
 * 在指定区域内，用 0-9 的 PNG 模板做「多阈值 + 非极大抑制」数字识别，
 * 最终把检测到的数字按左右顺序拼成一个整数返回。
 *
 * @param {string}  numberPngFilePath - 存放 0.png ~ 9.png 的文件夹路径（不含文件名）
 * @param {number}  x                 - 待识别区域的左上角 x 坐标，默认 0
 * @param {number}  y                 - 待识别区域的左上角 y 坐标，默认 0
 * @param {number}  w                 - 待识别区域的宽度，默认 1920
 * @param {number}  h                 - 待识别区域的高度，默认 1080
 * @param {number}  maxThreshold      - 模板匹配起始阈值，默认 0.95（最高可信度）
 * @param {number}  minThreshold      - 模板匹配最低阈值，默认 0.8（最低可信度）
 * @param {number}  splitCount        - 在 maxThreshold 与 minThreshold 之间做几次等间隔阈值递减，默认 3
 * @param {number}  maxOverlap        - 非极大抑制时允许的最大重叠像素，默认 2；只要 x 或 y 方向重叠大于该值即视为重复框
 *
 * @returns {number} 识别出的整数；若没有任何有效数字框则返回 -1
 *
 * @example
 * const mora = await numberTemplateMatch('摩拉数字', { min: 1482, max: 1630 }, { min: 912, max: 957 });
 * if (mora >= 0) console.log(`当前摩拉：${mora}`);
 */
async function numberTemplateMatch(
    numberPngFilePath,
    xRange = { min: 0, max: 1920 }, 
    yRange = { min: 0, max: 1080 },
    maxThreshold = 0.95,
    minThreshold = 0.8,
    splitCount = 3,
    maxOverlap = 2
) {
    // 初始化 0~9 数字模板匹配对象
    let ros = [];
    for (let i = 0; i <= 9; i++) {
        ros[i] = RecognitionObject.TemplateMatch(
            file.ReadImageMatSync(`${numberPngFilePath}/${i}.png`), xRange.min, yRange.min, xRange.max - xRange.min, yRange.max - yRange.min);
    }

    // 工具函数：批量设置模板匹配阈值并重新初始化
    function setThreshold(roArr, newThreshold) {
        for (let i = 0; i < roArr.length; i++) {
            roArr[i].Threshold = newThreshold;
            roArr[i].InitTemplate();
        }
    }

    // 截取游戏画面区域
    const gameRegion = captureGameRegion();
    const allCandidates = [];

    // 1. 按 splitCount 进行多轮递减阈值匹配
    for (let k = 0; k < splitCount; k++) {
        const curThr = maxThreshold - (maxThreshold - minThreshold) * k / Math.max(splitCount - 1, 1);
        setThreshold(ros, curThr);

        // 2. 遍历 0~9 所有数字模板，收集全部识别结果
        for (let digit = 0; digit <= 9; digit++) {
            const res = gameRegion.findMulti(ros[digit]);
            if (res.count === 0) continue;

            for (let i = 0; i < res.count; i++) {
                const box = res[i];
                allCandidates.push({
                    digit: digit,
                    x: box.x,
                    y: box.y,
                    w: box.width,
                    h: box.height,
                    thr: curThr
                });
            }
        }
    }

    // 释放截图资源
    gameRegion.dispose();

    // 3. 未识别到任何数字，直接返回 -1
    if (allCandidates.length === 0) {
        return -1;
    }

    // 4. 非极大抑制：去重（xy 两个方向重叠超标则视为重复）
    const adopted = [];
    for (const c of allCandidates) {
        let overlap = false;
        for (const a of adopted) {
            const xOverlap = Math.max(0, Math.min(c.x + c.w, a.x + a.w) - Math.max(c.x, a.x));
            const yOverlap = Math.max(0, Math.min(c.y + c.h, a.y + a.h) - Math.max(c.y, a.y));
            if (xOverlap > maxOverlap && yOverlap > maxOverlap) {
                overlap = true;
                break;
            }
        }
        if (!overlap) {
            adopted.push(c);
        }
    }

    // 5. 按 X 坐标从左到右排序，拼接成最终整数
    if (adopted.length === 0) return -1;
    adopted.sort((a, b) => a.x - b.x);

    return adopted.reduce((num, item) => num * 10 + item.digit, 0);
}

/* ==================== 检测物品过期弹窗并处理 ==================== */
/**
 * 检测游戏内「物品过期」提示弹窗
 * 识别到文字后自动点击确认位置关闭弹窗
 */
async function checkExpire() {
    // 延迟1秒，等待界面完全加载
    await sleep(1000);
    
    // OCR识别指定区域：检测是否出现「物品过期」文字
    let ocrExpire = await performOcr("",{ min: 870, max: 1040 }, { min: 280, max: 320 }, true);
    
    // 判断识别结果：如果是物品过期弹窗
    if (ocrExpire.text == "物品过期") {
        log.info(`处理中=========`);
        // 点击确认按钮位置关闭弹窗
        await click(980, 750);
        await sleep(50);
    }
}

/* ==================== OCR文字识别封装函数 ==================== */
/**
 * OCR 文字识别函数（仅识别位置，不执行点击）
 * @param {string} keyWords - 需要匹配的关键词（judge为false时生效）
 * @param {object} xRange - X轴识别范围 {min:最小X, max:最大X}
 * @param {object} yRange - Y轴识别范围 {min:最小Y, max:最大Y}
 * @param {boolean} judge - 识别模式：true=纯识别返回文本，false=匹配关键词并返回坐标
 * @param {number} timeout - 超时时间（毫秒），默认500ms
 * @returns {object} 识别结果 {success: 是否成功, text: 文本, coordinates: [x, y] 坐标}
 */
async function performOcr(keyWords, xRange, yRange, judge, timeout = 500) {
    // 记录循环开始时间，用于超时判断
    let startTime = new Date();
    // 异常重试计数器
    let retryCount = 0;

    // 超时循环：在指定时间内持续尝试识别
    while (Date.now() - startTime < timeout) {
        // 截取当前游戏画面区域
        let gameRegion = captureGameRegion();
        
        try {
            if (judge) {
                // ==================== 模式1：纯OCR识别，返回文本 ====================
                let ocrResult = gameRegion.find(RecognitionObject.ocr(
                    xRange.min, yRange.min,
                    xRange.max - xRange.min, yRange.max - yRange.min
                ));
                
                // 释放截图资源，防止内存泄漏
                gameRegion.dispose();

                // 识别成功，返回结果与坐标
                if (ocrResult) {
                    return {
                        success: true,
                        text: ocrResult.text,
                        coordinates: [Math.round(ocrResult.x + ocrResult.width / 2), Math.round(ocrResult.y + ocrResult.height / 2)]
                    };
                }
            } else {
                // ==================== 模式2：关键词匹配识别，返回坐标 ====================
                let resList = gameRegion.findMulti(RecognitionObject.ocr(
                    xRange.min, yRange.min,
                    xRange.max - xRange.min, yRange.max - yRange.min
                ));
                
                // 释放截图资源
                gameRegion.dispose();

                // 遍历识别结果，匹配关键词
                for (let res of resList) {
                    let correctedText = res.text;
                    
                    // 包含关键词则返回成功结果
                    if (correctedText.includes(keyWords)) {
                        let centerX = Math.round(res.x + res.width / 2);
                        let centerY = Math.round(res.y + res.height / 2);
                        
                        return {
                            success: true,
                            text: correctedText,
                            coordinates: [centerX, centerY]
                        };
                    }
                }
            }
        } catch (error) {
            // 捕获识别异常，计数并输出警告日志
            retryCount++;
            log.warn(`OCR 识别失败，正在进行第 ${retryCount} 次重试...`);
        }

        // 每次识别间隔50ms，降低性能消耗
        await sleep(50);
    }

    // 超时未识别到目标，返回失败
    return { success: false };
}

/* ==================== 图片模板识别封装函数 ==================== */
/**
 * 图片模板识别函数（仅识别位置，不执行点击）
 * @param {string} imagePath - 要识别的图片模板路径
 * @param {object} xRange - X轴识别范围 {min: 最小X, max: 最大X}
 * @param {object} yRange - Y轴识别范围 {min: 最小Y, max: 最大Y}
 * @param {boolean} judge - 识别模式：true=返回中心坐标, false=仅判断是否存在
 * @param {number} threshold - 识别相似度阈值（0-1），默认0.8
 * @param {number} timeout - 识别超时时间（毫秒），默认500ms
 * @returns {object} 识别结果 {success: 是否成功, coordinates: [x, y] 坐标}
 */
async function findImgIcon(imagePath, xRange, yRange, judge, threshold = 0.8, timeout = 500) {
    // 记录识别开始时间，用于超时判断
    let startTime = new Date();
    // 识别异常重试计数器
    let retryCount = 0;

    // 读取本地图片文件作为识别模板
    let template = file.ReadImageMatSync(imagePath);
    // 初始化模板识别对象，配置识别区域范围
    let recognitionObject = RecognitionObject.TemplateMatch(template, xRange.min, yRange.min,
        xRange.max - xRange.min, yRange.max - yRange.min);
    // 设置模板匹配相似度阈值
    recognitionObject.Threshold = threshold;
    // 初始化识别模板数据
    recognitionObject.InitTemplate();

    // 超时循环：在指定时间内持续尝试识别目标
    while (Date.now() - startTime < timeout) {
        // 截取当前游戏画面区域
        let gameRegion = captureGameRegion();
        // 执行模板匹配识别
        let result = gameRegion.find(recognitionObject);
        // 释放资源，防止内存泄漏
        gameRegion.dispose();

        try {
            if (judge) {
                // ==================== 模式1：识别并返回目标中心坐标 ====================
                if (result.isExist()) {
                    // 计算识别目标的中心坐标
                    let centerX = Math.round(result.x + result.width / 2);
                    let centerY = Math.round(result.y + result.height / 2);
                    // 返回识别成功结果与坐标
                    return { success: true, coordinates: [centerX, centerY] };
                }
            } else {
                // ==================== 模式2：仅判断目标是否存在 ====================
                if (result.isExist()) {
                    // 存在则返回成功，坐标默认 [0,0]
                    return { success: true, coordinates: [0, 0] };
                }
            }
        } catch (error) {
            // 捕获识别异常，计数并输出警告日志
            retryCount++;
            log.warn(`模板匹配失败，正在进行第 ${retryCount} 次重试...`);
        }

        // 每次重试间隔50ms，降低性能消耗
        await sleep(50);
    }

    // 超时未识别到目标，返回失败
    return { success: false };
}

/* ==================== 通用长对话点击函数 ==================== */
async function clickLongTalk() {
    // 识别是不是主界面
    let isMainUi = { success: false, coordinates:[0, 0]};
    do {
        leftButtonClick();
        isMainUi = await findImgIcon("assets/RecognitionObject/PaiMonMenu.png", { min: 15, max: 112 }, { min: 0, max: 84 }, false, 0.8, 500);
    } while (!isMainUi.success);    
};

/**
 * BGI C# List<string> → JS原生数组
 * @param {any} csList BGI桥接传来的C#List代理 / null
 * @returns {string[]} JS数组
 */
function toJsArray(csList) {
    if (csList == null) return [];
    return Array.from(csList);
}

/* ========================================================================================================= */
/* ============================================ 背包图标翻页查找功能区 ===================================== */
/* ========================================================================================================= */
/* 用法：6调用入口只有一个：findItemByImage(imageSource, options)
 *       1) 传入图标图片（路径字符串 或 file.ReadImageMatSync 得到的 Mat）
 *       2) 函数在背包列表区域内逐页滚轮翻页，每页做一次模板匹配
 *       3) 返回全部命中框的坐标与页码，不做点击，交给调用方决定怎么用
 * 注意：
 *       同分辨率、同 UI 缩放下截取的图，可以直接按原尺寸 1:1 匹配，不必强求 60×60；
 *       但裁剪范围要避开会变化的元素：数量数字、进度条、悬停高亮、品质光效、星级闪光，
 *       这些混进模板会导致同一物品在不同状态下分数忽高忽低。
 *       分辨率 / UI 缩放要与截图时一致，否则尺寸对不上。
 */

/* ==================== 像素读取器（兼容不同宿主 Mat 取值方式） ==================== */
/**
 * pixelReaderReport 最近一次 buildPixelReader 的尝试结果，读不到像素时打印出来定位
 */
let _pixelReaderReport = "未尝试";

/**
 * getVec3bType 拿到宿主里的 Vec3b 类型
 * Mat.At / Mat.Get 在 .NET 侧是泛型方法，必须显式传类型参数才能调用；
 * 直接 At(y,x) / Get(y,x) 会因为没有类型参数而抛异常，这是读不到像素的头号原因。
 * @returns {*} Vec3b 类型；宿主没暴露时返回 null
 */
function getVec3bType() {
    let ns = null;
    try {
        if (typeof OpenCvSharp !== "undefined" && OpenCvSharp) {
            ns = OpenCvSharp;
        }
    } catch (e) {
        ns = null;
    }
    if (!ns) {
        return null;
    }
    try {
        if (ns.OpenCvSharp && ns.OpenCvSharp.Vec3b) {
            return ns.OpenCvSharp.Vec3b;
        }
    } catch (e) { }
    try {
        if (ns.Vec3b) {
            return ns.Vec3b;
        }
    } catch (e) { }
    return null;
}

/**
 * parseBmpHeader 解析 24 位 BMP 头
 * @param {Uint8Array|Array} bytes BMP 字节流
 * @returns {Object|null} {dataOffset, width, height, topDown, stride}
 */
function parseBmpHeader(bytes) {
    if (!bytes || bytes.length === undefined || bytes.length < 54) {
        return null;
    }
    if (bytes[0] !== 0x42 || bytes[1] !== 0x4D) {
        return null;
    }
    const rd32 = function (off) {
        return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
    };
    const rd16 = function (off) {
        return bytes[off] | (bytes[off + 1] << 8);
    };
    const dataOffset = rd32(10);
    const dibSize = rd32(14);
    const width = rd32(18) | 0;
    const rawHeight = rd32(22) | 0;
    const height = Math.abs(rawHeight);
    const bpp = rd16(28);
    if (dibSize < 40 || width <= 0 || height <= 0 || bpp !== 24) {
        return null;
    }
    const stride = ((width * 3 + 3) >> 2) << 2;
    return { dataOffset: dataOffset, width: width, height: height, topDown: rawHeight < 0, stride: stride };
}

/**
 * matToBmpBytes 把 Mat 编码成 BMP 字节流
 * 依次尝试 ToBytes 的几种调用形态（不同版本 BGI 的签名不一样）
 * @param {Mat} mat 图像对象
 * @returns {Uint8Array|null}
 */
function matToBmpBytes(mat) {
    if (!mat || typeof mat.ToBytes !== "function") {
        return null;
    }
    const forms = [
        function () { return mat.ToBytes(".bmp", []); },
        function () { return mat.ToBytes(".bmp", new Int32Array(0)); },
        function () { return mat.ToBytes(".bmp", [0]); },
        function () { return mat.ToBytes(".bmp"); }
    ];
    for (let i = 0; i < forms.length; i++) {
        try {
            const out = forms[i]();
            if (out && out.length !== undefined && out.length >= 54) {
                return (typeof out.subarray === "function") ? out : Uint8Array.from(out);
            }
        } catch (e) { }
    }
    return null;
}

/**
 * BMP 帧缓存：一帧只解码一次，之后按坐标取值
 * 加了个 800ms 的过期判定 —— BGI 有可能复用同一个 Mat 对象装下一帧，
 * 只按对象身份判断会吃到旧帧，导致「指纹没变化」误判成到底。
 */
const _bmpFrameCache = { mat: null, w: 0, h: 0, bgr: null, at: 0 };

/**
 * bmpPixelReader 兜底读取器：把整帧转 BMP 再按字节取像素
 * @param {Mat} m 当前帧 Mat
 * @param {number} y 行
 * @param {number} x 列
 * @returns {number[]|null} [B,G,R]
 */
function bmpPixelReader(m, y, x) {
    const expired = (Date.now() - _bmpFrameCache.at) > 800;
    if (_bmpFrameCache.mat !== m || !_bmpFrameCache.bgr || expired) {
        const bytes = matToBmpBytes(m);
        if (!bytes) {
            return null;
        }
        const hd = parseBmpHeader(bytes);
        if (!hd) {
            return null;
        }
        const need = hd.dataOffset + hd.stride * hd.height;
        if (bytes.length < need) {
            return null;
        }
        const bgr = new Uint8Array(hd.width * hd.height * 3);
        for (let ry = 0; ry < hd.height; ry++) {
            const dstRow = hd.topDown ? ry : (hd.height - 1 - ry);
            const src = hd.dataOffset + ry * hd.stride;
            const dst = dstRow * hd.width * 3;
            bgr.set(bytes.subarray(src, src + hd.width * 3), dst);
        }
        _bmpFrameCache.mat = m;
        _bmpFrameCache.w = hd.width;
        _bmpFrameCache.h = hd.height;
        _bmpFrameCache.bgr = bgr;
        _bmpFrameCache.at = Date.now();
    }
    const w = _bmpFrameCache.w;
    if (y < 0 || y >= _bmpFrameCache.h || x < 0 || x >= w) {
        return null;
    }
    const o = (y * w + x) * 3;
    return [_bmpFrameCache.bgr[o], _bmpFrameCache.bgr[o + 1], _bmpFrameCache.bgr[o + 2]];
}

/**
 * buildPixelReader 构建一个可用的「单像素读取器」
 * 依次尝试：
 *   1) Mat.Get(Vec3b, y, x)  —— BGI 里真正能用的一种，必须带类型参数
 *   2) Mat.At(y, x) / Mat.Get(y, x) / Mat.at(y, x) —— 老版本或其他宿主
 *   3) 整帧转 BMP 后按字节取色 —— 上面全挂时的兜底
 * 每种方式都用四角探针确认能读到 3 通道，全部失败才返回 null
 * @param {Mat} mat 任意一张有效的 Mat（建议直接传截图区域的 srcMat）
 * @returns {Function|null} 形如 (mat, y, x) => [B, G, R] 的读取器；全部失败返回 null
 */
function buildPixelReader(mat) {
    // 候选取值方式：Vec3b 类型参数的那一种排第一（BGI 里唯一稳定可用的）
    const readers = [];
    const vec3b = getVec3bType();
    if (vec3b) {
        readers.push({ name: "Mat.Get(Vec3b,y,x)", fn: (m, y, x) => m.Get(vec3b, y, x) });
    }
    readers.push({ name: "Mat.At(y,x)", fn: (m, y, x) => m.At(y, x) });
    readers.push({ name: "Mat.Get(y,x)", fn: (m, y, x) => m.Get(y, x) });
    readers.push({ name: "Mat.at(y,x)", fn: (m, y, x) => m.at(y, x) });
    const rows = mat && (typeof mat.rows === "number" ? mat.rows : mat.Rows) || 0;
    const cols = mat && (typeof mat.cols === "number" ? mat.cols : mat.Cols) || 0;
    if (!rows || !cols) {
        _pixelReaderReport = "探针图像为空（rows/cols 读不到）";
        return null;
    }
    // 四角探针：四个角都能读到 3 通道才认为该方式可用
    const probes = [[0, 0], [rows - 1, 0], [0, cols - 1], [rows - 1, cols - 1]];
    const report = [];
    for (const reader of readers) {
        let okCount = 0;
        for (const [py, px] of probes) {
            try {
                const v = reader.fn(mat, py, px);
                if (normalizePixel(v)) {
                    okCount++;
                }
            } catch (e) {
                // 该取值方式不支持，直接换下一种
            }
        }
        report.push(`${reader.name}=${okCount === probes.length ? "ok" : okCount + "/4"}`);
        if (okCount === probes.length) {
            _pixelReaderReport = report.join(" ");
            return reader.fn;
        }
    }
    // 兜底：整帧转 BMP 再按字节取色
    let bmpOk = 0;
    for (const [py, px] of probes) {
        try {
            const v = bmpPixelReader(mat, py, px);
            if (normalizePixel(v)) {
                bmpOk++;
            }
        } catch (e) { }
    }
    report.push(`BMP.ToBytes=${bmpOk === probes.length ? "ok" : bmpOk + "/4"}`);
    _pixelReaderReport = report.join(" ");
    if (bmpOk === probes.length) {
        return bmpPixelReader;
    }
    return null;
}

/**
 * normalizePixel 把宿主返回的像素值统一成 [B, G, R] 数组
 * @param {*} v 宿主像素对象（可能是数字、Vec3b、数组）
 * @returns {number[]|null} [B, G, R]，识别失败返回 null
 */
function normalizePixel(v) {
    if (v === null || v === undefined) {
        return null;
    }
    // 灰度图直接返回单通道数字，补成三通道
    if (typeof v === "number") {
        return [v, v, v];
    }
    // 常见形态 1：Vec3b 的 Item0 / Item1 / Item2
    try {
        const a = [v.Item0, v.Item1, v.Item2];
        if (typeof a[0] === "number" && typeof a[1] === "number" && typeof a[2] === "number") {
            return a;
        }
    } catch (e) { }
    // 常见形态 2：可下标访问的数组
    try {
        const b = [v[0], v[1], v[2]];
        if (typeof b[0] === "number" && typeof b[1] === "number" && typeof b[2] === "number") {
            return b;
        }
    } catch (e) { }
    // 常见形态 3：get_Item 访问器
    try {
        if (typeof v.get_Item === "function") {
            const c = [v.get_Item(0), v.get_Item(1), v.get_Item(2)];
            if (typeof c[0] === "number" && typeof c[1] === "number" && typeof c[2] === "number") {
                return c;
            }
        }
    } catch (e) { }
    return null;
}

/* ==================== 屏幕签名（判断一次翻页到底动没动） ==================== */
/**
 * buildScreenSignature 在指定区域内均匀采样若干点，拼成一个可比对的指纹
 * 用途：翻页前后各取一次，指纹相同即说明「没滚动」或「已到底」，避免死循环
 * @param {Function} pixelOf buildPixelReader 返回的读取器
 * @param {Mat} mat 当前帧的 srcMat
 * @param {Object} xRange {min, max} 横向采样范围
 * @param {Object} yRange {min, max} 纵向采样范围
 * @returns {number[][]} 采样点值数组，供 compareSignatures 使用；读取器不可用时返回空数组
 */
function buildScreenSignature(pixelOf, mat, xRange, yRange) {
    if (!pixelOf || !mat) {
        return [];
    }
    const sampleX = 12;
    const sampleY = 8;
    const out = [];
    for (let iy = 0; iy < sampleY; iy++) {
        const y = Math.round(yRange.min + (yRange.max - yRange.min) * (iy + 0.5) / sampleY);
        for (let ix = 0; ix < sampleX; ix++) {
            const x = Math.round(xRange.min + (xRange.max - xRange.min) * (ix + 0.5) / sampleX);
            let p = null;
            try {
                p = normalizePixel(pixelOf(mat, y, x));
            } catch (e) {
                p = null;
            }
            out.push(p || [-1, -1, -1]);
        }
    }
    return out;
}

/**
 * compareSignatures 计算两个指纹的差异比例
 * @param {number[][]} a 前一帧指纹
 * @param {number[][]} b 后一帧指纹
 * @returns {number} 差异比例 0~1；任一侧为空时返回 1（按「已变化」处理，即允许继续翻页）
 */
function compareSignatures(a, b) {
    if (!a || !b || !a.length || !b.length || a.length !== b.length) {
        return 1;
    }
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        const p = a[i];
        const q = b[i];
        if (!p || !q) {
            diff++;
            continue;
        }
        // 任一通道差超过 6 即认为该采样点变化（容忍压缩噪声）
        if (Math.abs(p[0] - q[0]) > 6 || Math.abs(p[1] - q[1]) > 6 || Math.abs(p[2] - q[2]) > 6) {
            diff++;
        }
    }
    return diff / a.length;
}

/* ==================== 背包翻页（滚轮优先，拖拽兜底） ==================== */
/**
 * scrollBackpackPage 让背包物品列表滚动一段距离
 * 首选滚轮（verticalScroll），宿主不支持时退回「按住左键拖拽」的兜底方案
 * 速度控制：每滚 1 个刻度就 sleep 一下，让游戏把这些刻度逐个吃掉。
 * 一次性把 39 个刻度怼进去，游戏只会把它们攒成一记大滚动，画面糊成一片、中间行全被跳过。
 * @param {number} ticks 滚轮刻度数，默认 26（约 3 行，比可视 4 行少 1 行，保证有重叠不漏行）
 * @param {number} settleMs 滚动后等待界面稳定的时间(ms)，默认 800
 * @param {boolean} useWheel 是否优先使用滚轮，默认 true
 * @param {Object} hoverPoint 鼠标悬停坐标，必须落在物品列表内，默认 {x:700, y:500}
 * @param {number} direction 滚动方向：-1=往前翻（看后面的物品，默认），1=回顶
 * @param {number} tickIntervalMs 每个刻度之间的间隔(ms)，默认 15；越小越快，越小越容易漏行
 * @param {number} wheelSignForward 往前翻时滚轮的符号，默认 -1（verticalScroll 的「向下」＝列表内容上移、露出后面的行）；
 *                                  若实机方向反了，传 1 即可，不用改函数体
 * @returns {Promise<boolean>} true=已执行滚动动作，false=两种方式都不可用
 */
async function scrollBackpackPage(ticks = 26, settleMs = 800, useWheel = true, hoverPoint = { x: 700, y: 500 }, direction = -1, tickIntervalMs = 15, wheelSignForward = -1) {
    const tickCount = Math.max(1, Math.round(ticks));
    const isForward = direction < 0;   // 往前翻＝看后面的物品
    // 方向约定（与参考项目 pager.js 的 SCROLL_DOWN = -1 一致）：
    //   往前翻 = 滚轮「向下」＝列表内容上移，露出下面没看过的行
    //   回顶   = 滚轮「向上」＝列表内容下移，回到第一行
    const forwardSign = (wheelSignForward === 0) ? -1 : wheelSignForward;
    const wheelSign = isForward ? forwardSign : -forwardSign;
    // 先把鼠标移到列表上，保证滚轮落在物品区而不是别处
    moveMouseTo(hoverPoint.x, hoverPoint.y);
    await sleep(40);
    if (useWheel && typeof verticalScroll === "function") {
        // 一个刻度一停，让游戏逐个吃掉，避免攒成一记大滚动把中间行跳过
        for (let i = 0; i < tickCount; i++) {
            verticalScroll(wheelSign);
            if (tickIntervalMs > 0) {
                await sleep(tickIntervalMs);
            }
        }
        await sleep(settleMs);
        return true;
    }
    // 兜底：按住左键拖拽，同样分小步慢慢拖，避免一甩而过
    // 往前翻＝往上拖（内容上移），回顶＝往下拖
    try {
        const stepY = (isForward ? -1 : 1) * 10;
        const steps = tickCount * 2;
        leftButtonDown();
        for (let i = 0; i < steps; i++) {
            moveMouseBy(0, stepY);
            await sleep(tickIntervalMs > 0 ? tickIntervalMs : 10);
        }
        leftButtonUp();
        await sleep(settleMs);
        return true;
    } catch (e) {
        log.error(`背包翻页失败：滚轮不可用且拖拽异常 -> ${e}`);
        return false;
    }
}

/* ==================== 等列表停下来再识别 ==================== */
/**
 * waitListStable 连续截图比对指纹，直到画面不再变化为止，再交给模板匹配
 * 滑块有惯性、滚轮有缓动，滚动刚结束那一瞬间截到的图是糊的，直接匹配必然 0 命中。
 * @param {Function} pixelOf 像素读取器（可为 null，为 null 时退化为固定等待）
 * @param {Object} xRange 采样横向范围
 * @param {Object} yRange 采样纵向范围
 * @param {number} [maxTries] 最多比对次数，默认 8
 * @param {number} [intervalMs] 每次比对间隔，默认 150
 * @returns {Promise<boolean>} true=画面已静止
 */
async function waitListStable(pixelOf, xRange, yRange, maxTries = 8, intervalMs = 150) {
    if (!pixelOf) {
        await sleep(intervalMs * 2);
        return true;
    }
    let prevSignature = null;
    for (let i = 0; i < maxTries; i++) {
        let signature = null;
        let region = null;
        try {
            region = captureGameRegion();
            const mat = region.srcMat || region.SrcMat || null;
            signature = buildScreenSignature(pixelOf, mat, xRange, yRange);
        } catch (e) {
            signature = null;
        } finally {
            if (region && typeof region.dispose === "function") {
                region.dispose();
            }
        }
        if (prevSignature && signature && signature.length) {
            if (compareSignatures(prevSignature, signature) < 0.02) {
                return true;
            }
        }
        prevSignature = signature;
        await sleep(intervalMs);
    }
    log.warn(`【背包图标查找】等待画面静止超时（${maxTries} 次），继续尝试匹配`);
    return false;
}

/* ==================== 单页模板匹配 ==================== */
/**
 * matchTemplateOnScreen 在当前画面里找出与模板相似的全部位置
 * @param {RecognitionObject} ro 已构建好的模板匹配对象
 * @returns {Array} 命中框数组，每项 {x, y, w, h}；失败返回空数组
 */
function matchTemplateOnScreen(ro) {
    let region = null;
    try {
        region = captureGameRegion();
        const res = region.findMulti(ro);
        const list = [];
        if (res && res.count > 0) {
            for (let i = 0; i < res.count; i++) {
                const box = res[i];
                list.push({
                    x: box.x,
                    y: box.y,
                    w: box.width,
                    h: box.height
                });
            }
        }
        return list;
    } catch (e) {
        log.error(`模板匹配异常：${e}`);
        return [];
    } finally {
        // 截图区域必须释放，否则长时间翻页会占用大量内存
        if (region && typeof region.dispose === "function") {
            region.dispose();
        }
    }
}

/**
 * dedupeBoxes 去掉重叠的重复命中框
 * findMulti 在多阈值匹配时可能对同一位置返回多个框，这里按中心距离合并
 * @param {Array} boxes 命中框数组
 * @param {number} gap 允许的最小中心间距(px)，小于该值视为同一个
 * @returns {Array} 去重后的命中框
 */
function dedupeBoxes(boxes, gap = 20) {
    const out = [];
    for (const box of boxes) {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        let duplicated = false;
        for (const keep of out) {
            const dx = Math.abs(cx - (keep.x + keep.w / 2));
            const dy = Math.abs(cy - (keep.y + keep.h / 2));
            if (dx < gap && dy < gap) {
                duplicated = true;
                break;
            }
        }
        if (!duplicated) {
            out.push(box);
        }
    }
    return out;
}

/* ==================== 模板尺寸自适应 ==================== */
/**
 * readMatSize 读取 Mat 的宽高，兼容大小写两种属性名
 * @param {Mat} mat 图像对象
 * @returns {{w:number, h:number}} 宽高，读不到时为 0
 */
function readMatSize(mat) {
    let rows = 0;
    let cols = 0;
    try {
        rows = (typeof mat.rows === "number") ? mat.rows : mat.Rows;
    } catch (e) { }
    try {
        cols = (typeof mat.cols === "number") ? mat.cols : mat.Cols;
    } catch (e) { }
    return { w: cols || 0, h: rows || 0 };
}

/**
 * detectGameSize 获取当前游戏画面分辨率
 * 优先用宿主 genshin 尺寸，读不到就截一张图从 Mat 尺寸反推
 * @returns {{w:number, h:number}|null} 分辨率，取不到返回 null
 */
function detectGameSize() {
    try {
        if (typeof genshin !== "undefined" && genshin &&
            typeof genshin.Width === "number" && typeof genshin.Height === "number") {
            if (genshin.Width > 0 && genshin.Height > 0) {
                return { w: genshin.Width, h: genshin.Height, src: "genshin" };
            }
        }
    } catch (e) { }
    let region = null;
    try {
        region = captureGameRegion();
        const mat = region.srcMat || region.SrcMat || null;
        const sz = readMatSize(mat);
        if (sz.w > 0 && sz.h > 0) {
            return { w: sz.w, h: sz.h, src: "capture" };
        }
    } catch (e) { } finally {
        if (region && typeof region.dispose === "function") {
            region.dispose();
        }
    }
    return null;
}

/**
 * resizeMat 把模板缩放到指定尺寸
 * 依次尝试 OpenCvSharp.Mat.Resize(Size,…) / Resize(w,h) / resize(Size2f) 三种调用形态
 * 缩放一律用 INTER_AREA(3)，面积平均不会产生锯齿，比最近邻的匹配分高得多
 * @param {Mat} mat 原模板
 * @param {number} width 目标宽
 * @param {number} height 目标高
 * @returns {Mat|null} 缩放后的 Mat；宿主不支持时返回 null
 */
function resizeMat(mat, width, height) {
    if (!mat || !(width > 0) || !(height > 0)) {
        return null;
    }
    // 形态 1：new OpenCvSharp.Size(w,h) + Resize(size, fx, fy, interpolation)
    try {
        if (typeof OpenCvSharp !== "undefined" && OpenCvSharp && OpenCvSharp.Size) {
            const size = new OpenCvSharp.Size(width, height);
            const out = mat.Resize(size, 0, 0, 3);
            if (out) {
                return out;
            }
        }
    } catch (e) { }
    // 形态 2：Resize 直接吃宽高两个数字
    try {
        const out = mat.Resize(width, height);
        if (out) {
            return out;
        }
    } catch (e) { }
    // 形态 3：小写 resize + Size2f
    try {
        if (typeof OpenCvSharp !== "undefined" && OpenCvSharp && OpenCvSharp.Size2f) {
            const out = mat.resize(new OpenCvSharp.Size2f(width, height));
            if (out) {
                return out;
            }
        }
    } catch (e) { }
    return null;
}

/**
 * normalizeTemplate 决定模板是否需要缩放
 * 默认不缩放：同分辨率同 UI 下截取的图，任意尺寸都是屏幕的像素级重现，1:1 匹配最准。
 * 只有明确要缩放（autoResize=true 或 templateSize>0）时才动手：
 * 基准是「1080P 下格子图标 60×60」（原脚本 config.js 的 CELLS.tplSize=60），
 * 其他分辨率按画面高度等比换算，避免 UI 缩放导致尺寸对不上。
 * @param {Mat} templateMat 原始模板
 * @param {Object} options 主函数传入的选项
 * @returns {{mat:Mat, w:number, h:number, resized:boolean, note:string}}
 */
function normalizeTemplate(templateMat, options) {
    const src = readMatSize(templateMat);
    const gameSize = detectGameSize();
    const cellBase = (typeof options.cellIconBase === "number" && options.cellIconBase > 0) ? options.cellIconBase : 60;
    const baseHeight = (typeof options.baseHeight === "number" && options.baseHeight > 0) ? options.baseHeight : 1080;
    const wantResize = (options.autoResize === true) ||
        (typeof options.templateSize === "number" && options.templateSize > 0);
    // 未要求缩放：直接按原图尺寸匹配（同分辨率截图的标准用法）
    if (!wantResize) {
        return {
            mat: templateMat, w: src.w, h: src.h, resized: false,
            note: `按原图尺寸 1:1 匹配：${src.w}×${src.h}`
        };
    }
    // 基础尺寸：优先用手动指定值，否则按「1080P 下 60px」随画面高度等比换算
    let targetSize = 0;
    if (typeof options.templateSize === "number" && options.templateSize > 0) {
        targetSize = Math.round(options.templateSize);
    } else if (gameSize && gameSize.h > 0) {
        targetSize = Math.round(cellBase * (gameSize.h / baseHeight));
    } else {
        targetSize = cellBase;
    }
    if (src.w === targetSize && src.h === targetSize) {
        return {
            mat: templateMat, w: src.w, h: src.h, resized: false,
            note: `尺寸已匹配：${src.w}×${src.h}，无需缩放`
        };
    }
    const resized = resizeMat(templateMat, targetSize, targetSize);
    if (!resized) {
        return {
            mat: templateMat, w: src.w, h: src.h, resized: false,
            note: `宿主不支持缩放，沿用原尺寸 ${src.w}×${src.h}（期望 ${targetSize}×${targetSize}）`
        };
    }
    return {
        mat: resized, w: targetSize, h: targetSize, resized: true,
        note: `已从 ${src.w}×${src.h} 缩放到 ${targetSize}×${targetSize}` +
            (gameSize ? `（画面 ${gameSize.w}×${gameSize.h}）` : "")
    };
}

/* ==================== 主函数：按图片翻页查找物品 ==================== */
/**
 * findItemByImage 背包翻页查找与传入图片一致的物品位置
 * 流程：载入模板 → 构建匹配对象 → 逐页「匹配 + 取指纹」→ 滚轮翻页 → 指纹不变即判定到底
 * @param {string|Mat} imageSource 图标图片：文件路径字符串，或已读入的 Mat
 * @param {Object} [options] 可选项
 * @param {Object} [options.xRange] 横向搜索范围，默认 {min:100, max:1280}（物品列表区域）
 * @param {Object} [options.yRange] 纵向搜索范围，默认 {min:90, max:960}
 * @param {number} [options.threshold] 模板匹配阈值，默认 0.85；同 UI 截图可提到 0.92，wiki 图标建议 0.75
 * @param {number} [options.maxPages] 最多翻几页，默认 60（防死循环）
 * @param {boolean} [options.stopAtFirst] 匹配到就立即停止翻页，默认 true（只关心「有没有、在哪」）；
 *                                        设为 false 才会扫完全部页、返回所有位置
 * @param {number} [options.scrollTicks] 每次翻页的滚轮刻度，默认 26（约 3 行，留 1 行重叠）
 * @param {number} [options.settleMs] 翻页后等待时间(ms)，默认 400
 * @param {boolean} [options.useWheel] 是否优先滚轮，默认 true
 * @param {number} [options.nmsGap] 命中框去重间距(px)，默认 20
 * @param {boolean} [options.autoResize] 是否把模板等比缩放到屏幕图标尺寸，默认 false。
 *                                       同分辨率同 UI 下截取的图（哪怕尺寸不是 60×60）请保持 false，
 *                                       走 1:1 原尺寸匹配最准；只有拿 wiki / 其他来源的大图时才设为 true
 * @param {number} [options.templateSize] 强制把模板缩放到指定尺寸(px)，0=不缩放，默认 0
 * @param {number} [options.cellIconBase] 1080P 下格子图标基准尺寸，默认 60（原脚本 CELLS.tplSize）
 * @param {number} [options.baseHeight] 基准画面高度，默认 1080；其他分辨率按 h/1080 等比换算
 * @param {boolean} [options.debug] 是否输出每页日志，默认 false
 * @returns {Promise<Object>} 结果对象
 *   { ok, found, count, first, positions, pages, endReason, elapsedMs,
 *     x, y, w, h, cx, cy }   // 命中目标的屏幕绝对坐标；未命中时 x/y/cx/cy 为 -1
 *   positions 每项：{ page, x, y, w, h }，坐标为屏幕绝对坐标（左上角）
 *   first 为第一个命中：{ page, x, y, w, h }
 *
 * @example
 * // 最简调用：命中即停，直接拿位置
 * const res = await findItemByImage("assets/背包/漫行者的晶髓.png");
 * if (res.found) {
 *     log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
 *     await click(res.cx, res.cy);
 * }
 *
 * @example
 * // 带参数调用：自定义阈值、开调试日志
 * const res2 = await findItemByImage("assets/背包/摩拉.png", {
 *     threshold: 0.92,
 *     debug: true
 * });
 *
 * @example
 * // 需要扫描全部页、拿所有位置时，显式关掉提前停止
 * const res3 = await findItemByImage("assets/背包/摩拉.png", { stopAtFirst: false });
 */
async function findItemByImage(imageSource, options = {}) {
    const {
        xRange = { min: 100, max: 1280 },
        yRange = { min: 90, max: 960 },
        threshold = 0.85,
        maxPages = 60,
        stopAtFirst = true,
        scrollTicks = 26,
        settleMs = 800,
        tickIntervalMs = 15,
        wheelSignForward = -1,
        stableMaxTries = 8,
        stableIntervalMs = 150,
        useWheel = true,
        hoverPoint = { x: 700, y: 500 },
        nmsGap = 20,
        autoResize = false,
        templateSize = 0,
        cellIconBase = 60,
        baseHeight = 1080,
        debug = false
    } = options;

    const startTime = Date.now();
    const positions = [];
    const fail = function (reason) {
        log.error(`【背包图标查找】${reason}`);
        return {
            ok: false, found: false, count: 0, first: null,
            positions: [], pages: 0, endReason: reason,
            elapsedMs: Date.now() - startTime
        };
    };

    // ==================== 1. 载入模板图片 ====================
    let templateMat = null;
    try {
        if (typeof imageSource === "string") {
            templateMat = file.ReadImageMatSync(imageSource);
        } else {
            templateMat = imageSource;
        }
    } catch (e) {
        return fail(`模板图片读取异常：${e}`);
    }
    if (!templateMat) {
        return fail("模板图片读取失败，请检查路径是否正确");
    }
    // ==================== 2. 模板尺寸自适应（关键步骤） ====================
    // 模板匹配是 1:1 像素比对，模板多大就在屏幕里找多大的区域；
    // 所以不管用户传多少像素的图，都先缩放到「屏幕上图标的实际尺寸」再匹配。
    const tplInfo = normalizeTemplate(templateMat, {
        autoResize: autoResize,
        templateSize: templateSize,
        cellIconBase: cellIconBase,
        baseHeight: baseHeight
    });
    if (!tplInfo.w || !tplInfo.h) {
        return fail("模板图片为空或尺寸不可读");
    }
    log.info(`【背包图标查找】模板 ${tplInfo.note}，阈值 ${threshold}`);

    // ==================== 3. 构建模板匹配对象（搜索区域＝物品列表范围） ====================
    let ro = null;
    try {
        ro = RecognitionObject.TemplateMatch(
            tplInfo.mat,
            xRange.min, yRange.min,
            xRange.max - xRange.min, yRange.max - yRange.min
        );
    } catch (e) {
        return fail(`模板匹配对象构建失败：${e}`);
    }
    ro.Threshold = threshold;
    ro.InitTemplate();

    // ==================== 4. 探针建像素读取器（拿不到就退化为「只要不超页数」） ====================
    let pixelOf = null;
    {
        let probeRegion = null;
        try {
            probeRegion = captureGameRegion();
            const probeMat = probeRegion.srcMat || probeRegion.SrcMat || null;
            pixelOf = buildPixelReader(probeMat);
        } catch (e) {
            pixelOf = null;
        } finally {
            if (probeRegion && typeof probeRegion.dispose === "function") {
                probeRegion.dispose();
            }
        }
    }
    if (!pixelOf) {
        log.warn(`【背包图标查找】像素读取器不可用，只能靠页数上限结束：${_pixelReaderReport}`);
    }

    // ==================== 5. 逐页匹配 + 翻页 ====================
    let page = 0;
    let prevSignature = null;
    let endReason = `达到页数上限 ${maxPages}`;
    while (page < maxPages) {
        // 5.0 先等列表停稳：滑块惯性/滚轮缓动期间截到的图是糊的，直接匹配必然漏
        if (page > 0) {
            await waitListStable(pixelOf, xRange, yRange, stableMaxTries, stableIntervalMs);
        }
        // 5.1 当前页匹配
        const boxes = dedupeBoxes(matchTemplateOnScreen(ro), nmsGap);
        // 5.2 命中即停：命中后不再取指纹、不再翻页，直接把位置交回去
        if (boxes.length > 0) {
            for (let i = 0; i < boxes.length; i++) {
                positions.push({ page: page, x: boxes[i].x, y: boxes[i].y, w: boxes[i].w, h: boxes[i].h });
            }
            if (debug) {
                log.info(`【背包图标查找】第 ${page} 页命中 ${boxes.length} 处`);
            }
            if (stopAtFirst) {
                endReason = "已匹配到目标，停止翻页";
                log.info(`【背包图标查找】第 ${page} 页命中，左上角 (${boxes[0].x},${boxes[0].y})，` +
                    `尺寸 ${boxes[0].w}×${boxes[0].h}，停止翻页`);
                break;
            }
        }
        // 5.3 取本页指纹，和上一页比对：一致说明根本没滚动（到底或滚轮失灵）
        let currentSignature = null;
        {
            let sigRegion = null;
            try {
                sigRegion = captureGameRegion();
                const sigMat = sigRegion.srcMat || sigRegion.SrcMat || null;
                currentSignature = buildScreenSignature(pixelOf, sigMat, xRange, yRange);
            } catch (e) {
                currentSignature = null;
            } finally {
                if (sigRegion && typeof sigRegion.dispose === "function") {
                    sigRegion.dispose();
                }
            }
        }
        if (prevSignature && currentSignature && currentSignature.length) {
            const diffRatio = compareSignatures(prevSignature, currentSignature);
            if (diffRatio < 0.02) {
                endReason = "画面未发生位移，判定已到底（或滚轮未生效）";
                if (debug) {
                    log.info(`【背包图标查找】第 ${page} 页与上一页几乎一致（差异 ${(diffRatio * 100).toFixed(1)}%），结束`);
                }
                break;
            }
        }
        prevSignature = currentSignature;
        // 5.4 翻下一页
        const scrolled = await scrollBackpackPage(scrollTicks, settleMs, useWheel, hoverPoint, -1, tickIntervalMs, wheelSignForward);
        if (!scrolled) {
            endReason = "翻页动作执行失败";
            break;
        }
        page++;
        // 支持脚本被中断
        if (typeof dispatcher !== "undefined" && dispatcher && typeof dispatcher.getLinkedCancellationToken === "function") {
            const token = dispatcher.getLinkedCancellationToken();
            if (token && token.IsCancellationRequested) {
                endReason = "脚本被取消";
                break;
            }
        }
    }

    // ==================== 6. 汇总结果（位置直接放顶层，方便调用方一句取用） ====================
    const elapsedMs = Date.now() - startTime;
    const first = positions.length ? positions[0] : null;
    const result = {
        ok: true,
        found: positions.length > 0,
        count: positions.length,
        first: first,
        positions: positions,
        // 命中目标的屏幕绝对坐标：左上角 (x,y)、中心点 (cx,cy)、宽高 (w,h)
        x: first ? first.x : -1,
        y: first ? first.y : -1,
        w: first ? first.w : 0,
        h: first ? first.h : 0,
        cx: first ? Math.round(first.x + first.w / 2) : -1,
        cy: first ? Math.round(first.y + first.h / 2) : -1,
        pages: page + 1,
        endReason: endReason,
        elapsedMs: elapsedMs
    };
    if (result.found) {
        log.info(`【背包图标查找】命中，左上 (${result.x},${result.y}) 中心 (${result.cx},${result.cy})，` +
            `第 ${result.first.page} 页，共查 ${result.pages} 页，用时 ${(elapsedMs / 1000).toFixed(2)}s（${endReason}）`);
    } else {
        log.info(`【背包图标查找】未找到，共查 ${result.pages} 页，用时 ${(elapsedMs / 1000).toFixed(2)}s（${endReason}）`);
    }
    return result;
}

/* ========================================================================================================= */
/* ========================================== 背包多图标翻页查找功能区 ===================================== */
/* ========================================================================================================= */
/* 依赖：本文件里已有的 numberTemplateMatch / buildPixelReader / buildScreenSignature /
 *       compareSignatures / dedupeBoxes / scrollBackpackPage / waitListStable 等通用函数，
 *       以及 findItemByImage 同批代码（两个文件必须粘进同一个 JS）。
 * 交付内容：
 *   1) findItemsByImages     一次翻页同时匹配多张图标，并在命中位置直接读下方数字
 *   2) checkDragonEggs       龙蛋识别适配版（结构、返回值与原函数完全一致，可直接替换）
 * 注：背包打开时列表本来就在顶部，不需要回顶逻辑，因此不提供回顶函数。
 */

/* ==================== 多图标整屏匹配 ==================== */
/**
 * matchManyOnScreen 在一帧截图内一次性跑完所有模板的匹配
 * 相比每个模板各截一次图，省掉 N-1 次截图开销
 * @param {Array} entries 模板条目数组，每项 {index, ro}
 * @returns {Map} key=index，value=该模板命中的框数组（已去重、已限量）
 */
function matchManyOnScreen(entries) {
    const resultMap = new Map();
    let region = null;
    try {
        region = captureGameRegion();
        for (const entry of entries) {
            const list = [];
            try {
                const res = region.findMulti(entry.ro);
                if (res && res.count > 0) {
                    for (let i = 0; i < res.count; i++) {
                        const box = res[i];
                        list.push({ x: box.x, y: box.y, w: box.width, h: box.height });
                    }
                }
            } catch (e) {
                // 单个模板失败不影响其它模板
                log.warn(`【多图标翻页】模板 ${entry.index} 匹配异常：${e}`);
            }
            resultMap.set(entry.index, list);
        }
    } catch (e) {
        log.error(`【多图标翻页】截屏失败：${e}`);
    } finally {
        if (region && typeof region.dispose === "function") {
            region.dispose();
        }
    }
    return resultMap;
}

/**
 * readCountBelow 读取某个图标中心「正下方」的数字
 * 数字区按中心坐标做相对偏移，保证图标在不同行时都能对准自己那格的数量
 * @param {number} centerX 图标中心 X
 * @param {number} centerY 图标中心 Y
 * @param {Object} cfg 配置 {numberPngFilePath, digitBox, digitMaxThreshold, digitMinThreshold}
 * @returns {Promise<number>} 识别出的整数，识别失败返回 -1
 */
async function readCountBelow(centerX, centerY, cfg) {
    const box = cfg.digitBox;
    const value = await numberTemplateMatch(
        cfg.numberPngFilePath,
        { min: Math.round(centerX + box.dxMin), max: Math.round(centerX + box.dxMax) },
        { min: Math.round(centerY + box.dyMin), max: Math.round(centerY + box.dyMax) },
        cfg.digitMaxThreshold,
        cfg.digitMinThreshold
    );
    return value;
}

/* ==================== 主函数：一次翻页查找多张图标并读数量 ==================== */
/**
 * findItemsByImages 背包翻页，一次把多张图标全部找出来，并在命中位置读完下方数量
 * 流程：载入全部模板 → 逐页「一帧匹配全部模板」→ 命中即读数字 → 翻页 → 到底/全部读完/超页数
 * 关键设计：
 *   - 某个图标一旦读到有效数量就不再重复匹配它，避免同一物品被多页重复计数
 *   - 若本页有格子读不出数字（多半是贴近屏幕底部被裁掉），本轮改用「小幅滚动」而不是整页翻，
 *     让它上移到安全位置后再读，避免整页翻过直接丢掉这一格
 * @param {Array<string|Mat>} imageSources 图标图片列表（路径字符串或 Mat）
 * @param {Object} [options] 可选项
 * @param {Object} [options.xRange] 匹配横向范围，默认 {min:99, max:1295}
 * @param {Object} [options.yRange] 匹配纵向范围，默认 {min:104, max:967}
 * @param {number} [options.threshold] 图标匹配阈值，默认 0.90；同 UI 截图可到 0.93
 * @param {number} [options.maxPages] 最多识别多少屏，默认 30
 * @param {number} [options.scrollTicks] 整页滚动刻度，默认 39（约 4 行）
 * @param {number} [options.nudgeTicks] 有数字读不出时的小幅滚动刻度，默认 18（约 2 行）
 * @param {number} [options.settleMs] 滚动后等待时间(ms)，默认 500
 * @param {boolean} [options.useWheel] 是否优先滚轮，默认 true
 * @param {number} [options.nmsGap] 命中框去重间距(px)，默认 20
 * @param {boolean} [options.readCount] 是否在命中位置读数量，默认 true
 * @param {string} [options.numberPngFilePath] 数字模板目录，默认 "assets/backpackNumber"
 * @param {Object} [options.digitBox] 数字区相对图标中心的偏移，默认 {dxMin:-46,dxMax:34,dyMin:56,dyMax:83}
 * @param {number} [options.digitMaxThreshold] 数字匹配起始阈值，默认 0.8
 * @param {number} [options.digitMinThreshold] 数字匹配最低阈值，默认 0.65
 * @param {number} [options.screenBottomY] 画面底部 Y，默认 1080
 * @param {boolean} [options.debug] 是否输出每页明细，默认 false
 * @returns {Promise<Object>} { ok, found, hits, pages, endReason, elapsedMs }
 *   hits 每项：{ index, page, cx, cy, w, h, count, countOk }
 *
 * @example
 * const res = await findItemsByImages(
 *     ["assets/RecognitionObject/DragonEgg0.png", "assets/RecognitionObject/DragonEgg1.png"],
 *     { threshold: 0.93, readCount: true }
 * );
 * res.hits.forEach(h => log.info(`第${h.index}张 第${h.page}页 数量=${h.count}`));
 */
async function findItemsByImages(imageSources, options = {}) {
    const {
        xRange = { min: 99, max: 1295 },
        yRange = { min: 104, max: 967 },
        threshold = 0.90,
        maxPages = 30,
        scrollTicks = 26,
        nudgeTicks = 14,
        settleMs = 800,
        tickIntervalMs = 15,
        wheelSignForward = -1,
        stableMaxTries = 8,
        stableIntervalMs = 150,
        useWheel = true,
        nmsGap = 20,
        readCount = true,
        numberPngFilePath = "assets/backpackNumber",
        digitBox = { dxMin: -46, dxMax: 34, dyMin: 56, dyMax: 83 },
        digitMaxThreshold = 0.8,
        digitMinThreshold = 0.65,
        screenBottomY = 1080,
        debug = false
    } = options;

    const startTime = Date.now();
    const hits = [];
    const settled = new Map();   // index -> 已读到有效数量的命中项
    const fail = function (reason) {
        log.error(`【多图标翻页】${reason}`);
        return {
            ok: false, found: false, hits: [], pages: 0,
            endReason: reason, elapsedMs: Date.now() - startTime
        };
    };

    if (!Array.isArray(imageSources) || imageSources.length === 0) {
        return fail("图标列表为空");
    }

    // ==================== 1. 载入全部模板，逐个建匹配对象 ====================
    const entries = [];
    for (let i = 0; i < imageSources.length; i++) {
        let mat = null;
        try {
            mat = (typeof imageSources[i] === "string")
                ? file.ReadImageMatSync(imageSources[i])
                : imageSources[i];
        } catch (e) {
            mat = null;
        }
        const sz = readMatSize(mat);
        if (!mat || !sz.w || !sz.h) {
            log.error(`【多图标翻页】第 ${i} 个模板载入失败：${imageSources[i]}`);
            continue;
        }
        let ro = null;
        try {
            ro = RecognitionObject.TemplateMatch(
                mat,
                xRange.min, yRange.min,
                xRange.max - xRange.min, yRange.max - yRange.min
            );
        } catch (e) {
            log.error(`【多图标翻页】第 ${i} 个模板构建失败：${e}`);
            continue;
        }
        ro.Threshold = threshold;
        ro.InitTemplate();
        entries.push({ index: i, ro: ro, w: sz.w, h: sz.h });
    }
    if (entries.length === 0) {
        return fail("没有任何可用模板");
    }
    log.info(`【多图标翻页】已载入 ${entries.length} 个模板，阈值 ${threshold}，是否读数量：${readCount}`);

    // 静止检测用的像素读取器：翻页后靠它判断列表是否已经停下
    let stablePixelOf = null;
    {
        let probeRegion = null;
        try {
            probeRegion = captureGameRegion();
            const probeMat = probeRegion.srcMat || probeRegion.SrcMat || null;
            stablePixelOf = buildPixelReader(probeMat);
        } catch (e) {
            stablePixelOf = null;
        } finally {
            if (probeRegion && typeof probeRegion.dispose === "function") {
                probeRegion.dispose();
            }
        }
    }
    if (!stablePixelOf) {
        log.warn(`【多图标翻页】像素读取器不可用，翻页后只能靠固定等待判断静止：${typeof _pixelReaderReport !== "undefined" ? _pixelReaderReport : "未尝试"}`);
    }

    // ==================== 2. 逐页匹配 + 读数字 + 翻页 ====================
    let page = 0;
    let prevSignature = null;
    let endReason = `达到页数上限 ${maxPages}`;
    while (page < maxPages) {
        const pageStartTime = Date.now();
        // 2.1 是否全部搞定
        if (readCount && settled.size >= entries.length) {
            endReason = "全部目标已读到数量";
            break;
        }
        if (!readCount && settled.size >= entries.length) {
            endReason = "全部目标已找到位置";
            break;
        }
        if (debug) {
            log.info(`【多图标翻页】========== 进入第 ${page} 页（已读 ${settled.size}/${entries.length}）==========`);
        }
        // 2.2 先等列表停稳：滚动惯性期间截图是糊的，匹配必然漏
        if (page > 0) {
            if (typeof waitListStable === "function") {
                const stableStart = Date.now();
                const stable = await waitListStable(stablePixelOf, xRange, yRange, stableMaxTries, stableIntervalMs);
                if (debug) {
                    log.info(`【多图标翻页】  [静止检测] ${stable ? "已静止" : "超时未静止"}，耗时 ${Date.now() - stableStart}ms`);
                }
            } else {
                await sleep(settleMs);
            }
        }
        // 2.3 一帧内匹配全部模板
        const matchStart = Date.now();
        const boxesByIndex = matchManyOnScreen(entries);
        if (debug) {
            const summary = entries.map(e => `${e.index}:${(boxesByIndex.get(e.index) || []).length}`).join(" ");
            log.info(`【多图标翻页】  [整屏匹配] 耗时 ${Date.now() - matchStart}ms，各类命中数 ${summary}`);
        }
        // 2.4 逐个处理命中，命中即读数字
        let needNudge = false;
        for (const entry of entries) {
            if (settled.has(entry.index)) {
                continue;   // 该图标已拿到结果，不再重复匹配，避免重复计数
            }
            const boxes = dedupeBoxes(boxesByIndex.get(entry.index) || [], nmsGap);
            if (boxes.length === 0) {
                continue;
            }
            // 同类图标在背包里通常只有一格，取分数最高/第一个即可
            const box = boxes[0];
            const cx = Math.round(box.x + box.w / 2);
            const cy = Math.round(box.y + box.h / 2);
            const hit = {
                index: entry.index, page: page,
                cx: cx, cy: cy, w: box.w, h: box.h,
                count: null, countOk: false
            };
            if (readCount) {
                const value = await readCountBelow(cx, cy, {
                    numberPngFilePath: numberPngFilePath,
                    digitBox: digitBox,
                    digitMaxThreshold: digitMaxThreshold,
                    digitMinThreshold: digitMinThreshold
                });
                if (value >= 0) {
                    hit.count = value;
                    hit.countOk = true;
                    settled.set(entry.index, hit);
                } else {
                    // 数字读不出：判断是不是贴着屏幕底边被裁掉了
                    const digitBottom = cy + digitBox.dyMax;
                    if (digitBottom > screenBottomY - 12) {
                        needNudge = true;
                    }
                    log.warn(`【多图标翻页】第 ${entry.index} 张图标在第 ${page} 页数字读不出（y=${cy}，数字区底部 ${digitBottom}）`);
                }
            } else {
                settled.set(entry.index, hit);
            }
            hits.push(hit);
            if (debug) {
                const digitLeft = Math.round(cx + digitBox.dxMin);
                const digitTop = Math.round(cy + digitBox.dyMin);
                log.info(`【多图标翻页】  [命中] 图标${entry.index} 框(${box.x},${box.y},${box.w}×${box.h}) ` +
                    `中心(${cx},${cy}) 数字区(${digitLeft},${digitTop}) ` +
                    (hit.countOk ? `数量=${hit.count}` : "数量=未读到"));
            }
        }
        // 2.5 全部目标都已拿到结果 → 立即停止，不再取指纹、不再翻页
        if (settled.size >= entries.length) {
            endReason = readCount ? "全部目标已读到数量，停止翻页" : "全部目标已找到位置，停止翻页";
            log.info(`【多图标翻页】第 ${page} 页已读齐 ${settled.size}/${entries.length}，停止翻页`);
            break;
        }
        // 2.6 画面指纹：没变化说明到底了
        let currentSignature = null;
        {
            let region = null;
            try {
                region = captureGameRegion();
                const mat = region.srcMat || region.SrcMat || null;
                const pixelOf = buildPixelReader(mat);
                currentSignature = buildScreenSignature(pixelOf, mat, xRange, yRange);
            } catch (e) {
                currentSignature = null;
            } finally {
                if (region && typeof region.dispose === "function") {
                    region.dispose();
                }
            }
        }
        if (prevSignature && currentSignature && currentSignature.length) {
            const diffRatio = compareSignatures(prevSignature, currentSignature);
            if (debug) {
                log.info(`【多图标翻页】  [位移] 与本页起始帧差异 ${(diffRatio * 100).toFixed(1)}%（<2% 视为到底）`);
            }
            if (diffRatio < 0.02) {
                endReason = "画面未发生位移，判定已到底";
                break;
            }
        }
        prevSignature = currentSignature;

        // 2.7 翻页：有数字被遮挡就小幅滚，否则整页滚
        const useTicks = needNudge ? nudgeTicks : scrollTicks;
        if (needNudge) {
            log.info(`【多图标翻页】本页有数字贴底被遮，改用 ${nudgeTicks} 刻度小幅滚动，让图标上移后再读`);
        }
        if (debug) {
            log.info(`【多图标翻页】  [翻页] 刻度 ${useTicks}，方向 ${needNudge ? "小幅" : "整页"}，页耗时 ${Date.now() - pageStartTime}ms`);
        }
        const scrolled = await scrollBackpackPage(useTicks, settleMs, useWheel, { x: 700, y: 500 }, -1, tickIntervalMs, wheelSignForward);
        if (!scrolled) {
            endReason = "翻页动作执行失败";
            break;
        }
        page++;
        // 支持脚本被中断
        if (typeof dispatcher !== "undefined" && dispatcher && typeof dispatcher.getLinkedCancellationToken === "function") {
            const token = dispatcher.getLinkedCancellationToken();
            if (token && token.IsCancellationRequested) {
                endReason = "脚本被取消";
                break;
            }
        }
    }

    // ==================== 3. 汇总 ====================
    const elapsedMs = Date.now() - startTime;
    const result = {
        ok: true,
        found: hits.length > 0,
        hits: hits,
        pages: page + 1,
        endReason: endReason,
        elapsedMs: elapsedMs
    };
    log.info(`【多图标翻页】命中 ${hits.length} 处，读到数量 ${settled.size}/${entries.length}，` +
        `共查 ${result.pages} 页，用时 ${(elapsedMs / 1000).toFixed(2)}s（${endReason}）`);
    return result;
}

/* ========================================================================================================= */
/* ======================================= 龙蛋识别适配版 =================================================== */
/* ========================================================================================================= */
/**
 * checkDragonEggs 自动打开背包，翻页识别 6 种纳塔龙蛋库存（适配版）
 *
 * 与原版的区别：
 *   - 原版：每页对 6 张图标各调一次 findImgIcon，靠 18 次循环 + 700px 大翻页硬凑；
 *   - 新版：一次翻页同时匹配 6 张图标，命中位置就地读下方数字，
 *           数字被屏幕底边裁掉时改用小幅滚动让图标上移再读，
 *           全部读到即提前收工，不再空转到循环上限。
 *
 * 返回值与原版完全一致：`【山之血：0，飞澜鲨鲨：0，…】` 的括号串，
 * 主流程里的 `ocrRes.match(/\d+/g).map(Number)` 不用改。
 *
 * @param {Object} [options] 可选覆盖项（一般不用传，需要排查时再传）
 * @param {Array<string>} [options.eggImages] 6 张龙蛋图标路径，顺序即下方返回值里的顺序
 * @param {string} [options.digitPath] 数字模板目录，默认 "assets/backpackNumber"
 * @param {number} [options.threshold] 图标匹配阈值，默认 0.93
 * @param {number} [options.maxPages] 最多翻几页，默认 20
 * @param {number} [options.wheelSignForward] 往前翻的滚轮符号，默认 -1；实机方向反了就传 1
 * @param {boolean} [options.debug] 是否输出逐页明细日志，默认 false
 *       打开后会打印：进入第几页、静止检测耗时、整屏匹配耗时与各类命中数、
 *       每个命中的框/中心/数字区坐标与读到的数量、位移差异百分比、翻页刻度与页耗时
 * @returns {Promise<string>} 龙蛋库存汇总字符串
 */
async function checkDragonEggs(options = {}) {
    const {
        eggImages = [
            "assets/RecognitionObject/DragonEgg0.png",
            "assets/RecognitionObject/DragonEgg1.png",
            "assets/RecognitionObject/DragonEgg2.png",
            "assets/RecognitionObject/DragonEgg3.png",
            "assets/RecognitionObject/DragonEgg4.png",
            "assets/RecognitionObject/DragonEgg5.png"
        ],
        digitPath = "assets/backpackNumber",
        threshold = 0.95,
        maxPages = 20,
        wheelSignForward = -1,
        debug = false
    } = options;

    // ==================== 1. 打开背包并切到材料页（与原版一致） ====================
    const openStart = Date.now();
    await genshin.returnMainUi();
    await pathingScript.runFile("assets/runJson/调为白天.json");
    await genshin.returnMainUi();
    await keyPress("B");
    await checkExpire();
    await sleep(1500);
    await click(1250, 50);
    await sleep(300);   // 等页签切换动画结束，背包列表此时处于顶部
    if (debug) {
        log.info(`【龙蛋识别】[开背包] 打开背包并切材料页完成，耗时 ${Date.now() - openStart}ms`);
    }

    // ==================== 2. 一次翻页找齐 6 种龙蛋并读数量 ====================
    if (debug) {
        log.info(`【龙蛋识别】[参数] 阈值 ${threshold}，最多 ${maxPages} 页，轮符号 ${wheelSignForward}，` +
            `数字目录 ${digitPath}，共 ${eggImages.length} 张模板`);
    }
    const scan = await findItemsByImages(eggImages, {
        xRange: { min: 99, max: 1295 },
        yRange: { min: 104, max: 967 },
        threshold: threshold,
        maxPages: maxPages,
        scrollTicks: 26,
        nudgeTicks: 14,
        settleMs: 800,
        tickIntervalMs: 15,
        wheelSignForward: wheelSignForward,
        readCount: true,
        numberPngFilePath: digitPath,
        // 原版实测的偏移：图标中心下方 56~83px、横向 -46~+34px
        digitBox: { dxMin: -46, dxMax: 34, dyMin: 56, dyMax: 83 },
        digitMaxThreshold: 0.8,
        digitMinThreshold: 0.65,
        debug: debug
    });

    // ==================== 3. 汇总成 6 个下标 ====================
    const DragonEggs = [0, 0, 0, 0, 0, 0];
    const assigned = new Set();
    for (const hit of scan.hits) {
        if (!hit.countOk || hit.index < 0 || hit.index >= 6) {
            continue;
        }
        // 同种龙蛋只认第一次读到有效数量的结果，避免跨页重复覆盖
        if (assigned.has(hit.index)) {
            continue;
        }
        DragonEggs[hit.index] = hit.count;
        assigned.add(hit.index);
    }
    // 未读到有效数量的下标（可能真的为 0，也可能识别失败）
    const missing = [];
    for (let i = 0; i < 6; i++) {
        if (!assigned.has(i)) {
            missing.push(i);
        }
    }
    for (const hit of scan.hits) {
        log.info(`龙蛋[${hit.index}] 第 ${hit.page} 页 (${hit.cx},${hit.cy}) 数量：${hit.countOk ? hit.count : "未读到"}`);
    }
    if (missing.length > 0) {
        log.info(`龙蛋[${missing.join("、")}] 数量为 0 或未读到（共查 ${scan.pages} 页，${scan.endReason}）`);
    }
    if (debug) {
        log.info(`【龙蛋识别】[汇总] 读到 ${assigned.size}/6，缺失下标 [${missing.join("、")}]，` +
            `扫描结束原因：${scan.endReason}，扫描耗时 ${(scan.elapsedMs / 1000).toFixed(2)}s`);
        log.info(`【龙蛋识别】[结果] ${DragonEggs.join(" / ")}（顺序：山之血/飞澜鲨鲨/圣龙君临/太阳的轰鸣/献给小酒杯/菲耶蒂娜）`);
    }

    // ==================== 4. 结果汇总、日志推送、存档持久化（与原版一致） ====================
    const resultMsg = `背包龙蛋数目: 【山之血：${DragonEggs[0]}，飞澜鲨鲨：${DragonEggs[1]}，圣龙君临：${DragonEggs[2]}，太阳的轰鸣：${DragonEggs[3]}，献给小酒杯：${DragonEggs[4]}，菲耶蒂娜：${DragonEggs[5]}】`;
    log.info(`识别出来的${resultMsg}`);
    if (settings.notify?.length) {
        notification.Send(`识别出来的${resultMsg}`);
    }
    record.lastDragonEggsNum = resultMsg.split(": ")[1];
    await writeRecord();
    return record.lastDragonEggsNum;
}




/* ========================================================================================================= */
/* ============================================== 脚本主入口执行区 =========================================== */
/* ========================================================================================================= */
(async function() {
    // 脚本启动日志伪装
    await fakeLog("AutoPickLitter脚本", true, true, 0);
    /* ================= 配置开关全关闭检测 ================== */
    const checkList = [
        toJsArray(settings.water),
        toJsArray(settings.sticks),
        toJsArray(settings.lots),
        toJsArray(settings.conchs),
        toJsArray(settings.meal),
        toJsArray(settings.eggs),
        toJsArray(settings.turntable),
        toJsArray(settings.todayLuck),
        toJsArray(settings.sweetStatue),
        toJsArray(settings.iceCream),
        toJsArray(settings.snacks)
    ];
    // 全部数组长度都是0
    if (!checkList.some(arr => arr.length > 0)) {
        log.error(`亲，这面请您点击【打开脚本目录】找到AutoPickLitter文件并打开然后去阅读README！！！`);
        log.error(`亲，这面请您点击【打开脚本目录】找到AutoPickLitter文件并打开然后去阅读README！！！`);
        log.error(`亲，这面请您点击【打开脚本目录】找到AutoPickLitter文件并打开然后去阅读README！！！`);
        await fakeLog("AutoPickLitter脚本", true, false, 2333);
        return 0;
    };
    /* ================= 游戏环境初始化设置 ================== */
    await setGameMetrics(1920,1080,1); // 锁定游戏分辨率1920*1080，DPI缩放1.0
    await dispatcher.AddTrigger(new RealtimeTimer("AutoSkip")); // 加载自动跳过触发器
    await dispatcher.clearAllTriggers(); // 清空残留实时任务触发器
    /* ================= 存档加载与数据初始化 ================== */
    await readAndInitRecord();
    // 更新本次脚本运行日期（适配原神4点刷新时区）
    record.lastRunDate = new Date(Date.now() - 4 * 60 * 60 * 1000);
    
    // 初始化完成后保存当前数据
    await writeRecord();
    /* ================ 后续子任务执行入口预留区 ================ */
    try {
        // 蒙德清泉镇圣水
        if (recordsTime.waterTime) {
            await fakeLog("蒙德清泉镇圣水", false, true, 0);
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/调为白天.json");
            await pathingScript.runFile("assets/runJson/蒙德清泉镇路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            // await sleep(700);
            // 识别对话位置
            let ocrResults = await performOcr("神奇的", dialogZone.x, dialogZone.y, false);
            if (ocrResults.success) {
                // 按下F键
                keyDown("F");
                await sleep(700);
                keyUp("F");
                await sleep(700);
                leftButtonClick();
                leftButtonClick();
                await sleep(1400);
                keyDown("F");
                await sleep(700);
                keyUp("F");
                await sleep(700);
                leftButtonClick();
                leftButtonClick();
                let ocrOver = await performOcr("已",{ min: 1482, max: 1630 }, { min: 912, max: 957 }, false);
                await sleep(700);
                if (ocrOver.success) {
                    log.info("已售罄！！！");
                } else {
                    const mora = await numberTemplateMatch('assets/moraNumber', { min: 1600, max: 1780 }, { min: 30, max: 60 });
                    if (BigInt(mora) >= 300) {
                        await sleep(800);
                        await click(1636,1019);
                        await sleep(1000);
                        await click(1168,785);
                        await sleep(1000);
                    } else {
                        log.info("不是哥们，你怎么比我还穷！！！");
                    };
                };
            };
            record.lastWaterTime = new Date();
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("蒙德清泉镇圣水", false, false, 0);
        };
    } catch (e) {
        log.error(`【蒙德清泉镇圣水】任务执行异常：`, e);
        notification.error(`【蒙德清泉镇圣水】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 璃月璃沙娇上香
        if (recordsTime.sticksTime) {
            await fakeLog("璃月璃沙娇上香", false, true, 0);
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/璃月璃沙娇路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            // 识别区域
            let ocrResults = await performOcr("王平安", dialogZone.x, dialogZone.y, false);
            if (ocrResults.success) {
                keyDown("VK_MENU");
                await sleep(700);
                moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                leftButtonClick();
                await sleep(800);
                keyUp("VK_MENU");
                await sleep(1000);
                await genshin.chooseTalkOption("能给我几支香吗");
                await sleep(700);
                leftButtonClick();
                await sleep(700);
                leftButtonClick();
                await sleep(2000);
                let ocrResults1 = await performOcr("敬香", dialogZone.x, dialogZone.y, false);
                if(ocrResults1.success){
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults1.coordinates[0], ocrResults1.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    await click(1168,785);
                    await sleep(700);
                } else {
                    log.error("未识别到对话，可能角色移速太快加上有开盾打断识别了");
                    await genshin.returnMainUi();
                };
            } else {
                log.error(`识别图像时发生异常`);
            };
            record.lastSticksTime = new Date();
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("璃月璃沙娇上香", false, false, 0);
        };
    } catch (e) {
        log.error(`【璃月璃沙娇上香】任务执行异常：`, e);
        notification.error(`【璃月璃沙娇上香】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 稻妻鸣神大社抽签
        if (recordsTime.lotsTime) {
            await fakeLog("稻妻鸣神大社抽签", false, true, 0)
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/稻妻鸣神大社路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            // await sleep(1000);
            // 识别对话位置，并点击
            let ocrResults = await performOcr("御神签箱", dialogZone.x, dialogZone.y, false);
            if (ocrResults.success) {
                keyDown("VK_MENU");
                await sleep(700);
                moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                leftButtonClick();
                await sleep(800);
                keyUp("VK_MENU");
                await sleep(1000);
                await sleep(700);
                leftButtonClick();
                await sleep(2000);
                let ocrResults1 = await performOcr("求签吧", dialogZone.x, dialogZone.y, false);
                if (ocrResults1.success) {
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults1.coordinates[0], ocrResults1.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    leftButtonClick();
                    await sleep(2000);
                    leftButtonClick();
                    await sleep(4000);
                    leftButtonClick();
                    await sleep(3500);
                } else {
                    log.error(`OCR 未识别到求签对话，中止本次任务`);
                    throw new Error("OCR_FAILED: 未识别到求签对话");
                };
                let ocrResults2 = await performOcr("玄冬林", dialogZone.x, dialogZone.y, false);
                keyDown("VK_MENU");
                await sleep(700);
                moveMouseTo(ocrResults2.coordinates[0], ocrResults2.coordinates[1]);
                leftButtonClick();
                await sleep(800);
                keyUp("VK_MENU");
                await sleep(1000);
                let results = "";
                if (ocrResults2.success) {
                    await sleep(1000);
                    leftButtonClick();
                    await sleep(700);
                    let ocrResults3 = await performOcr("我要", dialogZone.x, dialogZone.y, false);
                    if (ocrResults3.success) {
                        keyDown("VK_MENU");
                        await sleep(700);
                        moveMouseTo(ocrResults3.coordinates[0], ocrResults3.coordinates[1]);
                        leftButtonClick();
                        await sleep(800);
                        keyUp("VK_MENU");
                        await sleep(1000);
                        await sleep(700);
                        leftButtonClick();
                        await sleep(1500);
                        // 交互道具，直接选择位置点击
                        await click(111,184);
                        await sleep(1000);
                        await click(1250,817);
                        await sleep(1000);
                        await click(1603,1013);
                        await sleep(1500);
                        await genshin.returnMainUi();
                        // 打开背包找签
                        await keyPress("B");
                        await checkExpire();
                        await sleep(1000);
                        await click(1150,50);
                        await sleep(700);
                        // 识别御神签
                        let res = await findItemByImage("assets/RecognitionObject/YuShenQianHalf.png");
                        if (res.found) {
                            log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                            await sleep(700);
                            await click(res.cx, res.cy);
                        };
                        await sleep(2000);
                        await click(1670,1025);
                        await sleep(3000);
                        // 通过图片识别
                        // 大凶or凶
                        let bigBad = await findImgIcon("assets/RecognitionObject/BigBad.png", { min: 630, max: 830 }, { min: 100, max: 160 }, false);
                        let bad = await findImgIcon("assets/RecognitionObject/Bad.png", { min: 630, max: 830 }, { min: 100, max: 160 }, false);
                        // 大吉、中吉、吉、末吉
                        let bigLuck = await findImgIcon("assets/RecognitionObject/BigLuck.png", { min: 630, max: 830 }, { min: 100, max: 160 }, false);
                        let midLuck = await findImgIcon("assets/RecognitionObject/MidLuck.png", { min: 630, max: 830 }, { min: 100, max: 160 }, false);
                        let endLuck = await findImgIcon("assets/RecognitionObject/EndLuck.png", { min: 630, max: 830 }, { min: 100, max: 160 }, false);
                        let luck = await findImgIcon("assets/RecognitionObject/Luck.png", { min: 630, max: 830 }, { min: 100, max: 160 }, false);
                        await genshin.returnMainUi();
                        if (bigBad.success) {
                            log.info("抽签的结果:大凶");
                            results = "大凶";
                            await genshin.returnMainUi();
                            await pathingScript.runFile("assets/runJson/挂签路线.json");
                            await sleep(700);
                            let ocrResults4 = await performOcr("御签挂", { min: 900, max: 1700 }, { min: 380, max: 880 }, false);
                            keyDown("VK_MENU");
                            await sleep(700);
                            moveMouseTo(ocrResults4.coordinates[0], ocrResults4.coordinates[1]);
                            leftButtonClick();
                            await sleep(800);
                            keyUp("VK_MENU");
                            await sleep(1000);
                            await genshin.chooseTalkOption("挂起来吧");
                            await sleep(700);
                            await click(111,184);
                            await sleep(1000);
                            await click(1250,817);
                            await sleep(1000);
                            await click(1603,1013);
                            await sleep(1500);
                            await genshin.returnMainUi();
                            log.info("事事顺利");
                        } else if (bad.success) {
                            log.info("抽签的结果:凶");
                            await genshin.returnMainUi();
                            await pathingScript.runFile("assets/runJson/挂签路线.json");
                            await sleep(700);
                            let ocrResults4 = await performOcr("御签挂", { min: 900, max: 1700 }, { min: 380, max: 880 }, false);
                            keyDown("VK_MENU");
                            await sleep(700);
                            moveMouseTo(ocrResults4.coordinates[0], ocrResults4.coordinates[1]);
                            leftButtonClick();
                            await sleep(800);
                            keyUp("VK_MENU");
                            await sleep(1000);
                            await genshin.chooseTalkOption("挂起来吧");
                            await click(111,184);
                            await sleep(1000);
                            await click(1250,817);
                            await sleep(1000);
                            await click(1603,1013);
                            await sleep(1500);
                            await genshin.returnMainUi();
                            log.info("事事顺利");
                        } else if (bigLuck.success) {
                            log.info("抽签的结果:大吉");
                            results = "大吉";
                        } else if (midLuck.success) {
                            log.info("抽签的结果:中吉");
                            results = "中吉";
                        } else if (endLuck.success) {
                            log.info("抽签的结果:末吉");
                            results = "末吉";
                        } else if (luck.success) {
                            log.info("抽签的结果:吉");
                            results = "吉";
                        } else {
                            log.warn("嘘，快踢作者屁股，修bug！！！");
                        };
                    } else {
                        await sleep(700);
                        await genshin.chooseTalkOption("再见");
                        await sleep(700);
                        leftButtonClick();
                        await sleep(1500);
                        log.info("对话出现再见，默认解签完毕以及查看签操作！！！");
                    }; 
                    for (let i = record.records.length - 1; i > 0; i--) {
                        record.records[i] = record.records[i - 1];
                    }
                    record.records[0] = `抽签的结果: ${results}`;
                    if (settings.notify) {
                        notification.Send(`抽签的结果: ${results}`);
                    }
                    await writeRecord();//修改记录文件
                };
            } else {
                log.error(`识别图像时发生异常`);
            };
            record.lastLotsTime = new Date();
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("稻妻鸣神大社抽签", false, true, 0)
        };
    } catch (e) {
        log.error(`【稻妻鸣神大社抽签】任务执行异常：`, e);
        notification.error(`【稻妻鸣神大社抽签】任务执行异常`);
        await dispatcher.AddTrigger(new RealtimeTimer("AutoSkip")); // 加载自动跳过触发器
        try { 
            await genshin.returnMainUi(); 
            await dispatcher.clearAllTriggers(); // 清空残留实时任务触发器
        } catch {};
    };

    try {
        // 稻妻踏鞴砂海螺
        if (recordsTime.conchsTime) {
            await fakeLog("稻妻踏鞴砂海螺", false, true, 0)
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/稻妻踏鞴砂路线.json");
            // await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            // await sleep(1000);
            if (settings.doYouOpen) {
                await pathingScript.runFile("assets/runJson/阿敬.json");
                let figure = parseInt(settings.pickupTreasure);
                let ocrResults = await performOcr("阿敬", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    // 按下F键
                    keyDown("F");
                    await sleep(700);
                    keyUp("F");
                    await sleep(1000);
                    leftButtonClick();
                    await sleep(1600);
                    let ocrResults1 = await performOcr("想要", dialogZone.x, dialogZone.y, false);
                    if (ocrResults1.success) {
                        keyDown("F");
                        await sleep(700);
                        keyUp("F");
                        await sleep(1000);
                        leftButtonClick();
                        await sleep(1500);
                        // 交互道具，直接选择位置点击
                        await click(111,184);
                        await sleep(1000);
                        await click(1250,817);
                        await sleep(1000);
                        await click(1603,1013);
                        await sleep(1500);
                        await genshin.returnMainUi();
                        if (figure != 0) {
                            await pathingScript.runFile(`assets/runJson/宝箱${figure}.json`);
                            log.info(`你即将开启${figure}号宝箱`);
                        } else {
                            figure = Math.floor(Math.random() * 3) + 1;
                            log.info(`你即将开启${figure}号宝箱`);
                            await pathingScript.runFile(`assets/runJson/宝箱${figure}.json`);
                        };
                    } else {
                        log.info("你开过了？look my eyes,回答我！！！");
                        await genshin.chooseTalkOption("再见");
                        await sleep(700);
                        leftButtonClick();
                        await sleep(1500);
                    };
                } else {
                    log.error(`识别图像时发生异常`);
                };
            };
            record.lastConchsTime = new Date();
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("稻妻踏鞴砂海螺", false, false, 0)
        };
    } catch (e) {
        log.error(`【稻妻踏鞴砂海螺】任务执行异常：`, e);
        notification.error(`【稻妻踏鞴砂海螺】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 枫丹梅洛彼得堡福利餐
        if(recordsTime.mealTime){
            await fakeLog("枫丹梅洛彼得堡福利餐", false, true, 0)
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/枫丹梅洛彼得堡路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            await sleep(1500);
            let ocrResults = await performOcr("布兰", dialogZone.x, dialogZone.y, false);
            if (ocrResults.success) {
                // 按下F键
                keyDown("F");
                await sleep(700);
                keyUp("F");
                await sleep(1000);
                leftButtonClick();
                await sleep(1500);
                let ocrResults1 = await performOcr("没什么", dialogZone.x, dialogZone.y, false);
                if(ocrResults1.success){
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults1.coordinates[0], ocrResults1.coordinates[1]);
                    leftButtonClick();
                    await sleep(1000);
                    leftButtonClick();
                    keyUp("VK_MENU");
                    log.info("对话出现没什么，默认领取和使用过！！！");
                } else{
                    keyDown("F");
                    await sleep(700);
                    keyUp("F");
                    await sleep(1000);
                    leftButtonClick();
                    await sleep(1000);
                    leftButtonClick();
                    await sleep(1000);
                    leftButtonClick();
                    await sleep(1500);
                    // 打开背包找福利餐
                    log.info("打开背包");
                    await keyPress("B");
                    await checkExpire();
                    await sleep(1500);
                    await click(1250,50); 
                    await sleep(700);
                    let res = await findItemByImage("assets/RecognitionObject/WelffareMealHalf.png");
                    if (res.found) {
                        log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                        await sleep(700);
                        await click(res.cx, res.cy);
                    };
                    // 这里是点击使用
                    await sleep(1000);
                    await click(1670,1025);
                    await sleep(3000);
                    // 识别获得的食物名称
                    let ocrText = await performOcr("", { min: 813, max: 985 }, { min: 585, max: 619 }, true);
                    if (ocrText.text == "") {
                        await sleep(700);
                        ocrText = await performOcr("", { min: 813, max: 985 }, { min: 585, max: 619 }, true);
                    };
                    log.info(`获得:${ocrText.text}`);
                    for (let i = record.records.length - 1; i > 0; i--) {
                        record.records[i] = record.records[i - 1];
                    }
                    record.records[0] = `获得的食物: ${ocrText.text}`;
                    if (settings.notify) {
                        notification.Send(`获得的食物: ${ocrText.text}`);
                    };
                    await writeRecord();// 修改记录文件
                    // 点击幸运签，并识别内容
                    await sleep(1000);
                    await click(1000,520);
                    await sleep(3000);
                    let ocrText1 = await performOcr("", { min: 716, max: 1200 }, { min: 631, max: 710 }, true);
                    if (ocrText1.text == "") {
                        await sleep(700);
                        ocrText1 = await performOcr("", { min: 716, max: 1200 }, { min: 631, max: 710 }, true);
                    };
                    let text = ocrText1.text.replace(/\r\n|\n|\r/g, "");
                    log.info(`幸运签内容:${text}`);
                    for (let i = record.records.length - 1; i > 0; i--) {
                        record.records[i] = record.records[i - 1];
                    }
                    record.records[0] = `幸运签内容: ${text}`;
                    if (settings.notify) {
                        notification.Send(`幸运签内容: ${text}`);
                    };
                    record.lastMealTime = new Date();
                    await writeRecord();// 修改记录文件
                    
                };
            } else {
                log.error(`识别图像时发生异常`);
            };
            await genshin.returnMainUi();
            await fakeLog("枫丹梅洛彼得堡福利餐", false, false, 0)
        };
    } catch (e) {
        log.error(`【枫丹梅洛彼得堡福利餐】任务执行异常：`, e);
        notification.error(`【枫丹梅洛彼得堡福利餐】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 纳塔悠悠集市龙蛋
        if(recordsTime.eggsTime){
            await fakeLog("纳塔悠悠集市龙蛋", false, true, 0)
            // 判断背包与填写数量
            let nowDragonEggsNum = record.lastDragonEggsNum;
            log.info(`上次的龙蛋信息:${nowDragonEggsNum}`);
            let nowDragonEggs = [];
            const reg = /^\d+-\d+-\d+-\d+-\d+-\d+$/;
            if (reg.test(settings.dragonEggsNum)) {
                const temp = settings.dragonEggsNum.split('-').map(Number);
                // 长度6、全是数字，并且 不是全0，才使用配置
                if (temp.length === 6 && temp.every(val => !isNaN(val)) && settings.dragonEggsNum !== '0-0-0-0-0-0') {
                    nowDragonEggs = temp;
                } else {
                    // 配置异常，尝试解析上次记录；解析成功且不全0就用，否则走识别
                    let parseNums = null;
                    if (typeof nowDragonEggsNum === 'string') {
                        const matchNums = nowDragonEggsNum.match(/\d+/g)?.map(Number);
                        if (matchNums && matchNums.length === 6) {
                            parseNums = matchNums;
                        };
                    };
                    if (parseNums && !parseNums.every(v => v === 0)) {
                        nowDragonEggs = parseNums;
                    } else {
                        const ocrRes = await checkDragonEggs();
                        nowDragonEggs = ocrRes.match(/\d+/g).map(Number);
                    };
                };
            } else {
                // 配置格式不匹配，尝试解析上次记录；解析成功且不全0就用，否则走识别
                let parseNums = null;
                if (typeof nowDragonEggsNum === 'string') {
                    const matchNums = nowDragonEggsNum.match(/\d+/g)?.map(Number);
                    if (matchNums && matchNums.length === 6) {
                        parseNums = matchNums;
                    };
                };
                if (parseNums && !parseNums.every(v => v === 0)) {
                    nowDragonEggs = parseNums;
                } else {
                    const ocrRes = await checkDragonEggs();
                    nowDragonEggs = ocrRes.match(/\d+/g).map(Number);
                };
            };
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/纳塔悠悠集市路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            let ocrResults = await performOcr("察尔瓦", dialogZone.x, dialogZone.y, false);
            if (ocrResults.success) {
                await sleep(700);
                keyDown("F");
                await sleep(700);
                keyUp("F");
                await sleep(2000);
                leftButtonClick();
                await sleep(3500);
                let ocrResults1 = await performOcr("让我挑一枚", dialogZone.x, dialogZone.y, false);
                if (ocrResults1.success) {
                    keyDown("F");
                    await sleep(700);
                    keyUp("F");
                    await sleep(1000);
                    let figure = 0;
                    if (settings.selectDragonEggModel == "随机模式") {
                        figure = Math.floor(Math.random() * 6);
                        nowDragonEggs[figure]++;
                    } else if (settings.selectDragonEggModel == "指定模式") {
                        switch (settings.pickupDragonEgg) {
                            case "闪闪礼蛋·山之血":
                                figure = 0;
                                break;
                            case "闪闪礼蛋·飞澜鲨鲨":
                                figure = 1;
                                break;
                            case "闪闪礼蛋·圣龙君临":
                                figure = 2;
                                break;
                            case "闪闪礼蛋·太阳的轰鸣":
                                figure = 3;
                                break;
                            case "闪闪礼蛋·献给小酒杯":
                                figure = 4;
                                break;
                            case "闪闪礼蛋·菲耶蒂娜":
                                figure = 5;
                                break;
                            default:
                                log.warn("未选择默认获取闪闪礼蛋·山之血");
                                break;
                        };
                        nowDragonEggs[figure]++;
                    }else {
                        // 平均模式
                        const now = new Date();
                        const weekNumber = now.getDay();
                        const allSame = nowDragonEggs.every(num => num === nowDragonEggs[0]);
                        if (allSame) {
                            // ✅ 只有全部数值完全相等，才走星期规则
                            log.info("【分支】全部相等，星期模式");
                            if (weekNumber == 0) { 
                                // 周日：随机一个元素+1
                                figure = Math.floor(Math.random() * 6);
                                nowDragonEggs[figure]++;
                            } else { 
                                // 周一~周六：按星期下标+1
                                figure = weekNumber - 1; 
                                nowDragonEggs[figure]++;
                            }
                        } else {
                            // ✅ 只要不一样，永远补全局最小，不受星期干扰
                            console.log("【分支】不均衡，补全局最小");
                            const minVal = Math.min(...nowDragonEggs);
                            const minIndices = nowDragonEggs
                                .map((num, i) => ({ num, i }))
                                .filter(item => item.num === minVal)
                                .map(item => item.i);
                            // 多个最小值优先选第一个，想要随机就替换这一行
                            // figure = minIndices[0];
                            figure = minIndices[Math.floor(Math.random() * minIndices.length)];
                            nowDragonEggs[figure]++;
                        };
                    };
                    // 日志输出会去点击那个龙蛋
                    switch (figure) {
                        case 0:
                            log.info("获得的龙蛋:闪闪礼蛋·山之血");
                            break;
                        case 1:
                            log.info("获得的龙蛋:闪闪礼蛋·飞澜鲨鲨");
                            break;
                        case 2:
                            log.info("获得的龙蛋:闪闪礼蛋·圣龙君临");
                            break;
                        case 3:
                            log.info("获得的龙蛋:闪闪礼蛋·太阳的轰鸣");
                            break;
                        case 4:
                            log.info("获得的龙蛋:闪闪礼蛋·献给小酒杯");
                            break;
                        case 5:
                            log.info("获得的龙蛋:闪闪礼蛋·菲耶蒂娜");
                            break;
                        default:
                            log.warn("嘘，快踢作者屁股，修bug！！！");
                            break;
                    };
                    // 加点延时领取龙蛋
                    await sleep(1500);
                    keyDown("VK_MENU");
                    await sleep(1500);
                    moveMouseTo(eggCoordinates[figure][0],eggCoordinates[figure][1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    if (settings.notify) {
                        notification.Send(`背包龙蛋数目: 【山之血：${nowDragonEggs[0]}，飞澜鲨鲨：${nowDragonEggs[1]}，圣龙君临：${nowDragonEggs[2]}，太阳的轰鸣：${nowDragonEggs[3]}，献给小酒杯：${nowDragonEggs[4]}，菲耶蒂娜：${nowDragonEggs[5]}】`);
                    };
                    // 更新记录
                    settings.dragonEggsNum = `${nowDragonEggs[0]}-${nowDragonEggs[1]}-${nowDragonEggs[2]}-${nowDragonEggs[3]}-${nowDragonEggs[4]}-${nowDragonEggs[5]}`;
                    record.lastDragonEggsNum = `【山之血：${nowDragonEggs[0]}，飞澜鲨鲨：${nowDragonEggs[1]}，圣龙君临：${nowDragonEggs[2]}，太阳的轰鸣：${nowDragonEggs[3]}，献给小酒杯：${nowDragonEggs[4]}，菲耶蒂娜：${nowDragonEggs[5]}】`;
                    await writeRecord();
                } else {
                    log.info("你今天已经领取过了");
                };
            } else {
                log.error(`识别图像时发生异常`);
            };
            record.lastEggsTime = new Date();;
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("纳塔悠悠集市龙蛋", false, false, 0)
        };
    } catch (e) {
        log.error(`【纳塔悠悠集市龙蛋】任务执行异常：`, e);
        notification.error(`【纳塔悠悠集市龙蛋】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 挪德卡莱那夏镇好运转盘
        if (recordsTime.turntableTime) {
            await fakeLog("挪德卡莱那夏镇好运转盘", false, true, 0)
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/挪德卡莱那夏镇好运转盘路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            await sleep(1500);
            let text = "";
            let judgeTendency = true;
            let num = 0;
            do {
                let ocrResults = await performOcr("好运速转", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    await sleep(700);
                    keyDown("F");
                    await sleep(700);
                    keyUp("F");
                    await sleep(2000);
                    leftButtonClick();
                    await sleep(3000);
                    leftButtonClick();
                    await sleep(1000);
                    let ocrResults1 = await performOcr("拨动转盘", dialogZone.x, dialogZone.y, false);
                    if (ocrResults1.success) {
                        await sleep(700);
                        keyDown("F");
                        await sleep(700);
                        keyUp("F");
                        await sleep(2000);
                        leftButtonClick();
                        await sleep(6000);
                        let ocrText = await performOcr("", { min: 555, max: 1365 }, { min: 902, max: 1000 }, true);
                        if (ocrText.text == "") {
                            await sleep(700);
                            ocrText = await performOcr("", { min: 555, max: 1365 }, { min: 902, max: 1000 }, true);
                        };
                        log.info(`转盘运势:${ocrText.text}`);
                        text = ocrText.text.replace(/\r\n|\n|\r/g, "");
                        switch (settings.selectLuckTendency) {
                            case "林狼啸月，魔物环伺":
                                judgeTendency = text.includes("狼啸");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)) {
                                    judgeTendency = true;
                                };
                                break;
                            case "雷鸣风骤，摧枯拉朽":
                                judgeTendency = text.includes("鸣风");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)) {
                                    judgeTendency = true;
                                };
                                break;
                            case "旭日曈曈，驱散迷雾":
                                judgeTendency = text.includes("旭日");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)) {
                                    judgeTendency = true;
                                };
                                break;
                            case "海蛇翻腾，风暴肆虐":
                                judgeTendency = text.includes("海蛇");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)){
                                    judgeTendency = true;
                                };
                                break;
                            case "牝鹿引鹿，旅途顺利":
                                judgeTendency = text.includes("鹿引");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)) {
                                    judgeTendency = true;
                                };
                                break;
                            case "晨露凝珠，浆果丰盛":
                                judgeTendency = text.includes("晨露");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)) {
                                    judgeTendency = true;
                                };
                                break;
                            case "层云蔽月，大地沉睡":
                                judgeTendency = text.includes("层云");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)) {
                                    judgeTendency = true;
                                };
                                break;
                            case "灯火长明，指引前路":
                                judgeTendency = text.includes("灯火");
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                if (num >= Number(settings.maxNum)) {
                                    judgeTendency = true;
                                };
                                break;
                            default:
                                num++;
                                await sleep(2000);
                                leftButtonClick();
                                await sleep(3500);
                                break;
                        };
                    } else {
                        log.error(`识别图像时发生异常`);
                    };
                } else {
                    log.error(`识别图像时发生异常`);
                };
            } while (!judgeTendency);
            log.info(`转了${num}次`);   
            for (let i = record.records.length - 1; i > 0; i--) {
                record.records[i] = record.records[i - 1];
            }
            record.records[0] = `转盘的运势: ${text}`;
            if (settings.notify) {
                notification.Send(`转盘的运势: ${text}`);
            };
            record.lastTurntableTime = new Date();
            await writeRecord();// 修改记录文件
            await genshin.returnMainUi();
            await fakeLog("挪德卡莱那夏镇好运转盘", false, false, 0)
        };
    } catch (e) {
        log.error(`【挪德卡莱那夏镇好运转盘】任务执行异常：`, e);
        notification.error(`【挪德卡莱那夏镇好运转盘】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 挪德卡莱那夏镇今日收获
        if (recordsTime.todayLuckTime) {
            await fakeLog("挪德卡莱那夏镇美味的今日收获", false, true, 0)
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/挪德卡莱那夏镇美味的今日收获路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            await sleep(1000);
                let ocrResults = await performOcr("莉莉希", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    await sleep(700);
                    keyDown("F");
                    await sleep(700);
                    keyUp("F");
                    await sleep(2000);
                    leftButtonClick();
                    await sleep(700);
                    leftButtonClick();
                    let ocrResults1 = await performOcr("可以领", dialogZone.x, dialogZone.y, false);
                    if (ocrResults1.success) {
                        await sleep(700);
                        keyDown("F");
                        await sleep(700);
                        keyUp("F");
                        await sleep(2000);
                        leftButtonClick();
                        await sleep(700);
                        leftButtonClick();
                        await sleep(1500);
                    } else {
                        log.warn("情况一，你根本没仔细看提示");
                        log.warn("情况二，你把它残忍放进背包了");
                        await sleep(1000);
                        await genshin.chooseTalkOption("其实");
                        await sleep(1000);
                        await sleep(700);
                        leftButtonClick();
                        await sleep(1500);
                    };
                } else {
                    log.error(`识别图像时发生异常`);
                };
            record.lastTodayLuckTime = new Date();
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("挪德卡莱那夏镇美味的今日收获", false, false, 0)
        };
    } catch (e) {
        log.error(`【挪德卡莱那夏镇今日收获】任务执行异常：`, e);
        notification.error(`【挪德卡莱那夏镇今日收获】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 挪德卡莱那夏镇糖雕
        if (recordsTime.sweetStatueTime) {
            await fakeLog("挪德卡莱那夏镇糖雕", false, true, 0)
            await pathingScript.runFile("assets/runJson/挪德卡莱那夏镇糖雕路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            await sleep(1000);
            if (settings.partyName == "") {
                let ocrResults = await performOcr("乌娜亚塔", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    leftButtonClick();
                    await sleep(2000);
                    keyDown("F");
                    await sleep(700);
                    keyUp("F");
                    await sleep(2000);
                    leftButtonClick();
                    await clickLongTalk();
                    // 向后走两步，避免误触调查点
                    keyDown("S");
                    await sleep(1000);
                    keyUp("S");
                    await sleep(800);
                    // 打开背包找糖
                    await keyPress("B");
                    await checkExpire();
                    await sleep(1000);
                    await click(864,52);
                    await sleep(800);
                    let res = await findItemByImage("assets/RecognitionObject/Sugar.png");
                    if (res.found) {
                        log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                        await sleep(700);
                        await click(res.cx, res.cy);
                    };
                    // 这里是点击使用
                    await sleep(1000);
                    await click(1670,1025);
                    await sleep(700);
                    await click(1145, 765);
                    await sleep(700);
                    let ocrResults1 = await performOcr("是否", dialogZone.x, dialogZone.y, false);
                    if (ocrResults1.success) {
                        await sleep(800);
                        await click(1012, 765);
                        await sleep(50);
                        await click(1012, 765);
                    };
                };
            } else if (settings.partyName == "祈月") {
                let ocrResults = await performOcr("乌娜亚塔", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    leftButtonClick();
                    await sleep(2000);
                    let ocrResults1 = await performOcr("祈月", dialogZone.x, dialogZone.y, false);
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults1.coordinates[0], ocrResults1.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    leftButtonClick();
                    keyUp("VK_MENU");
                    leftButtonClick();
                    await clickLongTalk();
                    // 向后走两步，避免误触调查点
                    keyDown("S");
                    await sleep(1000);
                    keyUp("S");
                    await sleep(800);
                    // 打开背包找糖
                    await keyPress("B");
                    await checkExpire();
                    await sleep(1000);
                    await click(864,52);
                    await sleep(800);
                    let res = await findItemByImage("assets/RecognitionObject/Sugar.png");
                    if (res.found) {
                        log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                        await sleep(700);
                        await click(res.cx, res.cy);
                    };
                    // 这里是点击使用
                    await sleep(1000);
                    await click(1670,1025);
                    await sleep(700);
                    await click(1145, 765);
                    await sleep(700);
                    let ocrResults2 = await performOcr("是否", dialogZone.x, dialogZone.y, false);
                    if (ocrResults2.success) {
                        await sleep(800);
                        await click(1012, 765);
                        await sleep(50);
                        await click(1012, 765);
                    };
                };
            } else {
                await switchPartyIfNeeded(settings.partyName); // 切换队伍
                let ocrResults = await performOcr("乌娜亚塔", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    leftButtonClick();
                    keyUp("VK_MENU");
                    leftButtonClick();
                    await sleep(2000);
                    let who = await performOcr(settings.selectGiveWho, dialogZone.x, dialogZone.y, false);
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(who.coordinates[0], who.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    await clickLongTalk();
                    // 向后走两步，避免误触调查点
                    keyDown("S");
                    await sleep(1000);
                    keyUp("S");
                    await sleep(800);
                    // 打开背包找糖
                    await keyPress("B");
                    await checkExpire();
                    await sleep(1000);
                    await click(864,52);
                    await sleep(800);
                    let res = await findItemByImage("assets/RecognitionObject/Sugar.png");
                    if (res.found) {
                        log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                        await sleep(700);
                        await click(res.cx, res.cy);
                    };
                    // 这里是点击使用
                    await sleep(1000);
                    await click(1670,1025);
                    await sleep(700);
                    let who1 = await findImgIcon(`assets/RecognitionObject/${settings.selectGiveWho}.png`, { min: 99, max: 1295 }, { min: 104, max: 967 }, true);
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(who1.coordinates[0], who1.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    await click(1145, 765);
                    await sleep(700);
                    let ocrResults1 = await performOcr("是否", dialogZone.x, dialogZone.y, false);
                    if (ocrResults1.success) {
                        await sleep(800);
                        await click(1012, 765);
                        await sleep(50);
                        await click(1012, 765);
                    };
                };
            };
            record.lastSweetStatueTime = new Date();
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("挪德卡莱那夏镇糖雕", false, false, 0)
        };
    } catch (e) {
        log.error(`【挪德卡莱那夏镇糖雕】任务执行异常：`, e);
        notification.error(`【挪德卡莱那夏镇糖雕】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 至冬至冬堡冰淇淋
        if (recordsTime.iceCreamTime) {
            await fakeLog("至冬至冬堡冰淇淋", false, true, 0)
            await pathingScript.runFile("assets/runJson/至冬至冬堡冰淇淋路线.json");
            await keyMouseScript.runFile("assets/runJson/滚动滚轮.json");
            log.info("停顿3秒...");
            await sleep(3000);
            if (settings.partyName1 == "") {
                let ocrResults = await performOcr("齐良", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    leftButtonClick();
                    await sleep(2000);
                    keyDown("F");
                    await sleep(700);
                    keyUp("F");
                    await sleep(2000);
                    leftButtonClick();
                    await clickLongTalk();
                    // 打开背包找冰淇淋
                    await keyPress("B");
                    await checkExpire();
                    await sleep(1000);
                    await click(864,52);
                    await sleep(800);
                    let res = await findItemByImage("assets/RecognitionObject/Sugar.png");
                    if (res.found) {
                        log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                        await sleep(700);
                        await click(res.cx, res.cy);
                    };
                    // 这里是点击使用
                    await sleep(1000);
                    await click(1670,1025);
                    await sleep(700);
                    await click(1145, 765);
                    await sleep(700);
                    let ocrResults1 = await performOcr("是否", dialogZone.x, dialogZone.y, false);
                    if (ocrResults1.success) {
                        await sleep(800);
                        await click(1012, 765);
                        await sleep(50);
                        await click(1012, 765);
                    };
                };
            } else {
                await switchPartyIfNeeded(settings.partyName1); // 切换队伍
                let ocrResults = await performOcr("齐良", dialogZone.x, dialogZone.y, false);
                if (ocrResults.success) {
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(700);
                    leftButtonClick();
                    await sleep(2000);
                    let who = await performOcr(settings.selectGiveWho1, dialogZone.x, dialogZone.y, false);
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(who.coordinates[0], who.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    await clickLongTalk();
                    // 打开背包找冰淇淋
                    await keyPress("B");
                    await checkExpire();
                    await sleep(1000);
                    await click(864,52);
                    await sleep(800);
                    let res = await findItemByImage("assets/RecognitionObject/Sugar.png");
                    if (res.found) {
                        log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                        await sleep(700);
                        await click(res.cx, res.cy);
                    };
                    // 这里是点击使用
                    await sleep(1000);
                    await click(1670,1025);
                    await sleep(700);
                    let who1 = await findImgIcon(`assets/RecognitionObject/${settings.selectGiveWho1}.png`, { min: 99, max: 1295 }, { min: 104, max: 967 }, true);
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(who1.coordinates[0], who1.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
                    await click(1145, 765);
                    await sleep(700);
                    let ocrResults1 = await performOcr("是否", dialogZone.x, dialogZone.y, false);
                    if (ocrResults1.success) {
                        await sleep(800);
                        await click(1012, 765);
                        await sleep(50);
                        await click(1012, 765);
                    };
                };
            };
            record.lastIceCreamTime = new Date();
            await writeRecord();
            await genshin.returnMainUi();
            await fakeLog("至冬至冬堡冰淇淋", false, false, 0)
        };
    } catch (e) {
        log.error(`【至冬至冬堡冰淇淋】任务执行异常：`, e);
        notification.error(`【至冬至冬堡冰淇淋】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {};
    };

    try {
        // 至东大枢纽茶点
        if (recordsTime.snacksTime) {
            await fakeLog("至东大枢纽茶点", false, true, 0);
            await genshin.returnMainUi();
            await pathingScript.runFile("assets/runJson/调为白天.json");
            // 先传送至东堡，避免当前在聚所内部问题
            await genshin.tp(6752.0293, 9484.0586);
            await sleep(1000);

            // 传送到聚所
            await genshin.moveMapTo(4369.2500, 9626.0000, null);
            await sleep(500);
            await genshin.clickMapPoint(4369.2500, 9626.0000);
            await sleep(1000);
            setGameMetrics(1920, 1080, 1);
            click(1300, 735);
            await sleep(1000);
            click(1690, 1010);
            await sleep(7000);
            
            // 直接copy鱼佬的
            // 判定隊伍角色是否有雙风（風系 ≥ 2 时双风共鸣，移速更快、直走时间更短）
            // 风系名单在 attribute.txt，一行一个「名字，元素，武器」
            let walkMs = 2150;
            try {
                const windNames = new Set();
                const attrText = await file.readText("assets/textFolder/attribute.txt");
                for (const rawLine of attrText.split("\n")) {
                    const line = rawLine.replace(/^\uFEFF/, "").trim();
                    if (!line || line.startsWith("#")) continue;
                    const parts = line.split(/[，,]/).map((s) => s.trim());
                    const name = parts[0];
                    const element = parts[1];
                    if (!name) continue;
                    if (element === "风" || element === "風") windNames.add(name);
                };

                /** 取出队伍元素中的角色名，兼容字符串与 { name } 对象两种形态 */
                const getName = (v) => (typeof v === "string" ? v : v?.name);

                /** 触发短直走的特殊角色名单，后续要加人只需在此补名字 */
                const SHORT_WALK_NAMES = new Set(["迪希雅", "千织"]);

                const teamAvatars = Array.from(getAvatars() ?? []);
                const windCount = teamAvatars.filter((v) => windNames.has(getName(v))).length;
                const specialName = teamAvatars.map(getName).find((n) => SHORT_WALK_NAMES.has(n)) ?? "";

                if (windCount >= 2) {
                    walkMs = specialName ? 1650 : 1800;
                    log.info(`队伍风系角色 ${windCount} 个，双风共鸣${specialName ? `，含${specialName}` : ""}：直走 ${walkMs}ms`);
                } else {
                    walkMs = specialName ? 1800 : 2150;
                    log.info(`队伍风系角色 ${windCount} 个，无双风${specialName ? `，含${specialName}` : ""}：：直走 ${walkMs}ms`);
                };
            } catch (e) {
                log.warn(`读取队伍风系数失败，按无加成处理: ${e}`);
            };
            await genshin.returnMainUi();
            // 后退
            middleButtonClick()
            await sleep(500);
            keyDown("S");
            await sleep(900);
            keyUp("S");
            await sleep(500);
            middleButtonClick()
            await sleep(500);
            // 左轉
            keyDown("A");
            await sleep(170);
            keyUp("A");
            await sleep(500);
            middleButtonClick()
            await sleep(500);
            // 直走
            keyDown("W");
            await sleep(walkMs);
            keyUp("W");
            await sleep(500);
            // 左轉
            keyDown("A");
            await sleep(170);
            keyUp("A");
            await sleep(500);
            middleButtonClick()
            await sleep(500);
            // 直走
            keyDown("W");
            await sleep(1300);
            keyUp("W");
            // 領皇家餐盒
            await sleep(2000);
            let ocrResults = await performOcr("今日", dialogZone.x, dialogZone.y, false);
            if (ocrResults.success) {
                    keyDown("VK_MENU");
                    await sleep(700);
                    moveMouseTo(ocrResults.coordinates[0], ocrResults.coordinates[1]);
                    leftButtonClick();
                    await sleep(800);
                    keyUp("VK_MENU");
                    await sleep(1000);
            } else {
                log.error(`【至东大枢纽茶点】OCR 未识别到交互物，中止本次任务`);
                throw new Error("OCR_FAILED: 未识别到交互物");
            };
            // 打开背包
            await keyPress("B");
            await checkExpire();
            await sleep(1500);
            await click(1250, 50);
            await sleep(800);
            let res = await findItemByImage("assets/RecognitionObject/TodaySnacks.png");
            if (res.found) {
                log.info(`找到：左上(${res.x},${res.y}) 中心(${res.cx},${res.cy})，在第 ${res.first.page} 页`);
                await sleep(700);
                await click(res.cx, res.cy);
            };
            // 这里是点击使用
            await sleep(1000);
            await click(1670,1025);
            await sleep(700);
            // 识别获得的皇家食物名称
            let ocrText = await performOcr("", { min: 835, max: 1075 }, { min: 588, max: 638 }, true);
            if (ocrText.text == "") {
                await sleep(700);
                ocrText = await performOcr("", { min: 835, max: 1075 }, { min: 588, max: 638 }, true);
            };
            let text = ocrText.text.replace(/\r\n|\n|\r/g, "");
            log.info(`获得:${text}`);
            for (let i = record.records.length - 1; i > 0; i--) {
                record.records[i] = record.records[i - 1];
            }
            record.records[0] = `获得的茶点: ${text}`;
            if (settings.notify) {
                notification.Send(`获得的茶点: ${text}`);
            };
            record.lastSnacksTime = new Date();
            await writeRecord();// 修改记录文件
            await genshin.returnMainUi();
            await fakeLog("至东大枢纽茶点", false, false, 0);
        };
    } catch (e) {
        log.error(`【至东大枢纽茶点】任务执行异常：`, e);
        notification.error(`【至东大枢纽茶点】任务执行异常`);
        try { await genshin.returnMainUi(); } catch {}
    };

    // 写入运行记录
    for (let i = record.records.length - 1; i > 0; i--) {
        record.records[i] = record.records[i - 1];
    }
    record.records[0] = `>>>>>>>>>> ${new Date().getFullYear()}年${String(new Date().getMonth() + 1).padStart(2, '0')}月${String(new Date().getDate()).padStart(2, '0')}日`;
    await writeRecord();// 修改记录文件
    // 脚本运行结束日志伪装
    await fakeLog("AutoPickLitter脚本", true, false, 2333);
})();