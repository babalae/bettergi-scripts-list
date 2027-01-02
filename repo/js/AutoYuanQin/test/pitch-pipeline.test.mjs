import test from 'node:test';
import assert from 'node:assert/strict';
import { frac } from '../src/domain/score/model/fraction.ts';
import { fitNotes } from '../src/domain/score/pitch/fit.ts';
import { parseStaff } from '../src/domain/score/pitch/formats/staff.ts';
import { parseJianpu } from '../src/domain/score/pitch/formats/jianpu.ts';
import { parseMidi } from '../src/domain/score/pitch/formats/midi.ts';
import { compilePitchScore } from '../src/domain/score/pitch/compile.ts';
import { findInstrument, getInstrument, singleKeys, INSTRUMENT_NAMES } from '../src/domain/instruments/profile.ts';

const pos = (beat) => ({ bar: 1, beat: frac(beat) });

test('简谱解析保留多音轨、音符位置与谱内变速', () => {
    const result = parseJianpu([
        '@key=C @octave=4 @bpm=120',
        '1 2 @bpm=60',
        '3 4',
        '@track=低音',
        '1, 2,',
    ]);
    assert.equal(result.document.bpm, 90);
    assert.deepEqual(result.document.tempoChanges.map((change) => change.bpm), [120, 60]);
    assert.deepEqual(result.document.tempoChanges[0].at, { bar: 1, beat: frac(1) });
    assert.deepEqual(result.document.tempoChanges[1].at.beat, frac(3));
    const right = result.document.notes.filter((note) => note.voice === '1').map((note) => note.pitch);
    const left = result.document.notes.filter((note) => note.voice === '低音').map((note) => note.pitch);
    assert.deepEqual(right, [60, 62, 64, 65]);
    assert.deepEqual(left, [48, 50]);
});

test('简谱三连音、和弦、减时线与显式拍数', () => {
    const result = parseJianpu([
        '@bpm=120',
        '1_ 2__ 3.',
        '{1 2 3}',
        '[1 3 5]:2',
        '1:7/16',
    ]);
    const notes = result.document.notes;
    assert.equal(notes.length, 10);
    assert.deepEqual(notes[0].duration, frac(1, 2));
    assert.deepEqual(notes[1].duration, frac(1, 4));
    assert.deepEqual(notes[2].duration, frac(3, 2));
    assert.deepEqual(notes.slice(3, 6).map((note) => note.duration), [frac(2, 3), frac(2, 3), frac(2, 3)]);
    assert.deepEqual(notes.slice(6, 9).map((note) => note.duration), [frac(2), frac(2), frac(2)]);
    assert.deepEqual(notes[9].start, { bar: 2, beat: frac(13, 4) });
    assert.deepEqual(notes[9].duration, frac(7, 16));
});

test('简谱休止符推进拍位但不产生音符', () => {
    const result = parseJianpu(['@bpm=120', '0 1 0 2']);
    assert.deepEqual(result.document.notes.map((note) => note.pitch), [60, 62]);
    assert.deepEqual(result.document.notes.map((note) => note.start), [pos(2), pos(4)]);
});

test('简谱调号、升降号与八度位移保留为绝对音高', () => {
    const result = parseJianpu(["@key=G @octave=4 @bpm=120", "1 2 3 4 5 6 7 1' #1 b7 1,"]);
    assert.deepEqual(result.document.notes.map((note) => note.pitch), [67, 69, 71, 72, 74, 76, 78, 79, 68, 77, 55]);
    assert.deepEqual(result.diagnostics, []);
});

test('五线谱解析调号、多声部、行内变速并展开琶音', () => {
    const result = parseStaff([
        'M:4/4',
        'L:1/4',
        'Q:1/4=120',
        'K:D',
        'V:1',
        '!arpeggio! [DFA] D [Q:1/4=60] E |',
        'V:2',
        'D,2 A,2 |',
    ]);
    const voice1 = result.document.notes.filter((note) => note.voice === '1');
    const voice2 = result.document.notes.filter((note) => note.voice === '2');
    assert.deepEqual(voice1.map((note) => note.pitch), [62, 66, 69, 62, 64]);
    assert.deepEqual(voice2.map((note) => note.pitch), [50, 57]);
    assert.deepEqual(result.document.tempoChanges.map((change) => change.bpm), [120, 60]);
    assert.deepEqual(result.document.tempoChanges[0].at, { bar: 1, beat: frac(1) });
    assert.deepEqual(result.document.tempoChanges[1].at.beat, frac(3));
    assert.deepEqual(result.diagnostics, []);
    const arpeggio = result.document.notes.filter((note) => note.voice === '1').slice(0, 3);
    assert.deepEqual(arpeggio.map((note) => note.start.beat), [frac(1), frac(9, 8), frac(5, 4)]);
    assert.deepEqual(arpeggio.map((note) => note.duration), [frac(1), frac(7, 8), frac(3, 4)]);
});

test('五线谱调号保留拼写，升号调和降号调不会互相串音', () => {
    const pitches = (header) => parseStaff([header, 'C F B']).document.notes.map((note) => note.pitch);
    assert.deepEqual(pitches('K:C#'), [61, 66, 72]);
    assert.deepEqual(pitches('K:Gb'), [59, 65, 70]);
    assert.deepEqual(pitches('K:Cb'), [59, 64, 70]);
    assert.deepEqual(pitches('K:D dorian'), [60, 65, 71]);
    assert.deepEqual(parseStaff(['K:C', '^C c C']).document.notes.map((note) => note.pitch), [61, 72, 61]);
    assert.deepEqual(parseStaff(['K:C', '^C c =c C']).document.notes.map((note) => note.pitch), [61, 72, 72, 61]);
});

test('共享管线拒绝非法 BPM、空曲谱与空音符列表', () => {
    const base = { type: 'jianpu', time_signature: '4/4', notes: ['1'] };
    for (const bpm of [0, -60, '', null]) {
        assert.throws(() => compilePitchScore({ ...base, bpm }, '风物之诗琴'));
    }
    assert.throws(() => compilePitchScore({ type: 'staff', notes: [] }, '风物之诗琴'));
    assert.throws(() => compilePitchScore({ type: 'jianpu', notes: [] }, '风物之诗琴'));
});

test('新格式乐器字段可用逗号给出多个推荐乐器并选用首个已知乐器', () => {
    assert.equal(getInstrument('风物之诗琴,谐律键琴').name, '风物之诗琴');
    assert.equal(getInstrument('未知乐器,谐律键琴').name, '谐律键琴');
    const result = compilePitchScore({ type: 'jianpu', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴,谐律键琴', notes: ['1'] });
    assert.equal(result.sequence.durationMs, 500);
});

test('五线谱休止、时值、谱中拍号变化与延音线按乐谱语义合并', () => {
    const timed = parseStaff(['M:4/4', 'L:1/4', 'K:C', 'z C2 D/2 E/']);
    assert.deepEqual(timed.document.notes.map((note) => [note.start.bar, note.start.beat, note.duration]), [
        [1, frac(2), frac(2)],
        [1, frac(4), frac(1, 2)],
        [1, frac(9, 2), frac(1, 2)],
    ]);
    const changed = parseStaff(['M:3/4', 'L:1/4', 'K:C', 'C-C D |', 'M:4/4', 'E F |']);
    assert.equal(changed.document.timeSignature, '3/4');
    assert.deepEqual(changed.document.notes.map((note) => note.pitch), [60, 62, 64, 65]);
    assert.deepEqual(changed.document.notes.slice(0, 2).map((note) => note.duration), [frac(2), frac(1)]);
    assert.deepEqual(changed.document.notes.slice(2).map((note) => note.start), [
        { bar: 2, beat: frac(1) }, { bar: 2, beat: frac(2) },
    ]);
    assert.deepEqual(changed.diagnostics, []);
});

test('五线谱装饰音占主音时值的一半并按权重分配', () => {
    const simple = parseStaff(['M:4/4', 'L:1/4', 'K:C', '{g}C2 D']);
    assert.deepEqual(simple.document.notes.map((note) => [note.pitch, note.absoluteBeat, note.duration]), [
        [79, frac(0), frac(1)], [60, frac(1), frac(1)], [62, frac(2), frac(1)],
    ]);
    assert.deepEqual(simple.diagnostics, []);
    const weighted = parseStaff(['M:4/4', 'L:1/4', 'K:C', '{gab}C']);
    assert.deepEqual(weighted.document.notes.map((note) => note.pitch), [79, 81, 83, 60]);
    assert.deepEqual(weighted.document.notes.map((note) => note.duration), [frac(1, 6), frac(1, 6), frac(1, 6), frac(1, 2)]);
    assert.deepEqual(weighted.document.notes.map((note) => note.absoluteBeat), [frac(0), frac(1, 6), frac(1, 3), frac(1, 2)]);
});

test('五线谱通用连音支持 (p 与 (p:q:r 且休止占用连音名额', () => {
    const result = parseStaff(['M:4/4', 'L:1/16', 'K:C', '(5 C D E F G', '(5:1:5 C D E F G']);
    assert.deepEqual(result.document.notes.slice(0, 5).map((note) => note.duration), [frac(1, 5), frac(1, 5), frac(1, 5), frac(1, 5), frac(1, 5)]);
    assert.deepEqual(result.document.notes.slice(5, 10).map((note) => note.duration), [frac(1, 20), frac(1, 20), frac(1, 20), frac(1, 20), frac(1, 20)]);
    assert.deepEqual(result.diagnostics, []);
    const rest = parseStaff(['M:4/4', 'L:1/4', 'K:C', '(3 C z E']);
    assert.deepEqual(rest.document.notes.map((note) => [note.pitch, note.duration, note.absoluteBeat]), [
        [60, frac(2, 3), frac(0)], [64, frac(2, 3), frac(4, 3)],
    ]);
    assert.deepEqual(rest.diagnostics, []);
});

test('五线谱颤音、波音与回音按调内邻音展开', () => {
    const trill = parseStaff(['M:4/4', 'L:1/4', 'K:C', '!trill!C2']);
    const trillNotes = trill.document.notes;
    assert.equal(trillNotes.length, 17);
    assert.deepEqual(trillNotes.map((note) => note.pitch).slice(0, 4), [60, 62, 60, 62]);
    assert.equal(trillNotes[trillNotes.length - 1].pitch, 60);
    assert.deepEqual(trillNotes[0].duration, frac(2, 17));
    assert.deepEqual(trill.diagnostics, []);
    const mordent = parseStaff(['M:4/4', 'L:1/4', 'K:C', '!mordent!E !uppermordent!G !turn!C']);
    assert.deepEqual(mordent.document.notes.map((note) => note.pitch), [64, 62, 64, 67, 69, 67, 62, 60, 59, 60]);
    assert.deepEqual(mordent.document.notes.slice(0, 3).map((note) => note.duration), [frac(1, 8), frac(1, 8), frac(3, 4)]);
    assert.deepEqual(mordent.document.notes.slice(6).map((note) => note.duration), [frac(1, 4), frac(1, 4), frac(1, 4), frac(1, 4)]);
    assert.deepEqual(mordent.diagnostics, []);
});

test('不可实现的力度与圆滑线给警告并用普通弹法代替', () => {
    const result = parseStaff(['M:4/4', 'L:1/4', 'K:C', '(CD)!p!E!accent!F!staccato!G!staccatissimo!A!tenuto!B']);
    assert.deepEqual(result.document.notes.map((note) => note.pitch), [60, 62, 64, 65, 67, 69, 71]);
    assert.deepEqual(result.document.notes.map((note) => note.duration), [
        frac(1), frac(1), frac(1), frac(1), frac(1, 2), frac(1, 4), frac(1),
    ]);
    assert.equal(result.diagnostics.filter((item) => item.code === 'slur').length, 1);
    assert.equal(result.diagnostics.filter((item) => item.code === 'unsupported-technique').length, 2);
    assert.ok(result.diagnostics.every((item) => item.code === 'slur' || item.code === 'unsupported-technique'));
});

test('延音线按音高合并和弦且不匹配的目标给出警告', () => {
    const merged = parseStaff(['M:4/4', 'L:1/4', 'K:C', '[CE]2- | [CE]2 C- D']);
    assert.deepEqual(merged.document.notes.map((note) => [note.pitch, note.absoluteBeat, note.duration]), [
        [60, frac(0), frac(4)], [64, frac(0), frac(4)], [60, frac(4), frac(1)], [62, frac(5), frac(1)],
    ]);
    assert.equal(merged.diagnostics.filter((item) => item.code === 'tie').length, 1);
    assert.ok(merged.diagnostics[0].message.includes('延音线'));
});

test('MIDI 音符行保留多声部与谱内变速', () => {
    const result = parseMidi([
        '1|0|480|60',
        '1|0|480|64',
        '2|480|960|48',
        '@tempo|960|60',
    ], { ticks: 480, timeSignature: '4/4' });
    assert.equal(result.document.notes.length, 3);
    assert.deepEqual(result.document.notes.map((note) => note.start), [pos(1), pos(1), pos(2)]);
    assert.deepEqual(result.document.notes.map((note) => note.pitch), [60, 64, 48]);
    assert.deepEqual(result.document.notes.map((note) => note.voice), ['1', '1', '2']);
    assert.deepEqual(result.document.notes.map((note) => note.duration), [frac(1), frac(1), frac(2)]);
    assert.equal(result.document.tempoChanges[0].bpm, 60);
});

test('超出乐器音阶的音符就近匹配而不丢音', () => {
    const notes = [48, 49, 50].map((pitch, index) => ({
        pitch,
        voice: '1',
        start: pos(index + 1),
        duration: frac(1),
    }));
    const result = fitNotes(notes, getInstrument('风物之诗琴'));
    assert.equal(result.transposition, 0);
    assert.deepEqual(result.notes.map((note) => [note.key, note.targetPitch, note.residualDelta]), [
        ['Z', 48, 0], ['Z', 48, -1], ['X', 50, 0],
    ]);
    assert.equal(result.changes.length, 1);
    assert.equal(result.changes[0].originalPitch, 49);
    assert.ok(result.diagnostics.some((item) => item.code === 'nearest-pitch'));
    assert.ok(!result.diagnostics.some((item) => item.code === 'transpose'));
});

test('晚风圆号使用高排 Q–U、低排 A–J 的同一音高键位', () => {
    const single = singleKeys(getInstrument('晚风圆号'));
    const keyOf = (pitch) => single.find((key) => key.pitches[0] === pitch)?.key;
    assert.deepEqual([60, 62, 64, 65, 67, 69, 71].map(keyOf), ['Q', 'W', 'E', 'R', 'T', 'Y', 'U']);
    assert.deepEqual([48, 50, 52, 53, 55, 57, 59].map(keyOf), ['A', 'S', 'D', 'F', 'G', 'H', 'J']);
    assert.equal(INSTRUMENT_NAMES.includes('沃雅妮莎'), false);
    assert.equal(findInstrument('沃雅妮莎'), undefined);
});

test('一键和弦按音级集合匹配，不完整匹配仍用和弦，多余音太多则回退单键', () => {
    const yuco = getInstrument('悠可琴');
    const exact = [60, 64, 67].map((pitch) => ({ pitch, voice: '1', start: pos(1), duration: frac(1) }));
    const exactFit = fitNotes(exact, yuco);
    assert.equal(exactFit.chordUses.length, 1);
    assert.deepEqual(exactFit.chordUses[0].soundingPitches, [48, 52, 55]);
    assert.ok(exactFit.notes.every((note) => note.chord && note.key === 'Q'));

    const partial = [60, 64, 67, 71].map((pitch) => ({ pitch, voice: '1', start: pos(1), duration: frac(1) }));
    const partialFit = fitNotes(partial, yuco);
    assert.equal(partialFit.chordUses.length, 1);
    assert.equal(partialFit.notes.filter((note) => note.chord).length, 3);
    assert.equal(partialFit.notes.find((note) => !note.chord).key, 'J');

    const extra = [60, 64].map((pitch) => ({ pitch, voice: '1', start: pos(1), duration: frac(1) }));
    const extraFit = fitNotes(extra, yuco);
    assert.equal(extraFit.chordUses.length, 0);
    assert.ok(extraFit.notes.every((note) => !note.chord));
});

test('按键序列使用相对演奏开始的时间戳，并保留固定 30ms 同键间隔', () => {
    const raw = { type: 'jianpu', notes: ['@bpm=60', '1 1'], time_signature: '4/4' };
    const result = compilePitchScore(raw, '风物之诗琴');
    assert.deepEqual(result.sequence.events, [
        { atMs: 0, kind: 'down', key: 'A' },
        { atMs: 970, kind: 'up', key: 'A' },
        { atMs: 1000, kind: 'down', key: 'A' },
        { atMs: 2000, kind: 'up', key: 'A' },
    ]);
    assert.equal(result.sequence.durationMs, 2000);
});

test('音高按键调度合并同键重叠并报告，保留持续音的一次按下', () => {
    const raw = { type: 'jianpu', notes: ['@bpm=120', '@track=1', '1', '@track=2', '1:2'], time_signature: '4/4' };
    const result = compilePitchScore(raw, '风物之诗琴');
    assert.deepEqual(result.sequence, {
        events: [{ atMs: 0, kind: 'down', key: 'A' }, { atMs: 1000, kind: 'up', key: 'A' }],
        durationMs: 1000,
    });
    assert.ok(result.diagnostics.some((item) => item.code === 'key-overlap'));
});

test('音高按键调度对不足 30ms 的同键重按只提前松开并报告', () => {
    const raw = { type: 'jianpu', notes: ['@bpm=60', '1:1/64 1:1/64'], time_signature: '4/4' };
    const result = compilePitchScore(raw, '风物之诗琴');
    assert.deepEqual(result.sequence, {
        events: [
            { atMs: 0, kind: 'down', key: 'A' }, { atMs: 0, kind: 'up', key: 'A' },
            { atMs: 15.625, kind: 'down', key: 'A' }, { atMs: 31.25, kind: 'up', key: 'A' },
        ],
        durationMs: 31.25,
    });
    assert.ok(result.diagnostics.some((item) => item.code === 'key-retrigger'));
});

test('多声部同时出现的同键音符只按一次，谱内变速影响后续时间', () => {
    const raw = {
        type: 'jianpu',
        notes: ['@bpm=120', '1', '@bpm=60', '2', '@track=低音', '1'],
        time_signature: '4/4',
    };
    const result = compilePitchScore(raw, '风物之诗琴');
    const events = result.sequence.events;
    const downs = events.filter((event) => event.kind === 'down');
    assert.equal(downs.filter((event) => event.key === 'A').length, 1);
    const s = downs.find((event) => event.key === 'S');
    assert.equal(s.atMs, 500);
    assert.equal(result.sequence.durationMs, 1500);
});

test('音高编译展开琶音并报告就近匹配', () => {
    const raw = {
        type: 'staff',
        notes: ['M:4/4', 'L:1/4', 'K:C', '!arpeggio! [CEG] ^C'],
        time_signature: '4/4',
    };
    const result = compilePitchScore(raw, '风物之诗琴');
    assert.ok(!result.diagnostics.some((item) => item.code === 'unsupported-technique'));
    assert.ok(result.diagnostics.some((item) => item.code === 'nearest-pitch'));
    assert.deepEqual(result.document.notes.map((note) => note.pitch), [60, 64, 67, 61]);
    const downs = result.sequence.events.filter((event) => event.kind === 'down');
    assert.deepEqual(downs.slice(0, 3).map((event) => [event.key, event.atMs]), [['A', 0], ['D', 62.5], ['G', 125]]);
});

test('音高编译同时报告同键连击的调度告警', () => {
    const result = compilePitchScore({ type: 'jianpu', notes: ['@bpm=60', '1:1/64 1:1/64'], time_signature: '4/4' }, '风物之诗琴');
    assert.ok(result.diagnostics.some((item) => item.code === 'key-retrigger'));
});

test('鼓类乐器拒绝演奏音高乐谱', () => {
    const raw = { type: 'jianpu', notes: ['@bpm=120', '1'], time_signature: '4/4' };
    assert.throws(() => compilePitchScore(raw, '荒泷·盛世豪鼓'));
});

test('面板可选乐器都能编译同一份音高谱', () => {
    const raw = { type: 'jianpu', notes: ['@bpm=120', '1'], time_signature: '4/4' };
    assert.ok(INSTRUMENT_NAMES.length > 0);
    for (const name of INSTRUMENT_NAMES) {
        const result = compilePitchScore(raw, name);
        assert.ok(result.sequence.events.length > 0, name);
    }
});

test('超长音高谱的时长计算不展开事件数组', () => {
    const notes = ['@bpm=120', Array.from({ length: 130000 }, () => '1').join(' ')];
    const sequence = compilePitchScore({ type: 'jianpu', notes, time_signature: '4/4' }, '风物之诗琴').sequence;
    assert.ok(sequence.events.length >= 260000);
    assert.ok(sequence.durationMs > 0);
});
