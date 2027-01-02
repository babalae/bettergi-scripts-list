import { renderAbc } from 'abcjs';
import { compilePitchScore } from '../../../domain/score/pitch/compile.ts';
import type { CompiledPitchScore } from '../../../domain/score/pitch/compile.ts';
import type { RawScore } from '../../../domain/score/model/raw.ts';
import { INSTRUMENT_NAMES } from '../../../domain/instruments/profile.ts';
import { renderJianpuSvg } from './jianpu.ts';

export type StaffRenderResult = { ok: true; source: string } | { ok: false; error: string };
export type JianpuRenderResult = { ok: true; compiled: CompiledPitchScore } | { ok: false; error: string };

function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function notesLines(raw: RawScore): string[] {
    if (!Array.isArray(raw.notes) || raw.notes.some((line) => typeof line !== 'string')) {
        throw new Error('notes 必须是字符串列表');
    }
    return raw.notes;
}

function upperLines(raw: RawScore): string[] {
    return notesLines(raw).map((line) => line.trimStart().toUpperCase());
}

function hasAbcHeader(lines: string[], prefix: string): boolean {
    return lines.some((line) => line.startsWith(prefix) || line.includes('[' + prefix));
}

/** 给缺少 ABC 文件头的 notes 补上标题、节拍、时值和调号，再交给 abcjs。 */
export function buildStaffSource(raw: RawScore): string {
    const upper = upperLines(raw);
    const headers: string[] = [];
    if (!hasAbcHeader(upper, 'X:')) headers.push('X:1');
    if (!hasAbcHeader(upper, 'T:')) headers.push('T:' + String(raw.name ?? '五线谱预览').replace(/[\r\n]+/g, ' '));
    if (!hasAbcHeader(upper, 'M:')) headers.push('M:' + String(raw.time_signature ?? '4/4'));
    if (!hasAbcHeader(upper, 'L:')) headers.push('L:1/4');
    if (!hasAbcHeader(upper, 'Q:')) headers.push('Q:1/4=' + (Number(raw.bpm) || 120));
    if (!hasAbcHeader(upper, 'K:')) headers.push('K:C');
    return [...headers, ...notesLines(raw)].join('\n');
}

export function analyseScore(raw: RawScore, instrumentName?: string): CompiledPitchScore {
    return compilePitchScore(raw, instrumentName);
}

export function renderStaffView(container: Element, raw: RawScore): StaffRenderResult {
    try {
        const source = buildStaffSource(raw);
        container.innerHTML = '';
        const tunes = renderAbc(container, source, {
            staffwidth: 880,
            paddingtop: 4,
            paddingbottom: 4,
            wrap: { minSpacing: 1.4, maxSpacing: 2.6, preferredMeasuresPerLine: 4 },
        });
        if (!tunes) throw new Error('abcjs 未返回可渲染的乐谱');
        fitRenderedSvg(container);
        return { ok: true, source };
    } catch (error) {
        return { ok: false, error: messageOf(error) };
    }
}

/**
 * abcjs 默认输出固定宽度的 SVG，且不写 viewBox；外层用 max-width 缩小后坐标不跟着缩放，低音谱表会被裁掉。
 * 按实际绘制范围补 viewBox 并交给 CSS 等比缩放，让窄窗口也完整显示所有谱表。
 */
function fitRenderedSvg(container: Element): void {
    const svg = container.querySelector('svg');
    if (!svg) throw new Error('abcjs 未返回 SVG 元素');
    const box = svg.getBBox();
    if (!(box.width > 0) || !(box.height > 0)) throw new Error('乐谱绘制范围为空');
    const padding = 8;
    svg.setAttribute('viewBox', [box.x - padding, box.y - padding, box.width + padding * 2, box.height + padding * 2].map((value) => Number(value.toFixed(2))).join(' '));
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    container.removeAttribute('style');
}

export function renderJianpuView(container: Element, raw: RawScore, instrumentName?: string): JianpuRenderResult {
    try {
        const compiled = compilePitchScore(raw, instrumentName);
        container.innerHTML = renderJianpuSvg({ document: compiled.document, title: String(raw.name ?? '简谱预览') });
        return { ok: true, compiled };
    } catch (error) {
        return { ok: false, error: messageOf(error) };
    }
}

export function instrumentNames(): string[] {
    return [...INSTRUMENT_NAMES];
}
