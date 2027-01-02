import { add, cmp, mul, frac, parseFraction, sub } from '../../model/fraction.ts';
import type { Fraction } from '../../model/fraction.ts';
import { beatToPosition, positionToBeat, sortTempoChanges } from '../notation.ts';
import type { Diagnostic, NoteDocument, ParsedPitchScore, PitchNote, TempoChange } from '../notation.ts';
import { LETTER_SEMITONES, MAJOR_SCALE } from '../syntax.ts';
import { buildTracks } from '../tracks.ts';

export interface JianpuContext {
    bpm?: number;
    timeSignature?: string;
    ticks?: number;
}

interface TrackState {
    name: string;
    cursor: Fraction;
    notes: PitchNote[];
    keySemitone: number;
    octave: number;
    lastEvent?: { notes: PitchNote[]; rest: boolean };
}

function parseKeySemitone(text: string): number {
    const value = text.trim();
    if (value.length < 1) throw new Error('调号写法错误');
    let accidental = 0;
    let letter = '';
    let index = 0;
    if (value[0] === '#' || value[0] === 'b') {
        accidental += value[0] === '#' ? 1 : -1;
        index += 1;
    }
    if (index >= value.length || !(value[index] in LETTER_SEMITONES)) throw new Error('调号写法错误');
    letter = value[index];
    index += 1;
    while (index < value.length) {
        if (value[index] === '#') accidental += 1;
        else if (value[index] === 'b') accidental -= 1;
        else throw new Error('调号写法错误');
        index += 1;
    }
    return (LETTER_SEMITONES[letter] + accidental + 12) % 12;
}

function parseDurationSuffix(text: string): Fraction {
    let index = 0;
    let halves = 0;
    let dots = 0;
    let explicit: Fraction | undefined;
    while (index < text.length) {
        const char = text[index];
        if (char === '_') {
            halves += 1;
            index += 1;
        } else if (char === '.') {
            dots += 1;
            index += 1;
        } else if (char === ':') {
            index += 1;
            const start = index;
            while (index < text.length && text[index] !== ':' && text[index] !== '_' && text[index] !== '.') index += 1;
            if (index === start) throw new Error('显式时值缺少拍数');
            explicit = parseFraction(text.slice(start, index));
        } else {
            throw new Error('无法识别的时值符号 ' + char);
        }
    }
    if (explicit !== undefined && (halves !== 0 || dots !== 0)) throw new Error('显式时值不能与减时线或附点叠加');
    if (explicit !== undefined) {
        if (cmp(explicit, frac(0)) <= 0) throw new Error('时值必须大于 0');
        return explicit;
    }
    let base = frac(1);
    for (let i = 0; i < halves; i += 1) base = mul(base, frac(1, 2));
    let multiplier = frac(1);
    for (let i = 1; i <= dots; i += 1) multiplier = add(multiplier, frac(1n, 1n << BigInt(i)));
    return mul(base, multiplier);
}

function readPitchSpec(token: string, track: TrackState): { rest: boolean; pitch: number; consumed: number } {
    let index = 0;
    let accidental = 0;
    while (token[index] === '#' || token[index] === 'b') {
        accidental += token[index] === '#' ? 1 : -1;
        index += 1;
    }
    if (index >= token.length) throw new Error('升降号后面应该是 1–7 的数字');
    const digit = token[index];
    if (!'01234567'.includes(digit)) throw new Error('升降号后面应该是 1–7 的数字');
    index += 1;
    let octaveShift = 0;
    while (token[index] === "'" || token[index] === ',') {
        octaveShift += token[index] === "'" ? 1 : -1;
        index += 1;
    }
    if (digit === '0') {
        if (accidental !== 0 || octaveShift !== 0) throw new Error('休止符不能带升降号或八度标记');
        return { rest: true, pitch: 0, consumed: index };
    }
    const degree = Number(digit);
    const pitch = 12 * (track.octave + 1) + track.keySemitone + MAJOR_SCALE[degree - 1] + accidental + octaveShift * 12;
    if (pitch < 0 || pitch > 127) throw new Error('音高超出 MIDI 范围');
    return { rest: false, pitch, consumed: index };
}

function isSpace(char: string): boolean {
    return char === ' ' || char === '\t' || char === '\r' || char === '\n';
}

function splitTokens(text: string): string[] {
    const result: string[] = [];
    let token = '';
    for (const char of text) {
        if (isSpace(char)) {
            if (token) result.push(token);
            token = '';
        } else {
            token += char;
        }
    }
    if (token) result.push(token);
    return result;
}

export function parseJianpu(lines: string[], context: JianpuContext = {}): ParsedPitchScore {
    const source = lines.join('\n');
    const timeSignature = context.timeSignature ?? '4/4';
    const ticks = Number(context.ticks ?? 480);
    let index = 0;
    let line = 1;
    let column = 1;
    const initialBpm = Number(context.bpm ?? 90);
    let defaultKeySemitone = 0;
    let defaultOctave = 4;
    const tempoChanges: TempoChange[] = [];
    const diagnostics: Diagnostic[] = [];
    const finishedTracks: TrackState[] = [];

    function makeTrack(name: string): TrackState {
        return { name, cursor: frac(0), notes: [], keySemitone: defaultKeySemitone, octave: defaultOctave };
    }

    let current = makeTrack('1');

    function fail(message: string): never {
        throw new Error(message + '（第 ' + line + ' 行第 ' + column + ' 列）');
    }

    function advance(): string {
        const char = source[index];
        index += 1;
        if (char === '\n') {
            line += 1;
            column = 1;
        } else {
            column += 1;
        }
        return char;
    }

    function skipSpaceAndComments(): void {
        while (index < source.length) {
            const char = source[index];
            if (isSpace(char)) {
                advance();
            } else if (char === '/' && source[index + 1] === '/') {
                while (index < source.length && source[index] !== '\n') advance();
            } else {
                break;
            }
        }
    }

    function emit(pitches: number[], duration: Fraction, rest: boolean): void {
        if (rest) {
            current.cursor = add(current.cursor, duration);
            current.lastEvent = { notes: [], rest: true };
            return;
        }
        const start = beatToPosition(current.cursor, timeSignature);
        const notation = { keyTonic: current.keySemitone, keyOctave: current.octave };
        const created = pitches.map((pitch) => ({ pitch, voice: current.name, start, duration, notation }));
        current.notes.push(...created);
        current.cursor = add(current.cursor, duration);
        current.lastEvent = { notes: created, rest: false };
    }

    function extendLast(): void {
        const event = current.lastEvent;
        if (!event) fail('延音线前面没有音符');
        for (const note of event.notes) note.duration = add(note.duration, frac(1));
        current.cursor = add(current.cursor, frac(1));
    }

    while (true) {
        skipSpaceAndComments();
        if (index >= source.length) break;
        const char = source[index];
        if (char === '|') {
            advance();
            continue;
        }
        if (char === '@') {
            let token = '@';
            advance();
            while (index < source.length && !isSpace(source[index]) && source[index] !== '|') token += advance();
            const equal = token.indexOf('=');
            if (equal < 0) fail('指令缺少等号');
            const name = token.slice(1, equal);
            const value = token.slice(equal + 1);
            if (name === 'bpm') {
                const bpm = Number(value);
                if (!Number.isFinite(bpm) || bpm <= 0) fail('非法 BPM');
                tempoChanges.push({ at: beatToPosition(current.cursor, timeSignature), bpm });
            } else if (name === 'key') {
                const semitone = parseKeySemitone(value);
                current.keySemitone = semitone;
                defaultKeySemitone = semitone;
            } else if (name === 'octave') {
                const octave = Number(value);
                if (!Number.isInteger(octave) || octave < -1 || octave > 8) fail('@octave 应为 -1 到 8 的整数');
                current.octave = octave;
                defaultOctave = octave;
            } else if (name === 'track') {
                if (!value) fail('@track 缺少轨道名');
                if (current.notes.length === 0 && cmp(current.cursor, frac(0)) === 0) {
                    current = makeTrack(value);
                } else {
                    finishedTracks.push(current);
                    current = makeTrack(value);
                }
            } else {
                fail('未知指令 @' + name);
            }
            continue;
        }
        if (char === '-') {
            advance();
            extendLast();
            continue;
        }
        if (char === '[') {
            advance();
            let inner = '';
            while (index < source.length && source[index] !== ']') inner += advance();
            if (index >= source.length) fail('和弦没有闭合');
            advance();
            let suffix = '';
            while (index < source.length && '_.:0123456789/'.includes(source[index])) suffix += advance();
            const duration = parseDurationSuffix(suffix);
            const parts = splitTokens(inner);
            if (parts.length === 0) fail('和弦不能为空');
            const pitches: number[] = [];
            for (const part of parts) {
                const spec = readPitchSpec(part, current);
                if (spec.rest) fail('和弦内不能包含休止符');
                if (spec.consumed !== part.length) fail('和弦内不能写时值标记');
                pitches.push(spec.pitch);
            }
            emit(pitches, duration, false);
            continue;
        }
        if (char === '{') {
            advance();
            let inner = '';
            while (index < source.length && source[index] !== '}') {
                if (source[index] === '{') fail('不支持嵌套三连音');
                inner += advance();
            }
            if (index >= source.length) fail('三连音没有闭合');
            advance();
            const parts = splitTokens(inner);
            if (parts.length === 0) fail('三连音不能为空');
            for (const part of parts) {
                const spec = readPitchSpec(part, current);
                const base = parseDurationSuffix(part.slice(spec.consumed));
                const duration = mul(base, frac(2, 3));
                if (spec.rest) emit([], duration, true);
                else emit([spec.pitch], duration, false);
            }
            continue;
        }
        if (char === ']' || char === '}') fail('无法识别的符号 ' + char);
        let token = '';
        while (index < source.length) {
            const currentChar = source[index];
            if (isSpace(currentChar) || currentChar === '|' || currentChar === '[' || currentChar === ']' ||
                currentChar === '{' || currentChar === '}' || currentChar === '-' || currentChar === '@') break;
            token += advance();
        }
        if (!token) fail('无法识别的符号 ' + char);
        if (token.startsWith('1=')) {
            const semitone = parseKeySemitone(token.slice(2));
            current.keySemitone = semitone;
            defaultKeySemitone = semitone;
            continue;
        }
        const spec = readPitchSpec(token, current);
        const duration = parseDurationSuffix(token.slice(spec.consumed));
        if (spec.rest) emit([], duration, true);
        else emit([spec.pitch], duration, false);
    }

    if (current.notes.length > 0) finishedTracks.push(current);
    const notes = finishedTracks.flatMap((track) => track.notes).sort((a, b) => {
        const byBeat = cmp(positionToBeat(a.start, timeSignature), positionToBeat(b.start, timeSignature));
        return byBeat !== 0 ? byBeat : a.voice.localeCompare(b.voice) || a.pitch - b.pitch;
    });
    const document: NoteDocument = {
        bpm: initialBpm,
        timeSignature,
        ticks,
        notes,
        tempoChanges: sortTempoChanges(tempoChanges, timeSignature),
        notation: { keyTonic: defaultKeySemitone, keyOctave: defaultOctave },
    };
    return { document, diagnostics };
}

const JIANPU_SPELLING: ReadonlyArray<readonly [number, number]> = [
    [1, 0], [1, 1], [2, 0], [2, 1], [3, 0], [4, 0],
    [4, 1], [5, 0], [5, 1], [6, 0], [6, 1], [7, 0],
];

function jianpuPitchName(pitch: number): string {
    const pc = ((pitch % 12) + 12) % 12;
    const [degree, accidental] = JIANPU_SPELLING[pc];
    const natural = MAJOR_SCALE[degree - 1];
    const shift = (pitch - 60 - natural - accidental) / 12;
    const marks = shift > 0 ? "'".repeat(shift) : ','.repeat(-shift);
    return (accidental === 1 ? '#' : '') + degree + marks;
}

function jianpuNumber(value: Fraction): string {
    return value.d === 1n ? String(value.n) : value.n + '/' + value.d;
}

function wrapJianpuTokens(tokens: string[], limit = 110): string[] {
    const lines: string[] = [];
    let line = '';
    for (const token of tokens) {
        if (line && line.length + 1 + token.length > limit) {
            lines.push(line);
            line = token;
        } else {
            line = line ? line + ' ' + token : token;
        }
    }
    if (line) lines.push(line);
    return lines;
}

/** 把音高文档导出为简谱文本；固定 C 调、无点 1 为 C4，所有音符与休止写显式拍数。 */
export function emitJianpu(document: NoteDocument): string[] {
    const lines = ['@key=C', '@octave=4', '@bpm=' + document.bpm];
    const tempos = sortTempoChanges(document.tempoChanges, document.timeSignature);
    if (tempos.length > 0) {
        lines.push('@track=速度');
        let cursor = frac(0);
        for (const change of tempos) {
            const beat = change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature);
            if (cmp(beat, cursor) > 0) {
                lines.push('0:' + jianpuNumber(sub(beat, cursor)));
                cursor = beat;
            }
            lines.push('@bpm=' + change.bpm);
        }
    }
    const tracks = buildTracks(document);
    tracks.forEach((track, index) => {
        lines.push('@track=声部' + (index + 1));
        const tokens: string[] = [];
        let cursor = frac(0);
        for (const event of track.events) {
            if (cmp(event.start, cursor) > 0) tokens.push('0:' + jianpuNumber(sub(event.start, cursor)));
            const body = event.pitches.length === 1
                ? jianpuPitchName(event.pitches[0])
                : '[' + event.pitches.map(jianpuPitchName).join(' ') + ']';
            tokens.push(body + ':' + jianpuNumber(event.duration));
            cursor = add(event.start, event.duration);
        }
        lines.push(...wrapJianpuTokens(tokens));
    });
    return lines;
}
