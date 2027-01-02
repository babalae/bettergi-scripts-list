import test from 'node:test';
import assert from 'node:assert/strict';
import { PlaybackSession, randomRhythmOffset, runPlaybackQueue } from '../src/app/playback.ts';
import { buildCatalog, readScore, scanLibrary, saveScoreToLibrary, syncMusicSelector } from '../src/app/library.ts';
import { compileScore } from '../src/domain/score/compile.ts';
import { sha256To8 } from '../src/core/sha256.ts';

test('暂停释放长音，继续时重新按下并最终全部抬起', async () => {
    const log = [];
    let session;
    let now = 0;
    let sleeps = 0;
    const io = {
        sleep: async (ms) => {
            now += ms;
            sleeps += 1;
            if (sleeps === 1) { session.pause(); log.push('pause'); }
            else if (sleeps === 2) { session.resume(); log.push('resume'); }
        },
        keyDown: (key) => log.push('down:' + key),
        keyUp: (key) => log.push('up:' + key),
        now: () => now,
        random: () => 0.5,
    };
    session = new PlaybackSession(io);
    const plan = {
        events: [{ atMs: 0, kind: 'down', key: 'A' }, { atMs: 100, kind: 'up', key: 'A' }],
        durationMs: 100,
    };
    const outcome = await session.play(plan);
    assert.deepEqual(log, ['down:A', 'up:A', 'pause', 'down:A', 'resume', 'up:A']);
    assert.equal(outcome, 'finished');
});

test('停止后不再触发音符动作并释放已按下的键', async () => {
    const log = [];
    let session;
    let now = 0;
    let sleeps = 0;
    const io = {
        sleep: async (ms) => { now += ms; sleeps += 1; if (sleeps === 1) { session.stop(); log.push('stop'); } },
        keyDown: (key) => log.push('down:' + key),
        keyUp: (key) => log.push('up:' + key),
        now: () => now,
        random: () => 0.5,
    };
    session = new PlaybackSession(io);
    const plan = {
        events: [{ atMs: 0, kind: 'down', key: 'A' }, { atMs: 20, kind: 'up', key: 'A' }, { atMs: 40, kind: 'down', key: 'B' }],
        durationMs: 40,
    };
    const outcome = await session.play(plan);
    assert.deepEqual(log, ['down:A', 'up:A', 'stop']);
    assert.equal(outcome, 'stopped');
});

test('闭环调度按绝对时间纠正，不随等待次数累积误差', async () => {
    let now = 0;
    const events = [];
    const io = {
        sleep: async (ms) => { now += Math.ceil(ms / 16) * 16; },
        keyDown: (key) => events.push({ kind: 'down', key, at: now }),
        keyUp: (key) => events.push({ kind: 'up', key, at: now }),
        now: () => now,
        random: () => 0.5,
    };
    const session = new PlaybackSession(io);
    const plan = {
        events: [
            { atMs: 30, kind: 'down', key: 'A' },
            { atMs: 60, kind: 'up', key: 'A' },
            { atMs: 90, kind: 'down', key: 'B' },
            { atMs: 600, kind: 'up', key: 'B' },
        ],
        durationMs: 600,
    };
    assert.equal(await session.play(plan), 'finished');
    assert.deepEqual(events.map((event) => event.at), [32, 64, 96, 608]);
    for (const [index, target] of [30, 60, 90, 600].entries()) {
        assert.ok(events[index].at - target <= 16, `目标 ${target}ms 的误差超过一个定时器刻度`);
    }
});

test('免责按键 I 由按键层统一注入', async () => {
    const log = [];
    const random = [0.2, 0.8];
    let now = 0;
    const io = {
        sleep: async (ms) => { now += ms; },
        keyDown: (key) => log.push('down:' + key),
        keyUp: (key) => log.push('up:' + key),
        keyPress: (key) => log.push('press:' + key),
        now: () => now,
        random: () => random.shift() ?? 0.5,
    };
    const session = new PlaybackSession(io);
    const plan = {
        events: [{ atMs: 0, kind: 'down', key: 'A' }, { atMs: 10, kind: 'up', key: 'A' }],
        durationMs: 10,
    };
    await session.play(plan);
    assert.deepEqual(log, ['press:I', 'down:A', 'up:A']);
});

test('调试节奏偏移只在启用且参数有效时改变时长', () => {
    assert.equal(randomRhythmOffset(100, false, '1 10', () => 0), 100);
    assert.equal(randomRhythmOffset(100, true, '0 10', () => 0), 100);
    assert.equal(randomRhythmOffset(100, true, '1 10', () => 0), 90);
});

test('歌曲开始前的暂停不会被首曲重置，恢复后才按下按键', async () => {
    const log = [];
    let now = 0;
    let resumeSleeps = 0;
    let session;
    const io = {
        sleep: async (ms) => {
            now += ms;
            if (session.isPaused && ++resumeSleeps === 2) { session.resume(); log.push('resume'); }
        },
        keyDown: (key) => log.push('down:' + key),
        keyUp: (key) => log.push('up:' + key),
        now: () => now,
        random: () => 0.5,
    };
    session = new PlaybackSession(io);
    session.pause();
    log.push('pause');
    const outcome = await session.play({
        events: [{ atMs: 0, kind: 'down', key: 'A' }, { atMs: 100, kind: 'up', key: 'A' }],
        durationMs: 100,
    });
    assert.equal(outcome, 'finished');
    assert.deepEqual(log, ['pause', 'resume', 'down:A', 'up:A']);
});

test('队列间隔在暂停期间冻结，恢复后只补足剩余时间', async () => {
    let now = 0;
    let pausedSleeps = 0;
    let session;
    const io = {
        sleep: async (ms) => {
            now += ms;
            if (session.isPaused && ++pausedSleeps === 2) session.resume();
        },
        keyDown: () => { }, keyUp: () => { }, now: () => now, random: () => 0.5,
    };
    session = new PlaybackSession(io);
    session.pause();
    await session.wait(500);
    assert.equal(now, 540);
    assert.equal(session.isPaused, false);
});

test('队列和循环只在还有下一首或下一轮时等待', async () => {
    const played = [];
    const waits = [];
    const session = { isPlaying: true, wait: async (ms) => { waits.push(ms); } };
    await runPlaybackQueue(session, 2, async (index) => { played.push(index); }, {
        repeatTimes: 2, alwaysRepeat: false, queueIntervalMs: 1000, repeatIntervalMs: 2000,
    });
    assert.deepEqual(played, [0, 1, 0, 1]);
    assert.deepEqual(waits, [1000, 2000, 1000]);
});

function makeStorage(files) {
    const map = new Map(Object.entries(files));
    return {
        readText: (p) => { if (!map.has(p)) throw new Error('missing ' + p); return map.get(p); },
        writeText: (p, content) => { map.set(p, content); return true; },
        readPathSync: (dir) => Array.from(map.keys()).filter((key) => key.startsWith(dir)),
        isFolder: () => false,
        isExists: (p) => map.has(p),
        renamePath: (from, to) => { if (!map.has(from) || map.has(to)) return false; map.set(to, map.get(from)); map.delete(from); return true; },
        readImageMatSync: () => null,
        files: map,
    };
}

test('曲谱库按 notes 哈希整理文件名并同步配置曲谱列表', () => {
    const notes = ['M:4/4', 'L:1/4', 'K:C', 'C'];
    const hash = sha256To8(notes.join('\n'));
    const storage = makeStorage({
        'assets/score_file/小星星.json': JSON.stringify({ name: '小星星', type: 'staff', notes }),
        'settings.json': JSON.stringify([{ name: 'music_selector', options: ['旧曲谱'] }]),
    });
    const names = scanLibrary(storage, 'assets/score_file/');
    assert.deepEqual(names, [`小星星 - ${hash}`]);
    assert.ok(storage.files.has(`assets/score_file/小星星 - ${hash}.json`));
    const sync = syncMusicSelector(storage, 'settings.json', names);
    assert.equal(sync.updated, true);
    assert.deepEqual(JSON.parse(storage.readText('settings.json'))[0].options, names);
});

test('宿主保存制谱结果时校验并写入曲谱库', () => {
    const storage = makeStorage({});
    const score = { name: '测试曲', author: '测试', instrument: '风物之诗琴', type: 'yuanqin', bpm: '120', time_signature: '4/4', notes: 'C[4]' };
    const name = saveScoreToLibrary(storage, 'assets/score_file/', score);
    assert.equal(name, `测试曲 - ${sha256To8(score.notes)}`);
    assert.deepEqual(JSON.parse(storage.readText(`assets/score_file/${name}.json`)).notes, score.notes);
    assert.throws(() => saveScoreToLibrary(storage, 'assets/score_file/', { ...score, notes: '' }));
});

test('同名且 notes 相同但元数据变化时覆盖保存', () => {
    const storage = makeStorage({});
    const original = { name: '测试曲', type: 'jianpu', bpm: 120, time_signature: '4/4', instrument: '风物之诗琴', notes: ['@bpm=120', '1 2'] };
    const name = saveScoreToLibrary(storage, 'assets/score_file/', original);
    const updated = { ...original, bpm: 60, time_signature: '3/4', instrument: '悠可琴' };
    assert.equal(saveScoreToLibrary(storage, 'assets/score_file/', updated), name);
    const saved = JSON.parse(storage.readText(`assets/score_file/${name}.json`));
    assert.equal(saved.bpm, 60);
    assert.equal(saved.time_signature, '3/4');
    assert.equal(saved.instrument, '悠可琴');
});

test('曲库扫描只去掉八位哈希后缀，保留曲名里的普通横线', () => {
    const notes = ['M:4/4', 'L:1/4', 'K:C', 'C'];
    const hash = sha256To8(notes.join('\n'));
    const fileName = '我的歌 - 现场版.json';
    const storage = makeStorage({ [`assets/score_file/${fileName}`]: JSON.stringify({ name: '我的歌 - 现场版', type: 'staff', notes }) });
    assert.deepEqual(scanLibrary(storage, 'assets/score_file/'), [`我的歌 - 现场版 - ${hash}`]);
    assert.ok(storage.files.has(`assets/score_file/我的歌 - 现场版 - ${hash}.json`));
});

test('宿主保存新简谱与五线谱列表的 notes 保持数组并可计算目录时长', () => {
    const storage = makeStorage({});
    const jianpu = { name: '新简谱', type: 'jianpu', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: ['@bpm=120', '1 2'] };
    const staff = { name: '新五线谱', type: 'staff', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: ['M:4/4', 'L:1/4', 'K:C', 'C D'] };
    const jianpuName = saveScoreToLibrary(storage, 'assets/score_file/', jianpu);
    const staffName = saveScoreToLibrary(storage, 'assets/score_file/', staff);
    const savedJianpu = JSON.parse(storage.readText(`assets/score_file/${jianpuName}.json`));
    const savedStaff = JSON.parse(storage.readText(`assets/score_file/${staffName}.json`));
    assert.deepEqual(savedJianpu.notes, jianpu.notes);
    assert.deepEqual(savedStaff.notes, staff.notes);
    assert.equal(jianpuName, `新简谱 - ${sha256To8(jianpu.notes.join('\n'))}`);
    const catalog = buildCatalog(storage, 'assets/score_file/', [jianpuName, staffName]);
    assert.equal(catalog[jianpuName].duration, 1000);
    assert.equal(catalog[staffName].duration, 1000);
    assert.equal(catalog[jianpuName].name, '新简谱');
    assert.equal(catalog[jianpuName].bpm, 120);
    assert.equal(catalog[jianpuName].timeSignature, '4/4');
    assert.deepEqual(catalog[jianpuName].instruments, ['风物之诗琴']);
    assert.throws(() => saveScoreToLibrary(storage, 'assets/score_file/', { ...jianpu, name: '空简谱', notes: [] }));
});

test('曲库保留曲谱 JSON 中除音乐 notes 外的全部字段', () => {
    const storage = makeStorage({});
    const raw = {
        name: '元数据测试', author: '谱师', instrument: '风物之诗琴', description: '',
        time_signature: '4/4', composer: '曲师', arranger: '编曲师', bpm: '120',
        type: 'jianpu', ticks: 480, notes: ['@bpm=120', '1 2'],
        extraObject: { '舞台': '原神' }, extraList: ['甲', '乙'],
    };
    const name = saveScoreToLibrary(storage, 'assets/score_file/', raw);
    const fields = buildCatalog(storage, 'assets/score_file/', [name])[name].fields;
    assert.deepEqual(fields.map((field) => field.key), [
        'name', 'author', 'instrument', 'description', 'time_signature', 'composer', 'arranger',
        'bpm', 'type', 'ticks', 'extraObject', 'extraList',
    ]);
    const values = Object.fromEntries(fields.map((field) => [field.key, field.value]));
    assert.equal(values.name, '元数据测试');
    assert.equal(values.author, '谱师');
    assert.equal(values.instrument, '风物之诗琴');
    assert.equal(values.description, '（空）');
    assert.equal(values.time_signature, '4/4');
    assert.equal(values.composer, '曲师');
    assert.equal(values.arranger, '编曲师');
    assert.equal(values.bpm, '120');
    assert.equal(values.type, 'jianpu');
    assert.equal(values.ticks, '480');
    assert.equal(values.extraObject, '{\n  "舞台": "原神"\n}');
    assert.equal(values.extraList, '[\n  "甲",\n  "乙"\n]');
    assert.equal(Object.prototype.hasOwnProperty.call(values, 'notes'), false);
});

test('旧 MIDI 字符串与新 MIDI 音符列表分别使用旧转换和音高拟合路径', () => {
    const oldMidi = { name: '旧MIDI', type: 'midi', bpm: 90, time_signature: '4/4', ticks: 480, notes: '*90|DAB240|UAB240' };
    const newMidi = { name: '新MIDI', type: 'midi', bpm: 90, time_signature: '4/4', ticks: 480, instrument: '风物之诗琴', notes: ['@tempo|0|90', '1|0|480|60'] };
    const storage = makeStorage({});
    const oldName = saveScoreToLibrary(storage, 'assets/score_file/', oldMidi);
    const newName = saveScoreToLibrary(storage, 'assets/score_file/', newMidi);
    const catalog = buildCatalog(storage, 'assets/score_file/', [oldName, newName]);
    assert.ok(catalog[oldName].duration > 0);
    assert.ok(catalog[newName].duration > 0);
});

test('曲库扫描默认不迁移旧谱，关闭迁移时仍保留原文件并按旧解析路径播放', () => {
    const oldYuanqin = { name: '旧五线谱', author: '测试', type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: 'Q[4]W[4]' };
    const oldMidi = { name: '旧MIDI', author: '测试', type: 'midi', bpm: 90, time_signature: '4/4', ticks: 480, instrument: '风物之诗琴', notes: '*90|DAB240|UAB240' };
    const storage = makeStorage({
        'assets/score_file/旧五线谱.json': JSON.stringify(oldYuanqin),
        'assets/score_file/旧MIDI.json': JSON.stringify(oldMidi),
    });
    const names = scanLibrary(storage, 'assets/score_file/');
    const staffName = names.find((name) => name.startsWith('旧五线谱 - '));
    const midiName = names.find((name) => name.startsWith('旧MIDI - '));
    assert.ok(staffName && midiName);
    const staffRaw = JSON.parse(storage.readText(`assets/score_file/${staffName}.json`));
    const midiRaw = JSON.parse(storage.readText(`assets/score_file/${midiName}.json`));
    assert.equal(staffRaw.type, 'yuanqin');
    assert.equal(typeof staffRaw.notes, 'string');
    assert.equal(midiRaw.type, 'midi');
    assert.equal(typeof midiRaw.notes, 'string');
    assert.ok(compileScore(staffRaw, staffRaw.instrument).events.length > 0);
    assert.ok(compileScore(midiRaw, midiRaw.instrument).events.length > 0);
    const loaded = readScore(storage, 'assets/score_file/', staffName);
    assert.equal(loaded.raw.type, 'yuanqin');
    assert.equal(typeof loaded.raw.notes, 'string');
});

test('启用迁移时曲库扫描把旧 yuanqin 与旧 midi 迁移并原地写回，keyboard 保留旧格式', () => {
    const oldYuanqin = { name: '旧五线谱', author: '测试', type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: 'Q[4]W[4]' };
    const oldMidi = { name: '旧MIDI', author: '测试', type: 'midi', bpm: 90, time_signature: '4/4', ticks: 480, instrument: '风物之诗琴', notes: '*90|DAB240|UAB240' };
    const keyboard = { name: '旧键盘', author: '测试', type: 'keyboard', bpm: 120, time_signature: '4/4', instrument: '风物之诗琴', notes: 'Q---W---/[ER]--' };
    const storage = makeStorage({
        'assets/score_file/旧五线谱.json': JSON.stringify(oldYuanqin),
        'assets/score_file/旧MIDI.json': JSON.stringify(oldMidi),
        'assets/score_file/旧键盘.json': JSON.stringify(keyboard),
    });
    const names = scanLibrary(storage, 'assets/score_file/', true);
    const staffName = names.find((name) => name.startsWith('旧五线谱 - '));
    const midiName = names.find((name) => name.startsWith('旧MIDI - '));
    const keyboardName = names.find((name) => name.startsWith('旧键盘 - '));
    assert.ok(staffName && midiName && keyboardName);

    const staffRaw = JSON.parse(storage.readText(`assets/score_file/${staffName}.json`));
    assert.equal(staffRaw.type, 'staff');
    assert.ok(Array.isArray(staffRaw.notes));
    assert.equal(staffName, `旧五线谱 - ${sha256To8(staffRaw.notes.join('\n'))}`);
    assert.ok(compileScore(staffRaw, staffRaw.instrument).events.length > 0);

    const midiRaw = JSON.parse(storage.readText(`assets/score_file/${midiName}.json`));
    assert.equal(midiRaw.type, 'midi');
    assert.ok(Array.isArray(midiRaw.notes));
    assert.ok(compileScore(midiRaw, midiRaw.instrument).events.length > 0);

    const keyboardRaw = JSON.parse(storage.readText(`assets/score_file/${keyboardName}.json`));
    assert.equal(keyboardRaw.type, 'keyboard');
    assert.equal(typeof keyboardRaw.notes, 'string');
});

test('按曲名读取缺省 type 的旧谱仅在启用迁移时迁移，无法迁移时保留原文件', () => {
    const storage = makeStorage({
        'assets/score_file/缺省类型.json': JSON.stringify({ name: '缺省类型', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: 'K[4]Q[4]' }),
        'assets/score_file/鼓旧谱.json': JSON.stringify({ name: '鼓旧谱', type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '荒泷·盛世豪鼓', notes: 'A[4]B[4]' }),
    });
    const untouched = readScore(storage, 'assets/score_file/', '缺省类型');
    assert.equal(untouched.raw.type, undefined);
    assert.equal(typeof untouched.raw.notes, 'string');
    assert.equal(JSON.parse(storage.readText('assets/score_file/缺省类型.json')).type, undefined);
    assert.ok(compileScore(untouched.raw).events.length > 0);

    const migrated = readScore(storage, 'assets/score_file/', '缺省类型', true);
    assert.equal(migrated.raw.type, 'staff');
    assert.ok(Array.isArray(migrated.raw.notes));
    assert.equal(JSON.parse(storage.readText('assets/score_file/缺省类型.json')).type, 'staff');

    const fallback = readScore(storage, 'assets/score_file/', '鼓旧谱', true);
    assert.equal(fallback.raw.type, 'yuanqin');
    assert.equal(typeof fallback.raw.notes, 'string');
    assert.equal(JSON.parse(storage.readText('assets/score_file/鼓旧谱.json')).type, 'yuanqin');
});
