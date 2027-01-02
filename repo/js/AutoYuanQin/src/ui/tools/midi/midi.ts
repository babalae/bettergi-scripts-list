import {
    bestOctaveShift, buildMidiScore, collectTrackInfo, extractMidiMeta, mergeSelectedTrackNotes,
    midiTimeAtTick, parseMidiFile,
} from '../../../domain/score/importers/midi-file.ts';
import type { MergedMidiNote, MidiScoreJson, MidiTempoEvent, MidiTrackInfo } from '../../../domain/score/importers/midi-file.ts';
import type { ParsedMidi } from '../../../domain/score/importers/midi-parser.ts';
import { INSTRUMENT_NAMES } from '../../../domain/instruments/profile.ts';
import { byId, downloadText, errorMessage } from '../../shared/dom.ts';

const fileInput = byId<HTMLInputElement>('midiFile');
const fileNameSpan = byId('file-name');
const trackContainer = byId('track-list-container');
const trackCountSpan = byId('track-count');
const noteRangeOrigSpan = byId('note-range-orig');
const bestShiftSpan = byId('best-shift');
const noteRangeAdjSpan = byId('note-range-adjusted');
const previewBtn = byId<HTMLButtonElement>('preview-btn');
const convertBtn = byId<HTMLButtonElement>('convert-btn');
const downloadBtn = byId<HTMLButtonElement>('download-btn');
const jsonOutput = byId('json-output');
const playPreviewBtn = byId<HTMLButtonElement>('play-preview-btn');
const stopPreviewBtn = byId<HTMLButtonElement>('stop-preview-btn');
const shiftInfoSpan = byId('shift-info');
const metaBpmSpan = byId('meta-bpm');
const metaTimesigSpan = byId('meta-timesig');
const metaTicksSpan = byId('meta-ticks');
const autoShiftCheckbox = byId<HTMLInputElement>('auto-shift-checkbox');
const shiftInfoIcon = byId('shift-info-icon');
const bpmInput = byId<HTMLInputElement>('bpm-input');
const scoreName = byId<HTMLInputElement>('score-name');
const scoreInstrument = byId<HTMLSelectElement>('score-instrument');
const scoreDescription = byId<HTMLTextAreaElement>('score-description');
const scoreComposer = byId<HTMLInputElement>('score-composer');
const scoreArranger = byId<HTMLInputElement>('score-arranger');
const scoreAuthor = byId<HTMLInputElement>('score-author');

let currentMidi: ParsedMidi | null = null;
let selectedTrackIndexes: number[] = [];
let tracksInfo: MidiTrackInfo[] = [];
let mergedNotes: MergedMidiNote[] = [];
let tempoEvents: MidiTempoEvent[] = [];
let globalTimeSig = '4/4';
let previewTimer: number | null = null;
let previewCtx: AudioContext | null = null;
let previewOscs: OscillatorNode[] = [];

function fillInstruments(): void {
    const values = INSTRUMENT_NAMES.length ? [...INSTRUMENT_NAMES] : ['风物之诗琴'];
    scoreInstrument.replaceChildren(...values.map((name) => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        return option;
    }));
    scoreInstrument.value = values.includes('风物之诗琴') ? '风物之诗琴' : values[0];
}

function updateGlobalMetaFromMidi(): void {
    if (!currentMidi) return;
    const meta = extractMidiMeta(currentMidi);
    tempoEvents = meta.tempoEvents;
    globalTimeSig = meta.timeSignature;
    metaBpmSpan.textContent = String(meta.bpm);
    bpmInput.value = String(meta.bpm);
    metaTimesigSpan.textContent = globalTimeSig;
    metaTicksSpan.textContent = String(currentMidi.header.ticksPerBeat);
}

function buildCurrentScore(): MidiScoreJson {
    if (!currentMidi || selectedTrackIndexes.length === 0) throw new Error('请先选择MIDI文件并勾选音轨');
    if (mergedNotes.length === 0) throw new Error('选中轨道无有效音符，无法转换');
    const bpm = Number(bpmInput.value);
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('BPM 必须是大于 0 的数字');
    return buildMidiScore({
        name: scoreName.value.trim() || '默认曲谱',
        author: scoreAuthor.value.trim() || 'MidiTrans',
        instrument: scoreInstrument.value,
        description: scoreDescription.value.trim() || '曲谱信息',
        composer: scoreComposer.value.trim() || '曲师',
        arranger: scoreArranger.value.trim() || '谱师',
        bpm,
        timeSignature: globalTimeSig,
        ticks: currentMidi.header.ticksPerBeat,
        notes: mergedNotes,
        tempoEvents,
    });
}

function clearGenerated(): void {
    jsonOutput.textContent = '输入已变化，请重新点击「生成 JSON 曲谱」';
}

function mergeSelectedTracks(): void {
    mergedNotes = currentMidi && selectedTrackIndexes.length > 0
        ? mergeSelectedTrackNotes(currentMidi, selectedTrackIndexes)
        : [];
}

function getCurrentOctaveShift(): number {
    return autoShiftCheckbox.checked ? bestOctaveShift(mergedNotes, scoreInstrument.value) : 0;
}

function updateShiftDisplay(): void {
    const enabled = autoShiftCheckbox.checked;
    const shift = enabled ? bestOctaveShift(mergedNotes, scoreInstrument.value) : 0;
    if (mergedNotes.length > 0) {
        let minPitch = Infinity;
        let maxPitch = -Infinity;
        for (const note of mergedNotes) {
            minPitch = Math.min(minPitch, note.pitch);
            maxPitch = Math.max(maxPitch, note.pitch);
        }
        noteRangeOrigSpan.textContent = minPitch + ' ~ ' + maxPitch;
        noteRangeAdjSpan.textContent = (minPitch + shift * 12) + ' ~ ' + (maxPitch + shift * 12) + '（当前乐器，仅试听）';
        bestShiftSpan.textContent = shift === 0 ? '0 (原调)' : (shift > 0 ? '+' + shift + ' 八度' : shift + ' 八度');
    } else {
        noteRangeOrigSpan.textContent = '—';
        noteRangeAdjSpan.textContent = '—';
        bestShiftSpan.textContent = '0';
    }
    shiftInfoSpan.textContent = enabled ? '自动八度偏移已启用（仅预览）' : '自动八度偏移已关闭（仅预览）';
    playPreviewBtn.textContent = enabled ? '播放' : '播放(原调)';
}

function stopPreview(): void {
    if (previewTimer !== null) { window.clearTimeout(previewTimer); previewTimer = null; }
    if (!previewCtx) return;
    for (const osc of previewOscs) { try { osc.stop(); } catch { /* 已停止 */ } }
    void previewCtx.close().catch(() => undefined);
    previewCtx = null;
    previewOscs = [];
}

function renderTrackList(): void {
    trackContainer.replaceChildren();
    if (!currentMidi) return;
    currentMidi.tracks.forEach((_track, index) => {
        const selected = selectedTrackIndexes.includes(index);
        const item = document.createElement('div');
        item.className = 'track-item' + (selected ? ' selected' : '');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'trackCheckbox';
        checkbox.value = String(index);
        checkbox.checked = selected;
        const label = document.createElement('span');
        label.textContent = '音轨 ' + index;
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = (tracksInfo[index]?.noteCount || 0) + ' 音符';
        item.append(checkbox, label, badge);
        item.addEventListener('click', (event) => {
            if (event.target !== checkbox) checkbox.checked = !checkbox.checked;
            selectedTrackIndexes = checkbox.checked
                ? [...new Set([...selectedTrackIndexes, index])]
                : selectedTrackIndexes.filter((value) => value !== index);
            renderTrackList();
            mergeSelectedTracks();
            updateShiftDisplay();
            stopPreview();
            clearGenerated();
        });
        trackContainer.append(item);
    });
}

async function loadMidiFile(file: File): Promise<void> {
    fileNameSpan.textContent = file.name;
    scoreName.value = file.name.replace(/\.[^/.]+$/, '');
    try {
        currentMidi = parseMidiFile(new Uint8Array(await file.arrayBuffer()));
        updateGlobalMetaFromMidi();
        tracksInfo = collectTrackInfo(currentMidi);
        trackCountSpan.textContent = String(currentMidi.tracks.length);
        selectedTrackIndexes = [];
        renderTrackList();
        mergeSelectedTracks();
        updateShiftDisplay();
        clearGenerated();
    } catch (error) {
        currentMidi = null;
        mergedNotes = [];
        tracksInfo = [];
        renderTrackList();
        updateShiftDisplay();
        window.alert('MIDI解析失败：' + errorMessage(error));
        console.error(error);
    }
}

async function playPreview(): Promise<void> {
    if (!currentMidi || mergedNotes.length === 0) { window.alert('选中轨道无音符可播放'); return; }
    const bpm = Number(bpmInput.value);
    if (!Number.isFinite(bpm) || bpm <= 0) { window.alert('BPM 必须是大于 0 的数字'); return; }
    stopPreview();
    const audio = new AudioContext();
    previewCtx = audio;
    if (audio.state === 'suspended') await audio.resume();
    const startTime = audio.currentTime + 0.1;
    const shift = getCurrentOctaveShift();
    const ticksPerBeat = currentMidi.header.ticksPerBeat;
    let maxEndMs = 0;
    const scheduled = mergedNotes.map((note) => {
        const startSeconds = midiTimeAtTick(note.startTick, bpm, ticksPerBeat, tempoEvents);
        const endSeconds = midiTimeAtTick(note.endTick, bpm, ticksPerBeat, tempoEvents);
        maxEndMs = Math.max(maxEndMs, Math.round(endSeconds * 1000));
        return { note, startSeconds, endSeconds };
    });
    previewOscs = scheduled.map(({ note, startSeconds, endSeconds }) => {
        const pitch = note.pitch + shift * 12;
        const osc = audio.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
        const gain = audio.createGain();
        gain.gain.value = 0.08;
        osc.connect(gain).connect(audio.destination);
        try {
            osc.start(startTime + startSeconds);
            osc.stop(startTime + endSeconds);
        } catch (error) { console.warn('振荡器调度失败', error); }
        return osc;
    });
    previewTimer = window.setTimeout(stopPreview, maxEndMs + 2000);
}


const bgiRestricted = (window as unknown as { htmlMask?: unknown }).htmlMask !== undefined;
if (bgiRestricted) {
    const notice = byId<HTMLElement>('midi-bgi-notice');
    notice.hidden = false;
    notice.closest('.card')?.classList.add('bgi-restricted');
} else {
    fillInstruments();

    shiftInfoIcon.addEventListener('click', (event) => {
        event.stopPropagation();
        window.alert('导出的 notes 每行格式为 voice|startTick|durationTick|pitch；变速行为 @tempo|tick|bpm。初始 BPM 使用右侧输入框，后续变速事件保留，不再用文件中的 tick 0 速度覆盖输入框。JSON.ticks 来源于 MIDI 头部的 ticks-per-beat，超音域音符由主流程按目标乐器拟合。自动八度偏移只影响试听。');
    });

    fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        void loadMidiFile(file).finally(() => { fileInput.value = ''; });
    });

    autoShiftCheckbox.addEventListener('change', updateShiftDisplay);
    for (const element of [bpmInput, scoreName, scoreInstrument, scoreDescription, scoreComposer, scoreArranger, scoreAuthor]) {
        element.addEventListener('input', clearGenerated);
        element.addEventListener('change', clearGenerated);
    }
    scoreInstrument.addEventListener('change', updateShiftDisplay);

    previewBtn.addEventListener('click', () => {
        if (!currentMidi) { window.alert('请先加载MIDI文件'); return; }
        if (selectedTrackIndexes.length === 0) { window.alert('请选择至少一个音轨'); return; }
        const lines = ['已选中 ' + selectedTrackIndexes.length + ' 个音轨：'];
        for (const index of selectedTrackIndexes) lines.push('- 音轨 ' + index + ': ' + (tracksInfo[index]?.noteCount || 0) + ' 个音符');
        lines.push('', '合并后总音符数: ' + mergedNotes.length, '当前八度偏移: ' + getCurrentOctaveShift());
        window.alert(lines.join('\n'));
    });

    playPreviewBtn.addEventListener('click', () => { void playPreview(); });
    stopPreviewBtn.addEventListener('click', stopPreview);

    convertBtn.addEventListener('click', () => {
        try { jsonOutput.textContent = JSON.stringify(buildCurrentScore(), null, 2); }
        catch (error) { window.alert('转换失败：' + errorMessage(error)); }
    });

    downloadBtn.addEventListener('click', () => {
        try {
            const score = buildCurrentScore();
            const text = JSON.stringify(score, null, 2);
            jsonOutput.textContent = text;
            downloadText((score.name || '曲谱') + '.json', text);
        } catch (error) {
            window.alert('转换失败：' + errorMessage(error));
        }
    });
}
