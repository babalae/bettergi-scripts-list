const progress_file = "local/weekly-progress.json";

// 服务器时间每周一04:00重置
export function get_week_key(now = Date.now(), offset = ServerTime.getServerTimeZoneOffset()) {
    const date = new Date(now + offset - 4 * 60 * 60 * 1000);
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
}

export function read_count_setting(value, name) {
    const count = Number(value ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error(`${name}须填写大于等于 0 的整数`);
    }
    return count;
}

export function create_weekly_progress(target) {
    const names = Array.from(file.readPathSync(".")).map(path => path.split(/[\\/]/).pop());
    if (!names.includes("main.js")) {
        throw new Error("无法读取脚本目录，已停止以免重置本周进度");
    }
    let record = null;
    const local_names = names.includes("local")
        ? Array.from(file.readPathSync("local")).map(path => path.split(/[\\/]/).pop()) : [];
    if (local_names.includes("weekly-progress.json")) {
        try {
            record = JSON.parse(file.readTextSync(progress_file));
            const monday = new Date(`${record?.week}T00:00:00Z`);
            if (!record || !/^\d{4}-\d{2}-\d{2}$/.test(record.week) ||
                Number.isNaN(monday.getTime()) || monday.toISOString().slice(0, 10) !== record.week ||
                monday.getUTCDay() !== 1 ||
                !Number.isSafeInteger(record.count) || record.count < 0) {
                throw new Error("记录格式错误");
            }
        } catch (error) {
            throw new Error(`周进度读取失败 (${progress_file})：${error.message}，未自动清零`);
        }
    }

    let week = get_week_key();
    if (record && record.week > week) {
        throw new Error("周进度晚于当前时间，请检查系统时间及 BGI 服务器时区设置");
    }
    let count = record && record.week === week ? record.count : 0;

    function save() {
        const text = JSON.stringify({ week, count });
        if (!file.writeTextSync(progress_file, text)) {
            throw new Error(`周进度保存失败 (${progress_file})，已停止刷取`);
        }
    }

    function refresh_week() {
        const current_week = get_week_key();
        if (current_week < week) {
            throw new Error("系统时间或服务器时区发生回退，已停止刷取");
        }
        if (current_week !== week) {
            week = current_week;
            count = 0;
            save();
        }
    }

    save(); // 刷关前检查能否保存
    log.info(`本周已结算 ${count} 次，最低目标 ${target} 次`);
    return {
        remaining() {
            refresh_week();
            return Math.max(0, target - count);
        },
        record_completion() {
            refresh_week();
            count++;
            save();
            log.info(`本周已结算 ${count} 次，最低目标 ${target} 次`);
            return count;
        }
    };
}
