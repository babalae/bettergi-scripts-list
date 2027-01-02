/** 把 NoteDocument 的音符按起止拍位整理成互不重叠的声部事件，供记谱文本导出共用。 */
import { add, cmp } from '../model/fraction.ts';
import type { Fraction } from '../model/fraction.ts';
import { positionToBeat } from './notation.ts';
import type { NoteDocument } from './notation.ts';

export interface NotationEvent {
    start: Fraction;
    duration: Fraction;
    pitches: number[];
}

export interface NotationTrack {
    events: NotationEvent[];
}

export function buildTracks(document: NoteDocument): NotationTrack[] {
    const groups = new Map<string, NotationEvent>();
    for (const note of document.notes) {
        const start = positionToBeat(note.start, document.timeSignature);
        const key = start.n + '/' + start.d + ':' + note.duration.n + '/' + note.duration.d;
        let event = groups.get(key);
        if (!event) {
            event = { start, duration: note.duration, pitches: [] };
            groups.set(key, event);
        }
        if (!event.pitches.includes(note.pitch)) event.pitches.push(note.pitch);
    }
    const events = Array.from(groups.values()).sort((a, b) =>
        cmp(a.start, b.start) || cmp(a.duration, b.duration) || a.pitches[0] - b.pitches[0]);
    for (const event of events) event.pitches.sort((a, b) => a - b);
    const tracks: Array<{ end: Fraction; events: NotationEvent[] }> = [];
    for (const event of events) {
        let target: { end: Fraction; events: NotationEvent[] } | undefined;
        for (const track of tracks) {
            if (cmp(track.end, event.start) <= 0 && (!target || cmp(track.end, target.end) > 0)) target = track;
        }
        if (!target) {
            target = { end: event.start, events: [] };
            tracks.push(target);
        }
        target.events.push(event);
        target.end = add(event.start, event.duration);
    }
    return tracks.map((track) => ({ events: track.events }));
}
