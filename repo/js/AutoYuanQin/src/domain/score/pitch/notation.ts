/** 新版音高谱的记谱模型与位置、拍号、变速工具。 */
import { add, cmp, frac, fractionText, mul, sub } from '../model/fraction.ts';
import type { Fraction } from '../model/fraction.ts';

/** 小节和拍位均从 1 开始；拍是四分音符单位，一拍为 1。 */
export interface ScorePosition {
    bar: number;
    beat: Fraction;
}

export interface PitchNote {
    pitch: number;
    voice: string;
    start: ScorePosition;
    duration: Fraction;
    /** 谱面存在拍号变化时记录相对全曲起点的绝对拍位，调度与和弦分组优先使用。 */
    absoluteBeat?: Fraction;
    notation?: { keyTonic: number; keyOctave: number };
}

export interface TempoChange {
    at: ScorePosition;
    absoluteBeat?: Fraction;
    bpm: number;
}

export interface NoteDocument {
    bpm: number;
    timeSignature: string;
    ticks: number;
    notes: PitchNote[];
    tempoChanges: TempoChange[];
    notation?: { keyTonic: number; keyOctave: number };
}

export type DiagnosticSeverity = 'warning' | 'error';

export interface Diagnostic {
    severity: DiagnosticSeverity;
    code: string;
    message: string;
    line?: number;
    column?: number;
    at?: ScorePosition;
}

export interface ParsedPitchScore {
    document: NoteDocument;
    diagnostics: Diagnostic[];
}

export function parseTimeSignature(text: string): { numerator: number; denominator: number; barBeats: Fraction } {
    const parts = text.trim().split('/');
    if (parts.length !== 2) throw new Error('非法拍号 ' + text);
    const numerator = Number(parts[0]);
    const denominator = Number(parts[1]);
    if (!Number.isInteger(numerator) || !Number.isInteger(denominator) || numerator <= 0 || denominator <= 0) throw new Error('非法拍号 ' + text);
    return { numerator, denominator, barBeats: frac(4 * numerator, denominator) };
}

export function positionToBeat(position: ScorePosition, timeSignature: string): Fraction {
    if (!Number.isInteger(position.bar) || position.bar < 1) throw new Error('非法小节 ' + position.bar);
    const barBeats = parseTimeSignature(timeSignature).barBeats;
    const offset = sub(position.beat, frac(1));
    if (cmp(offset, frac(0)) < 0) throw new Error('拍位不能小于 1');
    return add(mul(frac(position.bar - 1), barBeats), offset);
}

export function beatToPosition(beat: Fraction, timeSignature: string): ScorePosition {
    if (cmp(beat, frac(0)) < 0) throw new Error('绝对拍位不能小于 0');
    const barBeats = parseTimeSignature(timeSignature).barBeats;
    const barIndex = floorDiv(beat.n * barBeats.d, beat.d * barBeats.n);
    const inBar = sub(beat, mul(frac(barIndex), barBeats));
    return { bar: Number(barIndex) + 1, beat: add(inBar, frac(1)) };
}

export function positionKey(position: ScorePosition, duration?: Fraction): string {
    return position.bar + ':' + fractionText(position.beat) + (duration ? ':' + fractionText(duration) : '');
}

export function sortTempoChanges(changes: TempoChange[], timeSignature: string): TempoChange[] {
    return changes
        .map((change, seq) => ({ change, seq, beat: change.absoluteBeat ?? positionToBeat(change.at, timeSignature) }))
        .sort((a, b) => cmp(a.beat, b.beat) || a.seq - b.seq)
        .map((item) => item.change);
}

function floorDiv(n: bigint, d: bigint): bigint {
    if (d <= 0n) throw new Error('分母必须为正');
    if (n >= 0n) return n / d;
    return -((-n + d - 1n) / d);
}
