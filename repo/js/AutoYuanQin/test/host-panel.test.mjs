import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { requestFrom } from '../src/ui/shared/bridge.ts';
import { hostSleep } from '../src/core/host.ts';

test('页面桥接使用 htmlMask.request 并解开 BetterGI 响应信封', async () => {
    const calls = [];
    const bridge = {
        async request(url, data) {
            calls.push({ url, data });
            return { url, data: JSON.stringify({ ok: true, name: '已保存曲谱' }), requestId: 'req-1' };
        },
    };
    const result = await requestFrom(bridge, '/score/save', { name: '测试曲' });
    assert.deepEqual(calls, [{ url: '/score/save', data: { name: '测试曲' } }]);
    assert.deepEqual(result, { ok: true, name: '已保存曲谱' });
});

test('缺少 htmlMask 时页面请求会拒绝', async () => {
    await assert.rejects(requestFrom(undefined, '/page/ready', {}));
});

test('播放休眠向宿主传递整数毫秒', async () => {
    const calls = [];
    globalThis.sleep = (milliseconds) => { calls.push(milliseconds); return Promise.resolve(); };
    await hostSleep(12.7);
    await hostSleep(0.26);
    await hostSleep(-3);
    assert.deepEqual(calls, [13, 1, 0]);
});

test('构建后的 main.js 顶层返回等待面板主流程的 Promise 并回应请求', { timeout: 5000 }, async () => {
    const code = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8');
    const incoming = [
        JSON.stringify({ url: '/page/ready', data: { status: 'ready' }, requestId: 'req-ready' }),
        JSON.stringify({ url: '/config/settings', data: 'init', requestId: 'req-settings' }),
        JSON.stringify({ url: '/config/update', data: JSON.stringify({ settings: { cover: true, pause_hotkey: 'F8' } }), requestId: 'req-update' }),
        JSON.stringify({ url: '/window/close', requestId: 'req-close' }),
    ];
    const totalIncoming = incoming.length;
    const sent = [];
    const responded = [];
    const shown = [];
    let closed = false;
    let polls = 0;
    class FakeHook {
        onKeyDown() {}
        onKeyUp() {}
        removeAllListeners() {}
        dispose() {}
    }
    const sandbox = {
        settings: { cover: true, pause_hotkey: 'F8' },
        file: {
            readTextSync: () => '[]',
            writeTextSync: () => true,
            readPathSync: () => [],
            isFolder: () => false,
            isExists: () => false,
            renamePathSync: () => true,
            readImageMatSync: () => { throw new Error('测试中未使用图片'); },
        },
        KeyMouseHook: FakeHook,
        sleep: () => undefined,
        log: { info() {}, warn() {}, error() {}, debug() {} },
        htmlMask: {
            show(url, id) { shown.push({ url, id }); return 'win-1'; },
            setClickThrough() {},
            exists() { return !closed && polls < totalIncoming; },
            send(id, url, data) { sent.push({ id, url, data }); },
            respond(id, requestId, data) { responded.push({ id, requestId, data }); },
            receive(id, timeoutMs) {
                assert.equal(id, 'win-1');
                assert.equal(timeoutMs, 500);
                polls += 1;
                return Promise.resolve(incoming.shift() ?? null);
            },
            close(id) { assert.equal(id, 'win-1'); closed = true; return true; },
        },
        console,
    };
    vm.createContext(sandbox);
    const result = vm.runInContext(code, sandbox, { filename: 'main.js' });
    assert.equal(typeof result?.then, 'function');
    await result;
    assert.deepEqual(shown, [{ url: 'assets/index.html', id: 'auto-yuan-qin-panel' }]);
    assert.deepEqual(responded.map((item) => item.requestId), ['req-ready', 'req-settings', 'req-update', 'req-close']);
    assert.ok(responded.every((item) => item.id === 'win-1' && JSON.parse(item.data).ok === true));
    const settingsPushes = sent.filter((item) => item.url === '/config/settings');
    assert.equal(settingsPushes.length, 2);
    const payload = JSON.parse(settingsPushes[0].data);
    assert.ok(Array.isArray(payload.schema));
    assert.ok(Array.isArray(payload.tracks));
    assert.equal(sent.filter((item) => item.url === '/config/update').length, 1);
    assert.equal(closed, true);
});

test('构建后的 main.js 默认保留旧谱文件，面板启用迁移后才写回新版', { timeout: 5000 }, async () => {
    const code = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8');
    const oldScore = { name: '旧五线谱', author: '测试', type: 'yuanqin', bpm: '120', time_signature: '4/4', instrument: '风物之诗琴', notes: 'Q[4]W[4]' };
    const files = new Map([
        ['assets/score_file/旧五线谱.json', JSON.stringify(oldScore)],
        ['settings.json', '[]'],
    ]);
    const incoming = [
        JSON.stringify({ url: '/config/settings', data: 'init', requestId: 'req-settings' }),
        JSON.stringify({ url: '/config/snapshot', data: { settings: { migrate_legacy_scores: true } }, requestId: 'req-enable' }),
        JSON.stringify({ url: '/window/close', requestId: 'req-close' }),
    ];
    const totalIncoming = incoming.length;
    const sent = [];
    const beforeEnable = [];
    let closed = false;
    let polls = 0;
    class FakeHook {
        onKeyDown() {}
        onKeyUp() {}
        removeAllListeners() {}
        dispose() {}
    }
    const sandbox = {
        settings: { cover: true, pause_hotkey: 'F8' },
        file: {
            readTextSync: (path) => files.get(path),
            writeTextSync: (path, content) => { files.set(path, content); return true; },
            readPathSync: (dir) => [...files.keys()].filter((path) => path.startsWith(dir)),
            isFolder: () => false,
            isExists: (path) => files.has(path),
            renamePathSync: (oldPath, newPath) => {
                if (!files.has(oldPath)) return false;
                files.set(newPath, files.get(oldPath));
                files.delete(oldPath);
                return true;
            },
            readImageMatSync: () => { throw new Error('测试中未使用图片'); },
        },
        KeyMouseHook: FakeHook,
        sleep: () => undefined,
        log: { info() {}, warn() {}, error() {}, debug() {} },
        htmlMask: {
            show() { return 'win-1'; },
            setClickThrough() {},
            exists() { return !closed && polls < totalIncoming; },
            send(id, url, data) {
                sent.push({ id, url, data });
                if (url === '/config/settings') {
                    const scores = [...files.keys()].filter((path) => path.startsWith('assets/score_file/') && path.endsWith('.json'));
                    const raw = JSON.parse(files.get(scores[0]));
                    beforeEnable.push({ type: raw.type, notesIsString: typeof raw.notes === 'string' });
                }
            },
            respond() {},
            receive() { polls += 1; return Promise.resolve(incoming.shift() ?? null); },
            close() { closed = true; return true; },
        },
        console,
    };
    vm.createContext(sandbox);
    const result = vm.runInContext(code, sandbox, { filename: 'main.js' });
    await result;
    assert.deepEqual(beforeEnable, [{ type: 'yuanqin', notesIsString: true }]);
    const schema = JSON.parse(sent.find((item) => item.url === '/config/settings').data).schema;
    assert.equal(schema.find((field) => field.name === 'migrate_legacy_scores')?.default, false);
    const scores = [...files.keys()].filter((path) => path.startsWith('assets/score_file/') && path.endsWith('.json'));
    assert.equal(scores.length, 1);
    const migrated = JSON.parse(files.get(scores[0]));
    assert.equal(migrated.type, 'staff');
    assert.ok(Array.isArray(migrated.notes));
    assert.ok(sent.some((item) => item.url === '/config/library'));
});
