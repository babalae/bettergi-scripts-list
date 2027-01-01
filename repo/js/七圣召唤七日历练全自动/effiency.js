const manifest = JSON.parse(file.readTextSync("manifest.json"));
const scriptName = "七圣召唤七日历练全自动";
const scriptVersion = manifest.version;
const headers = JSON.stringify({ "Content-Type": "application/json", "User-Agent": `BetterGI-Script TCG-Weekly-Player/${scriptVersion}` });
const PENDING_FILE_PATH = "牌组策略/待上报的对战结果.json";

const API_ENDPOINT = "https://ayaka.oever.link/tcg";

/** 失败重试时等待 1~3 秒之间的随机时间 */
function randomRetryDelay() {
    return 1000 + Math.floor(Math.random() * 2000);
}

/** ClearScript 没有crypto库，手动实现一个普通的uuid函数 */
function generateUUID() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        var r = (Math.random() * 16) | 0;
        var v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

// 辅助函数：追加失败的数据记录到本地 JSON
function saveFailedReport(data) {
    try {
        let pendingList = [];
        if (file.isExists(PENDING_FILE_PATH)) {
            const content = file.readTextSync(PENDING_FILE_PATH);
            if (content && content.trim() !== "") {
                pendingList = JSON.parse(content);
            }
        }
        pendingList.push(data);
        file.writeTextSync(PENDING_FILE_PATH, JSON.stringify(pendingList, null, 2));
        log.info("已将上报失败的数据保存至本地文件: {0}", PENDING_FILE_PATH);
    } catch (e) {
        log.error("保存失败数据至本地 JSON 发生错误: {0}", e.toString());
    }
}

/**
 * 上报脚本任务的执行效率与结果日志
 *
 * @param {string} task_name - 任务/对手名称（例如："神里绫华"）
 * @param {string} task_config - 任务配置或出战阵容描述（例如："雷神柯莱刻晴"）
 * @param {number|boolean} is_win - 是否获胜（`1` 或 `true` 表示胜利，`0` 或 `false` 表示失败）
 * @param {number} duration - 任务耗时（单位：秒）
 * @param {string} [script_name=null] - 脚本名称，若不传或为 null 则默认使用 manifest.json 中的 name
 * @param {number} [max_retries=3] - 网络请求失败时的最大重试次数
 * @returns {Promise<object>} API 响应的 body 数据
 */
async function reportEffiency(task_name, task_config, is_win, duration, script_name = null, max_retries = 3) {
    if (script_name === null) {
        script_name = scriptName;
    }
    const payload = {
        script_name: script_name,
        script_version: scriptVersion,
        task_name: task_name,
        task_config: task_config,
        is_win: is_win,
        duration: duration,
        uuid: generateUUID(),
    };
    const body = JSON.stringify(payload);

    for (let attempt = 1; attempt <= max_retries; attempt++) {
        try {
            log.info("报告打牌结果: 使用策略{0}与{1}对战，耗时{2}秒，是否胜利:{3}", task_config, task_name, duration, is_win);
            const response = await http.request("POST", `${API_ENDPOINT}/logs`, body, headers);
            log.debug("Reponse: {0}", response.body);
            return response.body;
        } catch (err) {
            log.warn(`向云端汇报统计数据失败 (第${attempt}/${max_retries}次尝试): {0}`, err.toString());
            if (attempt < max_retries) {
                await sleep(randomRetryDelay());
            } else {
                log.error("向云端汇报统计数据失败，已达最大重试次数: {0}", err.toString());
            }
        }
    }

    // 重试均失败，将数据对象写入本地本地文件
    saveFailedReport(payload);
    return null;
}

// 新增函数：读取本地记录并重新上报
async function retryFailedReports() {
    if (!file.isExists(PENDING_FILE_PATH)) {
        return;
    }
    let pendingList = [];
    try {
        const content = file.readTextSync(PENDING_FILE_PATH);
        if (!content || content.trim() === "") return;
        pendingList = JSON.parse(content);
    } catch (e) {
        log.error("读取待上报文件失败: {0}", e.toString());
        return;
    }

    if (!Array.isArray(pendingList) || pendingList.length === 0) {
        return;
    }

    // 每次只补报一条，避免集中请求
    const item = pendingList[0];
    try {
        log.info("尝试补报单条历史记录 (UUID: {0})，剩余队列: {1} 条", item.uuid, pendingList.length);
        const response = await http.request("POST", `${API_ENDPOINT}/logs`, JSON.stringify(item), headers);
        log.info("单条补报成功 (UUID: {0})", item.uuid);

        // 上报期间可能有并发调用（如上一局上报失败）写入了新记录，
        // 因此成功后必须重新读取当前队列，仅按 UUID 删除已上传的记录，避免回写请求前的过期快照丢失数据
        let currentList = null;
        try {
            const currentContent = file.readTextSync(PENDING_FILE_PATH);
            if (currentContent && currentContent.trim() !== "") {
                currentList = JSON.parse(currentContent);
            }
        } catch (e) {
            log.warn("补报成功后重新读取待上报文件失败，保留文件原样: {0}", e.toString());
            return;
        }

        if (!Array.isArray(currentList)) {
            currentList = [];
        }
        const remainingList = currentList.filter((entry) => entry.uuid !== item.uuid);

        if (remainingList.length === currentList.length) {
            // 该记录已被并发流程移除（或文件被清空重写），无需写入
            log.debug("待上报记录已被并发处理 (UUID: {0})，跳过回写", item.uuid);
            return;
        }

        file.writeTextSync(PENDING_FILE_PATH, JSON.stringify(remainingList, null, 2));
        if (remainingList.length === 0) {
            log.info("待上报队列已清空");
        }
    } catch (err) {
        log.warn("单条补报失败 (UUID: {0}): {1}，保留记录下次重试", item.uuid, err.toString());
        // 失败时不修改队列，直接退出，等待下次调用
    }
}

/**
 * 查询指定任务的胜率/效率排行榜数据
 *
 * @param {string} task_name - 要查询的任务/对手名称（例如："神里绫华"）
 * @param {string|null} [script_name=null] - 脚本名称，若不传或为 null 则默认使用全局变量 scriptName
 * @param {number} [max_retries=3] - 网络请求失败时的最大重试次数
 * @returns {Promise<{success: boolean, data: Array<object>}>} 解析后的排行榜 JSON 对象；若解析失败则返回 `{ success: false, data: [] }`
 */
async function queryEffiency(task_name, script_name = null, max_retries = 3) {
    if (script_name === null) {
        script_name = scriptName;
    }
    const url = `${API_ENDPOINT}/rankings?task_name=${task_name}&sort_by=win_efficiency`;
    let response = null;
    for (let attempt = 1; attempt <= max_retries; attempt++) {
        try {
            response = await http.request("GET", url, null, headers);
            break;
        } catch (err) {
            if (err.message && err.message.includes("JS HTTP权限")) {
                log.error("请在调度器通用设置中启用JS HTTP权限");
                return { success: false, data: [] };
            }
            if (attempt < max_retries) {
                await sleep(randomRetryDelay());
            } else {
                log.warn("查询云端排行榜数据失败，已达最大重试次数: {0}", err.toString());
                return { success: false, data: [] };
            }
        }
    }
    try {
        return JSON.parse(response.body);
    } catch (err) {
        log.error("解析云端返回数据失败: {0}, 原始数据: {1}", err, response.body);
        return { success: false, data: [] };
    }
}

export { reportEffiency, queryEffiency, retryFailedReports };
