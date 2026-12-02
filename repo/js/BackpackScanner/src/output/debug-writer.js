import { formatLocalTime, recordPaths } from "./report.js";

export function createDebugWriter(adapter, account) {
    const base = recordPaths(account).root + "/scan-" + formatLocalTime(new Date(adapter.now())).replace(/[-:]/g, "").replace(" ", "_");
    let dir = base;
    for (let i = 1; adapter.exists(dir) && i <= 99; i++) dir = base + "-" + i;
    if (adapter.exists(dir)) throw Error("调试目录重名次数过多");
    adapter.makeDir(dir + "/pages");
    return {
        dir,
        savePage(frame, tab, index) {
            const path = dir + "/pages/" + tab + "_p" + String(index).padStart(3, "0") + ".png";
            if (!adapter.writeImage(path, frame.srcMat)) throw Error("截图写入失败：" + path);
            return path;
        },
        append(record) {
            if (!adapter.writeText(dir + "/records.json", JSON.stringify(record) + "\n", true)) {
                throw Error("调试记录追加失败：" + dir);
            }
        }
    };
}
