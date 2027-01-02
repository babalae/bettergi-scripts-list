# Agent Note: BGI 面板的 MIDI 页只说明原生文件选择限制

Status: implemented

## Problem

BGI 面板中点击 MIDI 上传控件没有反应。原实现用 label 间接触发隐藏 file input；改成直接显示并点击原生 input 后，用户实测仍无反应。BGI 日志显示脚本在最新构建产物写入后启动，排除了未更新缓存。

## Decision

- BetterGI 的 HtmlMask 是透明无边框置顶 WebView2 窗口，宿主未提供可用的文件选择对话框。脚本侧无法修复宿主弹窗能力，因此不在 BGI 内保留无效按钮，也不增加拖放、剪贴板或自建选择器。
- midi.ts 通过宿主注入的 window.htmlMask 识别 BGI；此时 MIDI 卡片只显示限制说明并隐藏其余内容，不初始化文件选择、轨道、转换或下载监听。
- 普通浏览器（离线页或无 htmlMask 的宿主）保留原有原生 MIDI 文件选择与转换能力。

## Alternatives considered

- **继续更换 input/label/showPicker 写法**：已在普通 Chrome 验证原生点击成功，但 BGI 实际仍无响应，说明问题在 WebView 宿主而非控件写法。
- **增加拖放或自建文件选择流程**：用户明确要求只显示 BGI 限制说明，不生成其它内容，不采纳。

## Consequences

- 无头 Chrome 注入 window.htmlMask 模拟 BGI 后，MIDI 卡片可见子元素只有 bgi-notice，文案说明因 BGI 限制无法调用文件选择 API；无 htmlMask 时原上传控件与 9 个乐器选项正常显示。
- 未在 BGI 实际弹窗上验证，因为用户已拒绝桌面访问；结论来自用户实测与 BGI 开源 HtmlMaskWindow 使用透明置顶 WebView2。
