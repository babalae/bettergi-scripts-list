// 1080p 逻辑坐标，宿主帧可按同一坐标系缩放。
export const BASE_WIDTH = 1920;
export const BASE_HEIGHT = 1080;

export const TAB_REGISTRY = Object.freeze({
    养成道具: Object.freeze({ mode: "full", ordered: true }),
    食物: Object.freeze({ mode: "full", ordered: false }),
    材料: Object.freeze({ mode: "full", ordered: true }),
    武器: Object.freeze({ mode: "sparse", ordered: false }),
    圣遗物: Object.freeze({ mode: "sparse", ordered: false }),
    贵重道具: Object.freeze({ mode: "sparse", ordered: false })
});

export const TAB_ALIAS = Object.freeze({ 锻造矿: "武器", 狗粮经验: "圣遗物", "抽卡资源&摩拉": "贵重道具" });
export const REPORT_TABS = Object.freeze(["养成道具", "食物", "材料", ...Object.keys(TAB_ALIAS)]);
export const tabOf = name => Object.prototype.hasOwnProperty.call(TAB_ALIAS, name) ? TAB_ALIAS[name] : name;
export const reportTab = tab => Object.keys(TAB_ALIAS).find(alias => TAB_ALIAS[alias] === tab) || tab;

export const GRID = Object.freeze({
    probeX: 125, scanY0: 231, scanY1: 950, minZoneLen: 20,
    color: Object.freeze([220, 229, 233]),
    columns: Object.freeze([117, 264, 410, 557, 703, 849, 996, 1142])
});

export const THUMB = Object.freeze({
    x: 1291, threshold: 8,
    top: Object.freeze([124, 144, 5]), artifact: Object.freeze([181, 211, 4]), bottom: Object.freeze([912, 937, 5])
});

export const CURRENCY = Object.freeze({
    tab: "贵重道具", names: Object.freeze(["原石", "摩拉"]),
    search: Object.freeze({ x: 183, y: 1007, w: 299, h: 25 }),
    offsets: Object.freeze([Object.freeze([-160, -30]), Object.freeze([115, 285])])
});
