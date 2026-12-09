import { BgiHttpAccessError, CheckinError, createMiyoushe, id, makeSend, publicReason, record } from './lib/miyoushe.js';
import {
    SCAN_TIMED_OUT, loadSessions, passportLogLabel, passportOption,
    qrSvgDataUrl, readChoices, saveSession, scanLogin,
} from './lib/login.js';

const labels = {
    community: { name: '打卡', done: '打卡成功', already: '今日已打卡' },
    game: { name: '签到', done: '签到成功', already: '今日已签到' },
};

// 日志标识通行证。无法确认账号时不以游戏 UID 代替。
function reportDaily(host, result, options, session, scanProblem) {
    host.info(session ? `[签到打卡] ${passportLogLabel(session)}` : '[签到打卡]');
    const secrets = session ? [session.device.id, session.account.stuid, session.account.mid, session.account.stoken] : [];
    // Community belongs to the passport; its result appears first even when role lookup ran first.
    for (const key of ['community', 'game']) {
        if (!options[key]) continue;
        const item = result?.[key], label = labels[key];
        if (item?.status === 'done' || item?.status === 'already') {
            host.info(label[item.status]);
        } else {
            const detail = scanProblem && item?.reason === '重新扫码已取消' ? scanProblem : item?.reason;
            const reason = publicReason(detail, secrets) || '未收到有效结果';
            host.warn(`${label.name}失败: ${reason}`);
        }
    }
}

function reportNotRun(host, options, reason, session) {
    const item = { status: 'skipped', reason };
    reportDaily(host, { community: item, game: item }, options, session);
}

function accountLabel(uid) { return uid.length > 4 ? `通行证尾号 ${uid.slice(-4)}` : '指定的通行证'; }
function accountIssue(error) { return error instanceof CheckinError && !(error instanceof BgiHttpAccessError); }
function assertTarget(session, uid, previous) {
    if ((uid && session.account.stuid !== uid) || (previous && session.account.mid !== previous.account.mid)) {
        throw new CheckinError('登录：通行证不匹配，未使用新登录');
    }
}

// The OCR UID is a selector, not a passport ID and never a credential for either API.
async function currentGameUid(host) {
    if (typeof host.currentGameUid !== 'function') return null;
    let value;
    try { value = await host.currentGameUid(); } catch { return null; } // OCR failure never authorizes a passport.
    if (typeof value === 'number' && (!Number.isSafeInteger(value) || value <= 0)) return null;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const text = String(value);
    return id(text) && (text.length === 9 || text.length === 10) ? text : null;
}

// User cancellation ends this script, not the scheduler. Do not turn it into a failed daily result.
class ScanCancelled extends Error {}

function missedLogin(error) { return error.message.replace(/^(?:登录|扫码|取码)：/, ''); }

async function withPassportName(api, session) {
    if (session.nickname) return session;
    const nickname = await api.passportNickname(session.account.stuid);
    return nickname ? { ...session, nickname } : session;
}

async function saveAcceptedLogin(host, api, session) {
    const saved = saveSession(host, await withPassportName(api, session));
    host.info(`[添加凭证] ${passportLogLabel(saved)}`);
    return saved;
}

// One passport attempt. A route mismatch can never be used for a write, a success log or a saved login.
async function dailyAccount(host, api, renderQr, previous, passportId, options, remember, saved = []) {
    let fresh, scanProblem, timedOut = false;
    async function authorize() {
        const auth = await scanLogin(host, api, renderQr, { purpose: 'daily',
            game: options.game, community: options.community, persist: remember,
            expectedLabel: passportId ? accountLabel(passportId) : '' });
        if (auth === SCAN_TIMED_OUT) { timedOut = true; return null; }
        if (auth === null) throw new ScanCancelled();
        const known = previous ?? saved.find(s => s.account.stuid === auth.account.stuid);
        assertTarget(auth, passportId, known);
        fresh = auth;
        return auth;
    }
    try {
        const session = previous || await authorize();
        if (!session) { // Manual cancellation has already exited; only the deadline can return null here.
            reportNotRun(host, options, '扫码超时', previous);
            return { timedOut: true };
        }
        const result = await api.runDaily(session.device, session.account, options, previous ? async () => {
            host.info('登录：已失效，请重新扫码');
            try { return await authorize(); }
            catch (error) {
                if (!accountIssue(error)) throw error;
                scanProblem = missedLogin(error); return null;
            }
        } : undefined);
        if (options.gameUid && (result?.match !== 'matched' || result.uid !== options.gameUid)) {
            return { route: result?.match === 'different' ? 'different' : 'unverified', needsLogin: result?.needsLogin === true,
                result, session, timedOut };
        }
        let reported = session;
        if (fresh && result?.acceptedLogin !== false) {
            if (fresh.remember === true) {
                try { reported = await saveAcceptedLogin(host, api, fresh); }
                catch (error) { if (!accountIssue(error)) throw error; host.warn(error.message); }
            } else {
                reported = await withPassportName(api, { ...fresh, nickname: fresh.nickname || session.nickname });
            }
        }
        reportDaily(host, result, options, reported, timedOut ? '扫码超时' : scanProblem);
        return { timedOut };
    } catch (error) {
        if (!accountIssue(error)) throw error;
        reportNotRun(host, options, missedLogin(error), fresh || previous);
        return { timedOut };
    }
}

function skipScan(host) { host.info('扫码：已过期，结束等待'); }

// Read-only probes for nonmatching passports; never fall back to the first saved passport.
async function runForCurrentGame(host, api, renderQr, stored, options, persist) {
    const gameUid = await currentGameUid(host);
    if (!gameUid) { reportNotRun(host, options, '未识别到游戏 UID'); return; }
    const scoped = { ...options, gameUid };
    let unknown;
    for (const session of stored) {
        const check = await dailyAccount(host, api, renderQr, session, session.account.stuid, scoped, persist);
        if (check.timedOut) return skipScan(host);
        if (!check.route) return;
        if (check.route === 'unverified' && !check.needsLogin && !unknown) unknown = check;
    }
    if (unknown) {
        reportDaily(host, unknown.result, scoped, unknown.session);
        return;
    }
    // No known match (including confirmed expired credentials). Ask once, then verify the newly scanned passport.
    const scanned = await dailyAccount(host, api, renderQr, null, '', scoped, persist, stored);
    if (scanned.timedOut) skipScan(host);
    else if (scanned.route === 'different') reportNotRun(host, scoped, '扫码通行证不匹配', scanned.session);
    else if (scanned.route === 'unverified') reportDaily(host, scanned.result, scoped, scanned.session);
}

// qrSvgDataUrl 的这个固定拒绝是输入校验；编码器的其他异常仍是程序异常。
function checkedQr(renderQr) {
    return url => {
        try { return renderQr(url); }
        catch (error) {
            if (error instanceof Error && error.message === '二维码不是受支持的米游社通行证地址。') {
                throw new CheckinError('扫码：登录地址无效');
            }
            throw error;
        }
    };
}

async function run(settings, host, createApi, renderQr) {
    const invalid = () => new CheckinError('配置无效，请重新选择工作模式并保存设置');
    if (!record(settings)) throw invalid();
    // ClearScript settings may be a CLR Expando: read its fields directly, not via hasOwn.
    const configuredMode = settings.mode;
    const mode = configuredMode === undefined ? '自动签到' : configuredMode;
    if (mode !== '自动签到' && mode !== '添加账号') throw invalid();
    const configuredRoute = settings.accountMode;
    let route = configuredRoute === '全部通行证' ? '所有凭证' : (configuredRoute ?? '当前游戏');
    // 原生 ComboBox 保存的是整段文本；只从末尾取通行证号，昵称即使重复或更改也不影响匹配。
    let selectedId;
    if (route !== '所有凭证' && route !== '当前游戏') {
        const match = typeof route === 'string' && /·通行证ID[:：]([1-9][0-9]{0,24})$/u.exec(route);
        if (!match || match.index === 0 || match.index + match[0].length !== route.length) throw invalid();
        selectedId = match[1];
    }
    let game = false, community = false, persist = false;
    if (mode === '自动签到') {
        // 新原生控件保存的是选项文字列表。配置组尚未打开过新表单时，尊重原有布尔值。
        const optionsFor = (raw, allowed) => {
            const choices = readChoices(raw);
            if (!choices || choices.some(v => !allowed.includes(v))) throw invalid();
            return choices;
        };
        if (settings.dailyTasks !== undefined) {
            const tasks = optionsFor(settings.dailyTasks, ['原神福利签到', '原神社区打卡']);
            game = tasks.includes('原神福利签到'); community = tasks.includes('原神社区打卡');
        } else {
            const quick = configuredMode === undefined && ['game', 'community', 'persist', 'accountMode'].every(k => settings[k] === undefined);
            if (['game', 'community'].some(k => settings[k] !== undefined && typeof settings[k] !== 'boolean')) throw invalid();
            game = quick || settings.game === true; community = quick || settings.community === true;
        }
        if (settings.loginOptions !== undefined) persist = optionsFor(settings.loginOptions, ['自动签到时保存凭证']).length !== 0;
        else if (settings.persist !== undefined && typeof settings.persist !== 'boolean') throw invalid();
        else persist = settings.persist === true;
    }
    const options = { apply: true, game, community };
    const api = createApi(makeSend(host.request));
    const stored = await loadSessions(host, settings,
        mode === '添加账号' || options.game || options.community ? api.passportNickname : undefined);
    const selected = selectedId ? stored.find(s => s.account.stuid === selectedId) : null;
    if (selectedId) {
        route = selected ? passportOption(selected) : '当前游戏';
        if (route !== configuredRoute) {
            settings.accountMode = route;
            if (!selected) host.info('签到账号：已切回当前游戏');
        }
    } else if (configuredRoute !== undefined && configuredRoute !== route) {
        settings.accountMode = route; // 规范化旧的全选名称，或原生窗口已清空的选项。
    }
    if (mode === '添加账号') {
        const session = await scanLogin(host, api, renderQr, { purpose: 'add' });
        if (session === SCAN_TIMED_OUT) return skipScan(host);
        if (!session) throw new ScanCancelled();
        assertTarget(session, '', stored.find(s => s.account.stuid === session.account.stuid));
        await saveAcceptedLogin(host, api, session);
        return;
    }
    if (!options.game && !options.community) {
        host.info('签到、打卡：均未启用'); return;
    }
    if (route === '当前游戏') return runForCurrentGame(host, api, renderQr, stored, options, persist);
    const targets = selected ? [selected] : stored.length ? stored : [null];
    for (const session of targets) {
        const { timedOut } = await dailyAccount(host, api, renderQr, session, session?.account.stuid ?? '', options, persist);
        if (timedOut) return skipScan(host);
    }
}

async function runCheckin(settings, host, createApi = createMiyoushe, renderQr = qrSvgDataUrl) {
    try {
        try { await run(settings === undefined ? {} : settings, host, createApi, checkedQr(renderQr)); }
        catch (error) {
            if (error instanceof ScanCancelled) { host.info('扫码：已取消'); return; }
            if (!(error instanceof CheckinError)) throw error;
            if (error instanceof BgiHttpAccessError) host.error(error.message);
            else host.warn(error.message);
        }
    } catch { throw new Error('签到脚本执行中断'); } // Do not leak raw host exceptions or claim a completed run.
}

// 使用标准模块的顶层 await；不提前释放宿主引擎。
await runCheckin(typeof settings === 'undefined' ? undefined : settings, {
    now: () => Date.now(), sleep: ms => sleep(ms),
    currentGameUid: () => genshin.uid(),
    isFile: path => file.isFile(path),
    readText: path => file.readTextSync(path),
    writeText: (path, text, append) => file.writeTextSync(path, text, append),
    request: (method, url, body, headers) => http.request(method, url, body, headers),
    get mask() { return htmlMask; },
    info: text => log.info('{0}', text), warn: text => log.warn('{0}', text), error: text => log.error('{0}', text),
});
