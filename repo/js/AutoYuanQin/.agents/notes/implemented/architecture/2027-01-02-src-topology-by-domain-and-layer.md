# Agent Note: src 按领域与职责分层，不再按格式新建目录

Status: implemented

## Problem

用户在审计后指出 `src/domain/midi/` 只是按文件格式新建的目录，整体 `src` 拓扑也不直观：`domain/midi`、`domain/score/legacy`、`domain/config`、`app/library`、`runtime/playback`、`game/game` 各自采用不同的分组规则；MIDI 导入与键盘导入分散在两处，播放会话和游戏交互又单独占顶层目录，维护者无法只看目录判断一个模块属于纯领域计算、应用服务还是宿主适配。

## Decision

- 顶层固定为 `core/`（宿主、存储、资源等基础设施）、`domain/`（只做乐器与曲谱纯计算）、`app/`（曲谱库、播放会话与队列、播放设置、面板字段和游戏交互等应用服务）、`ui/`（页面、渲染和工具运行时），`main.ts` 只负责装配。
- `domain/score/` 按解析路径划分：`model/` 只保留两条路径共享的分数、原始曲谱和按键序列输出，`legacy/` 自含旧格式解析、转换与私有调度，并由 `reverse.ts` 把旧谱解码结果按推荐乐器反推成新版记谱，`pitch/` 自含新版音高谱面的记谱模型、格式解析、拟合、调度与编译，`importers/` 把外部 MIDI 文件或键盘谱文本转换成曲谱 JSON；MIDI 与键盘导入器同归 `importers/`，详见[旧谱与新版各自成路](2027-01-02-separate-legacy-and-pitch-paths.md)与[旧谱按推荐乐器反推](2027-01-02-legacy-score-reverse-export.md)。
- 曲谱导入器不再使用 `domain/midi/`、`legacy/keyboard-converter.ts` 这类按格式或输出历史命名的位置；`PlaybackSession`、设置解析和游戏交互从顶层 `runtime/`、`game/`、`domain/config.ts` 移入 `app/`；乐器名称常量放回 `domain/instruments/profile.ts`。

## Alternatives considered

- **保留 `domain/midi/`，只把问题解释为格式目录**：MIDI 文件导入与同一职责的键盘导入仍被拆开，格式名也被误当成领域名，否决。
- **保留顶层 `runtime/` 与 `game/`，只移动 MIDI 文件**：单个应用服务继续占顶层目录，层的词汇仍然不一致，下一次仍会不知道新文件该放哪里，否决。
- **改成顶层按功能切片 `score/`、`library/`、`playback/`、`game/`**：可以按功能定位，但现有 `domain/score` 的计算边界已稳定，整体改动还会把 UI、应用和纯计算重新混入同一组，故保留分层结构，只收敛层内职责，否决。

## Consequences

- 依赖方向保持为 `ui/main -> app -> domain -> core`；新的外部曲谱来源转换器放入 `domain/score/importers/`，不再按格式新增并列领域目录；有宿主副作用或需要注入 IO 的流程放入 `app/`。
- 测试和文档中的模块路径统一按新位置引用；初版构建产物曾导出 `YuanqinTool.KeyboardConverter` 与 `YuanqinTool.MidiConverter`，现由各工具脚本直接导入领域转换器，见[顶层单页内联挂载](2027-01-02-inline-tools-and-separated-ui-sources.md)。
- 转换器归属决策见[制谱纯逻辑与应用服务边界](2027-01-02-pure-converters-and-app-services.md)，整体分层见[分层与双形态 HTML](2027-01-01-layered-dual-html.md)。
