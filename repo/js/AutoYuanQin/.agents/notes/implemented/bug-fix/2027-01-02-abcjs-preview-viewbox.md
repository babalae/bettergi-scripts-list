# Agent Note: 五线谱预览按实际绘制范围补 viewBox 后再缩放

Status: implemented

## Problem

abcjs 默认输出固定宽度且没有 viewBox 的 SVG，并把外层容器设为固定高度和 overflow:hidden。我们的 .preview svg 用 max-width:100% 在窄屏缩小了 SVG 视口，但坐标没有一起缩放，导致下方谱表和低音加线被裁切。

## Decision

- src/ui/tools/notation/runtime.ts 在每次 abcjs 渲染后用 getBBox 取得实际内容边界，加 8px 留白写入 viewBox，移除 SVG 的 width/height 属性并清除 abcjs 写入的内联容器尺寸。
- notation.css 让 SVG 以 width:100%; max-width:100%; height:auto 等比缩放；复制 PNG 仍读取同一 viewBox。

## Alternatives considered

- **只把 .preview 改成横向滚动**：不裁切但窄屏要拖动才能看全，且底部高度仍由 abcjs 固定值控制，不采纳。
- **改成 abcjs responsive:'resize'**：会给整张固定宽度画布加 viewBox，实际只画了一半宽度的短谱会留下大片空白并缩小内容；按实际 bbox 适配更紧凑。

## Consequences

- 900px 视口下预览 567px 宽，SVG 549×256 完全位于容器内；523px 视口下预览 400px 宽，SVG 382×178 完全位于容器内。真实截图确认标题、两行谱表及底部加线完整。
- 缩放后整行谱会随容器变宽；复制 PNG 的像素尺寸由实际内容比例计算，不再是固定的 910 宽。

