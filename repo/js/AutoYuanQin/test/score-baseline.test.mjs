import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileScore } from '../src/domain/score/compile.ts';
import { convertScore } from '../src/domain/score/legacy/convert.ts';
import { scoreInfoFromRaw } from '../src/domain/score/model/raw.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scoreDir = path.join(root, 'assets/score_file');
const readScoreFileFrom = (dir, file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));

test('曲库全部为新版音高谱且都能编译为按键序列', () => {
    const files = fs.readdirSync(scoreDir).filter((file) => file.endsWith('.json'));
    assert.ok(files.length > 0);
    for (const file of files) {
        const raw = readScoreFileFrom(scoreDir, file);
        assert.ok(raw.type === 'staff' || raw.type === 'jianpu' || (raw.type === 'midi' && Array.isArray(raw.notes)), file + ' 应为新版记谱');
        const actual = compileScore(raw, raw.instrument);
        assert.ok(Array.isArray(actual.events), file);
        assert.ok(actual.events.length > 0, file);
    }
});

test('旧格式曲谱（yuanqin、midi、keyboard）仍能读取并转换为按键序列', () => {
    const samples = [
        { type: 'yuanqin', bpm: '80', time_signature: '4/4', notes: 'Z[4]Z[4]C[4]' },
        { type: 'midi', bpm: 90, time_signature: '4/4', ticks: 480, notes: '*90|DZ10|UZ7|DC5' },
        { type: 'keyboard', bpm: 120, time_signature: '4/4', notes: 'Q---W---/[ER]--' },
    ];
    for (const raw of samples) {
        const actual = convertScore(raw);
        assert.equal(scoreInfoFromRaw(raw).type, raw.type);
        assert.ok(Array.isArray(actual.events));
        assert.ok(actual.events.length > 0);
    }
});

test('旧五线谱：四分音符、重复音与固定 BPM 的时长保持原行为', () => {
    const raw = { type: 'yuanqin', bpm: '80', time_signature: '4/4', instrument: '风物之诗琴', notes: 'Z[4]Z[4]C[4]C[4]' };
    const actual = convertScore(raw);
    const downs = actual.events.filter((event) => event.kind === 'down');
    assert.equal(scoreInfoFromRaw(raw).bpm, 80);
    assert.equal(downs.length, 4);
    assert.deepEqual(downs.map((event) => event.key), ['Z', 'Z', 'C', 'C']);
    assert.equal(actual.durationMs, 3000);
});

test('旧 MIDI：D/U 音符、起始休止与开头变速保留为统一时间线', () => {
    const raw = { type: 'midi', bpm: 120, time_signature: '4/4', ticks: 480, instrument: '风物之诗琴', notes: '*90|D@480|DG240|UG240|DU240' };
    const actual = convertScore(raw);
    assert.equal(scoreInfoFromRaw(raw).type, 'midi');
    const downs = actual.events.filter((event) => event.kind === 'down');
    assert.deepEqual(downs.map((event) => event.key), ['G', 'U']);
    assert.ok(Math.abs(downs[0].atMs - 1000) < 1e-6);
    assert.ok(Math.abs(downs[1].atMs - 5000 / 3) < 1e-6);
});

test('旧键盘谱：斜杠网格、异步和弦与三位小数拍位保留为精确拍位', () => {
    const raw = { type: 'keyboard', bpm: 120, time_signature: '4/4', instrument: '风物之诗琴', notes: 'Q---W---/[ER]--' };
    const actual = convertScore(raw);
    assert.equal(scoreInfoFromRaw(raw).type, 'keyboard');
    assert.equal(actual.events.length, 8);
    assert.equal(actual.events[0].kind, 'down');
    assert.equal(actual.events[0].key, 'Q');
    const downs = actual.events.filter((event) => event.kind === 'down');
    assert.deepEqual(downs.map((event) => event.key), ['Q', 'W', 'E', 'R']);
    const chord = downs.filter((event) => event.key === 'E' || event.key === 'R');
    assert.ok(Math.abs(chord[0].atMs - 4000.5) < 1e-6);
    assert.ok(Math.abs(chord[1].atMs - 4750.5) < 1e-6);
});

test('旧五线谱：倚音、附点、连音与旧保持/变速分支保持原行为', () => {
    const convert = (notes) => convertScore({ type: 'yuanqin', bpm: '120', time_signature: '4/4', notes });
    const ornament = convert('A[4]B[4-#]');
    assert.deepEqual(ornament.events.map((event) => event.atMs), [0, 468.75, 468.75, 500]);
    assert.equal(convert('A[4-*]').durationMs, 750);
    const triplet = convert('A[8-16.3]B[8-16.3]C[8-16.$]');
    const tripletDowns = triplet.events.filter((event) => event.kind === 'down');
    assert.deepEqual(tripletDowns.map((event) => event.key), ['A', 'B', 'C']);
    assert.ok(Math.abs(tripletDowns[1].atMs - 1000 / 12) < 1e-9);
    assert.ok(Math.abs(tripletDowns[2].atMs - 2000 / 12) < 1e-9);
    const tempo = convert('C[4]%[60-%]D[4]');
    assert.deepEqual(tempo.events.map((event) => event.atMs), [0, 500, 500, 1500]);
    const manual = convert('A[^]A[&]C[4]');
    assert.deepEqual(manual.events.map((event) => event.kind + event.key), ['downA', 'upA', 'downC', 'upC']);
    assert.deepEqual(manual.events.map((event) => event.atMs), [0, 0, 0, 500]);
});

test('时长以最后实际事件为准，不附加尾部休止', () => {
    const sequence = compileScore({ type: 'jianpu', bpm: 120, time_signature: '4/4', notes: ['@bpm=120', '1 0 0 0'] }, '风物之诗琴');
    assert.equal(sequence.durationMs, 500);
});

test('旧谱未闭合括号与非法速度明确报错而不是卡死', () => {
    const convert = (notes) => convertScore({ type: 'yuanqin', bpm: '120', time_signature: '4/4', notes });
    assert.throws(() => convert('(A'));
    assert.throws(() => convert('A[4'));
    assert.throws(() => convertScore({ type: 'yuanqin', bpm: 0, time_signature: '4/4', notes: 'A[4]' }));
    assert.throws(() => convert('A[4]%[0-%]C[4]'));
});

test('超长旧谱的时长计算不展开事件数组', () => {
    const sequence = convertScore({ type: 'yuanqin', bpm: '120', time_signature: '4/4', notes: 'A[4]'.repeat(130000) });
    assert.equal(sequence.events.length, 260000);
    assert.equal(sequence.durationMs, 130000 * 500);
});
