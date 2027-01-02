---
name: auto-yuanqin-score
description: 使用 AutoYuanQin 的曲谱命令行工具为游戏乐器制谱、检查可演奏性、渲染五线谱或简谱预览、根据图片修订并交付曲谱 JSON。用户要求写一段原琴/风物之诗琴等乐器谱、把音符或图片转成曲谱、检查当前谱是否可无警告演奏、生成谱面预览图、或把曲谱保存进 AutoYuanQin 曲谱库时使用。
---

# AutoYuanQin 制谱命令行

用命令行完成“选择乐器 → 写谱 → 预检查 → 渲染对照 → 修订 → 导出”的闭环。CLI 复用离线制谱页的同一套解析、拟合与渲染代码，结果可复现，不需要用户手动点网页。

## 找到工具

先定位 AutoYuanQin 仓库根目录（含 `tools/score-cli.mjs`、`package.json`）；本工作区的仓库通常在 `E:/Program Files/BetterGI/BetterGI/User/JsScript/AutoYuanQin`。以下用 `node tools/score-cli.mjs` 表示在仓库根目录执行；从别处调用可写 CLI 的绝对路径，但 cwd 应保持在仓库根目录，方便相对路径输出。

- CLI 有 `instruments`、`check`、`convert`、`export`、`render` 五个子命令；用 `node tools/score-cli.mjs --help` 查看参数。旧 `yuanqin`/旧 D/U `midi` 需先用 `convert <旧谱.json> --to <staff|jianpu|midi> --output <文件或目录>` 按推荐乐器反推为新格式 JSON，再对产物运行 `check`/`render`/`export`。曲库读取层迁移默认禁用（设置项 `migrate_legacy_scores` 默认 `false`），关闭时旧文件不改写并仍按保留的旧解析器读取播放；只有显式启用时，读取曲谱才把旧 `yuanqin` 迁移为 `staff`、旧 D/U `midi` 迁移为新版 `midi` 并写回文件，`keyboard` 保留旧格式；迁移失败保留原文件并按旧路径读取。
- 输入只接受 `.json`（曲谱库对象）或 `.abc`（按五线谱工法编写）。`.mid`/`.midi` 不由 CLI 解析。
- `render` 需要构建后的 `离线制谱工具.html` 和本机 Chrome/Edge。产物不存在时先在仓库运行 `npm run build`。浏览器不在默认位置时设置 `AUTO_YUANQIN_BROWSER` 为可执行文件绝对路径。

## 1. 选乐器并确认目标

先查询可用乐器，不要猜名称或键位：

```bash
node tools/score-cli.mjs instruments --json
```

使用返回的 `name` 作为 `--instrument`。单音键只含自然音，`pitchClasses` 可用于初步判断调性，但是否可演奏必须由 `check` 判断。UI 重命名不影响 CLI；只交付用户指定或题面要求的乐器。

## 2. 起草谱面

把作品文本保存为草稿文件，先写到临时工作目录，不要直接写进 `assets/score_file/`。若用户提供的是图片或参考音：

1. 先忠实记录可辨的旋律、低音、节拍、速度与调号，不为了“零警告”擅自改原谱。
2. 五线谱用 ABC 写 `.abc`：`T:` 标题、`M:` 拍号、`L:` 默认时值、`Q:1/4=120` 速度、`K:` 调号；`V:1`/`V:2` 分声部，各声部独立计拍，可同时发声。大写字母为 C4 起，小写高八度，`,`/`'` 降/升八度，`^/_/=` 升降还原，`[CEG]` 和弦，`z` 休止，`|` 小节线，行内 `[Q:...]` 变速、`[M:...]` 换拍号；`(p:q:r` 通用连音，`{g}` 装饰音，`C- C` 延音线，`!arpeggio!`/`!trill!`/`!mordent!`/`!turn!` 等按乐理展开，`!staccato!` 缩短时值。
3. 简谱用曲谱库 JSON 的 `notes` 字符串数组，`type` 为 `"jianpu"`，并给出 `name`、`author`、`instrument`、`bpm`、`time_signature`、`ticks: 480` 等字段。常用指令 `@key=C`、`@octave=4`、`@bpm=120`、`@track=声部名`；数字 `1`–`7`，`0` 休止，`'`/`,` 高/低八度，`_` 减半时值，`.` 附点，`-` 延长，`[1 3 5]` 和弦，`{1 2 3}` 三连音，`:拍数` 精确时值。

需要完整文法时读仓库的 `assets/docs/staff-abc.md`、`assets/docs/jianpu.md` 或 `README.md` 的“制谱工具与文法”；装饰音、通用连音、延音线、琶音与装饰音型、谱中拍号变化现在都有确定语义，可放心使用；力度标记与圆滑线无法在游戏内表现，会告警并按普通逐音演奏。

## 3. 预检查：区分三种结果

```bash
node tools/score-cli.mjs check 草稿.abc --instrument 风物之诗琴 --json
```

| 退出码 | 含义 | 处理 |
| --- | --- | --- |
| 0 | 无错误、无警告，`ready=true` | 可交付为目标乐器的无修改演奏谱 |
| 2 | 能解析调度，但有警告，`ready=false` | 逐条读 `diagnostics` 与 `mismatches`；不得称为原样可演奏 |
| 1 | 解析失败、输入/参数错误或存在错误 | 修语法或输入后重跑 |

`--json` 的字段：`ready`、`instrument`、`summary`（音符数、按键事件数、时长、整体移调、和弦使用、被替换音数、警告/错误数）、`diagnostics`（含严重级、代码、消息与行列/拍位）、`mismatches`（被就近替换的音及其原音高、目标音高、偏移、键位）。默认文本模式给相同结论，便于直接阅读。

- 警告是真实差异：整体移调会改变调性；最近音替换会改变音高；和弦额外/不完整、同键合并、无法在游戏中表现的力度与圆滑线等也在 `diagnostics` 中。不要忽略退出码或只报“检查通过”。
- 用户要“按原图忠实制谱”时，保留原调原音版本并明确报告警告；不要悄悄降到最容易演奏的调。
- 用户要“游戏可直接演奏的改编”时，另建改编版本，按警告调整音区、自然音或和弦，重复 `check` 直至退出码 0，再交付该版本并说明它是改编而非原版。
- 对照测试：`check` 的 JSON 可作为脚本判据，但不要只依赖 `--json`；命令失败时读取 stdout/stderr 中的 `error`。

## 4. 渲染并肉眼对照

对需要视觉校验或用户要看谱的版本运行：

```bash
node tools/score-cli.mjs render 草稿.abc --instrument 风物之诗琴 --image 预览.png --svg 预览.svg --json
```

- 当前只支持 `staff` 与 `jianpu`。PNG 是真实离线页在当前无头浏览器中的截图（含页面外壳，约为 1400 像素宽），SVG 是页面生成的独立矢量谱面（带 viewBox）。
- 用可查看图片的工具打开输出的 PNG，对照用户给的参考图或题面检查：标题、速度、拍号、调号、声部顺序、小节数、是否有截断或空白。SVG 可用于放大检查。
- 发现问题改草稿后重新运行 `render` 并看图，不要仅凭命令退出 0 声称谱面正确。
- `render` 与 `check` 共用预检查退出码：0 正常、2 有警告但已生成预览、1 失败。需要机器读取时加 `--json`，其中 `rendered.image`/`rendered.svg`/`rendered.width`/`rendered.height` 为实际产物信息，`status` 是页面状态。
- 每轮渲染使用新的输出路径；临时文件放工作目录下专用草稿目录或系统临时目录，结束时只保留用户需要的产物。

## 5. 导出与交付

先确认元数据字段，不要把作曲者、编曲者与录谱人混在一起：

- `--name`：曲名，必填且不能是“未命名曲谱”。
- `--author`：录谱人，必填；`--composer` 作曲者，`--arranger` 编曲者，`--description` 描述；未写时默认“无”。
- `--bpm`、`--time-signature`、`--instrument`、`--composer`、`--arranger`、`--description` 可覆盖从镜像或草稿读到的值；`--instrument` 同时决定拟合乐器并写入规范化名称。

```bash
node tools/score-cli.mjs export 定稿.abc --instrument 风物之诗琴 --name "曲名" --author "录谱人" --composer "作曲者" --arranger "编曲者" --output drafts/ --json
```

- `--output` 可为目标 JSON 文件路径，或以 `/`（Windows 也可用反斜杠）结尾、已存在的目录；目录模式按清洗后的曲名生成 `<曲名>.json`。父目录自动创建。
- 导出只写 11 个规范字段：`name`、`author`、`instrument`、`description`、`bpm`、`time_signature`、`composer`、`arranger`、`type`、`ticks`、`notes`。值来自预检查实际使用的数据与覆盖参数，不把测试夹具或页面内部状态写入。
- 退出码与检查一致：0 写出无警告版本；2 仍会写出带警告文件，必须同时报告 `ready=false` 和具体差异，不能称可原样演奏；1 不写文件（例如缺录谱人/曲名、输入无法读取）。即使加 `--json`，退出码仍可用于自动化判断。
- 用同一乐器对导出的 JSON 再跑 `check` 验证往返一致，再将最终文件交给用户。

## 交付去向与边界

- 草稿、预览和中间 JSON 写到用户指定目录或临时目录；不要自动安装到仓库。用户要求把成品加入 AutoYuanQin 曲谱库时，才把验证后的最终 JSON 复制到 `assets/score_file/`，并报告文件名；若目标文件已存在先征得覆盖确认，不删除或重写其他曲谱。
- CLI 只读输入并只写 `--image`/`--svg`/导出路径及其临时目录；`render` 启动本机无头浏览器后清理临时配置。CLI 不连接游戏、不发送网络请求、不修改 BGI 设置、不运行 git 操作，也不需要运行 `bettergi` 或启动游戏。
- 不自动修改用户游戏面板或播放曲谱；需要时告诉用户成品路径和应粘贴/放置的位置。用户中途改变乐器或要求零警告改编，是新的目标，保留原版并在交付中区分清晰。
- 可复用浏览器剪贴板复制用于人工粘贴到对话；agent 制谱使用本 CLI，不依赖网页剪贴板。

## 最小闭环示例

```bash
node tools/score-cli.mjs instruments --json
node tools/score-cli.mjs check drafts/canon.abc --instrument 风物之诗琴 --json
node tools/score-cli.mjs render drafts/canon.abc --instrument 风物之诗琴 --image drafts/canon.png --svg drafts/canon.svg --json
# 打开 drafts/canon.png 核对；修订后重跑 check/render
node tools/score-cli.mjs export drafts/canon.abc --instrument 风物之诗琴 --name "Canon (game harp)" --author "Pianomi" --output drafts/ --json
node tools/score-cli.mjs check "drafts/Canon (game harp).json" --instrument 风物之诗琴 --json
```
