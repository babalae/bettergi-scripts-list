# Agent Note: 制谱界面在顶层单页内联挂载，源码分文件

Status: implemented

## Problem

宿主页与离线页曾把制谱器整页放进 iframe 的 srcdoc，BGI 宿主里制谱按钮不触发；四份 HTML 各自内联 CSS、旧式脚本和重复主题变量，转换逻辑通过全局 YuanqinTool 间接调用。另一个错误尝试是拆成四个独立 score-tool-*.html，违反单一宿主产物且没有满足内联要求。

## Decision

- 只有 assets/index.html 与 离线制谱工具.html 两个单页产物。页面内放四种工具的标记模板与一次性打包的脚本注册区，由 src/ui/tools/tool-mount.ts 把选中工具直接写入顶层 #toolHost 并追加可执行脚本，不再创建 iframe、srcdoc 或额外制谱页面。
- 工具源码按功能分层：src/ui/tools/<name>/ 各自拥有同名 .html 标记、.css 样式与 .ts 控制器；记谱法分组还拥有 runtime.ts 与 jianpu.ts。tools/build-page.mjs 用 esbuild 分别打包 notation、midi、keyboard，直接导入领域转换器与运行时，不再生成全局 YuanqinTool。挂载时样式统一限定在 #toolHost 下。
- 页面脚本按职责分层：src/ui/shared/ 放跨页面能力（dom.ts 的下载、剪贴板、按钮反馈，以及 bridge.ts、theme.ts、toast.ts、theme.css）；src/ui/host/ 放宿主数据模型、设置表单、曲库视图与宿主控制器；src/ui/offline/ 只放离线入口；src/ui/tools/ 放工具挂载与三个工具分组。宿主通过 setDownloadHandler 接管所有工具导出的 JSON，经 /score/save 入库；离线页沿用浏览器下载。主题变量只保留一份在 src/ui/shared/theme.css。

## Alternatives considered

- **保留 iframe/srcdoc，只修内联脚本**：脚本在 BGI 宿主不执行，样式与运行时还要跨文档同步，否决。
- **每个工具独立顶层 HTML**：Chrome headless 下可运行，但产生四个额外产物并破坏原单页宿主入口，用户明确否决。
- **每个工具单独打包并再次导出全局运行时**：会重复 abcjs 或继续依赖全局耦合；共享脚本注册区只内联一次每份编译代码，直接模块导入更清晰。

## Consequences

- 工具控制器由 tsc 严格检查；Chrome headless 对最终单页验证了五线谱初始状态、简谱、MIDI、键盘四个入口均实际初始化。
- 复制按钮的真实剪贴板/PNG 写入和真实 BetterGI WebView2 未由本次 headless 检查证明，仍需手测。
- 旧的[分层与双形态 HTML](2027-01-01-layered-dual-html.md)中 iframe、srcdoc、YuanqinTool 注入与离线 postMessage 下载的描述被本条目取代，其领域分层与保存协议仍有效。
