/** 把旧 yuanqin/旧 midi 按推荐乐器的键位定义展开为音高，再导出为 ABC 或简谱曲谱。 */
import { getInstrument } from '../../instruments/profile.ts';
import type { InstrumentKey } from '../../instruments/profile.ts';
import { add, cmp, sub } from '../model/fraction.ts';
import type { Fraction } from '../model/fraction.ts';
import { scoreInfoFromRaw } from '../model/raw.ts';
import type { RawScore } from '../model/raw.ts';
import { beatToPosition, positionToBeat } from '../pitch/notation.ts';
import type { NoteDocument, PitchNote, TempoChange } from '../pitch/notation.ts';
import { emitStaff } from '../pitch/formats/staff.ts';
import { emitJianpu } from '../pitch/formats/jianpu.ts';
import { emitMidi } from '../pitch/formats/midi.ts';
import { buildTracks } from '../pitch/tracks.ts';
import { decodeLegacyScore } from './convert.ts';

export type LegacyTargetFormat = 'staff' | 'jianpu' | 'midi';

export interface LegacyReverseDiagnostic {
    severity: 'info' | 'warning';
    code: string;
    message: string;
}

export interface LegacyReverseResult {
    score: RawScore;
    format: LegacyTargetFormat;
    instrument: string;
    summary: { keyIntervals: number; notes: number; tracks: number; tempoChanges: number };
    diagnostics: LegacyReverseDiagnostic[];
}

export interface LegacyReverseOptions {
    /** 迁移含数据缺陷的旧谱时跳过乐器档案之外的键位，并把键位统计写入诊断。 */
    skipUnknownKeys?: boolean;
}

function gcdBig(a: bigint, b: bigint): bigint {
    while (b !== 0n) [a, b] = [b, a % b];
    return a < 0n ? -a : a;
}

/** 新版 MIDI 用整数 tick；必要时放大 ticks 以保证旧谱的拍位分数（如键盘谱的 0.001 拍偏移）无损还原。 */
function midiTicksFor(document: NoteDocument, preferred: number): number {
    let ticks = BigInt(preferred);
    const include = (beat: Fraction): void => { ticks = ticks / gcdBig(ticks, beat.d) * beat.d; };
    for (const note of document.notes) {
        include(positionToBeat(note.start, document.timeSignature));
        include(note.duration);
    }
    for (const change of document.tempoChanges) {
        include(change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature));
    }
    if (ticks > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('旧谱拍位过细，无法转换为新版 MIDI');
    return Number(ticks);
}

export function reverseLegacyScore(raw: RawScore, format: LegacyTargetFormat, options: LegacyReverseOptions = {}): LegacyReverseResult {
    if (format !== 'staff' && format !== 'jianpu' && format !== 'midi') throw new Error('目标格式必须是 staff、jianpu 或 midi');
    const decoded = decodeLegacyScore(raw);
    const info = scoreInfoFromRaw(raw);
    const profile = getInstrument(raw.instrument);
    if (profile.kind !== 'pitched') throw new Error('推荐乐器 ' + profile.name + ' 是鼓类，没有音高定义，无法反推 ABC 或简谱');
    const keyByLetter = new Map<string, InstrumentKey>(profile.keys.map((key) => [key.key, key]));
    const notes: PitchNote[] = [];
    const diagnostics: LegacyReverseDiagnostic[] = [];
    let zeroDuration = 0;
    const lowerKeys = new Set<string>();
    const unknownKeys = new Map<string, number>();
    for (const interval of decoded.intervals) {
        const key = keyByLetter.get(interval.key) ?? keyByLetter.get(interval.key.toUpperCase());
        if (!key) {
            if (!options.skipUnknownKeys) throw new Error('推荐乐器 ' + profile.name + ' 没有键位 ' + interval.key);
            unknownKeys.set(interval.key, (unknownKeys.get(interval.key) ?? 0) + 1);
            continue;
        }
        if (interval.key !== key.key) lowerKeys.add(interval.key);
        if (cmp(interval.end, interval.start) <= 0) {
            zeroDuration += 1;
            continue;
        }
        const start = beatToPosition(interval.start, decoded.timeSignature);
        const duration = sub(interval.end, interval.start);
        for (const pitch of key.pitches) notes.push({ pitch, voice: '1', start, duration });
    }
    if (unknownKeys.size > 0) diagnostics.push({ severity: 'warning', code: 'unknown-key', message: '推荐乐器 ' + profile.name + ' 未定义的键位已跳过：' + Array.from(unknownKeys).map(([key, count]) => key + '×' + count).join('、') });
    if (lowerKeys.size > 0) diagnostics.push({ severity: 'info', code: 'lowercase-key', message: '旧谱中的小写键位 ' + Array.from(lowerKeys).sort().join('') + ' 已按同名大写键位读取' });
    if (zeroDuration > 0) diagnostics.push({ severity: 'warning', code: 'zero-duration', message: zeroDuration + ' 个零时值按键区间无法记谱，已跳过' });
    if (notes.length === 0) throw new Error('旧谱没有可记谱的音高');
    const tempoChanges: TempoChange[] = decoded.tempoChanges.map((change) => ({ at: beatToPosition(change.at, decoded.timeSignature), bpm: change.bpm }));
    const document: NoteDocument = {
        bpm: decoded.bpm,
        timeSignature: decoded.timeSignature,
        ticks: decoded.ticks,
        notes,
        tempoChanges,
    };
    const tracks = buildTracks(document);
    const pitchCount = tracks.reduce((sum, track) => sum + track.events.reduce((inner, event) => inner + event.pitches.length, 0), 0);
    if (notes.length > pitchCount) diagnostics.push({ severity: 'info', code: 'unison-merged', message: (notes.length - pitchCount) + ' 个同拍同值的重复音高已合并' });
    const outputTicks = format === 'midi' ? midiTicksFor(document, decoded.ticks) : decoded.ticks;
    const text = format === 'staff'
        ? emitStaff(document, { title: String(raw.name ?? '') })
        : format === 'jianpu' ? emitJianpu(document) : emitMidi({ ...document, ticks: outputTicks });
    const score: RawScore = {
        name: raw.name ?? '未命名曲谱',
        author: raw.author ?? '未知作者',
        instrument: profile.name,
        description: raw.description ?? '无描述',
        type: format,
        bpm: decoded.bpm,
        time_signature: decoded.timeSignature,
        ticks: outputTicks,
        composer: raw.composer ?? '未知作曲者',
        arranger: raw.arranger ?? '未知编曲者',
        notes: text,
    };
    return {
        score,
        format,
        instrument: profile.name,
        summary: { keyIntervals: decoded.intervals.length, notes: pitchCount, tracks: tracks.length, tempoChanges: decoded.tempoChanges.length },
        diagnostics,
    };
}
