import { cmp, frac } from '../../model/fraction.ts';
import type { Fraction } from '../../model/fraction.ts';
import { beatToPosition, positionToBeat, sortTempoChanges } from '../notation.ts';
import type { NoteDocument, ParsedPitchScore, PitchNote, TempoChange } from '../notation.ts';
import { buildTracks } from '../tracks.ts';

export interface MidiContext {
    bpm?: number;
    timeSignature?: string;
    ticks?: number;
}

/** 每行：voice|startTick|durationTick|pitch；变速行：@tempo|tick|bpm。 */
export function parseMidi(lines: string[], context: MidiContext = {}): ParsedPitchScore {
    const timeSignature = context.timeSignature ?? '4/4';
    const ticks = Number(context.ticks ?? 480);
    if (!Number.isFinite(ticks) || ticks <= 0) throw new Error('非法 ticks');
    const initialBpm = Number(context.bpm ?? 120);
    const notes: PitchNote[] = [];
    const tempoChanges: TempoChange[] = [];
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
        const text = lines[lineIndex].trim();
        if (!text || text.startsWith('//')) continue;
        const parts = text.split('|').map((part) => part.trim());
        if (parts[0] === '@tempo') {
            if (parts.length !== 3) throw new Error('MIDI 变速行应为 @tempo|tick|bpm（第 ' + (lineIndex + 1) + ' 行）');
            const tick = Number(parts[1]);
            const bpm = Number(parts[2]);
            if (!Number.isInteger(tick) || tick < 0 || !Number.isFinite(bpm) || bpm <= 0) throw new Error('非法 MIDI 变速（第 ' + (lineIndex + 1) + ' 行）');
            tempoChanges.push({ at: beatToPosition(frac(tick, ticks), timeSignature), bpm });
            continue;
        }
        if (parts.length !== 4) throw new Error('MIDI 音符行应为 voice|startTick|durationTick|pitch（第 ' + (lineIndex + 1) + ' 行）');
        const voice = parts[0] || '1';
        const startTick = Number(parts[1]);
        const durationTick = Number(parts[2]);
        const pitch = Number(parts[3]);
        if (!Number.isInteger(startTick) || startTick < 0) throw new Error('非法起始 tick（第 ' + (lineIndex + 1) + ' 行）');
        if (!Number.isInteger(durationTick) || durationTick <= 0) throw new Error('非法时值 tick（第 ' + (lineIndex + 1) + ' 行）');
        if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) throw new Error('非法音高（第 ' + (lineIndex + 1) + ' 行）');
        notes.push({
            pitch,
            voice,
            start: beatToPosition(frac(startTick, ticks), timeSignature),
            duration: frac(durationTick, ticks),
        });
    }
    notes.sort((a, b) => {
        const byBeat = cmp(positionToBeat(a.start, timeSignature), positionToBeat(b.start, timeSignature));
        return byBeat !== 0 ? byBeat : a.voice.localeCompare(b.voice) || a.pitch - b.pitch;
    });
    const document: NoteDocument = {
        bpm: initialBpm,
        timeSignature,
        ticks,
        notes,
        tempoChanges: sortTempoChanges(tempoChanges, timeSignature),
    };
    return { document, diagnostics: [] };
}

function beatToTicks(beat: Fraction, ticks: number): number {
    const scaled = beat.n * BigInt(ticks);
    return Number((scaled + beat.d / 2n) / beat.d);
}

/** 把音高文档导出为新版 MIDI 音符行；每个非重叠声部使用一个声部编号，变速写入 @tempo 行。 */
export function emitMidi(document: NoteDocument): string[] {
    const ticks = Number(document.ticks);
    if (!Number.isInteger(ticks) || ticks <= 0) throw new Error('非法 ticks');
    const notes: Array<{ track: number; startTick: number; durationTick: number; pitch: number }> = [];
    const tracks = buildTracks(document);
    tracks.forEach((track, trackIndex) => {
        for (const event of track.events) {
            const startTick = beatToTicks(event.start, ticks);
            const durationTick = Math.max(1, beatToTicks(event.duration, ticks));
            for (const pitch of event.pitches) notes.push({ track: trackIndex, startTick, durationTick, pitch });
        }
    });
    notes.sort((a, b) => a.startTick - b.startTick || a.track - b.track || a.pitch - b.pitch);
    const lines = notes.map((note) => (note.track + 1) + '|' + note.startTick + '|' + note.durationTick + '|' + note.pitch);
    for (const change of sortTempoChanges(document.tempoChanges, document.timeSignature)) {
        const beat = change.absoluteBeat ?? positionToBeat(change.at, document.timeSignature);
        lines.push('@tempo|' + beatToTicks(beat, ticks) + '|' + change.bpm);
    }
    return lines;
}
