# BackpackScanner（背包扫描）

扫描原神背包各页签的物品与数量，生成纯文本报告与历史记录；配置关注材料后可发送通知，也支持供其他 JS 脚本按需定向查询。

## 运行条件

- **BetterGI 版本**：`0.67` 及以上。
- **游戏分辨率**：`16:9` 且不低于 `1920×1080`（已在 `1080p`、`2K`、`4K` 下实机验证）。

## 怎么用

将本脚本添加到配置组，使用默认设置即可扫描全部六个分类。扫描完成后在 `record/<账户名>/` 下查看结果文件，日志与通知也会输出各分类识别数量。

## 设置项

- **`账户名称`**（`account`）：多账号区分用，结果保存在 `record/<账户名>/`。默认「默认账户」，单账号无需修改。
- **`关注材料`**（`watchMaterials`）：想单独在通知里看数量的物品名，多个可用中文逗号、英文逗号、顿号、分号或换行分隔；留空则仅发送各分类统计。
- **`扫描范围`**（`pages`）：六个分类默认全选，取消勾选则跳过对应分类。
- **`绝版料理`**（`ownedFoods`）：勾选你实际拥有的绝版/限定料理。取消勾选后会从识别名单剔除并跳过对应孪生详情点击，可略微提速；三变体料理只要拥有三种品质中的任意一种就需要勾选。
- **`历史记录保留上限`**（`historyLimit`）：`扫描结果历史记录.txt` 最多保留的记录条数，默认 `30` 次；留空或填写无效值时自动按默认 `30` 次处理。
- **`调试`**（`debug`）：默认关闭。仅在排查漏认或错数时开启，会在 `record/<账户名>/` 下生成 `scan-<时间戳>/` 目录保存每屏截图与逐格明细（会增加磁盘占用与少量耗时）。

## 扫描范围

| 设置名 | 对应背包页签 | 统计方式 |
| --- | --- | --- |
| 养成道具 | 养成道具 | 整页按模板库逐格识别 |
| 食物 | 食物 | 整页按模板库逐格识别 |
| 材料 | 材料 | 整页按模板库逐格识别 |
| 锻造矿 | 武器 | 只统计三种精锻用矿 |
| 狗粮经验 | 圣遗物 | 只统计祝圣精华、祝圣油膏 |
| 抽卡资源&摩拉 | 贵重道具 | 只统计无主的星辉/星尘、纠缠之缘、相遇之缘、原石与摩拉 |

前三个分类中，若完整扫完且无异常，模板库里未出现的物品会记为 `×0`；若某页签扫描中途异常或未确认扫完，未扫到的物品会记为 `×?`，不会误写成 `×0`。后三个分类只统计固定名单，只输出这几项属于正常现象。

## 输出文件

`record/` 目录由脚本自动创建：

```text
record/<账户名>/
├── 扫描结果.txt            本次扫描结果（每次覆盖）
├── 扫描结果历史记录.txt    按设置上限保留的历史记录（默认最近 30 次），最新一次在最前
└── scan-<时间戳>/          仅开启 debug 时生成
    ├── pages/              用于识别的 1080p 归一化每屏截图
    └── records.json        逐格识别明细
```

## 常见问题

### 出现未识别物品或数量显示 `?`

先查看 `扫描结果.txt` 里的未识别提示与【问题】段（会给出该格前后的已知物品位置，方便对照背包排查）：

- **版本新增物品**：模板库尚未收录，待脚本更新模板即可。
- **数量显示 `?`**：数字模板与 OCR 兜底均未能确认准确数字（或检测到数字被截断）。
- **翻页或焦点异常**：脚本在开包、切页与孪生点击后都会自动将鼠标移至安全列缝隙并取消焦点，但扫描过程中请勿手动晃动鼠标或切窗。

若确认是识别异常，请在开启 `debug` 前提下复现一次识别异常的情况，然后将对应的 `scan-<时间戳>` 文件夹连同两份结果文本打包压缩反馈给作者排查。
作者在官方V8、V14大群，有问题欢迎来撅喵

### 绝版料理怎么选

默认全选，不会漏扫；如果你确定没有某些绝版料理，取消勾选即可将其移出候选并略微加快食物页扫描。

## 更新日志

### v1.2.1

- 1.更新7.3版本新增材料的扫描支持
- 2.新增运行结束后自行关闭背包
- 3.改名为背包扫描
- 4.精简异常日志输出
- 5.修复星蕈可能存在的识别错误

### v1.2.0

- 1.修复开包鼠标居中聚焦放大、孪生详情点击后焦点残留、切页淡入误判、翻页重叠去重及数字截断误读等问题；未完整扫完的页签不再误补 `×0`。
- 2.重构代码精简脚本体积并方便后续维护，显著缩短扫描与识别耗时。
- 3.适配 `16:9` 下的 `1080p` / `2K` / `4K` 归一化识别；
- 4.新增「历史记录保留上限」设置项（默认 30 次）；提供 `createBackpackScanner` 工厂接口，支持供其他 JS 脚本静默定向查询与有序页签早停。
- 5.新增网页分析工具 `对产出的扫描结果历史记录.txt档案进行剖析用的网页.html`

## 致谢

感谢由蜜柑魚提供的网页分析工具 `对产出的扫描结果历史记录.txt档案进行剖析用的网页.html` 以及各位大佬提供的模板素材，背包扫描的完善离不开你们的支持

## 供外部脚本调用

若希望在其他 BetterGI JS 脚本中调用（如按需查询少数材料数量），推荐将本脚本目录放进调用方脚本的子目录中，通过 `createBackpackScanner` 按自定义 `assetRoot` 初始化。**不要 `import main.js`**——它会加载即执行全量扫描。

> BetterGI 的 `file` 接口以当前运行的调用方脚本目录为根，不支持跨目录 `../` 读写资产；因此内嵌到子目录并显式传入 `assetRoot`（如 `"vendor/BackpackScanner/assets"`）是最稳妥的做法。若调用方开启了落盘，输出目录位于调用方脚本下的 `record/<account>/`，需在调用方 `manifest.json` 的 `saved_files` 中声明 `"record/"` 以便跨更新保留。

### 调用接口（`src/index.js`）

```js
import { createBackpackScanner } from "./vendor/BackpackScanner/src/index.js";

const scanner = createBackpackScanner({
    assetRoot: "vendor/BackpackScanner/assets", // 本目录直接运行时可省略，默认 "assets"
    account: "小号A",                           // 可指定默认账户名，单次调用也可覆盖
    backend: "auto"                             // "auto" | "opencv" | "js"
});

try {
    // 1. 静默定向查询：默认不写文件、不发通知；养成道具/材料支持命中后单调早停
    const targetRes = await scanner.scanTargets({
        items: ["大英雄的经验", "青蛙", "原石", "摩拉"],
        reuseBag: true,       // 连续多次查询时复用已打开的背包，自动精准回顶
        closeBagOnExit: true  // 查询结束后按 VK_ESCAPE 关闭背包
    });

    // 2. 全量或按页签扫描：默认写报告与历史记录、发通知，可按次覆盖 account / writeFiles 等
    const fullRes = await scanner.scan({
        pages: ["材料", "抽卡资源&摩拉"],
        account: "小号B",
        writeFiles: true,
        notify: false,
        historyLimit: 50
    });
} finally {
    await scanner.dispose();
}
```

#### 1. 实例配置 `createBackpackScanner(config?)`

实例间不共享全局可变状态；同一实例不支持并发调用，使用完毕请调用 `await scanner.dispose()`。

| 参数 | 类型 | 默认值 | 含义 | 允许值 / 边界 |
| --- | --- | --- | --- | --- |
| `assetRoot` | `string` | `"assets"` | 资产目录路径（相对调用方脚本目录） | 非空字符串，自动去末尾 `/`；为空抛错 |
| `account` | `string` | `"默认账户"` | 默认账户名，决定落盘目录 `record/<account>/` | 自动清除非法字符与控制字符、去首尾点与空格、截断至 40 字并屏蔽 Windows 保留设备名；清洗后为空串则写入 `record/` 根目录 |
| `backend` | `string` | `"auto"` | 识别后端 | `"auto"` / `"opencv"` / `"js"`，非法值抛错；原生不可用或异常时自动降级 `"js"` |
| `ownedFoods` | `string[]` | `undefined` | 默认拥有的绝版/限定料理 | 省略表示全部保留；传数组则按名单剔除未勾选料理，传 `[]` 表示全部未拥有 |
| `historyLimit` | `number \| string` | `undefined`（`30`） | 默认历史记录保留条数上限 | 正安全整数（或纯数字字符串）；留空/无效回退 `30` 并输出告警日志 |
| `isCancelled` | `() => boolean` | `undefined` | 外部取消回调 | 与 BetterGI 取消令牌叠加，返回 `true` 即安全中止 |

#### 2. 页签扫描 `scanner.scan(options?)`

| 参数 | 类型 | 默认值 | 含义 | 允许值 / 边界 |
| --- | --- | --- | --- | --- |
| `pages` | `string[]` | 全部 6 个分类 | 扫描的页签 | 9 个合法值见下表；别名与本名会自动去重；非数组或含未知页签名抛错 |
| `account` | `string` | 继承实例 `account` | 本次扫描落盘的账户名 | 清洗规则同上；传 `""` 写入 `record/` 根目录 |
| `writeFiles` | `boolean` | `true` | 是否写入 `扫描结果.txt` 与 `扫描结果历史记录.txt` | `false` 时不落盘，`runDir` 为 `null` |
| `notify` | `boolean` | `true` | 是否发送 BetterGI 系统通知 | `false` 时不发通知 |
| `watchMaterials` | `string` | `undefined` | 关注材料列表 | 中文/英文逗号、顿号、分号或换行分隔 |
| `historyLimit` | `number \| string` | 继承实例（默认 `30`） | 本次历史记录保留上限 | 正安全整数；留空或无效回退 `30` 并输出告警日志 |
| `ownedFoods` | `string[]` | 继承实例（默认全选） | 本次生效的绝版/限定料理名单 | 传数组覆盖实例配置 |
| `debug` | `boolean` | `false` | 是否生成 `record/<account>/scan-<时间戳>/` 调试留档 | `true` / `false` |
| `maxScreens` | `number` | `60` | 单页签最大扫描屏数 | `1`–`1000` 整数，越界或非整数抛错；触达上限该页签标 `partial` |
| `reuseBag` | `boolean` | `false` | 若当前已在背包界面，是否直接复用而不重开背包 | `true` 时复用当前背包并自动精准回顶 |
| `closeBagOnExit` | `boolean` | `false` | 扫描结束后是否按 `VK_ESCAPE` 关闭背包 | `true` / `false` |

`scan()` 返回 `Promise`，resolve 为如下对象：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `ok` | `boolean` | `problems.length === 0` 时为 `true` |
| `elapsedMs` | `number` | 总耗时（毫秒） |
| `backend` | `string \| null` | 实际使用的后端（`"opencv"` / `"js"` / `null`） |
| `tabStatus` | `object` | 各页签覆盖状态：`{ [页签本名]: "complete" \| "early_stopped" \| "partial" \| "failed" \| "cancelled" }` |
| `pages` | `object[]` | 各页签结构化归并结果（含 `tab`、`page`、`coverage`、`items`、`duplicates`、`unidentified`、`warnings`） |
| `report` | `object` | 报告数据（含 `扫描时间`、`耗时秒`、`摘要`、`分类`、`异常重复`、`未识别`、`问题`） |
| `outputWritten` | `boolean` | `扫描结果.txt` 是否成功写入 |
| `runDir` | `string \| null` | 落盘目录（如 `"record/小号B"` 或 `"record"`）；`writeFiles: false` 时为 `null` |
| `debugDir` | `string \| null` | 调试目录路径；未开启 `debug` 时为 `null` |
| `problems` | `string[]` | 异常与告警列表 |
| `stats` | `object` | 截屏次数、识别耗时、翻页统计等 |

#### 3. 静默定向查询 `scanner.scanTargets(options)`

除下表专有参数外，同样支持 `account`、`ownedFoods`、`debug`、`maxScreens`、`reuseBag`、`closeBagOnExit`、`writeFiles`、`notify`、`historyLimit`、`isCancelled`。**与 `scan()` 的核心区别是 `writeFiles` 与 `notify` 默认均为 `false`**（纯内存静默查询；仅在显式开启 `writeFiles: true` 或 `debug: true` 时才会按 `account` 写入文件）。

| 参数 | 类型 | 默认值 | 含义 | 允许值 / 边界 |
| --- | --- | --- | --- | --- |
| `items` | `string[]` | 必填 | 待查询物品名列表 | 自动去重与去首尾空白；支持普通物品、孪生次变体与 `"原石"` / `"摩拉"`；未收录项不抛错，记入 `problems` 并标 `status: "unknown"` |
| `requireTrustedCount` | `boolean` | `true` | 是否要求命中目标的数量可信才触发早停 | `true` 时数量存疑不会提前早停 |
| `buffer` | `number` | `2` | 有序页签（养成道具/材料）判定未持有前的越界缓冲项数 | 默认 `2` |

`scanTargets()` 返回 `Promise`，resolve 为 `{ ok, elapsedMs, backend, tabStatus, items, problems }`，其中 `items[物品名]` 结构为 `{ status, count, tab, confidence?, reason? }`：

| `status` | `count` | 预期含义 |
| --- | --- | --- |
| `"found"` | 非负整数 | 已确认识别且数量可信（附带 `confidence`） |
| `"absent"` | `0` | 页签完整扫完或有序越界确认背包内未持有 |
| `"unknown"` | `null` | 名单未收录、页签未完整扫完或数量不可信（附带 `reason`，不会误写成 `0`） |

#### 4. 静态查页签 `scanner.resolveItemTab(name)`

无 UI 操作、不截图，根据模板目录直接返回该物品所属页签本名（如 `"养成道具"`、`"食物"`、`"材料"`、`"贵重道具"`），未收录返回 `null`；支持普通物品、孪生次变体以及 `"原石"` / `"摩拉"`。

### `pages` 合法值

共 9 个：`养成道具`、`食物`、`材料`、`武器`、`圣遗物`、`贵重道具`、`锻造矿`、`狗粮经验`、`抽卡资源&摩拉`（后 3 个为别名，别名与本名同传时自动去重）：

| 别名 | 指向页签本名 |
| --- | --- |
| `锻造矿` | `武器` |
| `狗粮经验` | `圣遗物` |
| `抽卡资源&摩拉` | `贵重道具` |
