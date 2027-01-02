import test from 'node:test';
import assert from 'node:assert/strict';
import { convertScore } from '../src/domain/score/legacy/convert.ts';
import { reverseLegacyScore } from '../src/domain/score/legacy/reverse.ts';
import { compilePitchScore } from '../src/domain/score/pitch/compile.ts';
import { positionToBeat } from '../src/domain/score/pitch/notation.ts';
import { getInstrument } from '../src/domain/instruments/profile.ts';

const FORMATS = ['staff', 'jianpu', 'midi'];
const SYNTHETIC_LEGACY = [
    { label: '旧 yuanqin 单键', raw: { type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: 'Q[4]W[4]E[4]R[4]' } },
    { label: '旧 midi 异步释放', raw: { type: 'midi', bpm: 90, time_signature: '4/4', ticks: 480, instrument: '风物之诗琴', notes: '*90|DQ10|UQ7|DW5|UW11|DE13|UE5' } },
    { label: '旧 keyboard 斜杠网格', raw: { type: 'keyboard', bpm: 120, time_signature: '4/4', instrument: '风物之诗琴', notes: 'Q---W---/[ER]--' } },
];

function assertSameSequence(original, converted, label) {
    const a = original.events;
    const b = converted.events;
    assert.equal(b.length, a.length, label + ' 按键事件数');
    for (let i = 0; i < a.length; i += 1) {
        assert.equal(b[i].kind, a[i].kind, label + ' 第 ' + i + ' 个事件种类');
        assert.equal(b[i].key.toUpperCase(), a[i].key.toUpperCase(), label + ' 第 ' + i + ' 个事件键位');
        assert.ok(Math.abs(b[i].atMs - a[i].atMs) < 1e-6, label + ' 第 ' + i + ' 个事件时间');
    }
    assert.ok(Math.abs(converted.durationMs - original.durationMs) < 1e-6, label + ' 时长');
}

function roundTrip(raw, format) {
    const result = reverseLegacyScore(raw, format);
    const compiled = compilePitchScore(result.score, result.score.instrument);
    return { result, compiled };
}

for (const format of FORMATS) {
    test('合成旧谱反推为 ' + format + '：三种旧编码的按键时间线保持原行为', () => {
        for (const { label, raw } of SYNTHETIC_LEGACY) {
            const original = convertScore(raw);
            const { result, compiled } = roundTrip(raw, format);
            assert.equal(result.format, format, label);
            assert.equal(result.score.type, format, label);
            assert.ok(Array.isArray(result.score.notes), label);
            assert.equal(compiled.document.notes.length, result.summary.notes, label + ' 音符数');
            assertSameSequence(original, compiled.sequence, label + ' ' + format);
        }
    });
}

test('旧 yuanqin 的附点、谱内变速与手动保持反推后保持原按键时间线', () => {
    const samples = ['A[4-*]B[8]%[60-%]C[4]', 'A[^]C[4]A[&]', 'A[4]B[4-#]', 'A[8-16.3]B[8-16.3]C[8-16.$]'];
    for (const notes of samples) {
        const raw = { type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes };
        const original = convertScore(raw);
        for (const format of FORMATS) {
            const { compiled } = roundTrip(raw, format);
            assertSameSequence(original, compiled.sequence, notes + ' ' + format);
        }
    }
});

test('旧 midi 的 D/U 异步释放、和弦与变速反推后保持原按键时间线', () => {
    const raw = {
        type: 'midi', bpm: 90, time_signature: '4/4', ticks: 480, instrument: '风物之诗琴',
        notes: '*90|DHEV10|UH7|UE5|UV11|DA9|UC13|UA5|DC15|UC5',
    };
    const original = convertScore(raw);
    for (const format of FORMATS) {
        const { compiled } = roundTrip(raw, format);
        assertSameSequence(original, compiled.sequence, '旧 midi ' + format);
    }
});

test('推荐乐器决定反推音高：余音的和弦键 Q 展开为 C3/E3/G3 三音', () => {
    const raw = { type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '余音,风物之诗琴', notes: 'Q[4]A[4]' };
    for (const format of FORMATS) {
        const { result, compiled } = roundTrip(raw, format);
        assert.equal(result.instrument, '余音');
        const beatOf = (note) => Number((note.absoluteBeat ?? positionToBeat(note.start, compiled.document.timeSignature)).n);
        const chord = compiled.document.notes.filter((note) => beatOf(note) === 0);
        assert.deepEqual(chord.map((note) => note.pitch).sort((a, b) => a - b), [48, 52, 55]);
        const melody = compiled.document.notes.filter((note) => beatOf(note) !== 0);
        assert.deepEqual(melody.map((note) => note.pitch), [60]);
    }
});

test('迁移模式跳过乐器定义之外的键位并给出诊断', () => {
    const raw = { type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: 'K[4]Q[4]' };
    const result = reverseLegacyScore(raw, 'staff', { skipUnknownKeys: true });
    assert.ok(result.diagnostics.some((item) => item.code === 'unknown-key'));
    const compiled = compilePitchScore(result.score, result.score.instrument);
    assert.ok(compiled.sequence.events.length > 0);
    assert.ok(compiled.document.notes.length > 0);
});

test('乐器定义之外的键位默认直接拒绝，不猜测音高', () => {
    const raw = { type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: 'K[4]' };
    for (const format of FORMATS) assert.throws(() => reverseLegacyScore(raw, format), Error);
});
