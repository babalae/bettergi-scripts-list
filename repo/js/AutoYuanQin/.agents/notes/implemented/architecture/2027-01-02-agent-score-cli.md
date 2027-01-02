# Agent Note: 面向 agent 的制谱命令行直接复用编译管线与真实离线页

Status: implemented

## Problem

网页制谱页解决的是玩家手工输入、复制预览和导出；agent 没有稳定的非交互入口来查询乐器、判断谱是否可无警告演奏、看到实际谱面并按图片修订。重新实现解析器会产生与页面不同的音高、和弦或渲染结果。

## Decision

- tools/score-cli.mjs 只做参数解析与命令分发；score-common.mjs 直接调用 src/domain/score/pitch/compile.ts 的 compilePitchScore 和 instruments/profile.ts，score-check/score-export 共享同一报告。退出码：0 无警告，2 有警告（可读、有输出），1 失败。
- export 只写 11 个规范字段，instrument 用实际拟合的档案名；有警告仍写文件便于对照，退出码保留 2；缺曲名或录谱人退出 1 且不写文件。
- render 读取构建后的 离线制谱工具.html，在临时副本中注入只读探针并用本机无头 Chrome/Edge 运行；从页面取真实 SVG 与状态，再输出截图 PNG。浏览器位置可用 AUTO_YUANQIN_BROWSER 覆盖，临时目录在结束后删除。只支持 staff/jianpu，因为 MIDI/键盘页不是同一种渲染模型。
- skill 位于仓库 .agents/skills/auto-yuanqin-score/SKILL.md，并安装到 ~/.agents/skills/ 使当前 DSH 可发现；规定先查乐器、保留原版与游戏改编的区别、逐轮 check/render 对照 PNG、最后由 export 规范化并在用户要求时才放入 assets/score_file。

## Alternatives considered

- **在 Node 中用 jsdom/手写 SVG 重新渲染**：不能证明构建后的离线页能正确显示，还会复制 abcjs/简谱布局逻辑；复用真实页面更可靠。
- **让 CLI 自动把所有警告音改掉并只给一个版本**：会把移调、最近音替换和原谱混为一谈，用户无法知道听到的不是原曲；因此保留版本区分，由调用者决定是否要零警告改编。
- **直接自动写入 assets/score_file**：CLI 是通用工具，默认写入显式输出路径可避免测试夹具或草稿污染曲谱库；安装成品是单独授权动作。

## Consequences

- check/export 无浏览器依赖且为毫秒级；render 需要本机 Chrome/Edge 和已构建离线页，通常数秒。在 Windows 启动 Chrome 的 dump-dom 可能需要较大输出缓冲（当前 64 MiB）。
- 注入脚本必须用原文索引定位真实的 closing body；对含非 ASCII 字符的整页先 toLowerCase 会导致索引错位并显示残余标签，已改为直接 lastIndexOf。
- 实测游戏适配卡农 check 退出 0（61 音符/122 事件/31.00s）；D 大调原版对风物之诗琴移调 -2 警告退出 2。export 往返检查保持 61 音符；真实页渲染五线谱 PNG 1400×962、简谱 PNG 1400×931，均已目视确认谱面完整。
