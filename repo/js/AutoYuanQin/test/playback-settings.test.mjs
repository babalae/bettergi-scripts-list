import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayType, normalizePauseHotkey, normalizePitchFlags, parsePlaybackSettings } from '../src/app/playback-settings.ts';

test('暂停快捷键规范修饰键顺序并拒绝单独字母键', () => {
    assert.equal(normalizePauseHotkey('F8'), 'F8');
    assert.equal(normalizePauseHotkey('Shift+Ctrl+P'), 'Ctrl+Shift+P');
    assert.equal(normalizePauseHotkey('A'), 'F8');
    assert.equal(normalizePauseHotkey('a'), 'F8');
});

test('单曲模式选中旧哈希文件名时按显示名找到重命名后的曲谱', () => {
    const names = ['卡农 - a1b2c3d4', '小星星 - e5f6a7b8'];
    const config = parsePlaybackSettings({
        type_select: '单曲循环', music_selector: '卡农 - deadbeef', pause_hotkey: 'A', music_repeat: '0', repeat_interval: '5',
    }, names);
    assert.equal(config.playType, PlayType.SingleMusicRepeat);
    assert.deepEqual(config.musicQueue, ['卡农 - a1b2c3d4']);
    assert.equal(config.pauseHotkey, 'F8');
});

test('队列按曲库完整名称匹配，曲名里的空格不会被拆成错误曲目', () => {
    const names = ['Always with Me - LZ5hp0vW', '铃芽之旅[Suzume] - X9iLJvA7', 'Take me hand - Kk1v64TG'];
    const single = parsePlaybackSettings({ type_select: '队列单次执行', music_queue: 'Take me hand' }, names);
    assert.deepEqual(single.musicQueue, ['Take me hand - Kk1v64TG']);
    const multiple = parsePlaybackSettings({ type_select: '队列单次执行', music_queue: 'Take me hand 铃芽之旅' }, names);
    assert.deepEqual(multiple.musicQueue, ['Take me hand - Kk1v64TG', '铃芽之旅[Suzume] - X9iLJvA7']);
});

test('禁用和弦键与锁定八度可分别启用，同时存在时按锁定八度归一', () => {
    const defaults = parsePlaybackSettings({}, []);
    assert.equal(defaults.disableChordKeys, false);
    assert.equal(defaults.lockOctave, false);

    const disabled = parsePlaybackSettings({ disable_chord_keys: true }, []);
    assert.equal(disabled.disableChordKeys, true);
    assert.equal(disabled.lockOctave, false);

    const locked = parsePlaybackSettings({ lock_octave: true }, []);
    assert.equal(locked.disableChordKeys, false);
    assert.equal(locked.lockOctave, true);

    const both = parsePlaybackSettings({ disable_chord_keys: true, lock_octave: true }, []);
    assert.equal(both.disableChordKeys, false);
    assert.equal(both.lockOctave, true);
    assert.deepEqual(normalizePitchFlags('true', 1), { disableChordKeys: false, lockOctave: false });
});

test('旧版乐谱迁移默认禁用，只有显式启用时才允许迁移', () => {
    const defaults = parsePlaybackSettings({}, []);
    assert.equal(defaults.migrateLegacyScores, false);
    const stringValue = parsePlaybackSettings({ migrate_legacy_scores: 'true' }, []);
    assert.equal(stringValue.migrateLegacyScores, false);
    const enabled = parsePlaybackSettings({ migrate_legacy_scores: true }, []);
    assert.equal(enabled.migrateLegacyScores, true);
});
