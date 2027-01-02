import { analyseScore, instrumentNames, renderJianpuView, renderStaffView } from './runtime.ts';
import { byId, copyPlainText, downloadBlob, errorMessage, flashLabel } from '../../shared/dom.ts';
import type { RawScore } from '../../../domain/score/model/raw.ts';
import type { CompiledPitchScore } from '../../../domain/score/pitch/compile.ts';
import type { Diagnostic } from '../../../domain/score/pitch/notation.ts';

type ScoreType = 'staff' | 'jianpu';
type Analysis = { ok: true; raw: RawScore; compiled: CompiledPitchScore } | { ok: false };
type AnalysisSource = 'initial' | 'auto' | 'manual' | 'background';

const type: ScoreType = document.body.dataset.scoreType === 'jianpu' ? 'jianpu' : 'staff';
const isStaff = type === 'staff';

const scoreName = byId<HTMLInputElement>('score_name');
const scoreAuthor = byId<HTMLInputElement>('score_author');
const scoreInstrument = byId<HTMLSelectElement>('score_instrument');
const scoreBpm = byId<HTMLInputElement>('score_bpm');
const scoreTimeSignature = byId<HTMLInputElement>('score_time_signature');
const scoreComposer = byId<HTMLInputElement>('score_composer');
const scoreArranger = byId<HTMLInputElement>('score_arranger');
const scoreDescription = byId<HTMLInputElement>('score_description');
const notes = byId<HTMLTextAreaElement>('notes');
const statusBox = byId('status');
const diagnosticsList = byId<HTMLUListElement>('diagnostics');
const preview = byId('preview');
const fileInput = byId<HTMLInputElement>('file-input');
const btnAnalyse = byId<HTMLButtonElement>('btn-analyse');
const btnExport = byId<HTMLButtonElement>('btn-export');
const btnImport = byId<HTMLButtonElement>('btn-import');
const btnCopyPreview = byId<HTMLButtonElement>('btn-copy-preview');
const btnCopyReport = byId<HTMLButtonElement>('btn-copy-report');
const btnCopyJson = byId<HTMLButtonElement>('btn-copy-json');

const pageTitle = byId('page-title');
document.title = isStaff ? '五线谱制谱器' : '简谱制谱器';
pageTitle.textContent = document.title;
byId('help').textContent = isStaff
    ? '五线谱使用 ABC 文法：每行一个字符串；支持 M/L/Q/K 头、V: 声部、| 小节线、[CEG] 和弦、[Q:] 谱内变速。\n!arpeggio! 等游戏无法还原的技巧会在预检查中警告并忽略。'
    : "简谱使用 @key= / @octave= / @bpm= / @track= 指令：1-7 音符、0 休止、' 高八度、, 低八度、_ 减半、. 附点、- 延长一拍、[1 3 5] 和弦、{1 2 3} 三连音、:拍数 精确时值。\n拍号由上方字段决定，@bpm 可放在谱内任意位置变速。";
notes.value = isStaff
    ? ['M:4/4', 'L:1/4', 'Q:1/4=120', 'K:C', 'V:1', 'C D E F | G A B c |', 'V:2', 'C, D, E, F, | G, A, B, C |'].join('\n')
    : ['@key=C', '@octave=4', '@bpm=120', "1 2 3 4 | 5 6 7 1' |", '@track=低音', '1, 2, 3, 4, | 5, 6, 7, 1 |'].join('\n');

function fillInstruments(selected?: string): void {
    const names = instrumentNames();
    const values = [...new Set(selected ? [...names, selected] : names)];
    if (!values.length) values.push('风物之诗琴');
    scoreInstrument.replaceChildren(...values.map((name) => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        return option;
    }));
    const preferred = selected && values.includes(selected) ? selected : '风物之诗琴';
    scoreInstrument.value = values.includes(preferred) ? preferred : values[0];
}

function buildRaw(): RawScore {
    const bpmText = scoreBpm.value.trim();
    return {
        name: scoreName.value.trim(),
        author: scoreAuthor.value.trim(),
        instrument: scoreInstrument.value,
        description: scoreDescription.value,
        bpm: bpmText === '' ? 120 : Number(bpmText),
        time_signature: scoreTimeSignature.value.trim() || '4/4',
        composer: scoreComposer.value,
        arranger: scoreArranger.value,
        type,
        ticks: 480,
        notes: notes.value.replace(/\r\n?/g, '\n').split('\n'),
    };
}

function setStatus(message: string, isError = false): void {
    statusBox.textContent = message;
    statusBox.classList.toggle('error', isError);
    statusBox.classList.toggle('ok', !isError);
}

function showPreviewMessage(message: string): void {
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = message;
    preview.replaceChildren(hint);
}

let copyPreviewBusy = false;
let copyPreviewTimer = 0;

function resetCopyPreview(label?: string): void {
    window.clearTimeout(copyPreviewTimer);
    btnCopyPreview.textContent = label || '复制预览图';
    if (label) btnCopyPreview.title = '';
    else btnCopyPreview.title = '将当前预览复制为 PNG 图片，可直接粘贴到对话';
}

function svgToPngBlob(svg: SVGSVGElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const box = svg.viewBox?.baseVal;
        const rect = svg.getBoundingClientRect();
        const width = Math.ceil(box?.width || svg.width?.baseVal?.value || rect.width || 880);
        const height = Math.ceil(box?.height || svg.height?.baseVal?.value || rect.height || 240);
        if (!width || !height) { reject(new Error('预览尺寸为空')); return; }
        const clone = svg.cloneNode(true) as SVGSVGElement;
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', String(width));
        clone.setAttribute('height', String(height));
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
        const image = new Image();
        image.onload = () => {
            try {
                const scale = width * height <= 4_000_000 ? 2 : 1;
                const canvas = document.createElement('canvas');
                canvas.width = Math.ceil(width * scale);
                canvas.height = Math.ceil(height * scale);
                const context = canvas.getContext('2d');
                if (!context) throw new Error('浏览器无法创建画布');
                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    URL.revokeObjectURL(url);
                    if (blob) resolve(blob); else reject(new Error('预览图编码失败'));
                }, 'image/png');
            } catch (error) {
                URL.revokeObjectURL(url);
                reject(error);
            }
        };
        image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('预览图载入失败')); };
        image.src = url;
    });
}

function downloadPreviewPng(blob: Blob): void {
    const safeName = (scoreName.value.trim() || '曲谱预览').replace(/[\\/:*?"<>|]+/g, '_');
    downloadBlob(safeName + '-预览.png', blob);
}

function buildFeedbackText(): string {
    const lines = [
        '曲名：' + (scoreName.value.trim() || '未命名曲谱'),
        '目标乐器：' + scoreInstrument.value,
        '预检查：' + statusBox.textContent,
    ];
    const items = Array.from(diagnosticsList.querySelectorAll('.diagnostic')).map((item) => item.textContent?.trim() || '');
    if (items.length) lines.push('诊断：', ...items.map((item) => '• ' + item));
    lines.push('当前谱面文字：', '```' + (isStaff ? 'abc' : 'text'), notes.value, '```');
    return lines.join('\n');
}

function positionText(at: NonNullable<Diagnostic['at']>): string {
    const beat = at.beat;
    const num = String(beat.n);
    const den = String(beat.d);
    return '第' + at.bar + '小节第' + (den === '1' ? num : num + '/' + den) + '拍';
}

function renderDiagnostics(diagnostics: readonly Diagnostic[]): void {
    diagnosticsList.replaceChildren(...diagnostics.map((diagnostic) => {
        const item = document.createElement('li');
        item.className = 'diagnostic' + (diagnostic.severity === 'error' ? ' error' : '');
        const prefix = document.createElement('span');
        prefix.className = 'prefix';
        prefix.textContent = diagnostic.severity === 'error' ? '错误' : '警告';
        let location = '';
        if (diagnostic.line !== undefined) location += '第' + diagnostic.line + '行' + (diagnostic.column !== undefined ? '第' + diagnostic.column + '列' : '') + '：';
        else if (diagnostic.at) location += positionText(diagnostic.at) + '：';
        item.append(prefix, document.createTextNode(location + diagnostic.message));
        return item;
    }));
}

function describe(compiled: CompiledPitchScore): string {
    const warningCount = compiled.diagnostics.filter((diagnostic) => diagnostic.severity === 'warning').length;
    const errorCount = compiled.diagnostics.filter((diagnostic) => diagnostic.severity === 'error').length;
    const parts = [
        '音符 ' + compiled.document.notes.length,
        '按键事件 ' + compiled.sequence.events.length,
        '时长 ' + (compiled.sequence.durationMs / 1000).toFixed(2) + 's',
    ];
    if (compiled.fit.transposition !== 0) parts.push('整体移调 ' + compiled.fit.transposition + ' 半音');
    if (compiled.fit.chordUses.length) parts.push('和弦键 ' + compiled.fit.chordUses.length + ' 处');
    if (errorCount) parts.push('错误 ' + errorCount + ' 条');
    if (warningCount) parts.push('警告 ' + warningCount + ' 条');
    else if (!errorCount) parts.push('无预检查警告');
    return parts.join(' · ');
}

function formatStatus(message: string, source: AnalysisSource): string {
    if (source === 'manual') return '已解析并预检查：' + message;
    if (source === 'auto' || source === 'initial') return '自动预检查：' + message;
    return message;
}

function runAnalysis(source: AnalysisSource = 'background'): Analysis {
    btnCopyPreview.disabled = true;
    if (!copyPreviewBusy) resetCopyPreview();
    diagnosticsList.replaceChildren();
    let raw: RawScore;
    try { raw = buildRaw(); } catch (error) {
        setStatus('读取表单失败：' + errorMessage(error), true);
        return { ok: false };
    }
    if (isStaff) {
        let compiled: CompiledPitchScore;
        try { compiled = analyseScore(raw, raw.instrument); } catch (error) {
            setStatus('解析失败：' + errorMessage(error), true);
            showPreviewMessage('解析失败');
            return { ok: false };
        }
        renderDiagnostics(compiled.diagnostics);
        const rendered = renderStaffView(preview, raw);
        if (!rendered.ok) {
            showPreviewMessage('渲染失败：' + rendered.error);
            setStatus(formatStatus(describe(compiled) + ' · 渲染失败', source), true);
        } else {
            setStatus(formatStatus(describe(compiled), source));
            btnCopyPreview.disabled = !preview.querySelector('svg');
        }
        return { ok: true, raw, compiled };
    }
    let result: ReturnType<typeof renderJianpuView>;
    try { result = renderJianpuView(preview, raw, raw.instrument); } catch (error) {
        setStatus('解析失败：' + errorMessage(error), true);
        showPreviewMessage('解析失败');
        return { ok: false };
    }
    if (!result.ok) {
        setStatus('解析失败：' + result.error, true);
        showPreviewMessage('解析失败');
        return { ok: false };
    }
    renderDiagnostics(result.compiled.diagnostics);
    setStatus(formatStatus(describe(result.compiled), source), result.compiled.diagnostics.some((diagnostic) => diagnostic.severity === 'error'));
    btnCopyPreview.disabled = !preview.querySelector('svg');
    return { ok: true, raw, compiled: result.compiled };
}

let analysisTimer = 0;
function scheduleAnalysis(): void {
    window.clearTimeout(analysisTimer);
    analysisTimer = window.setTimeout(() => runAnalysis('auto'), 280);
}

btnAnalyse.addEventListener('click', () => {
    window.clearTimeout(analysisTimer);
    const result = runAnalysis('manual');
    flashLabel(btnAnalyse, result.ok ? '已检查 ✓' : '检查失败');
});

btnCopyPreview.addEventListener('click', async () => {
    if (copyPreviewBusy) return;
    const svg = preview.querySelector('svg');
    if (!svg) return;
    copyPreviewBusy = true;
    btnCopyPreview.disabled = true;
    window.clearTimeout(copyPreviewTimer);
    try {
        const blob = await svgToPngBlob(svg);
        let copied = false;
        if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
            try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                copied = true;
            } catch { /* 图片剪贴板不可用时下载同一张 PNG */ }
        }
        if (copied) resetCopyPreview('已复制 ✓');
        else {
            downloadPreviewPng(blob);
            resetCopyPreview('已下载 PNG');
            btnCopyPreview.title = '当前环境不允许写入图片剪贴板，已改为下载预览图';
        }
    } catch (error) {
        resetCopyPreview('复制失败');
        btnCopyPreview.title = errorMessage(error);
    } finally {
        copyPreviewBusy = false;
        btnCopyPreview.disabled = !preview.querySelector('svg');
        copyPreviewTimer = window.setTimeout(() => resetCopyPreview(), 2200);
    }
});

btnCopyReport.addEventListener('click', async () => {
    try {
        await copyPlainText(buildFeedbackText());
        flashLabel(btnCopyReport, '已复制 ✓');
    } catch (error) {
        flashLabel(btnCopyReport, '复制失败');
        btnCopyReport.title = errorMessage(error);
    }
});

for (const element of [scoreName, scoreAuthor, scoreInstrument, scoreBpm, scoreTimeSignature, scoreComposer, scoreArranger, scoreDescription, notes]) {
    element.addEventListener('input', scheduleAnalysis);
    element.addEventListener('change', scheduleAnalysis);
}

function currentJson(): string | null {
    const result = runAnalysis();
    if (!result.ok) return null;
    if (!result.raw.name || !result.raw.author) {
        setStatus('导出前请填写曲名和录谱人', true);
        return null;
    }
    return JSON.stringify(result.raw, null, 2);
}

btnExport.addEventListener('click', () => {
    const text = currentJson();
    if (text === null) return;
    downloadBlob((scoreName.value.trim() || '曲谱') + '.json', new Blob([text], { type: 'application/json;charset=utf-8' }));
});

btnCopyJson.addEventListener('click', async () => {
    const text = currentJson();
    if (text === null) return;
    try {
        await copyPlainText(text);
        flashLabel(btnCopyJson, '已复制 ✓');
    } catch (error) {
        setStatus('复制 JSON 失败：' + errorMessage(error), true);
    }
});

btnImport.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    void file.text().then((text) => {
        const data = JSON.parse(text) as Record<string, unknown>;
        if (!Array.isArray(data.notes) || data.notes.some((line) => typeof line !== 'string')) throw new Error('notes 必须是字符串列表');
        if (data.type && data.type !== type) throw new Error('文件类型为 ' + String(data.type) + '，当前页面是 ' + type);
        scoreName.value = data.name === undefined ? '' : String(data.name);
        scoreAuthor.value = data.author === undefined ? '' : String(data.author);
        scoreDescription.value = data.description === undefined ? '' : String(data.description);
        scoreComposer.value = data.composer === undefined ? '' : String(data.composer);
        scoreArranger.value = data.arranger === undefined ? '' : String(data.arranger);
        scoreBpm.value = data.bpm === undefined ? '120' : String(data.bpm);
        scoreTimeSignature.value = data.time_signature === undefined ? '4/4' : String(data.time_signature);
        fillInstruments(data.instrument ? String(data.instrument) : undefined);
        notes.value = (data.notes as string[]).join('\n');
        runAnalysis();
    }).catch((error) => setStatus('读取失败：' + errorMessage(error), true))
        .finally(() => { fileInput.value = ''; });
});

fillInstruments();
runAnalysis('initial');
