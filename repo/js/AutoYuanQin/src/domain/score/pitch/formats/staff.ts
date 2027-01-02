import { add, cmp, div, frac, mul, parseFraction, sub } from '../../model/fraction.ts';
import type { Fraction } from '../../model/fraction.ts';
import { parseTimeSignature, positionToBeat, sortTempoChanges } from '../notation.ts';
import type { Diagnostic, NoteDocument, ParsedPitchScore, PitchNote, ScorePosition, TempoChange } from '../notation.ts';
import { STAFF_OCTAVE_BASE, LETTER_SEMITONES, MAJOR_KEY_SIGNATURES, MODE_TO_MAJOR } from '../syntax.ts';
import { buildTracks } from '../tracks.ts';

export interface StaffContext {
    bpm?: number;
    timeSignature?: string;
    ticks?: number;
}

interface StaffPitch {
    pitch: number;
    letter: string;
    octave: number;
}

interface PendingGrace {
    pitches: StaffPitch[];
    weight: Fraction;
}

interface VoiceEvent {
    notes: PitchNote[];
    rest: boolean;
    tied: boolean;
}

interface VoiceState {
    name: string;
    cursor: Fraction;
    notes: PitchNote[];
    keySignature: Record<string, number>;
    accidentals: Record<string, number>;
    pendingGraces: PendingGrace[];
    pendingDecorations: string[];
    tuplet?: { remaining: number; factor: Fraction };
    lastEvent?: VoiceEvent;
    slurDepth: number;
}

interface MeterSegment {
    startBeat: Fraction;
    timeSignature: string;
    barBeats: Fraction;
    startBar: number;
}

/** 装饰音型按三十二分音符（1/8 拍）为基本步长，连音或短音符按实际时值自动收紧。 */
const ORNAMENT_STEP = frac(1, 8);
/** 装饰音组占主音时值的一半，主音保留另一半并后移，与 abcjs 的演奏处理一致。 */
const GRACE_HALF = frac(1, 2);

const DECORATION_NAMES: Record<string, string> = {
    arpeggio: 'arpeggio', arp: 'arpeggio',
    trill: 'trill', tr: 'trill',
    mordent: 'mordent', lowermordent: 'mordent',
    pralltriller: 'pralltriller', uppermordent: 'pralltriller',
    turn: 'turn',
    staccato: 'staccato', staccatissimo: 'staccatissimo',
    tenuto: 'tenuto',
};

const DYNAMIC_NAMES = new Set(['p', 'pp', 'ppp', 'pppp', 'mp', 'mf', 'f', 'ff', 'fff', 'ffff', 'sf', 'sfz', 'fp', 'sforzando', 'piano', 'forte', 'accent', 'marcato', 'strongaccent']);

function isSpace(char: string): boolean {
    return char === ' ' || char === '\t' || char === '\r' || char === '\n';
}

function isDigit(char: string | undefined): boolean {
    return char !== undefined && char >= '0' && char <= '9';
}

function isAsciiLetter(char: string): boolean {
    return (char >= 'A' && char <= 'Z') || (char >= 'a' && char <= 'z');
}

function keySignatureFromMap(signature: string[]): Record<string, number> {
    const result: Record<string, number> = {};
    for (const item of signature) {
        result[item[0]] = item[1] === '#' ? 1 : -1;
    }
    return result;
}

const LETTER_ORDER = 'CDEFGAB';
const MODE_RELATIVE_LETTER_STEPS: Record<string, number> = {
    major: 0, ionian: 0,
    dorian: -1,
    phrygian: -2,
    lydian: -3,
    mixolydian: -4,
    minor: -5, min: -5, aeolian: -5,
    locrian: -6,
};
const STAFF_MODE_MAP: Record<string, string> = {
    '': 'major', maj: 'major', major: 'major', ion: 'ionian', ionian: 'ionian',
    m: 'minor', min: 'minor', minor: 'minor', aeo: 'aeolian', aeolian: 'aeolian',
    dor: 'dorian', dorian: 'dorian', phr: 'phrygian', phrygian: 'phrygian',
    lyd: 'lydian', lydian: 'lydian', mix: 'mixolydian', mixolydian: 'mixolydian',
    loc: 'locrian', locrian: 'locrian',
};

function parseStaffKey(value: string): Record<string, number> {
    const tokens = value.trim().split(/\s+/);
    const token = tokens[0];
    if (!token || token.toLowerCase() === 'none') return {};
    let index = 0;
    const letter = token[index]?.toUpperCase();
    if (!letter || !(letter in LETTER_SEMITONES)) throw new Error('调号写法错误 ' + value);
    index += 1;
    let accidental = 0;
    while (index < token.length && (token[index] === '#' || token[index] === 'b')) {
        accidental += token[index] === '#' ? 1 : -1;
        index += 1;
    }
    let modeText = token.slice(index).toLowerCase();
    if (!modeText) {
        const spaced = tokens[1]?.toLowerCase() ?? '';
        if (spaced && STAFF_MODE_MAP[spaced]) modeText = spaced;
    }
    const mode = STAFF_MODE_MAP[modeText];
    if (!mode) throw new Error('不支持的调式 ' + modeText);
    const tonic = ((LETTER_SEMITONES[letter] + accidental) % 12 + 12) % 12;
    const relativeLetter = LETTER_ORDER[(LETTER_ORDER.indexOf(letter) + MODE_RELATIVE_LETTER_STEPS[mode] + 7) % 7];
    let relativeAccidental = ((tonic + MODE_TO_MAJOR[mode]) % 12 + 12) % 12 - LETTER_SEMITONES[relativeLetter];
    if (relativeAccidental > 5) relativeAccidental -= 12;
    if (relativeAccidental < -6) relativeAccidental += 12;
    const relativeMajor = relativeLetter + (relativeAccidental > 0 ? '#'.repeat(relativeAccidental) : 'b'.repeat(-relativeAccidental));
    const signature = MAJOR_KEY_SIGNATURES[relativeMajor];
    if (!signature) throw new Error('不支持的调号 ' + value);
    return keySignatureFromMap(signature);
}

function parseTempo(value: string): number {
    const equal = value.lastIndexOf('=');
    const text = equal >= 0 ? value.slice(equal + 1).trim() : value.trim();
    const bpm = parseFloat(text);
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('非法 BPM ' + value);
    return bpm;
}

function readMultiplier(text: string, start: number): { value: Fraction; next: number } {
    let index = start;
    let numeratorText = '';
    while (isDigit(text[index])) numeratorText += text[index++];
    let slashes = 0;
    while (text[index] === '/') {
        slashes += 1;
        index += 1;
    }
    let denominator = 1;
    if (slashes === 1) {
        let denominatorText = '';
        while (isDigit(text[index])) denominatorText += text[index++];
        denominator = denominatorText ? Number(denominatorText) : 2;
    } else if (slashes > 1) {
        denominator = 2 ** slashes;
    }
    const numerator = numeratorText ? Number(numeratorText) : 1;
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) throw new Error('非法时值');
    const value = frac(numerator, denominator);
    if (cmp(value, frac(0)) <= 0) throw new Error('时值必须大于 0');
    return { value, next: index };
}

function normalizeMeter(value: string): string {
    const token = value.trim().split(' ')[0];
    if (token === 'C') return '4/4';
    if (token === 'C|') return '2/2';
    return token;
}

const TUPLET_DEFAULT_Q: Record<number, number> = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 8: 3, 9: 8 };

function defaultTupletQ(count: number): number {
    const known = TUPLET_DEFAULT_Q[count];
    if (known !== undefined) return known;
    let q = 1;
    while (q * 2 < count) q *= 2;
    return q;
}

export function parseStaff(lines: string[], context: StaffContext = {}): ParsedPitchScore {
    let timeSignature = context.timeSignature ?? '4/4';
    let unitLength = frac(1, 4);
    const initialBpm = Number(context.bpm ?? 120);
    const ticks = Number(context.ticks ?? 480);
    let defaultKeySignature: Record<string, number> = {};
    const voices = new Map<string, VoiceState>();
    const tempoChanges: TempoChange[] = [];
    const diagnostics: Diagnostic[] = [];
    const meters: MeterSegment[] = [{ startBeat: frac(0), timeSignature, barBeats: parseTimeSignature(timeSignature).barBeats, startBar: 1 }];
    let musicStarted = false;

    function warn(code: string, message: string, line: number, column: number): void {
        diagnostics.push({ severity: 'warning', code, message, line, column });
    }

    function makeVoice(name: string): VoiceState {
        return {
            name, cursor: frac(0), notes: [], keySignature: { ...defaultKeySignature }, accidentals: {},
            pendingGraces: [], pendingDecorations: [], slurDepth: 0,
        };
    }

    function ensureVoice(name: string): VoiceState {
        let voice = voices.get(name);
        if (!voice) {
            voice = makeVoice(name);
            voices.set(name, voice);
        }
        return voice;
    }

    let currentVoice = ensureVoice('1');

    function unitBeats(): Fraction {
        return mul(frac(4), unitLength);
    }

    function positionFor(beat: Fraction): ScorePosition {
        let segment = meters[0];
        for (const candidate of meters) {
            if (cmp(candidate.startBeat, beat) <= 0) segment = candidate;
            else break;
        }
        const delta = sub(beat, segment.startBeat);
        const barOffset = (delta.n * segment.barBeats.d) / (delta.d * segment.barBeats.n);
        const inBar = sub(delta, mul(frac(barOffset), segment.barBeats));
        return { bar: segment.startBar + Number(barOffset), beat: add(inBar, frac(1)) };
    }

    function addMeterSegment(beat: Fraction, meter: string): void {
        const barBeats = parseTimeSignature(meter).barBeats;
        if (cmp(beat, frac(0)) === 0) {
            meters.length = 0;
            meters.push({ startBeat: frac(0), timeSignature: meter, barBeats, startBar: 1 });
            return;
        }
        const last = meters[meters.length - 1];
        if (cmp(beat, last.startBeat) === 0) {
            last.timeSignature = meter;
            last.barBeats = barBeats;
            return;
        }
        const position = positionFor(beat);
        meters.push({ startBeat: beat, timeSignature: meter, barBeats, startBar: position.bar });
    }

    function setTempo(bpm: number): void {
        tempoChanges.push({ at: { bar: 1, beat: frac(1) }, absoluteBeat: currentVoice.cursor, bpm });
    }

    function applyField(fieldChar: string, value: string, line: number, column: number): void {
        const field = fieldChar.toUpperCase();
        if (field === 'M') {
            const meter = normalizeMeter(value);
            parseTimeSignature(meter);
            if (!musicStarted) {
                timeSignature = meter;
                meters.length = 0;
                meters.push({ startBeat: frac(0), timeSignature: meter, barBeats: parseTimeSignature(meter).barBeats, startBar: 1 });
            } else {
                addMeterSegment(currentVoice.cursor, meter);
            }
        } else if (field === 'L') {
            const fraction = parseFraction(value.trim().split(' ')[0]);
            if (cmp(fraction, frac(0)) <= 0) throw new Error('非法单位时值 ' + value);
            unitLength = fraction;
        } else if (field === 'Q') {
            setTempo(parseTempo(value));
        } else if (field === 'K') {
            const signature = parseStaffKey(value);
            if (!musicStarted) {
                for (const voice of voices.values()) {
                    voice.keySignature = { ...signature };
                    voice.accidentals = {};
                }
                defaultKeySignature = signature;
            } else {
                currentVoice.keySignature = signature;
                defaultKeySignature = signature;
                currentVoice.accidentals = {};
            }
        } else if (field === 'V') {
            const name = value.trim().split(' ')[0] || '1';
            currentVoice = ensureVoice(name);
        }
    }

    function parseNoteAt(text: string, start: number, line: number): { pitch: number; letter: string; octave: number; next: number } {
        let index = start;
        let explicit: number | undefined;
        while (index < text.length && (text[index] === '^' || text[index] === '_' || text[index] === '=')) {
            const char = text[index];
            if (char === '=') {
                explicit = 0;
                index += 1;
            } else if (char === '^') {
                let count = 0;
                while (text[index] === '^') { count += 1; index += 1; }
                explicit = count;
            } else {
                let count = 0;
                while (text[index] === '_') { count += 1; index += 1; }
                explicit = -count;
            }
        }
        const rawLetter = text[index];
        if (!rawLetter) throw new Error('缺少音名（第 ' + line + ' 行）');
        const upper = rawLetter.toUpperCase();
        if (!(upper in LETTER_SEMITONES)) throw new Error('无法识别的音名 ' + rawLetter + '（第 ' + line + ' 行）');
        index += 1;
        const lower = rawLetter !== upper;
        let base = STAFF_OCTAVE_BASE[upper] + (lower ? 12 : 0);
        while (text[index] === "'" || text[index] === ',') {
            base += text[index] === "'" ? 12 : -12;
            index += 1;
        }
        const octave = 4 + Math.round((base - STAFF_OCTAVE_BASE[upper]) / 12);
        const accidentalKey = upper + ':' + Math.floor((base - 60) / 12);
        let accidental: number;
        if (explicit !== undefined) {
            accidental = explicit;
            currentVoice.accidentals[accidentalKey] = explicit;
        } else if (currentVoice.accidentals[accidentalKey] !== undefined) {
            accidental = currentVoice.accidentals[accidentalKey];
        } else {
            accidental = currentVoice.keySignature[upper] ?? 0;
        }
        const pitch = base + accidental;
        if (pitch < 0 || pitch > 127) throw new Error('音高超出 MIDI 范围（第 ' + line + ' 行）');
        return { pitch, letter: upper, octave, next: index };
    }

    function neighborPitch(voice: VoiceState, info: StaffPitch, direction: 1 | -1): number {
        let index = LETTER_ORDER.indexOf(info.letter) + direction;
        let octave = info.octave;
        while (index < 0) { index += 7; octave -= 1; }
        while (index >= 7) { index -= 7; octave += 1; }
        const letter = LETTER_ORDER[index];
        const accidental = voice.accidentals[letter + ':' + (octave - 4)] ?? voice.keySignature[letter] ?? 0;
        const pitch = 12 * (octave + 1) + LETTER_SEMITONES[letter] + accidental;
        if (pitch < 0 || pitch > 127) throw new Error('装饰音音高超出 MIDI 范围');
        return pitch;
    }

    function pushPitch(voice: VoiceState, atBeat: Fraction, duration: Fraction, pitch: number): PitchNote {
        const note: PitchNote = { pitch, voice: voice.name, start: { bar: 1, beat: frac(1) }, duration, absoluteBeat: atBeat };
        voice.notes.push(note);
        return note;
    }

    function emitOrnament(voice: VoiceState, info: StaffPitch, start: Fraction, duration: Fraction, ornament: string): PitchNote[] {
        const created: PitchNote[] = [];
        const push = (offset: Fraction, length: Fraction, pitch: number): void => {
            created.push(pushPitch(voice, add(start, offset), length, pitch));
        };
        const main = info.pitch;
        const upper = neighborPitch(voice, info, 1);
        if (ornament === 'trill') {
            const steps = div(duration, ORNAMENT_STEP);
            let count = Number(steps.n / steps.d);
            if (count < 1) count = 1;
            if (count % 2 === 0) count += 1;
            const stepDuration = div(duration, frac(count));
            for (let i = 0; i < count; i += 1) {
                push(mul(stepDuration, frac(i)), stepDuration, i % 2 === 0 ? main : upper);
            }
            return created;
        }
        if (ornament === 'turn') {
            const lower = neighborPitch(voice, info, -1);
            const quarter = div(duration, frac(4));
            const pitches = [upper, main, lower, main];
            for (let i = 0; i < pitches.length; i += 1) push(mul(quarter, frac(i)), quarter, pitches[i]);
            return created;
        }
        const lower = neighborPitch(voice, info, -1);
        const third = div(duration, frac(3));
        const unit = cmp(ORNAMENT_STEP, third) < 0 ? ORNAMENT_STEP : third;
        const rest = sub(duration, mul(unit, frac(2)));
        const middle = ornament === 'mordent' ? lower : upper;
        push(frac(0), unit, main);
        push(unit, unit, middle);
        push(mul(unit, frac(2)), rest, main);
        return created;
    }

    function consumeTuplet(voice: VoiceState): void {
        if (!voice.tuplet) return;
        voice.tuplet.remaining -= 1;
        if (voice.tuplet.remaining <= 0) voice.tuplet = undefined;
    }

    function emitEvent(pitches: StaffPitch[], written: Fraction, line: number, column: number): void {
        const voice = currentVoice;
        const start = voice.cursor;
        const decorations = voice.pendingDecorations;
        voice.pendingDecorations = [];
        const graces = voice.pendingGraces;
        voice.pendingGraces = [];
        const isRest = pitches.length === 0;
        if (isRest) {
            if (voice.lastEvent?.tied && !voice.lastEvent.rest) warn('tie', '延音线后没有同音高的音符，已按原时值结束', line, column);
            if (graces.length > 0) warn('grace', '装饰音后面是休止符，已忽略装饰音', line, column);
            voice.lastEvent = { notes: [], rest: true, tied: false };
            voice.cursor = add(start, written);
            consumeTuplet(voice);
            return;
        }

        let arpeggio = false;
        let ornament: string | undefined;
        let lengthFactor = frac(1);
        for (const decoration of decorations) {
            if (decoration === 'arpeggio') arpeggio = true;
            else if (decoration === 'trill' || decoration === 'mordent' || decoration === 'pralltriller' || decoration === 'turn') ornament = decoration;
            else if (decoration === 'staccato') lengthFactor = frac(1, 2);
            else if (decoration === 'staccatissimo') lengthFactor = frac(1, 4);
        }

        let principalStart = start;
        let principalSlot = written;
        if (graces.length > 0) {
            let totalWeight = frac(0);
            for (const grace of graces) totalWeight = add(totalWeight, grace.weight);
            const graceTotal = mul(written, GRACE_HALF);
            principalSlot = sub(written, graceTotal);
            let graceStart = start;
            for (const grace of graces) {
                const graceDuration = mul(graceTotal, div(grace.weight, totalWeight));
                for (const gracePitch of grace.pitches) pushPitch(voice, graceStart, graceDuration, gracePitch.pitch);
                graceStart = add(graceStart, graceDuration);
            }
            principalStart = graceStart;
        }
        const soundingDuration = mul(principalSlot, lengthFactor);

        const previous = voice.lastEvent && !voice.lastEvent.rest && voice.lastEvent.tied ? voice.lastEvent : undefined;
        const tiedByPitch = new Map<number, PitchNote>();
        if (previous) for (const note of previous.notes) tiedByPitch.set(note.pitch, note);
        const matchedTied = new Set<PitchNote>();
        const continuedNotes: PitchNote[] = [];
        const freshPitches: StaffPitch[] = [];
        const seenFresh = new Set<number>();
        for (const pitch of pitches) {
            const tied = tiedByPitch.get(pitch.pitch);
            if (tied && !matchedTied.has(tied)) {
                tied.duration = add(tied.duration, soundingDuration);
                matchedTied.add(tied);
                continuedNotes.push(tied);
            } else if (!seenFresh.has(pitch.pitch)) {
                seenFresh.add(pitch.pitch);
                freshPitches.push(pitch);
            }
        }
        if (previous) {
            for (const tied of previous.notes) {
                if (!matchedTied.has(tied)) warn('tie', '延音线连接的音高没有紧接着重复，已按原时值结束', line, column);
            }
        }

        let arpeggioStep = frac(0);
        if (arpeggio && freshPitches.length > 1) {
            const fitted = div(soundingDuration, frac(freshPitches.length));
            arpeggioStep = cmp(ORNAMENT_STEP, fitted) < 0 ? ORNAMENT_STEP : fitted;
            freshPitches.sort((a, b) => a.pitch - b.pitch);
        }
        const freshNotes: PitchNote[] = [];
        for (let i = 0; i < freshPitches.length; i += 1) {
            const offset = mul(arpeggioStep, frac(i));
            const noteStart = add(principalStart, offset);
            const noteDuration = sub(soundingDuration, offset);
            if (ornament) {
                freshNotes.push(...emitOrnament(voice, freshPitches[i], noteStart, noteDuration, ornament));
            } else {
                freshNotes.push(pushPitch(voice, noteStart, noteDuration, freshPitches[i].pitch));
            }
        }
        voice.lastEvent = { notes: [...continuedNotes, ...freshNotes], rest: false, tied: false };
        voice.cursor = add(start, written);
        consumeTuplet(voice);
    }

    function parseGraceGroup(inner: string, line: number): void {
        let index = 0;
        let found = 0;
        while (index < inner.length) {
            while (index < inner.length && (isSpace(inner[index]) || inner[index] === '/')) index += 1;
            if (index >= inner.length) break;
            const pitches: StaffPitch[] = [];
            if (inner[index] === '[') {
                const close = inner.indexOf(']', index + 1);
                if (close < 0) throw new Error('装饰音和弦没有闭合（第 ' + line + ' 行）');
                const chord = inner.slice(index + 1, close);
                let j = 0;
                while (j < chord.length) {
                    if (isSpace(chord[j])) { j += 1; continue; }
                    const note = parseNoteAt(chord, j, line);
                    pitches.push({ pitch: note.pitch, letter: note.letter, octave: note.octave });
                    j = note.next;
                }
                if (pitches.length === 0) throw new Error('装饰音和弦不能为空（第 ' + line + ' 行）');
                index = close + 1;
            } else {
                if (!isAsciiLetter(inner[index]) && inner[index] !== '^' && inner[index] !== '_' && inner[index] !== '=') {
                    throw new Error('装饰音只能包含音符（第 ' + line + ' 行）');
                }
                const note = parseNoteAt(inner, index, line);
                pitches.push({ pitch: note.pitch, letter: note.letter, octave: note.octave });
                index = note.next;
            }
            let weight = frac(1);
            if (index < inner.length && (isDigit(inner[index]) || inner[index] === '/')) {
                const multiplier = readMultiplier(inner, index);
                weight = multiplier.value;
                index = multiplier.next;
            }
            currentVoice.pendingGraces.push({ pitches, weight });
            found += 1;
        }
        if (found === 0) throw new Error('装饰音不能为空（第 ' + line + ' 行）');
    }

    function parseBodyLine(text: string, lineNumber: number): void {
        let index = 0;
        while (index < text.length) {
            const char = text[index];
            if (isSpace(char)) { index += 1; continue; }
            if (char === '%') break;
            if (char === '|' || char === ':') {
                currentVoice.accidentals = {};
                while (index < text.length && (text[index] === '|' || text[index] === ':')) index += 1;
                if (text[index] === ']') index += 1;
                continue;
            }
            if (char === '[' && text[index + 1] === '|') {
                currentVoice.accidentals = {};
                index += 2;
                continue;
            }
            if (char === '!' || char === '+') {
                const close = text.indexOf(char, index + 1);
                if (close < 0) {
                    warn('decoration', '装饰标记没有闭合，已忽略', lineNumber, index + 1);
                    break;
                }
                const name = text.slice(index + 1, close).trim().toLowerCase();
                const mapped = DECORATION_NAMES[name];
                if (mapped) currentVoice.pendingDecorations.push(mapped);
                else if (DYNAMIC_NAMES.has(name)) warn('unsupported-technique', '游戏乐器无法改变力度，已忽略 ' + name + '，按原谱时值演奏', lineNumber, index + 1);
                else if (name === 'fermata') warn('decoration', '延长记号没有固定时值，已按原谱时值演奏', lineNumber, index + 1);
                else if (name === 'breath') warn('decoration', '换气记号无法在游戏内表现，已忽略', lineNumber, index + 1);
                else warn('decoration', '不支持装饰 ' + name + '，已忽略', lineNumber, index + 1);
                index = close + 1;
                continue;
            }
            if (char === '{') {
                const close = text.indexOf('}', index + 1);
                if (close < 0) throw new Error('装饰音没有闭合（第 ' + lineNumber + ' 行）');
                parseGraceGroup(text.slice(index + 1, close), lineNumber);
                index = close + 1;
                continue;
            }
            if (char === '(') {
                if (isDigit(text[index + 1])) {
                    index += 1;
                    let countText = '';
                    while (isDigit(text[index])) countText += text[index++];
                    const count = Number(countText);
                    if (!Number.isInteger(count) || count < 2) throw new Error('非法连音数（第 ' + lineNumber + ' 行）');
                    let inTimeText = '';
                    let affectedText = '';
                    if (text[index] === ':') {
                        index += 1;
                        while (isDigit(text[index])) inTimeText += text[index++];
                        if (text[index] === ':') {
                            index += 1;
                            while (isDigit(text[index])) affectedText += text[index++];
                        }
                    }
                    const inTime = inTimeText ? Number(inTimeText) : defaultTupletQ(count);
                    const affected = affectedText ? Number(affectedText) : count;
                    if (!Number.isInteger(inTime) || inTime <= 0) throw new Error('非法连音比例（第 ' + lineNumber + ' 行）');
                    if (!Number.isInteger(affected) || affected <= 0) throw new Error('非法连音音符数（第 ' + lineNumber + ' 行）');
                    currentVoice.tuplet = { remaining: affected, factor: frac(inTime, count) };
                } else {
                    currentVoice.slurDepth += 1;
                    warn('slur', '游戏乐器无法连奏，圆滑线按普通逐音演奏', lineNumber, index + 1);
                    index += 1;
                }
                continue;
            }
            if (char === ')') {
                if (currentVoice.slurDepth > 0) currentVoice.slurDepth -= 1;
                else warn('slur', '多余的圆滑线结束括号，已忽略', lineNumber, index + 1);
                index += 1;
                continue;
            }
            if (char === '-') {
                const last = currentVoice.lastEvent;
                if (last && !last.rest) last.tied = true;
                else warn('tie', '延音线前面没有可延长的音符，已忽略', lineNumber, index + 1);
                index += 1;
                continue;
            }
            if (char === '[') {
                const close = text.indexOf(']', index + 1);
                if (close < 0) throw new Error('和弦或行内字段没有闭合（第 ' + lineNumber + ' 行）');
                const inner = text.slice(index + 1, close);
                if (inner.length >= 2 && isAsciiLetter(inner[0]) && inner[1] === ':') {
                    applyField(inner[0], inner.slice(2), lineNumber, index + 1);
                    index = close + 1;
                    continue;
                }
                const pitches: StaffPitch[] = [];
                let j = 0;
                while (j < inner.length) {
                    if (isSpace(inner[j])) { j += 1; continue; }
                    const note = parseNoteAt(inner, j, lineNumber);
                    pitches.push({ pitch: note.pitch, letter: note.letter, octave: note.octave });
                    j = note.next;
                }
                if (pitches.length === 0) throw new Error('和弦不能为空（第 ' + lineNumber + ' 行）');
                const multiplier = readMultiplier(text, close + 1);
                const factor = currentVoice.tuplet?.factor ?? frac(1);
                emitEvent(pitches, mul(mul(unitBeats(), multiplier.value), factor), lineNumber, index + 1);
                index = multiplier.next;
                continue;
            }
            if (char === 'z' || char === 'x') {
                const multiplier = readMultiplier(text, index + 1);
                const factor = currentVoice.tuplet?.factor ?? frac(1);
                emitEvent([], mul(mul(unitBeats(), multiplier.value), factor), lineNumber, index + 1);
                index = multiplier.next;
                continue;
            }
            if (char === ']' || char === '}') throw new Error('无法识别的符号 ' + char + '（第 ' + lineNumber + ' 行）');
            const note = parseNoteAt(text, index, lineNumber);
            const multiplier = readMultiplier(text, note.next);
            const factor = currentVoice.tuplet?.factor ?? frac(1);
            emitEvent([{ pitch: note.pitch, letter: note.letter, octave: note.octave }], mul(mul(unitBeats(), multiplier.value), factor), lineNumber, index + 1);
            index = multiplier.next;
        }
    }

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
        const raw = lines[lineIndex];
        const trimmed = raw.trim();
        if (!trimmed) continue;
        if (trimmed.startsWith('%')) continue;
        if (trimmed.length >= 2 && trimmed[0] >= 'A' && trimmed[0] <= 'Z' && trimmed[1] === ':') {
            applyField(trimmed[0], trimmed.slice(2), lineIndex + 1, 1);
            continue;
        }
        musicStarted = true;
        parseBodyLine(raw, lineIndex + 1);
    }

    for (const voice of voices.values()) {
        for (const note of voice.notes) {
            if (note.absoluteBeat !== undefined) note.start = positionFor(note.absoluteBeat);
        }
    }
    for (const change of tempoChanges) {
        if (change.absoluteBeat !== undefined) change.at = positionFor(change.absoluteBeat);
    }
    const notes = Array.from(voices.values()).flatMap((voice) => voice.notes).sort((a, b) => {
        const aBeat = a.absoluteBeat ?? frac(0);
        const bBeat = b.absoluteBeat ?? frac(0);
        const byBeat = cmp(aBeat, bBeat);
        return byBeat !== 0 ? byBeat : a.voice.localeCompare(b.voice) || a.pitch - b.pitch;
    });
    const document: NoteDocument = {
        bpm: initialBpm,
        timeSignature,
        ticks,
        notes,
        tempoChanges: sortTempoChanges(tempoChanges, timeSignature),
    };
    return { document, diagnostics };
}

const STAFF_SPELLING: ReadonlyArray<readonly [string, number]> = [
    ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0],
    ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0],
];

function staffPitchName(pitch: number, accidentals: Map<string, number>): string {
    const pc = ((pitch % 12) + 12) % 12;
    const octave = Math.floor(pitch / 12) - 1;
    const [letter, accidental] = STAFF_SPELLING[pc];
    const stateKey = letter + ':' + octave;
    const current = accidentals.get(stateKey) ?? 0;
    let prefix = '';
    if (accidental !== current) {
        prefix = accidental === 1 ? '^' : '=';
        accidentals.set(stateKey, accidental);
    }
    const name = octave <= 4 ? letter + ','.repeat(4 - octave) : letter.toLowerCase() + "'".repeat(octave - 5);
    return prefix + name;
}

function staffMultiplier(value: Fraction): string {
    if (value.d === 1n) return value.n === 1n ? '' : String(value.n);
    return value.n + '/' + value.d;
}

function wrapTokens(tokens: string[], limit = 110): string[] {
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

/** 把音高文档导出为 ABC 文本；升降号按八度与字母跟踪，拍位用显式分数时值。 */
export function emitStaff(document: NoteDocument, options: { title?: string } = {}): string[] {
    const lines = ['X:1'];
    if (options.title) lines.push('T:' + options.title);
    lines.push('M:' + document.timeSignature, 'L:1/4', 'Q:1/4=' + document.bpm, 'K:C');
    const tempos = sortTempoChanges(document.tempoChanges, document.timeSignature);
    if (tempos.length > 0) {
        lines.push('V:tempo');
        let cursor = frac(0);
        for (const change of tempos) {
            const beat = change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature);
            if (cmp(beat, cursor) > 0) {
                lines.push('z' + staffMultiplier(sub(beat, cursor)));
                cursor = beat;
            }
            lines.push('Q:1/4=' + change.bpm);
        }
    }
    const tracks = buildTracks(document);
    tracks.forEach((track, index) => {
        lines.push('V:' + (index + 1));
        const accidentals = new Map<string, number>();
        const tokens: string[] = [];
        let cursor = frac(0);
        for (const event of track.events) {
            if (cmp(event.start, cursor) > 0) {
                tokens.push('z' + staffMultiplier(sub(event.start, cursor)));
            }
            const names = event.pitches.map((pitch) => staffPitchName(pitch, accidentals));
            const body = names.length === 1 ? names[0] : '[' + names.join(' ') + ']';
            tokens.push(body + staffMultiplier(event.duration));
            cursor = add(event.start, event.duration);
        }
        lines.push(...wrapTokens(tokens));
    });
    return lines;
}
