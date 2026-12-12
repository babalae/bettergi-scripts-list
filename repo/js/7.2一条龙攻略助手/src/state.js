// 跨模块共享的可变运行时状态（只放必须跨模块读写的字段；模块内私有状态留在各自模块）
//   panelWinId —— 攻略面板窗口 id，全程复用同一窗口
//   fightCts   —— 战斗取消令牌（dispatcher.runAutoFightTask 的 customCt），面板【重新执行此步】时 Cancel
//   watchGen   —— 看门狗代数：自增即让上一代 watchdogRestart 立刻失效
export const S = {
  panelWinId: null,
  fightCts: null,
  watchGen: 0
};
