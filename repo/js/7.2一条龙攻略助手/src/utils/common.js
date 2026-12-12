// 通用小工具：settings 取值安全化（select 可能返回 C# 数组代理）
  // 安全提取 settings 字符串值（select 可能返回 C# 数组代理，避免 System.String[] 创建异常）
export function settingStr(v, def) {
    try {
      if (v === null || v === undefined) return def;
      if (typeof v === "string") return v;
      const arr = Array.from(v);
      return arr.length ? String(arr[0]) : def;
    } catch (e) { return def; }
  }
