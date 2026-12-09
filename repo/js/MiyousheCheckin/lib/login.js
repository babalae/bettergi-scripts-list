import { CheckinError, id, identity, record, qrErrorReason } from './miyoushe.js';
import { qrSvg } from './qr.js';

const SESSION = 'private/session.json';
const SETTINGS_UI = 'settings.json';
// BGI prunes obsolete option text from a saved list. A new field key keeps a label edit from becoming a deletion.
const KEEP_PREFIX = 'keepPassportId_';
const OLD_KEEP_PREFIX = 'keepPass_';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,';
const SCAN_LIMIT_MS = 120_000;
const UI_TICK_MS = 100, QR_POLL_MS = 1500;

export const SCAN_TIMED_OUT = Symbol('scan-timed-out');

function validDeviceId(value) {
    return typeof value === 'string' && value.length === 36 && UUID_V4.test(value);
}

// Optional display metadata, separate from credentials and never derived from a token or device ID.
function displayName(value, device, account) {
    if (typeof value !== 'string') return undefined;
    const name = value.trim();
    if (!name || name.length > 128 || /[\u0000-\u001f\u007f-\u009f]/.test(name) ||
        [account.mid, account.stoken, device?.id].some(secret => secret && name.includes(secret))) return undefined;
    return name;
}

function sessionFields(device, account, nickname) {
    if (!validDeviceId(device?.id)) throw new CheckinError('登录资料不完整，请重新扫码');
    try {
        const { stuid, mid, stoken } = identity(account);
        const session = { device: { id: device.id }, account: { stuid, mid, stoken } };
        const name = displayName(account.nickname, device, session.account) ?? displayName(nickname, device, session.account);
        if (name !== undefined) session.nickname = name;
        return session;
    } catch { throw new CheckinError('登录资料不完整，请重新扫码'); }
}

function archiveExists(host) {
    try {
        const exists = host.isFile(SESSION);
        if (typeof exists === 'boolean') return exists;
    } catch { /* 不外传宿主异常。 */ }
    throw new CheckinError('登录存档无法访问');
}

function invalidArchive() {
    return new CheckinError('登录存档无效，未覆盖');
}

function exactKeys(value, ...expected) {
    if (!record(value)) return false;
    const keys = Object.keys(value);
    return keys.length === expected.length && expected.every(key => keys.includes(key));
}

function validRef(value) {
    return typeof value === 'string' && value.length === 32 && !/[^0-9a-f]/.test(value);
}

// Public revision nonce, not a credential. ClearScript does not require Web Crypto.
function newRef(previous) {
    for (let attempt = 0; attempt < 4; ++attempt) {
        const words = new Uint32Array(4);
        if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(words);
        else for (let i = 0; i < words.length; ++i) words[i] = Math.floor(Math.random() * 0x100000000);
        const ref = Array.from(words, n => n.toString(16).padStart(8, '0')).join('');
        if (ref !== previous) return ref;
    }
    throw new CheckinError('登录：未能生成新的凭证版本');
}

function readSessions(host) {
    if (!archiveExists(host)) return [];
    let data;
    try {
        const text = host.readText(SESSION);
        if (typeof text === 'string') data = JSON.parse(text);
    } catch { /* 解析和读取异常均可能包含原文。 */ }
    if (!exactKeys(data, 'accounts') || !Array.isArray(data.accounts)) throw invalidArchive();

    const seen = new Set(), refs = new Set();
    return data.accounts.map(row => {
        if (!record(row) || Object.keys(row).some(k => !['device', 'account', 'ref', 'nickname'].includes(k)) ||
            !exactKeys(row.device, 'id') || !exactKeys(row.account, 'stuid', 'mid', 'stoken') ||
            (row.ref !== undefined && !validRef(row.ref))) throw invalidArchive();
        let session;
        try { session = sessionFields(row.device, row.account, row.nickname); } catch { throw invalidArchive(); }
        if (row.nickname !== undefined && row.nickname !== displayName(row.nickname, row.device, session.account)) throw invalidArchive();
        const { stuid } = session.account;
        if (seen.has(stuid)) throw new CheckinError('登录存档有重复账号');
        seen.add(stuid);
        if (row.ref !== undefined) {
            if (refs.has(row.ref)) throw invalidArchive();
            refs.add(row.ref);
            session.ref = row.ref;
        }
        return session;
    });
}

function writeSessions(host, accounts, message = '登录：未能保存') {
    const text = JSON.stringify({ accounts });
    try {
        if (host.writeText(SESSION, text, false) === true && host.readText(SESSION) === text) return;
    } catch { /* 不外传凭据、回读内容或宿主异常。 */ }
    throw new CheckinError(message);
}

// ClearScript exposes both string collection types as iterable host objects (not JS arrays).
// Count/Length alone is not a collection discriminator: Array.from({ Count: 1 }) yields [].
export function readChoices(value) {
    try {
        if (!value || typeof value !== 'object') return null;
        let size;
        if (Array.isArray(value)) size = value.length;
        else {
            const type = value.ToString?.();
            if (type === 'System.Collections.Generic.List`1[System.String]') size = value.Count;
            else if (type === 'System.String[]') size = value.Length;
            else return null;
            if (typeof value[Symbol.iterator] !== 'function') return null;
        }
        if (!Number.isSafeInteger(size) || size < 0) return null;
        const choices = [];
        for (const item of value) {
            if (typeof item !== 'string' || choices.length >= size) return null;
            choices.push(item);
        }
        return choices.length === size ? choices : null;
    } catch { return null; }
}

export function passportOption(session) {
    return `${session.nickname || '未获取昵称'}·通行证ID:${session.account.stuid}`;
}

export function passportLogLabel(session) {
    const stuid = session?.account?.stuid;
    if (!id(stuid)) throw new CheckinError('登录资料不完整，请重新扫码');
    // Do not let a display name add a second log line or reorder the ID in the log viewer.
    const name = displayName(session.nickname, session.device, session.account);
    const nickname = name && !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(name) ? name : undefined;
    return `${nickname || '未获取昵称'}·通行证ID:${stuid}`;
}

// Keep unrelated rows in order; group the owned account rows after them.
function publishNativeSettings(host, sessions) {
    try {
        const original = host.readText(SETTINGS_UI);
        const rows = JSON.parse(original);
        if (!Array.isArray(rows) || !rows.every(row => record(row) &&
            typeof row.name === 'string' && row.name.trim() && typeof row.type === 'string' && row.type.trim() &&
            typeof row.label === 'string')) throw new Error();
        const oldAccounts = new Map();
        const next = [];
        for (const row of rows) {
            if (row.name === 'accountId' && row.type === 'input-text') continue;
            if (row.name === 'accountMode' && row.type === 'select') {
                const accountOptions = ['所有凭证', '当前游戏', ...sessions.map(passportOption)];
                const same = row.default === '当前游戏' && Array.isArray(row.options) &&
                    row.options.length === accountOptions.length && row.options.every((value, i) => value === accountOptions[i]);
                next.push(same ? row : { ...row, options: accountOptions, default: '当前游戏' });
                continue;
            }
            const prefix = row.type === 'checkbox' ? 'keepPassport_' :
                row.type === 'multi-checkbox' ? ['keepRow_', OLD_KEEP_PREFIX, KEEP_PREFIX].find(p => row.name.startsWith(p)) : null;
            if (!prefix || !row.name.startsWith(prefix) || !validRef(row.name.slice(prefix.length))) next.push(row);
            else if (prefix === KEEP_PREFIX) oldAccounts.set(row.name, row);
        }
        // Bind by the private record's revision, but present both controls in the same passport order.
        sessions.forEach((session, i) => {
            const name = KEEP_PREFIX + session.ref, option = passportOption(session);
            const label = i === 0 ? '已有凭证' : '', row = oldAccounts.get(name);
            const same = row && row.label === label && exactKeys(row, 'name', 'type', 'label', 'options', 'default') &&
                ['options', 'default'].every(k => Array.isArray(row[k]) && row[k].length === 1 && row[k][0] === option);
            next.push(same ? row : { name, type: 'multi-checkbox', label, options: [option], default: [option] });
        });
        if (next.length === rows.length && next.every((row, i) => row === rows[i])) return;
        const text = JSON.stringify(next, null, 2) + '\n';
        if (host.writeText(SETTINGS_UI, text, false) === true && host.readText(SETTINGS_UI) === text) return;
    } catch { /* Never log settings, credentials or raw host errors. */ }
    host.warn('原生账号选项未同步；请检查 settings.json，下次运行将重试');
}

// Fold migration into the same verified private write as the mutation, then publish its projection.
function finishSessions(host, sessions, changed, message) {
    for (const row of sessions) {
        if (row.ref === undefined) { row.ref = newRef(); changed = true; }
    }
    if (new Set(sessions.map(row => row.ref)).size !== sessions.length) throw invalidArchive();
    if (changed) writeSessions(host, sessions, message);
    publishNativeSettings(host, sessions);
    return sessions;
}

// Apply the saved checkbox request once, against the current private revisions, before scanning or daily work.
export async function loadSessions(host, settings = {}, lookupName) {
    const sessions = readSessions(host);
    // Only the current label namespace and revision can request deletion; ignore cleared legacy fields.
    const remaining = [], removed = [];
    for (const row of sessions) {
        const choice = row.ref ? settings[KEEP_PREFIX + row.ref] : undefined;
        const prior = row.ref && choice === undefined ? settings[OLD_KEEP_PREFIX + row.ref] : undefined;
        if (row.ref && readChoices(choice === undefined ? prior : choice)?.length === 0) removed.push(row);
        else remaining.push(row);
    }
    // Only older archives lack a revision. Enrich them once, without sending credentials;
    // failure or a deletion-only/no-network run still leaves each account manageable by UID.
    if (lookupName) for (const row of remaining) {
        if (row.ref !== undefined || row.nickname !== undefined) continue;
        const name = displayName(await lookupName(row.account.stuid), row.device, row.account);
        if (name) row.nickname = name;
    }
    finishSessions(host, remaining, removed.length > 0, '凭证版本更新或移除未确认');
    for (const s of removed) host.info(`[移除凭证] ${passportLogLabel(s)}`);
    return remaining;
}

export function saveSession(host, session) {
    const next = sessionFields(session?.device, session?.account, session?.nickname);
    const sessions = readSessions(host);
    const index = sessions.findIndex(s => s.account.stuid === next.account.stuid);
    if (index === -1) sessions.push(next);
    else {
        if (sessions[index].account.mid !== next.account.mid) throw new CheckinError('登录：通行证身份不匹配');
        const nickname = next.nickname ?? displayName(sessions[index].nickname, next.device, next.account);
        if (nickname !== undefined) next.nickname = nickname;
        // A replacement (including a nickname change) must not reuse the previous checkbox key.
        next.ref = newRef(sessions[index].ref);
        sessions[index] = next;
    }
    finishSessions(host, sessions, true);
    return next;
}

// The URL only enters the matrix. No remote renderer, embedded URL, title or external SVG resource.
export function qrSvgDataUrl(url) {
    if (typeof url !== 'string' || url.length > 1024 || !/^[!-~]+$/.test(url) ||
        !/^https:\/\/user\.mihoyo\.com\/login-platform\/mobile\.html[?#]/.test(url)) {
        throw new Error('二维码不是受支持的米游社通行证地址。');
    }
    return SVG_PREFIX + encodeURIComponent(qrSvg(url));
}

function watch(promise) {
    const pending = { done: false };
    Promise.resolve(promise).then(value => Object.assign(pending, { done: true, value }),
        error => Object.assign(pending, { done: true, failed: true, error }));
    return pending;
}

// 此接口没有撤码命令。刷新/取消仅丢弃当前票据和迟到结果，不再查询旧码，更不复用旧授权。
export async function scanLogin(host, api, renderQr, settings) {
    if (settings?.purpose !== 'daily' && settings?.purpose !== 'add') throw new CheckinError('扫码用途无效。');
    const mask = host.mask, deadline = host.now() + SCAN_LIMIT_MS;
    const automatic = settings.purpose === 'daily';
    let remember = settings.persist === true;
    let win, state = 'idle', nextPoll = 0, device, ticket, pending;
    let displayedSeconds, consentShown = false;
    function countdown(seconds, force = false) {
        if (!force && displayedSeconds === seconds) return;
        displayedSeconds = seconds;
        mask.send(win, '/countdown', JSON.stringify({ seconds }));
    }
    function expire() {
        // Even if the overlay was just closed, an expired login is a normal skip, not a failed task.
        try { countdown(0); } catch { /* closing the window below is sufficient */ }
        return SCAN_TIMED_OUT;
    }
    function paint(next, image) {
        if (next === state && !image) return;
        state = next;
        mask.send(win, '/state', JSON.stringify(image ? { state, image } : { state }));
    }
    try {
        win = mask.show('ui/login.html');
        mask.setClickThrough(win, false);
        while (true) {
            const leftMs = deadline - host.now();
            if (!mask.exists(win)) return null;
            let message;
            const raw = mask.poll(win);
            if (raw) { try { message = JSON.parse(raw); } catch { /* 未知消息不执行动作。 */ } }
            if (automatic && message?.url === '/remember' && typeof message.data?.persist === 'boolean') remember = message.data.persist;
            if (message?.requestId) mask.respond(win, message.requestId, '{"ok":true}');
            if (message?.url === '/cancel') return null; // An explicit cancel wins over expiry on the same tick.
            if (leftMs <= 0) return expire();
            if (message?.url === '/ready') {
                mask.send(win, '/consent', JSON.stringify({ ...settings, persist: remember }));
                consentShown = true;
                // 页面重载不再重发已有二维码；提示手动刷新或退出。
                if (state !== 'idle') mask.send(win, '/state', JSON.stringify({ state }));
            }
            countdown(Math.min(SCAN_LIMIT_MS / 1000, Math.ceil(leftMs / 1000)), message?.url === '/ready');
            if (host.now() >= deadline) return expire();
            if (((automatic ? message?.url === '/ready' : consentShown && message?.url === '/start') && state === 'idle') ||
                (message?.url === '/refresh' && (state === 'waiting' || state === 'scanned'))) {
                ticket = undefined;
                if (!device) device = api.newDevice();
                paint('starting');
                pending = watch(api.createLogin(device));
            }
            if (pending?.done) {
                if (host.now() >= deadline) return expire();
                const result = pending;
                pending = undefined;
                if (result.failed) throw result.error;
                const data = result.value;
                if (state === 'starting') {
                    if (!data || typeof data.ticket !== 'string' || !data.ticket || typeof data.url !== 'string')
                        throw new CheckinError('取码：无有效二维码');
                    // 只把本地生成的图像送给 WebView，不传 URL、票据、设备标识或账号。
                    const image = renderQr(data.url);
                    if (typeof image !== 'string' || !image.startsWith(SVG_PREFIX)) throw new CheckinError('取码：无法生成二维码');
                    if (host.now() >= deadline) return expire();
                    ticket = data.ticket;
                    paint('waiting', image);
                } else {
                    switch (data?.state) {
                        case 'waiting': case 'scanned': paint(data.state); break;
                        case 'confirmed': return { ...sessionFields(device, data.account, data.nickname), remember };
                        case 'cancelled': return null;
                        case 'expired': return expire();
                        case 'manual': throw new CheckinError('扫码：需要人工验证');
                        case 'error': throw new CheckinError(qrErrorReason(data.reason));
                        default: throw new CheckinError('扫码：返回状态无法解析');
                    }
                }
                nextPoll = host.now() + QR_POLL_MS;
            }
            const now = host.now();
            if (now >= deadline) return expire();
            if (ticket && !pending && now >= nextPoll) pending = watch(api.pollLogin(device, ticket));
            await host.sleep(Math.min(UI_TICK_MS, Math.max(0, deadline - host.now())));
        }
    } finally {
        pending = ticket = device = undefined;
        try { if (win && mask.exists(win)) mask.close(win); }
        catch { host.warn('扫码窗口未关闭'); }
    }
}
