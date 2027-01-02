import { add, cmp, div, frac, fractionFromNumber, fractionToNumber, mul, sub } from '../model/fraction.ts';
import type { Fraction } from '../model/fraction.ts';
import { keySheetSerialization, parseMusicSheet } from './parse.ts';
import type { KeyboardNote } from './parse.ts';
import { scoreInfoFromRaw } from '../model/raw.ts';
import type { RawScore, ScoreInfo } from '../model/raw.ts';
import type { KeyEvent, KeySequence } from '../model/key-sequence.ts';

const LEGACY_KEY_GAP_MS = 30;

export interface LegacyKeyInterval {
    key: string;
    start: Fraction;
    end: Fraction;
}

export interface LegacyTempoMark {
    at: Fraction;
    bpm: number;
}

export interface LegacyDecoded {
    bpm: number;
    timeSignature: string;
    ticks: number;
    end: Fraction;
    intervals: LegacyKeyInterval[];
    tempoChanges: LegacyTempoMark[];
}

type LegacyAction =
    | { at: Fraction; kind: 'down' | 'up'; keys: string }
    | { at: Fraction; kind: 'tempo'; bpm: number };

function legacyTempoPoints(bpm: number, changes: LegacyTempoMark[]): Array<{ beat: Fraction; bpm: number }> {
    const points = [{ beat: frac(0), bpm }];
    const ordered = changes.map((change, index) => ({ change, index }))
        .sort((a, b) => cmp(a.change.at, b.change.at) || a.index - b.index)
        .map((item) => item.change);
    for (const change of ordered) {
        const last = points[points.length - 1];
        if (cmp(change.at, last.beat) === 0) last.bpm = change.bpm;
        else if (cmp(change.at, last.beat) > 0) points.push({ beat: change.at, bpm: change.bpm });
    }
    return points;
}

function legacyBeatToMs(beat: Fraction, points: Array<{ beat: Fraction; bpm: number }>): number {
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

function scheduleLegacyIntervals(intervals: LegacyKeyInterval[], bpm: number, tempoChanges: LegacyTempoMark[] = []): KeySequence {
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('非法 BPM ' + bpm);
    for (const change of tempoChanges) {
        if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error('非法 BPM ' + change.bpm);
    }
    const points = legacyTempoPoints(bpm, tempoChanges);
    const intervalsByKey = new Map<string, Array<{ start: number; end: number }>>();
    for (const interval of intervals) {
        const start = legacyBeatToMs(interval.start, points);
        const end = Math.max(start, legacyBeatToMs(interval.end, points));
        const list = intervalsByKey.get(interval.key) ?? [];
        list.push({ start, end });
        intervalsByKey.set(interval.key, list);
    }
    const timed: Array<{ atMs: number; kind: 'down' | 'up'; key: string; seq: number }> = [];
    let seq = 0;
    for (const key of Array.from(intervalsByKey.keys()).sort()) {
        const list = intervalsByKey.get(key)!;
        list.sort((a, b) => a.start - b.start || a.end - b.end);
        const unique = list.filter((item, index) => index === 0 || item.start !== list[index - 1].start || item.end !== list[index - 1].end);
        const merged: Array<{ start: number; end: number }> = [];
        for (const item of unique) {
            const last = merged[merged.length - 1];
            if (last && item.start < last.end) {
                last.end = Math.max(last.end, item.end);
            } else {
                merged.push({ ...item });
            }
        }
        for (let i = 0; i < merged.length - 1; i += 1) {
            merged[i].end = Math.max(merged[i].start, merged[i].end - LEGACY_KEY_GAP_MS);
        }
        for (const item of merged) {
            timed.push({ atMs: item.start, kind: 'down', key, seq: seq += 1 });
            timed.push({ atMs: item.end, kind: 'up', key, seq: seq += 1 });
        }
    }
    timed.sort((a, b) => a.atMs - b.atMs || a.seq - b.seq);
    const events: KeyEvent[] = timed.map((action) => ({ atMs: action.atMs, kind: action.kind, key: action.key }));
    const durationMs = events.length === 0 ? 0 : events[events.length - 1].atMs;
    return { events, durationMs };
}

function sortActions(actions: LegacyAction[]): LegacyAction[] {
    return actions.map((action, seq) => ({ action, seq }))
        .sort((a, b) => cmp(a.action.at, b.action.at) || a.seq - b.seq)
        .map((item) => item.action);
}

function finishIntervals(actions: LegacyAction[], end: Fraction): { intervals: LegacyKeyInterval[]; tempoChanges: LegacyTempoMark[] } {
    const pending = new Map<string, Fraction>();
    const intervals: LegacyKeyInterval[] = [];
    const tempoChanges: LegacyTempoMark[] = [];
    for (const action of sortActions(actions)) {
        if (action.kind === 'tempo') {
            tempoChanges.push({ at: action.at, bpm: action.bpm });
            continue;
        }
        for (const key of action.keys) {
            if (action.kind === 'down') {
                if (!pending.has(key)) pending.set(key, action.at);
                continue;
            }
            const start = pending.get(key);
            if (start === undefined) continue;
            pending.delete(key);
            intervals.push({ key, start, end: cmp(action.at, start) >= 0 ? action.at : start });
        }
    }
    for (const [key, start] of pending) {
        intervals.push({ key, start, end: cmp(end, start) >= 0 ? end : start });
    }
    return { intervals, tempoChanges };
}

function finishActions(actions: LegacyAction[], info: ScoreInfo, end: Fraction): KeySequence {
    const { intervals, tempoChanges } = finishIntervals(actions, end);
    return scheduleLegacyIntervals(intervals, info.bpm, tempoChanges);
}

function yuanqinActions(raw: RawScore, info: ScoreInfo): { actions: LegacyAction[]; end: Fraction } {
    if (typeof raw.notes !== 'string') throw new Error('yuanqin notes 必须是字符串');
    const symbol = BigInt(parseInt(info.timeSignature.split('/')[1], 10));
    const notes = parseMusicSheet(raw.notes.replace(/[\n]/g, ''));
    const actions: LegacyAction[] = [];
    let at = frac(0);
    let i = 0;
    const remainingOrnaments = (index: number): number => {
        let count = 0;
        let j = index + 1;
        while (j < notes.length && notes[j].spl === '#') { count += 1; j += 1; }
        return count;
    };
    const ornamented = (base: Fraction, index: number): Fraction => {
        const count = remainingOrnaments(index);
        if (count === 0) return base;
        const used = frac(BigInt(count), 16n);
        return cmp(used, base) < 0 ? sub(base, used) : base;
    };
    const play = (keys: string, duration: Fraction): void => {
        if (keys !== '@') {
            actions.push({ at, kind: 'down', keys });
            actions.push({ at: add(at, duration), kind: 'up', keys });
        }
        at = add(at, duration);
    };
    while (i < notes.length) {
        const note = notes[i];
        const spl = String(note.spl);
        if (spl === '%') {
            const bpm = Number(note.type);
            if (!Number.isFinite(bpm) || bpm <= 0) throw new Error(`非法 BPM 标记 ${note.type}`);
            actions.push({ at, kind: 'tempo', bpm });
            i += 1;
            continue;
        }
        if (spl === '^' || spl === '&') {
            if (note.note !== '@') actions.push({ at, kind: spl === '^' ? 'down' : 'up', keys: note.note });
            i += 1;
            continue;
        }
        if (spl === '#') { play(note.note, frac(1, 16n)); i += 1; continue; }
        if (/\.[36$]/.test(spl)) {
            const group = [];
            while (i < notes.length) {
                group.push(notes[i]);
                const current = String(notes[i].spl);
                i += 1;
                if (current.includes('$')) break;
                if (!/\.[36]/.test(current)) throw new Error('连音组缺少结束标记');
            }
            const final = group[group.length - 1];
            if (!String(final.spl).includes('$')) throw new Error('连音组未闭合');
            const base = frac(symbol, BigInt(parseInt(String(final.type), 10)));
            const weights = group.map((token) => frac(1, BigInt(parseInt(String(token.spl).split('.')[0], 10))));
            const total = weights.reduce(add, frac(0));
            for (let g = 0; g < group.length; g += 1) {
                let duration = mul(base, div(weights[g], total));
                if (g === group.length - 1) duration = ornamented(duration, i - 1);
                play(group[g].note, duration);
            }
            continue;
        }
        const type = parseInt(String(note.type), 10);
        if (!Number.isFinite(type)) throw new Error(`非法音符类型 ${note.type}`);
        if (spl !== 'none' && spl !== '*') throw new Error(`未支持的特殊音符 ${spl}`);
        let duration = frac(symbol, BigInt(type));
        if (spl === '*') duration = mul(duration, frac(3, 2));
        play(note.note, ornamented(duration, i));
        i += 1;
    }
    return { actions, end: at };
}

function convertYuanqin(raw: RawScore, info: ScoreInfo): KeySequence {
    const { actions, end } = yuanqinActions(raw, info);
    return finishActions(actions, info, end);
}

function midiActions(raw: RawScore, info: ScoreInfo): { actions: LegacyAction[]; end: Fraction } {
    if (typeof raw.notes !== 'string') throw new Error('midi notes 必须是字符串');
    if (!Number.isFinite(info.ticks) || info.ticks <= 0) throw new Error('非法 ticks');
    const actions: LegacyAction[] = [];
    let elapsed = 0n;
    for (const rawEvent of raw.notes.split('|')) {
        const event = rawEvent.trim();
        if (!event) continue;
        if (event[0] === '*') {
            const bpm = Number(event.slice(1));
            if (!Number.isFinite(bpm) || bpm <= 0) throw new Error(`非法变速 ${event}`);
            actions.push({ at: frac(elapsed, BigInt(info.ticks)), kind: 'tempo', bpm });
            continue;
        }
        const match = event.match(/^([A-Z])([A-Z@]+)(\d+)$/);
        if (!match) throw new Error(`非法 MIDI 事件 ${event}`);
        if (match[1] !== 'D' && match[1] !== 'U') throw new Error(`非法 MIDI 状态 ${match[1]}`);
        elapsed += BigInt(match[3]);
        if (match[2] !== '@') {
            actions.push({
                at: frac(elapsed, BigInt(info.ticks)),
                kind: match[1] === 'D' ? 'down' : 'up',
                keys: match[2],
            });
        }
    }
    return { actions, end: frac(elapsed, BigInt(info.ticks)) };
}

function convertMidi(raw: RawScore, info: ScoreInfo): KeySequence {
    const { actions, end } = midiActions(raw, info);
    return finishActions(actions, info, end);
}

/** 把旧 yuanqin、旧 midi 或旧 keyboard 解码为绝对拍位的按键区间与变速点；反推记谱和旧播放共用它。 */
export function decodeLegacyScore(raw: RawScore): LegacyDecoded {
    const info = scoreInfoFromRaw(raw);
    if (raw.notes === undefined) throw new Error('缺少 notes');
    if (typeof raw.notes !== 'string') throw new Error('旧谱 notes 必须是字符串');
    if (raw.notes.trim() === '') throw new Error('notes 不能为空');
    if (!Number.isFinite(info.bpm) || info.bpm <= 0) throw new Error('非法 BPM ' + info.bpm);
    if (info.type !== 'yuanqin' && info.type !== 'midi' && info.type !== 'keyboard') throw new Error('只支持旧 yuanqin、旧 midi 与 keyboard，收到 ' + info.type);
    let end: Fraction;
    let intervals: LegacyKeyInterval[];
    let tempoChanges: LegacyTempoMark[];
    if (info.type === 'keyboard') {
        ({ intervals, end } = keyboardIntervals(raw));
        tempoChanges = [];
    } else {
        const source = info.type === 'yuanqin' ? yuanqinActions(raw, info) : midiActions(raw, info);
        ({ intervals, tempoChanges } = finishIntervals(source.actions, source.end));
        end = source.end;
    }
    for (const change of tempoChanges) {
        if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error('非法 BPM ' + change.bpm);
    }
    return { bpm: info.bpm, timeSignature: info.timeSignature, ticks: info.ticks, end, intervals, tempoChanges };
}

function keyboardIntervals(raw: RawScore): { intervals: LegacyKeyInterval[]; end: Fraction } {
    if (typeof raw.notes !== 'string') throw new Error('keyboard notes 必须是字符串');
    const bars = keySheetSerialization(raw.notes);
    const intervals: LegacyKeyInterval[] = [];
    bars.forEach((bar, barIndex) => {
        const barStart = frac(BigInt(barIndex) * 4n);
        for (const note of bar.slice(1) as KeyboardNote[]) {
            const start = add(barStart, fractionFromNumber(note.offset));
            intervals.push({ key: note.key, start, end: add(start, fractionFromNumber(note.time)) });
        }
    });
    let end = frac(0);
    for (const interval of intervals) if (cmp(interval.end, end) > 0) end = interval.end;
    return { intervals, end };
}

function convertKeyboard(raw: RawScore, info: ScoreInfo): KeySequence {
    const { intervals } = keyboardIntervals(raw);
    return scheduleLegacyIntervals(intervals, info.bpm);
}

export function convertScore(raw: RawScore): KeySequence {
    const info = scoreInfoFromRaw(raw);
    if (raw.notes === undefined) throw new Error('缺少 notes');
    if (typeof raw.notes === 'string' && raw.notes.trim() === '') throw new Error('notes 不能为空');
    if (info.type === 'yuanqin') return convertYuanqin(raw, info);
    if (info.type === 'midi') return convertMidi(raw, info);
    if (info.type === 'keyboard') return convertKeyboard(raw, info);
    throw new Error(`未知乐谱类型 ${info.type}`);
}
