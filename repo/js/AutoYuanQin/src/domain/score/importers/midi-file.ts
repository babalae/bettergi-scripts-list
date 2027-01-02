import type { ParsedMidi } from './midi-parser.ts';
import { getInstrument, singleKeys } from '../../instruments/profile.ts';
export { parseMidiFile } from './midi-parser.ts';

export interface MidiTempoEvent { tick: number; bpm: number }
export interface MidiMeta { bpm: number; timeSignature: string; tempoEvents: MidiTempoEvent[] }
export interface MergedMidiNote { pitch: number; startTick: number; endTick: number; channel: number; trackIndex: number }
export interface MidiTrackInfo { index: number; noteCount: number }
export interface MidiScoreInput {
    name: string;
    author: string;
    instrument: string;
    description: string;
    composer: string;
    arranger: string;
    bpm: number;
    timeSignature: string;
    ticks: number;
    notes: MergedMidiNote[];
    tempoEvents: MidiTempoEvent[];
}
export interface MidiScoreJson {
    name: string;
    author: string;
    instrument: string;
    type: 'midi';
    description: string;
    time_signature: string;
    composer: string;
    arranger: string;
    bpm: number;
    ticks: number;
    notes: string[];
}

/** 解析 MIDI 并汇总轨道事件信息；有效音符起点未闭合时按完整一拍补齐。 */
export function collectTrackInfo(midi: ParsedMidi): MidiTrackInfo[] {
    return midi.tracks.map((track, index) => {
        let noteCount = 0;
        const pending = new Map<string, number>();
        for (const ev of track.events) {
            if (ev.noteOn && ev.noteOn.velocity > 0) {
                const key = ev.noteOn.channel + '-' + ev.noteOn.noteNumber;
                pending.set(key, (pending.get(key) ?? 0) + 1);
            } else if (ev.noteOff) {
                const key = ev.noteOff.channel + '-' + ev.noteOff.noteNumber;
                const count = pending.get(key) ?? 0;
                if (count > 0) {
                    noteCount += 1;
                    if (count === 1) pending.delete(key); else pending.set(key, count - 1);
                }
            }
        }
        for (const count of pending.values()) noteCount += count;
        return { index, noteCount };
    });
}

/** 合并所有轨道的速度/拍号事件；初始 BPM 取 tick 0 的最后一个速度，缺省 120。 */
export function extractMidiMeta(midi: ParsedMidi): MidiMeta {
    const tempos: Array<MidiTempoEvent & { order: number }> = [];
    const meters: Array<{ tick: number; order: number; text: string }> = [];
    let order = 0;
    for (const track of midi.tracks) {
        for (const ev of track.events) {
            order += 1;
            if (ev.meta && ev.type === 0x51 && typeof ev.tempo === 'number') {
                if (!(ev.tempo > 0)) throw new Error('非法 MIDI 速度事件');
                tempos.push({ tick: ev.absTime, bpm: 60000000 / ev.tempo, order });
            } else if (ev.meta && ev.type === 0x58 && ev.numerator && ev.denominator) {
                meters.push({ tick: ev.absTime, order, text: ev.numerator + '/' + ev.denominator });
            }
        }
    }
    tempos.sort((a, b) => a.tick - b.tick || a.order - b.order);
    let initial = 120;
    for (const item of tempos) if (item.tick === 0) initial = item.bpm;
    const tempoEvents: MidiTempoEvent[] = [];
    for (const item of tempos) {
        if (item.bpm <= 0) continue;
        const previous = tempoEvents[tempoEvents.length - 1];
        if (!previous || previous.bpm !== item.bpm) tempoEvents.push({ tick: item.tick, bpm: item.bpm });
    }
    meters.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const meterTexts: string[] = [];
    for (const meter of meters) if (!meterTexts.includes(meter.text)) meterTexts.push(meter.text);
    if (meterTexts.length > 1) throw new Error('不支持曲中拍号变化：' + meterTexts.join(' → '));
    return { bpm: initial, timeSignature: meterTexts[0] ?? '4/4', tempoEvents };
}

/** 按初始 BPM 和 tick 0 之后的变速点，把 MIDI tick 换成从 0 开始的秒数。 */
export function midiTimeAtTick(tick: number, bpm: number, ticksPerBeat: number, tempoEvents: MidiTempoEvent[]): number {
    if (!Number.isFinite(tick) || tick <= 0) return 0;
    if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('BPM 必须是大于 0 的数字');
    if (!Number.isFinite(ticksPerBeat) || ticksPerBeat <= 0) throw new Error('ticks 必须是大于 0 的数字');
    const changes = tempoEvents
        .filter((event) => event.tick > 0 && Number.isFinite(event.bpm) && event.bpm > 0)
        .slice()
        .sort((a, b) => a.tick - b.tick);
    let currentTick = 0;
    let currentBpm = bpm;
    let seconds = 0;
    let index = 0;
    while (index < changes.length && changes[index].tick < tick) {
        const change = changes[index];
        if (change.tick > currentTick) {
            seconds += (change.tick - currentTick) * 60 / currentBpm / ticksPerBeat;
            currentTick = change.tick;
        }
        currentBpm = change.bpm;
        index += 1;
    }
    if (tick > currentTick) seconds += (tick - currentTick) * 60 / currentBpm / ticksPerBeat;
    return seconds;
}

/** 合并选中音轨的音符，使用 FIFO 处理同键重叠；不丢弃超音域音符。 */
export function mergeSelectedTrackNotes(midi: ParsedMidi, selectedTrackIndexes: number[]): MergedMidiNote[] {
    const ticksPerBeat = midi.header.ticksPerBeat;
    const notes: MergedMidiNote[] = [];
    interface OpenNote { startTick: number; channel: number; pitch: number }
    for (const index of selectedTrackIndexes) {
        const track = midi.tracks[index];
        if (!track) continue;
        let trackTicks = 0;
        const pending = new Map<string, OpenNote[]>();
        for (const ev of track.events) {
            trackTicks += ev.delta;
            if (ev.noteOn && ev.noteOn.velocity > 0) {
                const key = ev.noteOn.channel + '-' + ev.noteOn.noteNumber;
                const stack = pending.get(key) ?? [];
                stack.push({ startTick: trackTicks, channel: ev.noteOn.channel, pitch: ev.noteOn.noteNumber });
                pending.set(key, stack);
            } else if (ev.noteOff) {
                const key = ev.noteOff.channel + '-' + ev.noteOff.noteNumber;
                const open = pending.get(key)?.shift();
                if (open && trackTicks > open.startTick) {
                    notes.push({ pitch: open.pitch, startTick: open.startTick, endTick: trackTicks, channel: open.channel, trackIndex: index });
                }
            }
        }
        for (const stack of pending.values()) {
            for (const open of stack) {
                notes.push({ pitch: open.pitch, startTick: open.startTick, endTick: open.startTick + ticksPerBeat, channel: open.channel, trackIndex: index });
            }
        }
    }
    notes.sort((a, b) => a.startTick - b.startTick);
    return notes;
}

/** 让尽可能多的音符落入目标乐器的单音音域，范围相同时选择较小八度偏移。 */
export function bestOctaveShift(notes: MergedMidiNote[], instrumentName?: string): number {
    if (notes.length === 0) return 0;
    const playable = singleKeys(getInstrument(instrumentName)).map((key) => key.pitches[0]);
    if (playable.length === 0) return 0;
    const lowest = Math.min(...playable);
    const highest = Math.max(...playable);
    let bestShift = 0;
    let maxCount = 0;
    for (let shift = -3; shift <= 3; shift += 1) {
        let count = 0;
        for (const note of notes) {
            const shifted = note.pitch + shift * 12;
            if (shifted >= lowest && shifted <= highest) count += 1;
        }
        if (count > maxCount || (count === maxCount && Math.abs(shift) < Math.abs(bestShift))) {
            maxCount = count;
            bestShift = shift;
        }
    }
    return bestShift;
}

/** 生成 MIDI 曲谱 JSON；tick 0 的速度由 JSON.bpm 表达，后续 @tempo 保留以保持变速。 */
export function buildMidiScore(input: MidiScoreInput): MidiScoreJson {
    if (!Number.isFinite(input.bpm) || input.bpm <= 0) throw new Error('BPM 必须是大于 0 的数字');
    if (!Number.isFinite(input.ticks) || input.ticks <= 0) throw new Error('ticks 必须是大于 0 的数字');
    if (input.notes.length === 0) throw new Error('选中轨道无有效音符');
    const notes: string[] = input.notes.map((note) => {
        const startTick = Math.max(0, Math.round(note.startTick));
        const durationTick = Math.max(1, Math.round(note.endTick - note.startTick));
        return 'T' + note.trackIndex + 'C' + note.channel + '|' + startTick + '|' + durationTick + '|' + note.pitch;
    });
    const tempoEvents = input.tempoEvents
        .filter((event) => event.tick > 0)
        .slice()
        .sort((a, b) => a.tick - b.tick);
    for (const event of tempoEvents) {
        if (!Number.isFinite(event.bpm) || event.bpm <= 0) throw new Error('非法 MIDI 变速');
        notes.push('@tempo|' + Math.max(0, Math.round(event.tick)) + '|' + event.bpm);
    }
    return {
        name: input.name,
        author: input.author,
        instrument: input.instrument,
        type: 'midi',
        description: input.description,
        time_signature: input.timeSignature,
        composer: input.composer,
        arranger: input.arranger,
        bpm: input.bpm,
        ticks: input.ticks,
        notes,
    };
}
