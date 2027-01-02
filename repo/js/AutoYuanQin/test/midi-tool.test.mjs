import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMidiFile, collectTrackInfo, extractMidiMeta, mergeSelectedTrackNotes, buildMidiScore, bestOctaveShift, midiTimeAtTick } from '../src/domain/score/importers/midi-file.ts';
import { compilePitchScore } from '../src/domain/score/pitch/compile.ts';

function varLen(value) {
    const bytes = [value & 0x7f];
    let rest = value >> 7;
    while (rest > 0) { bytes.unshift((rest & 0x7f) | 0x80); rest >>= 7; }
    return bytes;
}

function midiFile(events, division = 480) {
    const track = [];
    for (const event of events) track.push(...varLen(event.delta), ...event.bytes);
    return new Uint8Array([
        0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, division >> 8, division & 0xff,
        0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, track.length, ...track,
    ]);
}

test('MIDI 导出用界面 BPM 覆盖 tick 0 速度，后续变速仍保留', () => {
    const midi = parseMidiFile(midiFile([
        { delta: 0, bytes: [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20] },
        { delta: 0, bytes: [0x90, 60, 100] },
        { delta: 480, bytes: [0x80, 60, 0] },
        { delta: 0, bytes: [0xff, 0x2f, 0] },
    ]));
    const meta = extractMidiMeta(midi);
    const notes = mergeSelectedTrackNotes(midi, [0]);
    assert.deepEqual(collectTrackInfo(midi), [{ index: 0, noteCount: 1 }]);
    assert.equal(meta.bpm, 120);
    assert.deepEqual(meta.tempoEvents, [{ tick: 0, bpm: 120 }]);
    const score = buildMidiScore({
        name: '变速覆盖', author: '测试', instrument: '风物之诗琴', description: '测试', composer: '测试', arranger: '测试',
        bpm: 80, timeSignature: meta.timeSignature, ticks: midi.header.ticksPerBeat, notes, tempoEvents: meta.tempoEvents,
    });
    assert.equal(score.bpm, 80);
    assert.equal(score.notes.filter((line) => line.startsWith('@tempo')).length, 0);
    assert.equal(compilePitchScore(score, '风物之诗琴').sequence.durationMs, 750);
});

test('MIDI 首变速不在 tick 0 时初始 BPM 取 120，后续变速按 tick 生效', () => {
    const midi = parseMidiFile(midiFile([
        { delta: 0, bytes: [0x90, 60, 100] },
        { delta: 480, bytes: [0xff, 0x51, 0x03, 0x09, 0x27, 0xc0] },
        { delta: 480, bytes: [0x80, 60, 0] },
        { delta: 0, bytes: [0xff, 0x2f, 0] },
    ]));
    const meta = extractMidiMeta(midi);
    assert.equal(meta.bpm, 120);
    assert.deepEqual(meta.tempoEvents, [{ tick: 480, bpm: 100 }]);
    const score = buildMidiScore({
        name: '中途变速', author: '测试', instrument: '风物之诗琴', description: '测试', composer: '测试', arranger: '测试',
        bpm: meta.bpm, timeSignature: meta.timeSignature, ticks: midi.header.ticksPerBeat, notes: mergeSelectedTrackNotes(midi, [0]), tempoEvents: meta.tempoEvents,
    });
    assert.deepEqual(score.notes.filter((line) => line.startsWith('@tempo')), ['@tempo|480|100']);
    assert.equal(compilePitchScore(score, '风物之诗琴').sequence.durationMs, 1100);
});

test('MIDI 导入保留非整数 BPM 与相近的速度变化', () => {
    const midi = parseMidiFile(midiFile([
        { delta: 0, bytes: [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20] },
        { delta: 480, bytes: [0xff, 0x51, 0x03, 0x07, 0xa3, 0x14] },
    ]));
    const meta = extractMidiMeta(midi);
    assert.equal(meta.bpm, 120);
    assert.equal(meta.tempoEvents.length, 2);
    assert.ok(Math.abs(meta.tempoEvents[1].bpm - 60000000 / 500500) < 1e-9);
});

test('MIDI 试听时间按后续变速点换算', () => {
    const tempos = [{ tick: 0, bpm: 120 }, { tick: 480, bpm: 60 }];
    assert.equal(midiTimeAtTick(480, 120, 480, tempos), 0.5);
    assert.equal(midiTimeAtTick(960, 120, 480, tempos), 1.5);
});

test('MIDI 预览八度偏移跟随目标乐器的音域', () => {
    const notes = [{ pitch: 72, startTick: 0, endTick: 480, channel: 0, trackIndex: 0 }];
    assert.equal(bestOctaveShift(notes, '风物之诗琴'), 0);
    assert.equal(bestOctaveShift(notes, '晚风圆号'), -1);
});
