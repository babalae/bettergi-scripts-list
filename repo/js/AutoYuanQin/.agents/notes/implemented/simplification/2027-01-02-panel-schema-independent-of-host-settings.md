# Agent Note: 面板字段定义不要求与 settings.json 一致

Status: implemented

## Problem

游戏内面板和 BetterGI 设置页读写同一批配置键，但交互方式不同：面板把 `pause_hotkey` 渲染为点击后按键录入的控件，把 `music_selector` 隐藏并用当前曲库动态提供选项；`settings.json` 把前者作为普通文本框、后者作为静态下拉框。此前用 `tools/check-settings.mjs` 在构建时强制两份清单的字段集合、类型映射和静态默认值一致，需要靠映射表和逐项特例绕过这些有意的差异，还把两个独立界面的修改绑在一起；用户指出这项校验没有必要。

## Decision

- `src/app/settings-schema.ts` 只描述游戏内面板的字段、控件类型、标题、默认显示值和可选项；`settings.json` 只描述 BetterGI 设置页。两者共享配置键，但不要求字段集合、控件类型、顺序或默认值一致。
- 删除 `tools/check-settings.mjs`，`tools/build.mjs` 不再执行字段比对；构建只打包主脚本。
- 保留面板自己的快捷键录入、隐藏单曲选择和动态乐器选项，不将面板表单退回宿主设置的原始字段定义。

## Alternatives considered

- **保留构建时一致性校验**：相同的配置键不代表相同的控件与选项，校验只能靠映射表和特例豁免，无法阻止真正的界面缺陷，却会让只改一侧界面时构建失败，否决。
- **把 settings.json 当作唯一字段定义来生成面板**：其中 `pause_hotkey` 是文本框、`music_selector` 是静态列表，无法表达点击录入和运行时曲库选项，仍要追加另一套规则，否决。
- **取消 SETTINGS_SCHEMA 并把表单写死在 HTML**：面板仍需要字段顺序、默认值和快捷键控件，写死会让主脚本与页面各自维护同一份字段，保留面板自己的定义更直接，否决。

## Consequences

- 修改 BetterGI 设置页只改 `settings.json`，修改游戏内面板只改 `settings-schema.ts` 与 `host.ts`；两者不再由构建互相约束。
- 构建不再输出设置字段校验结果；包含新配置键时仍需保证运行时设置解析与对应界面能协同工作，由配置解析和面板测试覆盖实际行为，而不是比较两份表单清单。
- 转换器与应用服务分层见[制谱纯逻辑与应用服务边界](../architecture/2027-01-02-pure-converters-and-app-services.md)，目录归属见[按领域与职责分层](../architecture/2027-01-02-src-topology-by-domain-and-layer.md)。
