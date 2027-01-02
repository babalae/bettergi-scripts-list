# Agent Note: 旧谱按推荐乐器反推为新格式并支持可选迁移

Status: implemented

## Problem

曲谱库原有 160 份 JSON，其中 158 份是旧曲谱（108 份旧 D/U `midi`、9 份 `keyboard`、33 份 `yuanqin` 和 8 份缺省 `type` 按 `yuanqin` 读取），另有 2 份已为新版 `staff`。旧谱只记录键盘键位、时值与少量变速/保持记号，主流程原本只有“旧谱 → 按键序列”的正向播放路径，无法直接交给新版 ABC、简谱页面编辑或渲染。用户最终决定按每份旧谱保存的推荐乐器，把 158 份旧谱全部反推为 `staff` 写回曲库；原始旧谱可从 git 历史恢复，不保留复制的真实曲谱夹具。

反推有两个容易做错的点：旧语法中 `A[4-*]`、`#` 倚音、`.3/.6` 连音、`^/&` 保持和 `%` 变速都必须与旧播放完全同义；新版记谱只记录音高、声部、拍位与变速，不记录“具体按了哪个键”，而 `余音/悠可琴` 的和弦键与单音键可能对应同一音高或不同八度。

## Decision

- `src/domain/score/legacy/convert.ts` 把旧转换拆出 `decodeLegacyScore(raw)`：复用旧播放的 `finishIntervals`，返回绝对拍位的键位区间与变速点；支持旧 `yuanqin`、旧 D/U `midi` 与 `keyboard`（`keyboard` 用 `keySheetSerialization` 的每小节 4 拍网格换算拍位）。旧 `convertScore` 仍调用同一组解码函数，再按自己的调度生成按键，行为不变。
- `src/domain/score/legacy/reverse.ts` 的 `reverseLegacyScore(raw, 'staff' | 'jianpu' | 'midi', options?)` 按 `raw.instrument` 经 `getInstrument` 解析推荐乐器（逗号列表取首个已知项，缺省 `风物之诗琴`），按 `src/domain/instruments/data.ts` 的键位→音高定义把每个键位区间展开成音高事件：单音键生成一个音，和弦键生成多个音，小写键位按同名大写键位读取并给出提示。
- 乐器档案之外的键位（如 `K` 或录入残留的 `2/1/5`）默认不猜测音高，直接抛错；传入 `{ skipUnknownKeys: true }` 时跳过并记入 `unknown-key` 警告诊断。迁移写回使用该选项；临时转换命令默认仍严格报错。零时值键位区间无法满足新记谱“时值大于 0”的要求，跳过并给出 `zero-duration` 诊断；同拍同值的重复音高合并并给出 `unison-merged` 提示。
- `src/domain/score/pitch/tracks.ts` 把音高事件按“起止拍位相同”合并为和弦，再按不重叠区间贪心分为声部；`pitch/formats/staff.ts` 的 `emitStaff` 与 `pitch/formats/jianpu.ts` 的 `emitJianpu` 把 `NoteDocument` 写成文本：固定 C 调、无点 `1` 为 C4、显式分数时值、升降号按字母与八度跟踪、变速写在独立速度声部中，休止按拍位补齐。
- `pitch/formats/midi.ts` 的 `emitMidi` 把同一 `NoteDocument` 写成新版 MIDI 音符行（每个非重叠声部一个声部编号、每事件每音高一行 `voice|startTick|durationTick|pitch`）与 `@tempo` 变速行；通常保留旧谱 ticks，若旧键盘谱的拍位分数在当前 ticks 下不能无损表示为整数，则取 ticks 与原拍位分母的最小公倍数放大 ticks，保证反推后的按键时间线一致。
- 用户明确 `keyboard` 没有新版格式，必须保留旧格式；后来进一步要求旧谱迁移默认禁用、不要自动改写，只有启用设置项 `migrate_legacy_scores`（默认 `false`）时才迁移。迁移只针对旧 `yuanqin`（含缺省 `type`）→ `staff`、旧 D/U `midi`→新版 `midi`。改写逻辑放在读取文件的 `src/app/library.ts`：`scanLibrary(storage, basePath, migrateLegacyScores = false)` 与 `readScore(storage, basePath, name, migrateLegacyScores = false)` 都经 `readScoreFile` 读取，关闭时直接返回解析后的原始 JSON，不改写文件；启用时检测到旧版本才调用 `reverseLegacyScore(raw, target, { skipUnknownKeys: true })` 并原地写回 JSON，写回或迁移失败时保留原文件并返回旧 raw 继续走旧兼容路径。扫描曲库在启用迁移并写回后按新 notes 计算哈希并重命名文件。
- 迁移开关同时接入 `settings.json` 与游戏内面板的 `SETTINGS_SCHEMA`，默认 `false`；`src/main.ts` 在启动扫描、按曲名读取以及设置从关闭切换为启用时传入开关，启用后读取旧文件才迁移。旧格式解析器、旧正向转换、反推和 CLI `convert` 全部保留，关闭迁移时旧 `yuanqin`、旧 `midi` D/U 与 `keyboard` 继续由旧路径解析播放。
- 已经用 `reverseLegacyScore(raw, 'staff', { skipUnknownKeys: true })` 对原有曲库 158 份旧曲谱逐份反推、用 `compilePitchScore` 校验后原子写回 `assets/score_file`。fork 另有 12 份文件名不在源码曲库中的旧谱，但不能只按文件名判断是否独有：按迁移后的 `notes` 去重，9 首旧 D/U `midi` 反推为新版 `midi` 并纳入源码曲库，3 首旧 `yuanqin`（`My Dearst（Aninenz）`、`下一个天亮`、`敢归云间宿`）与源码已有 `staff` 曲谱的 `notes` 及全部字段完全相同，保留已有文件并删除新生成的重复文件；均无诊断警告。当前曲库 169 首为 160 首 `staff` 与 9 首新版 `midi`，不再保留旧格式曲谱文件。旧格式夹具不再保留在仓库，旧格式回归改用短小的合成样本；原始旧谱只存在于 git 历史和用户外部备份中。

## Verification

- `test/legacy-reverse.test.mjs` 使用短小合成旧 `yuanqin`、旧 `midi`、`keyboard` 样本，对 `staff`/`jianpu`/`midi` 三种目标格式反推、重新解析与拟合并比较按键序列；另有附点、变速、保持、旧 MIDI 异步释放、`余音` 和弦键、未知键位跳过与默认拒绝的定向用例。
- `test/playback-library.test.mjs` 覆盖读取层迁移开关：默认关闭时旧 yuanqin 与旧 midi 文件保持原格式并仍可经旧解析路径编译播放；显式启用时扫描与按曲名读取才会迁移为新格式并原地写回，文件名按新 notes 的哈希重命名，缺省 type 的旧谱按旧 yuanqin 迁移；`keyboard` 与无法迁移的鼓类旧谱保留原格式可读。`test/playback-settings.test.mjs` 覆盖迁移开关默认禁用、非布尔值不开启、显式 `true` 才开启。
- `test/score-baseline.test.mjs` 校验曲库全部为新版记谱且可编译，并用合成旧样本覆盖旧五线谱四分音符、旧 MIDI 起始休止/变速、旧键盘谱斜杠网格与三位小数拍位等行为；未引用任何真实曲谱夹具。
- 迁移结果（以 git HEAD 旧谱为基准逐事件对照）：158 份旧谱全部生成可解析、可拟合的 `staff`；149 份的按键事件序列与原旧播放逐事件一致。`剑决浮云` 的小写键位按同名大写读取、事件不变；`圆号卡农` 合并 1 个同拍同值重复音高、事件不变。
- 与旧播放存在按键差异的 9 份：`卡农` 与 `卡农(MIDI转谱)` 各跳过 11 个 `K` 键位；`可不可以` 跳过 1 个 `2`、`唯一` 跳过 1 个 `5` 与 1 个 `1`、`心墙` 跳过 2 个 `1`；`失眠精简版` 与 `美人鱼_简慢速版` 各跳过 1 个零时值区间；`尘间星旅(片段)` 合并 5 个、`悠可琴千本樱` 合并 98 个同拍同值重复音高。
- `npm run typecheck`、`npm run build`、`npm test`（84 项全部通过，含构建后 `main.js` 默认保留旧谱、面板启用迁移后才写回的端到端用例）与 `npm run check` 均通过。

## Alternatives considered

- **在导出器中重写一套旧语法解析**：会与旧播放路径各自演化并产生语义差异，否决；改为让旧播放和反推共用 `decodeLegacyScore`。
- **给新版记谱增加键位字段以保留原始按键**：会超出 ABC/简谱文法，且用户要的是能回到现有记谱语法，否决。
- **每个旧键位单独输出一个声部**：自然音乐器会膨胀为 21 个声部，和弦键本身又同时发多音，声部划分不自然；改为按音高事件起止拍位贪心合并。
- **把零时值区间写成最小正时值**：抬手时间会改变且与原谱不等价，不如明确诊断并跳过，否决。
- **为 `K`、残留数字或小写键位猜测映射**：`K` 不在任何音高乐器档案中，数字是旧谱录入缺陷；只有小写字母能由同名大写键位确定，故仅对大小写归一，其余按未知键位分流，否决猜测。
- **复制真实旧曲谱作为测试夹具**：占用仓库且用户明确反对，改为删除夹具并用短小合成样本测试旧格式路径，真实曲库只做新版编译检查。
- **只导出 ABC 或简谱**：新版 MIDI 同样复用 `NoteDocument` 与声部分配，增加 MIDI 目标即可直接完成旧 MIDI 的原格式升级，同时保留 `staff`/`jianpu` 作为更易读的格式。
- **把旧 keyboard 也迁移为 MIDI**：用户明确目前只有 midi 才有新版格式，keyboard 没有新版格式，因此运行时保留旧 keyboard 原文件不迁移，避免无故失去键盘谱表达；所以只在读取层按类型分流迁移，不修改旧正向转换和键盘转换器。

## Consequences

- 曲谱库现有 169 首全部为新版格式（160 首 `staff`、9 首新版 `midi`），可由新版页面、`check`/`render`/`export` 与播放主流程直接处理；用户导入的旧 `yuanqin`/旧 D/U `midi` 默认保留旧文件并走旧解析路径，仅启用 `migrate_legacy_scores` 后才会在读取时迁移写回，旧 `keyboard` 及迁移失败的旧谱继续走旧兼容读取路径。
- `余音/悠可琴` 的反推保留实际发声音高集合，但无法保证重新拟合后的按键与原旧谱逐个一致；上述 9 首的损失与跳过来自格式表达能力、旧谱录入残留键位或零时值，已在诊断中说明。
- 旧播放路径与反推共享解码后，未来修改旧语法含义会同时影响两者；测试只用合成样本，真实曲目标记变化需从 git 历史对照。
- 结构与旧/新路径的边界见[旧谱与新版谱面各自成路](2027-01-02-separate-legacy-and-pitch-paths.md)与[src 按领域与职责分层](2027-01-02-src-topology-by-domain-and-layer.md)。
