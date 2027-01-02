import test from 'node:test';
import assert from 'node:assert/strict';
import { convert } from '../src/domain/score/importers/keyboard.ts';
import { convertScore } from '../src/domain/score/legacy/convert.ts';

test('键盘谱转换器保留合法连音组并可直接被旧谱引擎解析', () => {
    const result = convert('A[8-16.3]B[8-16.3]C[8-16.$]', { bpm: 120 });
    assert.equal(result.ok, true, result.errors.map((error) => error.message).join('; '));
    const compiled = convertScore(result.score);
    assert.deepEqual(compiled.events.filter((event) => event.kind === 'down').map((event) => event.key), ['A', 'B', 'C']);
    assert.equal(result.stats.ms, compiled.durationMs);
});

test('键盘谱转换器拒绝未闭合连音与无法识别的时值载荷', () => {
    const tuplet = convert('A[4-8.3]');
    assert.equal(tuplet.ok, false);
    assert.ok(tuplet.errors.some((error) => error.message.includes('连音组未闭合')));
    const payload = convert('A[4-xyz]');
    assert.equal(payload.ok, false);
    assert.ok(payload.errors.length > 0);
});
