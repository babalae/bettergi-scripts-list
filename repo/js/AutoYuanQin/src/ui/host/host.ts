import { SETTINGS_SCHEMA } from '../../app/settings-schema.ts';
import { byId, setDownloadHandler } from '../shared/dom.ts';
import { isRecord, pageWindow, request as requestHost, unwrapBridgeMessage } from '../shared/bridge.ts';
import { applyLibraryUpdate, DEFAULT_PAYLOAD, mergePayload } from './host-model.ts';
import type { HostState, Payload } from './host-model.ts';
import { renderMusicPicker, renderTrackInfo } from './music-library.ts';
import { renderSettingField } from './settings-form.ts';
import { initThemePicker } from '../shared/theme.ts';
import { showToast } from '../shared/toast.ts';
import { initInlineToolShell } from '../tools/tool-mount.ts';
import { normalizePitchFlags } from '../../app/playback-settings.ts';

async function post(url: string, data: unknown): Promise<unknown> {
    try { return await requestHost(url, data); }
    catch (error) { console.error('HTML 面板通信失败', error); return null; }
}

const state: HostState = {
    payload: { ...DEFAULT_PAYLOAD, schema: SETTINGS_SCHEMA },
    playing: false,
    paused: false,
    minimized: false,
};

const form = byId('form');
const btnPlay = byId<HTMLButtonElement>('btnPlay');
const btnPause = byId<HTMLButtonElement>('btnPause');
const shell = document.querySelector<HTMLElement>('.shell') as HTMLElement;
const floatBall = byId<HTMLButtonElement>('floatBall');
const trackInfo = byId('trackInfo');
const musicPicker = byId('musicPicker');

let snapshotTimer: number | undefined;
let snapshotPending = false;

function flushSnapshot(): Promise<unknown> {
    snapshotPending = false;
    if (snapshotTimer !== undefined) { window.clearTimeout(snapshotTimer); snapshotTimer = undefined; }
    return post('/config/snapshot', { settings: state.payload.settings });
}

function scheduleSnapshot(): void {
    snapshotPending = true;
    if (snapshotTimer !== undefined) window.clearTimeout(snapshotTimer);
    snapshotTimer = window.setTimeout(() => {
        snapshotTimer = undefined;
        if (snapshotPending) void flushSnapshot();
    }, 120);
}

function setField(name: string, value: unknown): void {
    if ((name === 'disable_chord_keys' || name === 'lock_octave') && value === true) {
        state.payload.settings[name === 'disable_chord_keys' ? 'lock_octave' : 'disable_chord_keys'] = false;
    }
    state.payload.settings[name] = value;
    scheduleSnapshot();
    if (name === 'disable_chord_keys' || name === 'lock_octave') render();
}

function selectMusic(name: string): void {
    setField('music_selector', name);
    renderMusicPicker(musicPicker, state.payload, selectMusic);
    renderTrackInfo(trackInfo, state.payload);
}

function render(): void {
    const pitchFlags = normalizePitchFlags(state.payload.settings.disable_chord_keys, state.payload.settings.lock_octave);
    state.payload.settings.disable_chord_keys = pitchFlags.disableChordKeys;
    state.payload.settings.lock_octave = pitchFlags.lockOctave;
    form.replaceChildren(...state.payload.schema
        .filter((field) => field.type !== 'hidden')
        .map((field) => renderSettingField(field, state.payload.settings[field.name], setField)));
    renderMusicPicker(musicPicker, state.payload, selectMusic);
    renderTrackInfo(trackInfo, state.payload);
    const hotkey = state.payload.hotkey || 'F8';
    btnPause.textContent = state.paused ? `继续（${hotkey}）` : `暂停（${hotkey}）`;
    btnPlay.disabled = state.playing;
    btnPause.disabled = !state.playing;
}

function minimize(): void {
    state.minimized = true;
    shell.classList.add('minimized');
    floatBall.classList.add('visible');
}

function restore(): void {
    state.minimized = false;
    shell.classList.remove('minimized');
    floatBall.classList.remove('visible');
}

function handleSettings(incoming: Partial<Payload>): void {
    state.payload = mergePayload(state.payload, incoming);
    render();
}

function handleConfigUpdate(update: Partial<Payload> & { msg?: string }): void {
    applyLibraryUpdate(state.payload, update);
    if (update.settings) state.payload.settings = { ...state.payload.settings, ...update.settings };
    render();
    if (update.msg) showToast(String(update.msg));
}

function handlePlaybackState(value: { playing?: boolean; paused?: boolean; hotkey?: string; message?: string }): void {
    state.playing = Boolean(value.playing);
    state.paused = state.playing && Boolean(value.paused);
    if (value.hotkey) state.payload.hotkey = value.hotkey;
    render();
    if (value.message) showToast(value.message);
    else if (state.playing) showToast(state.paused ? '演奏已暂停' : '演奏中');
    else showToast('演奏已完成', false, 1600);
    if (state.playing) minimize(); else restore();
}

function handleHostMessage(raw: unknown): void {
    const message = unwrapBridgeMessage(raw);
    if (!isRecord(message)) return;
    const url = typeof message.url === 'string' ? message.url : '';
    const data = unwrapBridgeMessage(message.data);
    if (data === null || data === undefined) {
        if (url === '/frame/minimize') minimize();
        else if (url === '/frame/restore') restore();
        return;
    }
    if (url === '/config/settings') {
        if (typeof data === 'object') handleSettings(data as Partial<Payload>);
        return;
    }
    if (url === '/config/update') {
        if (typeof data === 'object') handleConfigUpdate(data as Partial<Payload> & { msg?: string });
        return;
    }
    if (url === '/config/library') {
        if (typeof data === 'object') { applyLibraryUpdate(state.payload, data as Partial<Payload>); render(); }
        return;
    }
    if (url === '/playback/state') {
        if (typeof data === 'object') handlePlaybackState(data as { playing?: boolean; paused?: boolean; hotkey?: string; message?: string });
        return;
    }
    if (url === '/frame/minimize') { minimize(); return; }
    if (url === '/frame/restore') { restore(); return; }
    if (url === '/score/saved') {
        const result = data as { status?: string; name?: string; message?: string } | null;
        if (result?.status === 'ok') showToast(`已保存到曲谱库：${result.name || ''}`);
        else showToast(`保存失败：${result?.message || '未知错误'}`, true, 3600);
    }
}

function setupTabs(): void {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.rail .tab'));
    for (const button of buttons) {
        button.addEventListener('click', () => {
            for (const item of buttons) item.classList.toggle('active', item === button);
            for (const section of Array.from(document.querySelectorAll<HTMLElement>('.section'))) {
                section.classList.toggle('active', section.dataset.section === button.dataset.tab);
            }
        });
    }
}

function setupToolTab(): void {
    initInlineToolShell({
        container: byId('toolHost'),
        buttons: Array.from(document.querySelectorAll<HTMLButtonElement>('#toolTabs .tab')),
    });
}

/** BGI 宿主导出的 JSON 直接写入曲谱库；离线页未注册接管，沿用浏览器下载。 */
function setupLibraryDownloads(): void {
    setDownloadHandler((filename, blob) => {
        if (!filename.toLowerCase().endsWith('.json')) return false;
        void blob.text().then((text) => {
            try { return post('/score/save', JSON.parse(text) as unknown); }
            catch (error) {
                console.error('曲谱 JSON 无法解析', error);
                showToast('保存失败：曲谱 JSON 无法解析', true, 3600);
                return null;
            }
        });
        return true;
    });
}

function setupPlaybackActions(): void {
    btnPlay.addEventListener('click', () => {
        void post('/event/click', { ...state.payload.settings });
        state.playing = true;
        render();
        minimize();
    });
    btnPause.addEventListener('click', () => { void post('/playback/pause', { paused: !state.paused }); });
    byId('btnSave').addEventListener('click', () => { void post('/config/update', { settings: state.payload.settings }); });
    byId('btnReset').addEventListener('click', () => {
        for (const field of state.payload.schema) {
            state.payload.settings[field.name] = field.type === 'checkbox' ? (field.default ?? false) : (field.default ?? '');
        }
        scheduleSnapshot();
        render();
        showToast('已重置为默认值');
    });
    byId('btnMinimize').addEventListener('click', minimize);
    byId('btnClose').addEventListener('click', () => {
        void (async () => {
            if (snapshotPending) await flushSnapshot();
            await post('/window/close', 'close');
        })();
    });
    floatBall.addEventListener('click', restore);
}

initThemePicker();
setupTabs();
setupToolTab();
setupPlaybackActions();
setupLibraryDownloads();
if (pageWindow.htmlMask) pageWindow.htmlMask.onMessage = handleHostMessage;
window.addEventListener('pagehide', () => { if (snapshotPending) void flushSnapshot(); });
window.addEventListener('load', () => {
    void post('/page/ready', { status: 'ready' });
    void post('/config/settings', 'init');
});
