import { add, cmp, div, frac, fractionToNumber } from '../../../domain/score/model/fraction.ts';
import type { Fraction } from '../../../domain/score/model/fraction.ts';
import { parseTimeSignature, positionToBeat } from '../../../domain/score/pitch/notation.ts';
import type { NoteDocument } from '../../../domain/score/pitch/notation.ts';
import { MAJOR_SCALE, PITCH_CLASS_NAMES } from '../../../domain/score/pitch/syntax.ts';

interface DisplayPitch {
    degree: number;
    accidental: number;
    octave: number;
}

function escapeXml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function displayPitch(pitch: number, tonic: number, baseOctave: number): DisplayPitch {
    const base = 12 * (baseOctave + 1) + tonic;
    let best: DisplayPitch | undefined;
    for (let octave = -4; octave <= 4; octave += 1) {
        for (let degree = 1; degree <= 7; degree += 1) {
            for (let accidental = -2; accidental <= 2; accidental += 1) {
                const candidate = base + octave * 12 + MAJOR_SCALE[degree - 1] + accidental;
                if (candidate !== pitch) continue;
                const score = Math.abs(accidental) * 10 + Math.abs(octave);
                if (!best || score < Math.abs(best.accidental) * 10 + Math.abs(best.octave)) {
                    best = { degree, accidental, octave };
                }
            }
        }
    }
    return best ?? { degree: 1, accidental: 0, octave: 0 };
}

export interface JianpuRhythmMarks {
    underlines: number;
    dots: number;
    triplet: boolean;
}

function plainRhythmMarks(duration: Fraction): { underlines: number; dots: number } | null {
    for (let dots = 0; dots <= 3; dots += 1) {
        let multiplier = frac(1);
        for (let i = 1; i <= dots; i += 1) multiplier = add(multiplier, frac(1n, 1n << BigInt(i)));
        const base = div(duration, multiplier);
        for (let underlines = 0; underlines <= 5; underlines += 1) {
            if (cmp(base, frac(1, 2 ** underlines)) === 0) return { underlines, dots };
        }
    }
    return null;
}

/** 根据精确时值推导简谱的减时线、附点与三连音标记。 */
export function jianpuRhythmMarks(duration: Fraction): JianpuRhythmMarks {
    if (cmp(duration, frac(0)) <= 0) return { underlines: 0, dots: 0, triplet: false };
    const direct = plainRhythmMarks(duration);
    if (direct) return { ...direct, triplet: false };
    const lifted = div(duration, frac(2, 3));
    const triplet = plainRhythmMarks(lifted);
    if (triplet) return { ...triplet, triplet: true };
    return { underlines: 0, dots: 0, triplet: false };
}

interface Token {
    start: number;
    duration: Fraction;
    pitches: number[];
    notation: { keyTonic: number; keyOctave: number } | undefined;
}

export function renderJianpuSvg(input: { document: NoteDocument; title?: string }): string {
    const { document } = input;
    const title = input.title || '简谱预览';
    const ts = parseTimeSignature(document.timeSignature);
    const barBeats = fractionToNumber(ts.barBeats);
    const tonic = document.notes[0]?.notation?.keyTonic ?? document.notation?.keyTonic ?? 0;
    const baseOctave = document.notes[0]?.notation?.keyOctave ?? document.notation?.keyOctave ?? 4;
    const voiceTokens = new Map<string, Token[]>();
    let maxBeat = 0;
    for (const note of document.notes) {
        const start = positionToBeat(note.start, document.timeSignature);
        const end = fractionToNumber(start) + fractionToNumber(note.duration);
        if (end > maxBeat) maxBeat = end;
        const voice = voiceTokens.get(note.voice) ?? [];
        const notation = note.notation ?? document.notation;
        const existing = voice.find((token) => token.start === fractionToNumber(start) && cmp(token.duration, note.duration) === 0 &&
            token.notation?.keyTonic === notation?.keyTonic && token.notation?.keyOctave === notation?.keyOctave);
        if (existing) existing.pitches.push(note.pitch);
        else voice.push({ start: fractionToNumber(start), duration: note.duration, pitches: [note.pitch], notation });
        voiceTokens.set(note.voice, voice);
    }
    const voiceNames = Array.from(voiceTokens.keys()).sort((a, b) => a.localeCompare(b));
    const bars = Math.max(1, Math.ceil(maxBeat / barBeats));
    const shownBeats = Math.max(bars * barBeats, 4);
    const beatWidth = 42;
    const left = 92;
    const rowHeight = 96;
    const top = 76;
    const width = Math.max(640, left + shownBeats * beatWidth + 32);
    const height = top + Math.max(1, voiceNames.length) * rowHeight + 24;
    const parts: string[] = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">');
    parts.push('<rect width="100%" height="100%" fill="#ffffff"/>');
    parts.push('<text x="20" y="28" font-family="sans-serif" font-size="20" font-weight="600" fill="#111">' + escapeXml(title) + '</text>');
    const startChanges = document.tempoChanges.filter((change) => cmp(positionToBeat(change.at, document.timeSignature), frac(0)) === 0);
    const initialBpm = startChanges.length > 0 ? startChanges[startChanges.length - 1].bpm : document.bpm;
    const laterChanges = document.tempoChanges.filter((change) => cmp(positionToBeat(change.at, document.timeSignature), frac(0)) > 0);
    const tempoText = '♩=' + initialBpm + laterChanges.map((change) => ' → ♩=' + change.bpm + '（第' + change.at.bar + '小节）').join('');
    const info = '1=' + PITCH_CLASS_NAMES[((tonic % 12) + 12) % 12] + '　' + document.timeSignature + '　' + tempoText;
    parts.push('<text x="20" y="54" font-family="sans-serif" font-size="14" fill="#555">' + escapeXml(info) + '</text>');
    if (voiceNames.length === 0) {
        parts.push('<text x="' + (width / 2) + '" y="' + (top + 40) + '" font-family="sans-serif" font-size="16" text-anchor="middle" fill="#999">暂无音符</text>');
    }
    for (let row = 0; row < voiceNames.length; row += 1) {
        const name = voiceNames[row];
        const y0 = top + row * rowHeight;
        const center = y0 + 38;
        parts.push('<text x="16" y="' + (center + 6) + '" font-family="sans-serif" font-size="15" fill="#333">' + escapeXml(name) + '</text>');
        for (let bar = 0; bar <= bars; bar += 1) {
            const x = left + bar * barBeats * beatWidth;
            parts.push('<line x1="' + x + '" y1="' + (y0 + 8) + '" x2="' + x + '" y2="' + (y0 + 68) + '" stroke="#b8b8b8" stroke-width="1"/>');
        }
        const tokens = voiceTokens.get(name) ?? [];
        tokens.sort((a, b) => a.start - b.start);
        for (const token of tokens) {
            const baseX = left + token.start * beatWidth + 16;
            const sortedPitches = Array.from(new Set(token.pitches)).sort((a, b) => a - b);
            const marks = jianpuRhythmMarks(token.duration);
            const middle = (sortedPitches.length - 1) / 2;
            const bottomY = center + 6 + middle * 18;
            const tokenTonic = token.notation?.keyTonic ?? tonic;
            const tokenOctave = token.notation?.keyOctave ?? baseOctave;
            sortedPitches.forEach((pitch, index) => {
                const display = displayPitch(pitch, tokenTonic, tokenOctave);
                const accidental = display.accidental < 0 ? 'b'.repeat(-display.accidental) : '#'.repeat(display.accidental);
                const y = center + 6 + (middle - index) * 18;
                parts.push('<text x="' + baseX + '" y="' + y + '" font-family="sans-serif" font-size="19" text-anchor="middle" fill="#111">' + accidental + display.degree + '</text>');
                const dots = Math.abs(display.octave);
                for (let dot = 0; dot < dots; dot += 1) {
                    const cy = display.octave > 0 ? y - 22 - dot * 6 : y + 12 + dot * 6;
                    parts.push('<circle cx="' + baseX + '" cy="' + cy + '" r="2.2" fill="#111" data-role="octave-dot"/>');
                }
                for (let dot = 0; dot < marks.dots; dot += 1) {
                    parts.push('<circle cx="' + (baseX + 11 + dot * 5) + '" cy="' + (y - 2) + '" r="2.1" fill="#111" data-role="augmentation-dot"/>');
                }
            });
            for (let line = 0; line < marks.underlines; line += 1) {
                const y = bottomY + 8 + line * 4;
                parts.push('<line x1="' + (baseX - 8) + '" y1="' + y + '" x2="' + (baseX + 8) + '" y2="' + y + '" stroke="#111" stroke-width="1.4" data-role="underline"/>');
            }
            if (marks.triplet) {
                const topY = center + 6 - middle * 18;
                parts.push('<text x="' + baseX + '" y="' + (topY - 30) + '" font-family="sans-serif" font-size="12" text-anchor="middle" fill="#111" data-role="tuplet">3</text>');
            }
        }
    }
    parts.push('</svg>');
    return parts.join('');
}
