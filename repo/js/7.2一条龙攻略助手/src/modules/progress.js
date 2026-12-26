import { logW } from "../utils/log.js";

// 断点续跑：data/progress.json（manifest.saved_files 只保护这个文件）
export function saveProgress(epId, stepIndex) {
    try {
      file.writeTextSync("data/progress.json", JSON.stringify({
        episode: epId,
        step_index: stepIndex,
        updated_at: new Date().toISOString()
      }));
    } catch (e) {
      logW("进度保存失败：" + e.message);
    }
  }

export function loadProgress(epId) {
    try {
      const raw = file.readTextSync("data/progress.json");
      const p = JSON.parse(raw);
      if (p && p.episode === epId && typeof p.step_index === "number") {
        return p.step_index;
      }
    } catch (e) { /* 无进度文件则从头开始 */ }
    return 0;
  }
