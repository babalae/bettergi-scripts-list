import { HOST_PANEL_ID, HOST_PANEL_PAGE, OPERATION_SNAPSHOT_PATH, SCORE_DIR, SETTINGS_PATH } from './core/assets.ts';
import { createHostStorage, errorMessage, hostSleep, monotonicNow } from './core/host.ts';
import type { Storage } from './core/host.ts';
import { SETTINGS_SCHEMA } from './app/settings-schema.ts';
import { normalizeMigrationEnabled, normalizePauseHotkey, parsePlaybackSettings } from './app/playback-settings.ts';
import type { PlaybackSettings } from './app/playback-settings.ts';
import { loadOperationSnapshot, saveOperationSnapshot } from './app/operation-snapshot.ts';
import { buildCatalog, readScore, saveScoreToLibrary, scanLibrary, syncMusicSelector } from './app/library.ts';
import type { CatalogEntry } from './app/library.ts';
import { findInstrument, INSTRUMENT_NAMES } from './domain/instruments/profile.ts';
import { compileScore } from './domain/score/compile.ts';
import type { LoadedScore } from './domain/score/model/raw.ts';
import { HostGame } from './app/game.ts';
import { PlaybackSession, runPlaybackQueue } from './app/playback.ts';
import type { PlaybackIO } from './app/playback.ts';

const storage: Storage = createHostStorage();
const game = new HostGame(storage, hostSleep);
const rawSettings: Record<string, unknown> = typeof settings === 'object' && settings !== null ? { ...settings } : {};
const storedSnapshot = loadOperationSnapshot(storage, OPERATION_SNAPSHOT_PATH);
if (storedSnapshot.error) log.warn(`读取操作快照失败，已忽略：${storedSnapshot.error}`);
let currentConfig: Record<string, unknown> = { ...defaultConfig(), ...rawSettings, ...storedSnapshot.config };
let libraryNames: string[] = [];
let catalog: Record<string, CatalogEntry> = {};
let activeWindowId: string | null = null;
let playbackTask: Promise<void> | null = null;
let activeSession: PlaybackSession | null = null;
const io: PlaybackIO = {
    sleep: hostSleep,
    keyDown: (key) => game.keyDown(key),
    keyUp: (key) => game.keyUp(key),
    keyPress: (key) => game.keyPress(key),
    now: monotonicNow,
    random: () => Math.random(),
};

function defaultConfig(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const field of SETTINGS_SCHEMA) result[field.name] = field.type === 'checkbox' ? (field.default ?? false) : (field.default ?? '');
    return result;
}

function hotkeyName(value: unknown): string | null {
    if (typeof value === 'string' && value) return value;
    const code = Number(value);
    if (code >= 65 && code <= 90) return String.fromCharCode(code);
    if (code >= 48 && code <= 57) return String.fromCharCode(code);
    if (code >= 112 && code <= 123) return `F${code - 111}`;
    if (code === 16) return 'Shift';
    if (code === 17) return 'Ctrl';
    if (code === 18) return 'Alt';
    const names: Record<number, string> = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 32: 'Space', 33: 'PageUp', 34: 'PageDown', 35: 'End', 36: 'Home', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 45: 'Insert', 46: 'Delete', 186: 'Semicolon', 187: 'Equal', 188: 'Comma', 189: 'Minus', 190: 'Period', 191: 'Slash', 192: 'Backquote', 219: 'BracketLeft', 220: 'Backslash', 221: 'BracketRight', 222: 'Quote' };
    return names[code] ?? null;
}

function panelSettingsPayload(): string {
    return JSON.stringify({ schema: SETTINGS_SCHEMA, settings: currentConfig, catalog, tracks: libraryNames, instruments: INSTRUMENT_NAMES, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
}

function send(url: string, data: unknown): void {
    if (activeWindowId && htmlMask.exists(activeWindowId)) htmlMask.send(activeWindowId, url, typeof data === 'string' ? data : JSON.stringify(data));
}

function libraryPayload(): Record<string, unknown> {
    return { catalog, tracks: libraryNames, instruments: INSTRUMENT_NAMES, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) };
}

function refreshLibrary(): boolean {
    libraryNames = scanLibrary(storage, SCORE_DIR, normalizeMigrationEnabled(currentConfig.migrate_legacy_scores));
    const sync = syncMusicSelector(storage, SETTINGS_PATH, libraryNames);
    catalog = buildCatalog(storage, SCORE_DIR, libraryNames);
    return sync.updated;
}

function updatePlaybackConfig(raw: Record<string, unknown>): void {
    currentConfig = { ...currentConfig, ...raw };
    if (!saveOperationSnapshot(storage, OPERATION_SNAPSHOT_PATH, currentConfig)) log.warn('保存操作快照失败');
}

/** 从默认禁用切换为启用时立即扫描曲库执行迁移；已经启用或关闭状态不触发写回。 */
function applyConfigUpdate(incoming: Record<string, unknown>): boolean {
    const wasEnabled = normalizeMigrationEnabled(currentConfig.migrate_legacy_scores);
    updatePlaybackConfig(incoming);
    const enabled = normalizeMigrationEnabled(currentConfig.migrate_legacy_scores);
    if (wasEnabled || !enabled) return false;
    refreshLibrary();
    return true;
}

if (!storedSnapshot.exists) {
    if (!saveOperationSnapshot(storage, OPERATION_SNAPSHOT_PATH, currentConfig)) log.warn('保存操作快照失败');
}

async function runPlayback(): Promise<void> {
    const config: PlaybackSettings = parsePlaybackSettings(currentConfig, libraryNames);
    const scores: LoadedScore[] = [];
    for (const name of config.musicQueue) {
        try { scores.push(readScore(storage, SCORE_DIR, name, config.migrateLegacyScores)); } catch (error) { log.error(`乐曲 ${name} 信息有误，已跳过：${errorMessage(error)}`); }
    }
    if (scores.length === 0) { send('/playback/state', { playing: false, paused: false, hotkey: config.pauseHotkey, message: '没有可演奏的乐曲' }); return; }
    if (!activeSession) return;
    if (Date.now() < config.startTime) {
        await activeSession.wait(config.startTime - Date.now());
        if (!activeSession) return;
    }
    const alwaysRepeat = (config.playType === 1 || config.playType === 3) && config.repeatTimes === 0;
    send('/playback/state', { playing: true, paused: activeSession.isPaused, hotkey: config.pauseHotkey });
    await runPlaybackQueue(activeSession, scores.length, async (index) => {
        if (!activeSession) return;
        const score = scores[index];
        try {
            const requested = config.instrument || score.info.instrument || '风物之诗琴';
            const profile = findInstrument(requested);
            const selected = profile ? profile.name : requested;
            let plan;
            try {
                plan = compileScore(score.raw, selected, { disableChordKeys: config.disableChordKeys, lockOctave: config.lockOctave });
            } catch (error) {
                log.error(`乐曲《${score.info.name}》无法在乐器“${selected}”上编译：${errorMessage(error)}`);
                return;
            }
            if (config.autoSwitch) {
                const switched = await game.autoSwitchInstrument(selected);
                if (!switched) { log.error(`乐器切换失败（目标：${selected}），已跳过《${score.info.name}》`); return; }
            }
            if (!activeSession || !activeSession.isPlaying) return;
            if (!game.isInstrumentScreen()) {
                log.error('当前未处于乐器界面...');
                send('/playback/state', { playing: false, paused: false, hotkey: config.pauseHotkey, message: '当前未处于乐器界面' });
                activeSession?.stop();
                return;
            }
            log.info(`开始演奏: ${score.info.name} - ${score.info.author}`);
            await activeSession.play(plan, {
                debug: config.debug,
                randomRhythmConfig: config.randomRhythmOffset,
            });
        } catch (error) {
            log.error(`乐曲《${score.info.name}》演奏失败，已跳过：${errorMessage(error)}`);
        }
    }, {
        repeatTimes: config.repeatTimes,
        alwaysRepeat,
        queueIntervalMs: config.queueInterval * 1000,
        repeatIntervalMs: config.repeatInterval * 1000,
    });
}

function startPlayback(raw: Record<string, unknown>): void {
    if (playbackTask) return;
    updatePlaybackConfig(raw);
    activeSession = new PlaybackSession(io);
    playbackTask = (async () => {
        try { await runPlayback(); } catch (error) { log.error(`演奏过程中出错：${errorMessage(error)}`); }
        finally {
            activeSession?.releaseAll();
            activeSession = null;
            playbackTask = null;
            send('/playback/state', { playing: false, paused: false, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
            if (activeWindowId && htmlMask.exists(activeWindowId)) { htmlMask.setClickThrough(activeWindowId, false); send('/frame/restore', 'restore'); }
        }
    })();
}

function togglePause(): void {
    if (!activeSession || !playbackTask) { send('/playback/state', { playing: false, paused: false, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey), message: '当前没有正在演奏的乐曲' }); return; }
    if (activeSession.isPaused) activeSession.resume(); else activeSession.pause();
    send('/playback/state', { playing: true, paused: activeSession.isPaused, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
}

function registerPauseHotkey(): { removeAllListeners(): void; dispose(): void } {
    const hook = new KeyMouseHook();
    const pressed = new Set<string>();
    let latched = false;
    let lastAt = 0;
    hook.onKeyDown((code: unknown) => {
        const name = hotkeyName(code);
        if (!name) return;
        pressed.add(name);
        const parts = normalizePauseHotkey(currentConfig.pause_hotkey).split('+');
        const main = parts[parts.length - 1];
        const match = name === main && parts.every((part) => pressed.has(part));
        const now = Date.now();
        if (!match || latched || playbackTask === null || now - lastAt < 300) return;
        latched = true; lastAt = now; togglePause();
    }, true);
    hook.onKeyUp((code: unknown) => {
        const name = hotkeyName(code);
        if (name) pressed.delete(name);
        const parts = normalizePauseHotkey(currentConfig.pause_hotkey).split('+');
        if (!parts.every((part) => pressed.has(part))) latched = false;
    }, true);
    return hook;
}

async function stopPlayback(): Promise<void> {
    const task = playbackTask;
    if (!task) return;
    activeSession?.stop();
    try { await task; } catch (error) { log.error(`停止演奏时出错：${errorMessage(error)}`); }
}

async function main(): Promise<void> {
    refreshLibrary();
    if (currentConfig.cover !== false && typeof htmlMask === 'undefined') {
        log.error('当前 BetterGI 未提供 HTML 配置面板能力，请升级到 0.62.0 或更高版本');
        return;
    }
    const winId = currentConfig.cover === false ? null : htmlMask.show(HOST_PANEL_PAGE, HOST_PANEL_ID);
    activeWindowId = winId;
    const hook = registerPauseHotkey();
    try {
        if (winId) {
            htmlMask.setClickThrough(winId, false);
            while (htmlMask.exists(winId)) {
                let raw: string | null;
                try { raw = await htmlMask.receive(winId, 500); } catch { break; }
                if (!raw) continue;
                let parsed: { url?: string; data?: unknown; requestId?: string };
                try { parsed = JSON.parse(raw); } catch { continue; }
                const requestId = typeof parsed.requestId === 'string' ? parsed.requestId : null;
                const respond = (value: unknown): void => {
                    if (requestId) htmlMask.respond(winId, requestId, JSON.stringify(value));
                };
                let data: unknown = parsed.data;
                if (typeof data === 'string') {
                    try { data = JSON.parse(data); } catch { /* 保留原字符串 */ }
                }
                let shouldClose = false;
                switch (parsed.url) {
                    case '/page/ready':
                    case '/config/settings':
                        send('/config/settings', JSON.parse(panelSettingsPayload()));
                        respond({ ok: true });
                        break;
                    case '/config/update':
                        let migrated = false;
                        if (data && typeof data === 'object') {
                            const incoming = (data as { settings?: Record<string, unknown> }).settings ?? data as Record<string, unknown>;
                            migrated = applyConfigUpdate(incoming);
                        }
                        send('/config/update', { status: 'saved', msg: migrated ? '设置已保存，旧版乐谱已迁移' : '设置已保存', ...libraryPayload(), settings: currentConfig });
                        respond({ ok: true });
                        break;
                    case '/config/snapshot': {
                        let migrated = false;
                        if (data && typeof data === 'object') {
                            const incoming = (data as { settings?: Record<string, unknown> }).settings ?? data as Record<string, unknown>;
                            migrated = applyConfigUpdate(incoming);
                        }
                        if (migrated) send('/config/library', libraryPayload());
                        respond({ ok: true });
                        break;
                    }
                    case '/event/click': {
                        if (playbackTask) {
                            send('/playback/state', { playing: true, paused: activeSession?.isPaused ?? false, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey), message: '已有乐曲正在演奏' });
                            respond({ ok: true });
                            break;
                        }
                        if (data && typeof data === 'object') {
                            const migrated = applyConfigUpdate(data as Record<string, unknown>);
                            if (migrated) send('/config/library', libraryPayload());
                        }
                        send('/frame/minimize', 'minimize');
                        htmlMask.setClickThrough(winId, true);
                        startPlayback({ ...currentConfig });
                        respond({ ok: true });
                        break;
                    }
                    case '/playback/pause': {
                        const requested = data && typeof data === 'object' && typeof (data as { paused?: unknown }).paused === 'boolean' ? (data as { paused: boolean }).paused : null;
                        const session = activeSession;
                        if (!session || !playbackTask || requested === null) {
                            togglePause();
                        } else {
                            if (requested !== session.isPaused) { if (requested) session.pause(); else session.resume(); }
                            send('/playback/state', { playing: true, paused: session.isPaused, hotkey: normalizePauseHotkey(currentConfig.pause_hotkey) });
                        }
                        respond({ ok: true });
                        break;
                    }
                    case '/window/close':
                        respond({ ok: true });
                        shouldClose = true;
                        break;
                    case '/score/save':
                        try {
                            const saved = saveScoreToLibrary(storage, SCORE_DIR, data as Record<string, unknown>);
                            refreshLibrary();
                            send('/score/saved', { status: 'ok', name: saved });
                            send('/config/library', libraryPayload());
                            respond({ ok: true, name: saved });
                        } catch (error) {
                            send('/score/saved', { status: 'error', message: errorMessage(error) });
                            respond({ ok: false, error: errorMessage(error) });
                        }
                        break;
                    case '/debug':
                        log.info(String(data));
                        respond({ ok: true });
                        break;
                    default:
                        respond({ ok: false, error: '未知请求' });
                        break;
                }
                if (shouldClose) break;
            }
            await stopPlayback();
            htmlMask.close(winId);
        } else {
            startPlayback({ ...currentConfig });
            if (playbackTask) await playbackTask;
        }
    } finally {
        await stopPlayback();
        hook.removeAllListeners();
        hook.dispose();
        activeWindowId = null;
    }
}

const __autoYuanQinRunPromise = main().catch((error) => log.error(`原琴脚本初始化或运行失败：${errorMessage(error)}`));
