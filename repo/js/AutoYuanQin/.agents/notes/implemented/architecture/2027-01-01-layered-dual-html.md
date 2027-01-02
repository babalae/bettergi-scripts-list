# Agent Note: AutoYuanQin 分层重构与双形态 HTML 构建

Status: implemented

## Problem

旧实现把三种曲谱的解析、时间计算、按键注入、配置 UI 和四个制谱器全部放在单文件 `main.js` 与 `assets/tutorial_file/*.html` 中，制谱器之间复制脚本，BGI 宿主页和离线使用也只能维护两套页面。任何演奏行为调整都可能同时影响解析与时值；四个制谱器与主脚本的曲谱格式也容易分叉。需要在保持 158 首现有乐谱行为不变的前提下，拆出可测试的纯计算层，并让 BGI 宿主页与浏览器离线页共用一套制谱器源码。

## Decision

- 以 `AutoYuanQin/src/` 为唯一源码，按 `core`（宿主与资源路径）、`domain`（乐器与曲谱纯计算）、`app`（曲谱库、播放会话、播放设置、面板字段与游戏交互）、`ui/page` 与 `ui/tools`（页面）分层；根目录 `main.js`、`assets/index.html`、`离线制谱工具.html` 全部由 `tools/build.mjs` 和 `tools/build-page.mjs` 生成。
- `tools/build.mjs` 把 `main.js` 包进返回主流程 Promise 的 async IIFE：顶层求值结果必须是 Promise，BetterGI 才会等待异步主流程；同时内部变量仍留在函数作用域内，不暴露到全局。
- 重构前从旧 `main.js` 冻结 `test/fixtures/score-baseline.json`，测试逐一比较 158 首乐谱转换为统一的分数拍动作序列。该 8MB 夹具后来按用户要求删除，现由全部旧曲谱转换烟雾检查与三首代表曲谱的行为断言替代，详见[音高拟合与语法决策](2027-01-01-pitch-instrument-fit-and-syntax.md)。
- 四个制谱器按功能放在 `src/ui/tools/*/` 子目录，各自分文件保存标记、样式与控制器，构建时内联标记、样式和编译后的脚本；页面外壳把工具直接挂载到顶层 DOM，不再使用 `srcdoc`，并按输出位置注入图片基地址（宿主页为 `images`，离线页为 `assets/images`）。现行结构见[顶层单页内联挂载](2027-01-02-inline-tools-and-separated-ui-sources.md)。
- 在线宿主页只通过 BetterGI 注入的 `window.htmlMask.request`/`onMessage` 与主脚本通信，经 `/score/save` 保存曲谱，由主脚本调用 `saveScoreToLibrary` 写盘并刷新曲谱列表；主脚本用 `htmlMask.receive` 接收带 `requestId` 的请求并用 `htmlMask.respond` 回应，通信方式与 `AutoHoeingOneDragon-rewrite` 一致，页面桥接集中在 `src/ui/shared/bridge.ts`。离线页由浏览器下载。各工具统一调用 `src/ui/shared/dom.ts`，宿主通过 `setDownloadHandler` 接管 JSON 导出，不再注入 postMessage 下载拦截脚本。
- 图片按用途迁移到 `assets/images/recognition`、`assets/images/instruments`、`assets/images/score-tools`，示例移到 `assets/examples/example.json`；删除旧 `assets/tutorial_file`、根图片与已不存在的暗色滚动条分支。构建时检查页面引用的图片存在。

## Alternatives considered

- 直接继续修改单文件 `main.js` 并保留四份制谱器 HTML：会继续复制解析与时值规则，无法让宿主和离线页面共用源码，无法用冻结基线约束重构，因此否决。
- **一次性把四个制谱器的解析逻辑全部抽成共享模块**：五线谱/简谱页面仍有大量依赖浏览器 DOM 的渲染代码；后续只抽出了 MIDI 与键盘制谱的纯转换逻辑，页面保留 DOM 绑定，见[转换器与应用服务边界决策](2027-01-02-pure-converters-and-app-services.md)。
- 在宿主页里模拟浏览器下载 `blob:` 文件：WebView2 无法可靠落入 `assets/score_file`，因此宿主模式改为 `/score/save` 消息保存，离线模式保留下载。

## Consequences

- `main.js` 与两个 HTML 是产物，修改后必须运行 `npm run build`；页面 CSS/JS 和制谱页模板都内联进 HTML，单页体积较大但无需额外脚本文件。
- 四个制谱页的控制器直接导入转换逻辑与 `src/ui/tools/notation/runtime.ts`，MIDI 与键盘转换器位于 `src/domain/score/importers/`，不再内嵌在 HTML 中；键盘页仍输出兼容的 `yuanqin` 格式，但导出前会经过主流程校验。构建产物不再提供全局 `YuanqinTool`。
- 测试覆盖新旧语法、乐器拟合、调度、曲谱命名与配置同步、宿主保存校验；不再保存全量冻结夹具。真实 BetterGI WebView2 与游戏内按键注入未在本机验证。
- 按键层的闭环调度、固定 30ms 按键序列规则和键盘空白尾部删除由[统一按键层决策](2027-01-01-key-layer-closed-loop.md)取代本条目中对应的旧行为说明。
