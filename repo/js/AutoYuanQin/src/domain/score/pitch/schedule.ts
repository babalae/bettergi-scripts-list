import { add, cmp, frac, fractionToNumber, sub } from '../model/fraction.ts';
import type { Fraction } from '../model/fraction.ts';
import { positionToBeat, sortTempoChanges } from './notation.ts';
import type { Diagnostic, NoteDocument } from './notation.ts';
import type { FittedNote } from './fit.ts';
import type { KeySequence } from '../model/key-sequence.ts';

const KEY_GAP_MS = 30;

interface KeyRange {
    key: string;
    start: Fraction;
    end: Fraction;
}

interface TempoPoint {
    beat: Fraction;
    bpm: number;
}

function tempoPoints(bpm: number, changes: Array<{ beat: Fraction; bpm: number }>): TempoPoint[] {
    const points = [{ beat: frac(0), bpm }];
    for (const change of changes) {
        const last = points[points.length - 1];
        if (cmp(change.beat, last.beat) === 0) last.bpm = change.bpm;
        else if (cmp(change.beat, last.beat) > 0) points.push({ beat: change.beat, bpm: change.bpm });
    }
    return points;
}

function beatToMs(beat: Fraction, points: TempoPoint[]): number {
    let ms = 0;
    let from = frac(0);
    let bpm = points[0].bpm;
    for (let i = 1; i < points.length; i += 1) {
        const boundary = points[i].beat;
        if (cmp(beat, boundary) <= 0) break;
        ms += fractionToNumber(sub(boundary, from)) * 60000 / bpm;
        from = boundary;
        bpm = points[i].bpm;
    }
    ms += fractionToNumber(sub(beat, from)) * 60000 / bpm;
    return ms;
}

function buildPitchEvents(intervals: KeyRange[], bpm: number, tempoChanges: Array<{ beat: Fraction; bpm: number }>): { sequence: KeySequence; diagnostics: Diagnostic[] } {
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('非法 BPM ' + bpm);
    for (const change of tempoChanges) {
        if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error('非法 BPM ' + change.bpm);
    }
    const points = tempoPoints(bpm, tempoChanges);
    const byKey = new Map<string, Array<{ start: number; end: number }>>();
    for (const interval of intervals) {
        const start = beatToMs(interval.start, points);
        const end = Math.max(start, beatToMs(interval.end, points));
        const list = byKey.get(interval.key) ?? [];
        list.push({ start, end });
        byKey.set(interval.key, list);
    }
    const diagnostics: Diagnostic[] = [];
    const timed: Array<{ atMs: number; kind: 'down' | 'up'; key: string; seq: number }> = [];
    let seq = 0;
    let overlapMerged = 0;
    let retriggers = 0;
    for (const key of Array.from(byKey.keys()).sort()) {
        const list = byKey.get(key)!;
        list.sort((a, b) => a.start - b.start || a.end - b.end);
        const unique = list.filter((item, index) => index === 0 || item.start !== list[index - 1].start || item.end !== list[index - 1].end);
        const merged: Array<{ start: number; end: number }> = [];
        for (const item of unique) {
            const last = merged[merged.length - 1];
            if (last && item.start < last.end) {
                overlapMerged += 1;
                last.end = Math.max(last.end, item.end);
            } else {
                merged.push({ ...item });
            }
        }
        for (let i = 0; i < merged.length - 1; i += 1) {
            merged[i].end = Math.max(merged[i].start, merged[i].end - KEY_GAP_MS);
        }
        for (let i = 0; i < merged.length - 1; i += 1) {
            if (merged[i + 1].start - merged[i].end < KEY_GAP_MS) retriggers += 1;
        }
        for (const item of merged) {
            timed.push({ atMs: item.start, kind: 'down', key, seq: seq += 1 });
            timed.push({ atMs: item.end, kind: 'up', key, seq: seq += 1 });
        }
    }
    timed.sort((a, b) => a.atMs - b.atMs || a.seq - b.seq);
    const events = timed.map((action) => ({ atMs: action.atMs, kind: action.kind, key: action.key }));
    if (overlapMerged > 0) {
        diagnostics.push({ severity: 'warning', code: 'key-overlap', message: overlapMerged + ' 处同键重叠已合并为一次连续按键' });
    }
    if (retriggers > 0) {
        diagnostics.push({ severity: 'warning', code: 'key-retrigger', message: retriggers + ' 处同键重按间隔不足 ' + KEY_GAP_MS + 'ms' });
    }
    const durationMs = events.length === 0 ? 0 : events[events.length - 1].atMs;
    return { sequence: { events, durationMs }, diagnostics };
}

export function scheduleKeys(notes: FittedNote[], document: NoteDocument): { sequence: KeySequence; diagnostics: Diagnostic[] } {
    const tempoChanges = sortTempoChanges(document.tempoChanges, document.timeSignature)
        .map((change) => ({ beat: change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature), bpm: change.bpm }));
    const intervals = notes.map((note) => {
        const start = note.absoluteBeat ?? positionToBeat(note.start, document.timeSignature);
        return { key: note.key, start, end: add(start, note.duration) };
    });
    return buildPitchEvents(intervals, document.bpm, tempoChanges);
}
