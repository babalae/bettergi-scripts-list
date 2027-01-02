# Agent Note: 制谱纯逻辑收回领域模块，曲谱库与播放移入应用层

Status: implemented

## Problem

MIDI 与键盘制谱的解析、速度处理和转换全嵌在 HTML 中，Node 测试无法直接导入，BPM 覆盖和未闭合连音只能在浏览器里复现。曲谱库同时做文件扫描、写盘和 UI 配置同步，播放队列则留在入口流程里，应用编排与纯计算混在一起。

## Decision

- MIDI 解析、速度提取、轨道合并和曲谱生成以及键盘谱解析、时值生成和校验都放在 `src/domain/score/importers/`；`YuanqinTool` 导出这两个模块，制谱 HTML 只保留 DOM 与主题绑定。
- 曲谱库移到 `src/app/library.ts`，播放会话与队列移到 `src/app/playback.ts`；`domain/` 只保留无宿主副作用的乐器和曲谱计算，应用层承载会话、存储与设置解析。

## Alternatives considered

- **继续让两个转换器留在 HTML，仅在测试中提取脚本文本**：仍然要维护两套执行环境和 DOM 依赖，无法让页面与测试共享同一个入口，否决。
- **保留曲谱库在 domain，只在需要时注入 Storage**：文件写盘和设置同步会继续混入纯计算层，测试必须携带宿主替身，移到 app 服务更直接，否决。

## Consequences

- 修改制谱转换规则时改 `src/domain/score/importers/` 模块并补 Node 测试，页面只调用运行时；MIDI 与键盘页不能再单独作为脱离运行时的静态文件使用。
- 设置字段定义的边界由[面板字段定义不要求与 settings.json 一致](../simplification/2027-01-02-panel-schema-independent-of-host-settings.md)单独规定。
- 相关根因和缺陷行为记录在[曲谱校验与播放不变式](../bug-fix/2027-01-02-score-validation-and-playback-invariants.md)，分层入口见[分层与双形态 HTML](2027-01-01-layered-dual-html.md)，目录收敛规则见[按领域与职责分层](2027-01-02-src-topology-by-domain-and-layer.md)。
