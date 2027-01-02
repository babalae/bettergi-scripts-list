import test from 'node:test';
import assert from 'node:assert/strict';
import { frac } from '../src/domain/score/model/fraction.ts';
import { fitNotes } from '../src/domain/score/pitch/fit.ts';
import { compilePitchScore } from '../src/domain/score/pitch/compile.ts';
import { getInstrument } from '../src/domain/instruments/profile.ts';

const pos = (beat) => ({ bar: 1, beat: frac(beat) });

test('禁用和弦键只走单音键且保留移调，锁定八度不移调并只允许同八度和弦键', () => {
    const yuco = getInstrument('悠可琴');
    const middle = [60, 64, 67].map((pitch) => ({ pitch, voice: '1', start: pos(1), duration: frac(1) }));
    const disabled = fitNotes(middle, yuco, { disableChordKeys: true });
    assert.equal(disabled.chordUses.length, 0);
    assert.equal(disabled.transposition, 0);
    assert.deepEqual(disabled.notes.map((note) => [note.key, note.chord, note.targetPitch]), [
        ['A', false, 60], ['D', false, 64], ['G', false, 67],
    ]);
    assert.ok(!disabled.diagnostics.some((item) => item.code.startsWith('chord-')));

    const shifted = [61, 63, 66].map((pitch) => ({ pitch, voice: '1', start: pos(1), duration: frac(1) }));
    const transposed = fitNotes(shifted, yuco, { disableChordKeys: true });
    assert.equal(transposed.transposition, -1);
    assert.ok(transposed.notes.every((note) => !note.chord));
    assert.deepEqual(transposed.notes.map((note) => note.targetPitch), [60, 62, 65]);

    const locked = fitNotes(middle, yuco, { lockOctave: true });
    assert.equal(locked.transposition, 0);
    assert.equal(locked.chordUses.length, 0);
    assert.deepEqual(locked.notes.map((note) => [note.key, note.chord, note.targetPitch]), [
        ['A', false, 60], ['D', false, 64], ['G', false, 67],
    ]);
    const lockedOutOfKey = fitNotes([61].map((pitch) => ({ pitch, voice: '1', start: pos(1), duration: frac(1) })), yuco, { lockOctave: true });
    assert.equal(lockedOutOfKey.transposition, 0);
    assert.deepEqual(lockedOutOfKey.notes.map((note) => [note.key, note.targetPitch, note.residualDelta]), [['A', 60, -1]]);
    assert.ok(lockedOutOfKey.diagnostics.some((item) => item.code === 'nearest-pitch'));

    const low = [48, 52, 55].map((pitch) => ({ pitch, voice: '1', start: pos(1), duration: frac(1) }));
    const lowLocked = fitNotes(low, yuco, { lockOctave: true });
    assert.equal(lowLocked.chordUses.length, 1);
    assert.deepEqual(lowLocked.chordUses[0].soundingPitches, [48, 52, 55]);
    assert.ok(lowLocked.notes.every((note) => note.chord && note.key === 'Q'));

    assert.throws(() => fitNotes(middle, yuco, { disableChordKeys: true, lockOctave: true }), /不能同时启用/);
});

test('自动演奏的和弦与八度选项透传到编译后的按键序列', () => {
    const raw = { type: 'midi', bpm: 60, time_signature: '4/4', notes: ['1|0|480|60', '1|0|480|64', '1|0|480|67'] };
    const auto = compilePitchScore(raw, '悠可琴');
    assert.equal(auto.fit.chordUses.length, 1);
    assert.ok(auto.sequence.events.some((event) => event.key === 'Q'));

    const disabled = compilePitchScore(raw, '悠可琴', { disableChordKeys: true });
    assert.equal(disabled.fit.chordUses.length, 0);
    assert.deepEqual(Array.from(new Set(disabled.sequence.events.filter((event) => event.kind === 'down').map((event) => event.key))).sort(), ['A', 'D', 'G']);

    const locked = compilePitchScore(raw, '悠可琴', { lockOctave: true });
    assert.equal(locked.fit.chordUses.length, 0);
    assert.deepEqual(Array.from(new Set(locked.sequence.events.filter((event) => event.kind === 'down').map((event) => event.key))).sort(), ['A', 'D', 'G']);
});
