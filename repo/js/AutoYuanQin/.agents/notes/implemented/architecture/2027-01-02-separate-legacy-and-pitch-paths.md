# Agent Note: 旧谱与新版谱面各自成路，不共享调度实现

Status: implemented

## Problem

旧格式（`yuanqin`、旧 MIDI、`keyboard`）使用字符串记谱夹具，旧键盘谱还先展开斜杠、空白和连音，再按自己的规则合并同键区间并生成按键；新版 `staff`、`jianpu`、MIDI 音符行先解析成 `NoteDocument`，再经过乐器拟合和拍位调度，还需要把解析、拟合和调度告警一起返回。两条路径的输入、校验和返回结果本来就不同。

此前把旧键盘谱的区间调度抽成公开的 `buildKeySequence`，后又改名为 `scheduleKeyIntervals` 藏进 `score/internal/`，仍让两条路径共用同一份调度代码和输入类型；测试也直接依赖这个内部函数。用户指出旧格式与新版解析路径本来就不一致，强行放到一起才是 `src` 文件分类反复不合理的根源。

## Decision

- `src/domain/score/` 按解析路径分组：`legacy/` 放旧格式的 `parse.ts`、`convert.ts` 与 `reverse.ts`；旧谱调度、时间换算、同键合并和 30ms 间隔全部是 `convert.ts` 内的私有函数，不导出调度入口。`reverse.ts` 只读取 `decodeLegacyScore` 的结果并调用 `instruments/`、`pitch/` 的记谱模型与导出函数，不参与旧播放调度，见[旧谱按推荐乐器反推](2027-01-02-legacy-score-reverse-export.md)；`pitch/` 自含新版 `notation.ts`、`syntax.ts`、`formats/`、`tracks.ts`、`fit.ts`、`schedule.ts` 与 `compile.ts`，新版调度只在 `pitch/schedule.ts` 内实现。
- `model/` 只保留两条路径共同需要的纯数据：`fraction.ts`、原始曲谱 `raw.ts` 和最终演奏用的 `key-sequence.ts`。`key-sequence.ts` 只定义 `KeyEvent`、`KeySequence`，不再放调度函数、间隔常量、输入区间类型或带告警的 `KeySequenceResult`；新版调度告警由 `pitch/schedule.ts` 自己返回。
- 删除共享的 `score/internal/key-scheduler.ts`；顶层 `score/compile.ts` 只负责按原始曲谱区分旧格式或新版音高谱面并分派到对应路径。`score/importers/` 继续独立承担制谱工具的外部格式导入，不参与运行时两条解析路径。

## Alternatives considered

- **继续从 `key-sequence.ts` 导出 `buildKeySequence`**：输出模型同时变成底层调度接口，测试和调用方绕过完整解析流程，旧键盘实现暴露为公开 API，否决。
- **保留共享实现，只把它移进 `score/internal/` 并改名为 `scheduleKeyIntervals`**：函数不再从公开模块导出，但两条路径仍被迫共用旧键盘谱的输入类型、诊断和调度规则，目录也无法按路径归属；用户明确否决，故删除。
- **把调度留在 `legacy/convert.ts`，让新版调度导入旧谱模块**：新版流程会反向依赖旧格式解析实现，旧谱内部改动可能连带影响新版，职责颠倒，否决。
- **继续按 `formats/`、`pipeline/`、`legacy/` 这类混合口径分组**：`legacy` 是历史口径，`formats` 是载体口径，`pipeline` 是处理阶段口径，同一路径的文件被拆到多个目录，无法一眼看出谁能调用谁，否决。

## Consequences

- 目录直接表达所属流程：改旧键盘排版或旧 MIDI 转换只动 `legacy/`，改新版谱面文法、乐器拟合或新版调度只动 `pitch/`，两者只通过 `model/` 的输入输出类型和顶层 `compile.ts` 分派相连。
- 两条路径目前都遵守按键层 30ms 间隔与同键合并要求，但各自实现；新版可以独立演进诊断和调度，不再为复用旧函数而引入兼容分支。现有行为测试持续覆盖两条路径：曲库全部为新版记谱并做编译检查，旧格式用短小合成样本覆盖，另由新版管线测试验证各自实现。
- 调度历史见[统一按键层决策](2027-01-01-key-layer-closed-loop.md)，新版记谱与拟合职责见[音高拟合与语法决策](2027-01-01-pitch-instrument-fit-and-syntax.md)，顶层分层见[按领域与职责分层](2027-01-02-src-topology-by-domain-and-layer.md)。
