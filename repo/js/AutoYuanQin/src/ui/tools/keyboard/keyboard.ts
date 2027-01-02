import { convert, KEY_ROWS } from '../../../domain/score/importers/keyboard.ts';
import type { KeyboardConvertOptions, KeyboardConvertResult, KeyboardIssue } from '../../../domain/score/importers/keyboard.ts';
import { INSTRUMENT_NAMES } from '../../../domain/instruments/profile.ts';
import { byId, copyPlainText, downloadText, errorMessage, flashLabel } from '../../shared/dom.ts';

const EXAMPLE = [
    '// 小星星（键盘谱示例，BPM 80，4 分音符）',
    'Z Z B B | N N B - | V V C C | X X Z - |',
    'B B V V | C C X - | B B V V | C C X - |',
    'Z Z B B | N N B - | V V C C | X X Z - |',
].join('\n');

const scoreName = byId<HTMLInputElement>('scoreName');
const scoreAuthor = byId<HTMLInputElement>('scoreAuthor');
const scoreBpm = byId<HTMLInputElement>('scoreBpm');
const noteValue = byId<HTMLSelectElement>('noteValue');
const timeSignature = byId<HTMLSelectElement>('timeSignature');
const instrument = byId<HTMLSelectElement>('instrument');
const scoreComposer = byId<HTMLInputElement>('scoreComposer');
const scoreArranger = byId<HTMLInputElement>('scoreArranger');
const scoreDescription = byId<HTMLInputElement>('scoreDescription');
const spaceAsRest = byId<HTMLInputElement>('spaceAsRest');
const strictKeys = byId<HTMLInputElement>('strictKeys');
const barPerLine = byId<HTMLInputElement>('barPerLine');
const scoreInput = byId<HTMLTextAreaElement>('scoreInput');
const report = byId('report');
const notesPreview = byId('notesPreview');
const jsonPreview = byId('jsonPreview');
const btnExample = byId<HTMLButtonElement>('btnExample');
const btnClear = byId<HTMLButtonElement>('btnClear');
const btnConvert = byId<HTMLButtonElement>('btnConvert');
const btnDownload = byId<HTMLButtonElement>('btnDownload');
const btnCopy = byId<HTMLButtonElement>('btnCopy');
const keySheet = byId('keySheet');

let lastResult: KeyboardConvertResult | null = null;
let timer: number | undefined;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function issueSection(severity: 'err' | 'warn', title: string, issues: KeyboardIssue[], limit: number): HTMLElement[] {
    const heading = element('div', severity, undefined);
    if (severity === 'warn') heading.style.marginTop = '8px';
    heading.append(element('b', '', title));
    const list = element('ul', 'status-list');
    for (const issue of issues.slice(0, limit)) list.append(element('li', severity, '[' + issue.at + '] ' + issue.message));
    if (issues.length > limit) list.append(element('li', severity, '…还有 ' + (issues.length - limit) + ' 条'));
    return [heading, list];
}

function renderResult(result: KeyboardConvertResult): void {
    lastResult = result;
    const parts: HTMLElement[] = [];
    if (result.errors.length > 0) parts.push(...issueSection('err', '错误 ' + result.errors.length + ' 处（导出已禁用）', result.errors, 40));
    else parts.push(element('div', 'ok', '✓ 校验通过'));
    if (result.warnings.length > 0) parts.push(...issueSection('warn', '提示 ' + result.warnings.length + ' 条', result.warnings, 20));
    const stats = element('div', 'stats');
    stats.style.marginTop = '10px';
    const count = result.stats.counts;
    const entries: Array<[string, string | number, string?]> = [
        ['音符', count.notes],
        ['和弦', count.chords, '（最大 ' + count.maxChord + ' 键）'],
        ['休止', count.rests],
        ['小节', count.bars],
        ['预计时长', (result.stats.ms / 1000).toFixed(2) + ' 秒'],
    ];
    for (const [label, value, suffix] of entries) {
        const span = element('span', '', label + ' ');
        span.append(element('b', '', String(value)), document.createTextNode(suffix || ''));
        stats.append(span);
    }
    parts.push(stats);
    report.replaceChildren(...parts);
    notesPreview.textContent = result.notes || '—';
    jsonPreview.textContent = result.json;
    btnDownload.disabled = !result.ok;
    btnCopy.disabled = !result.ok;
}

function readOptions(): KeyboardConvertOptions {
    return {
        bpm: Number(scoreBpm.value || 120),
        noteValue: Number(noteValue.value || 4),
        timeSignature: timeSignature.value,
        instrument: instrument.value,
        name: scoreName.value.trim() || '未命名曲谱',
        author: scoreAuthor.value.trim() || '键盘谱转换器',
        composer: scoreComposer.value.trim() || '无',
        arranger: scoreArranger.value.trim() || '无',
        description: scoreDescription.value.trim() || '无',
        spaceAsRest: spaceAsRest.checked,
        strictKeys: strictKeys.checked,
        barPerLine: barPerLine.checked,
    };
}

function run(): void {
    try {
        renderResult(convert(scoreInput.value, readOptions()));
    } catch (error) {
        report.replaceChildren(element('div', 'err', '转换出错：' + errorMessage(error)));
        btnDownload.disabled = true;
        btnCopy.disabled = true;
    }
}

function scheduleRun(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(run, 250);
}

function clearOutput(): void {
    lastResult = null;
    report.textContent = '尚未转换。';
    notesPreview.textContent = '—';
    jsonPreview.textContent = '—';
    btnDownload.disabled = true;
    btnCopy.disabled = true;
}

function fillInstruments(): void {
    const values = INSTRUMENT_NAMES.length ? [...INSTRUMENT_NAMES] : ['风物之诗琴'];
    instrument.replaceChildren(...values.map((name) => {
        const option = element('option', '', name);
        option.value = name;
        return option;
    }));
    instrument.value = values.includes('风物之诗琴') ? '风物之诗琴' : values[0];
}

for (const row of KEY_ROWS) {
    const rowElement = element('div', 'krow');
    for (const key of row) {
        const button = element('button', 'key', key);
        button.type = 'button';
        button.addEventListener('click', () => {
            const start = scoreInput.selectionStart;
            scoreInput.value = scoreInput.value.slice(0, start) + key + scoreInput.value.slice(scoreInput.selectionEnd);
            scoreInput.selectionStart = scoreInput.selectionEnd = start + key.length;
            scoreInput.focus();
            run();
        });
        rowElement.append(button);
    }
    keySheet.append(rowElement);
}

btnExample.addEventListener('click', () => {
    scoreInput.value = EXAMPLE;
    scoreName.value = '小星星';
    scoreBpm.value = '80';
    noteValue.value = '4';
    run();
});
btnClear.addEventListener('click', () => {
    scoreInput.value = '';
    clearOutput();
});
btnConvert.addEventListener('click', run);
btnDownload.addEventListener('click', () => {
    if (!lastResult?.ok) return;
    downloadText(lastResult.score.name + '.json', lastResult.json);
});
btnCopy.addEventListener('click', async () => {
    if (!lastResult?.ok) return;
    try {
        await copyPlainText(lastResult.json);
        flashLabel(btnCopy, '已复制 ✓', 1500);
    } catch (error) {
        flashLabel(btnCopy, '复制失败', 1800);
        btnCopy.title = errorMessage(error);
    }
});

scoreInput.addEventListener('input', scheduleRun);
for (const element of [scoreBpm, noteValue, timeSignature, instrument, scoreName, scoreAuthor, scoreComposer, scoreArranger, scoreDescription, spaceAsRest, strictKeys, barPerLine]) {
    element.addEventListener('change', run);
    element.addEventListener('input', scheduleRun);
}

fillInstruments();
if (scoreInput.value.trim() !== '') run();
