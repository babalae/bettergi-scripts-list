import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadOperationSnapshot, saveOperationSnapshot, OPERATION_SNAPSHOT_VERSION } from '../src/app/operation-snapshot.ts';

function makeStorage(files = new Map()) {
    return {
        files,
        readText(path) { if (!files.has(path)) throw new Error(`文件不存在：${path}`); return files.get(path); },
        writeText(path, content) { files.set(path, content); return true; },
        readPathSync() { return []; },
        isFolder() { return false; },
        isExists(path) { return files.has(path); },
        renamePath() { return true; },
        readImageMatSync() { throw new Error('测试中未使用图片'); },
    };
}

test('操作快照只保存已知设置字段并可完整恢复', () => {
    const storage = makeStorage();
    assert.equal(saveOperationSnapshot(storage, 'assets/operation-snapshot.json', {
        music_selector: '轻涟-修改版 - 12345678',
        instrument: '谐律键琴',
        auto_switch: false,
        pause_hotkey: 'Ctrl+P',
        unknown: '忽略',
        cover: '不是布尔值',
    }), true);
    const saved = JSON.parse(storage.files.get('assets/operation-snapshot.json'));
    assert.equal(saved.version, OPERATION_SNAPSHOT_VERSION);
    assert.equal(typeof saved.savedAt, 'string');
    assert.deepEqual(saved.config, {
        music_selector: '轻涟-修改版 - 12345678',
        instrument: '谐律键琴',
        auto_switch: false,
        pause_hotkey: 'Ctrl+P',
    });
    assert.deepEqual(loadOperationSnapshot(storage, 'assets/operation-snapshot.json'), {
        exists: true,
        config: saved.config,
    });
});

test('缺失或损坏的操作快照会回退为空配置', () => {
    const storage = makeStorage();
    assert.deepEqual(loadOperationSnapshot(storage, 'assets/operation-snapshot.json'), { exists: false, config: {} });
    storage.files.set('assets/operation-snapshot.json', '{损坏');
    const broken = loadOperationSnapshot(storage, 'assets/operation-snapshot.json');
    assert.equal(broken.exists, true);
    assert.deepEqual(broken.config, {});
    assert.ok(broken.error);
});

async function runHost(settings, incoming, files) {
    const code = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8');
    const queue = [...incoming];
    const sent = [];
    const responded = [];
    let closed = false;
    class FakeHook { onKeyDown() {} onKeyUp() {} removeAllListeners() {} dispose() {} }
    const sandbox = {
        settings,
        file: {
            readTextSync: (path) => path === 'settings.json' ? '[]' : (() => { if (!files.has(path)) throw new Error(`文件不存在：${path}`); return files.get(path); })(),
            writeTextSync: (path, content) => { files.set(path, content); return true; },
            readPathSync: () => [],
            isFolder: () => false,
            isExists: (path) => files.has(path),
            renamePathSync: () => true,
            readImageMatSync: () => { throw new Error('测试中未使用图片'); },
        },
        KeyMouseHook: FakeHook,
        sleep: () => undefined,
        log: { info() {}, warn() {}, error() {}, debug() {} },
        htmlMask: {
            show: () => 'win-snapshot',
            setClickThrough() {},
            exists: () => !closed && queue.length > 0,
            send: (id, url, data) => sent.push({ id, url, data }),
            respond: (id, requestId, data) => responded.push({ id, requestId, data }),
            receive: () => Promise.resolve(queue.shift() ?? null),
            close: () => { closed = true; return true; },
        },
        console,
    };
    vm.createContext(sandbox);
    await vm.runInContext(code, sandbox, { filename: 'main.js' });
    return { sent, responded };
}

test('已构建宿主在下次生命周期恢复上一次保存的操作快照', { timeout: 5000 }, async () => {
    const files = new Map();
    const first = await runHost({ cover: true, pause_hotkey: 'F8' }, [
        JSON.stringify({ url: '/config/snapshot', data: JSON.stringify({ settings: {
            cover: true,
            music_selector: '轻涟-修改版 - 12345678',
            instrument: '谐律键琴',
            type_select: '单曲循环',
            auto_switch: false,
            pause_hotkey: 'Ctrl+P',
            music_repeat: '3',
        } }), requestId: 'req-save' }),
        JSON.stringify({ url: '/window/close', requestId: 'req-close-1' }),
    ], files);
    assert.ok(first.responded.some((item) => item.requestId === 'req-save' && JSON.parse(item.data).ok === true));
    const snapshotPath = 'assets/operation-snapshot.json';
    assert.equal(files.has(snapshotPath), true);
    const snapshot = JSON.parse(files.get(snapshotPath));
    assert.equal(snapshot.config.music_selector, '轻涟-修改版 - 12345678');
    assert.equal(snapshot.config.auto_switch, false);

    const second = await runHost({ cover: true, music_selector: '旧曲', instrument: '风物之诗琴', pause_hotkey: 'F8' }, [
        JSON.stringify({ url: '/config/settings', requestId: 'req-settings-2' }),
        JSON.stringify({ url: '/window/close', requestId: 'req-close-2' }),
    ], files);
    const pushed = second.sent.find((item) => item.url === '/config/settings');
    const payload = JSON.parse(pushed.data);
    assert.equal(payload.settings.music_selector, '轻涟-修改版 - 12345678');
    assert.equal(payload.settings.instrument, '谐律键琴');
    assert.equal(payload.settings.type_select, '单曲循环');
    assert.equal(payload.settings.auto_switch, false);
    assert.equal(payload.settings.pause_hotkey, 'Ctrl+P');
    assert.equal(payload.settings.music_repeat, '3');
});
