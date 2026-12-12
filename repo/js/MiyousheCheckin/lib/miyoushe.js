// 米哈游通行证、原神福利和米游社社区接口。
// 所有扫码统一使用米游社应用身份。任务勾选只决定本次执行的业务请求。

// 请求构造和宿主白名单共用此表。动态后缀只接受规定的区服、角色 UID 或通行证 ID。
const PASSPORT = 'https://passport-api.mihoyo.com/account/';
const TAKUMI = 'https://api-takumi.mihoyo.com';
const BBS = 'https://bbs-api.miyoushe.com/apihub/';
const ACT = 'e202311201442471';
const GAME = 'hk4e_cn';
const BBS_VERSION = '2.106.2';
const SDK_VERSION = '2.44.0';
const PASSPORT_APP_VERSION = '2.90.1';
const COMMUNITY_APP_VERSION = '2.120.0';
const JSON_TYPE = 'application/json';
const routes = {
    create: ['POST', PASSPORT + 'ma-cn-passport/app/createQRLogin'],
    poll: ['POST', PASSPORT + 'ma-cn-passport/app/queryQRLoginStatus'],
    exchange: ['POST', PASSPORT + 'ma-cn-session/app/exchange'],
    roles: ['GET', TAKUMI + '/binding/api/getUserGameRolesByCookie?game_biz=' + GAME],
    info: ['GET', TAKUMI + '/event/luna/hk4e/info?lang=zh-cn&act_id=' + ACT + '&region=',
        /^cn_[a-z0-9_]{1,40}&uid=[1-9][0-9]{0,24}$/],
    sign: ['POST', TAKUMI + '/event/luna/hk4e/sign'],
    communityStatus: ['GET', BBS + 'api/querySignInStatus?gids=2'],
    community: ['POST', BBS + 'app/api/signIn'],
    profile: ['GET', 'https://bbs-api.miyoushe.com/user/api/getUserFullInfo?uid=', /^[1-9][0-9]{0,24}$/],
};

function permitted(method, url) {
    if (typeof url !== 'string' || /[\x00-\x20\x7f]/.test(url)) return false;
    return Object.values(routes).some(([verb, target, suffix]) => {
        if (method !== verb) return false;
        if (!suffix) return url === target;
        return url.startsWith(target) && suffix.test(url.slice(target.length));
    });
}

export class CheckinError extends Error {}
// 仅指宿主发请求前拒绝授权，不代表远端 401/403。
export class BgiHttpAccessError extends CheckinError {}

class HttpError extends CheckinError {
    constructor(status, text) {
        super(text);
        this.status = status;
    }
}
const CHALLENGED = '官方要求人工验证，已停止。';
const UNREADABLE_CHALLENGE = '无法确认验证状态，请在官方米游社人工处理。';
const INVALID_JSON = '官方接口未返回有效 JSON。';

function rejectedRequest(error) {
    // ClearScript 将 .NET 异常放在 message 中；只识别宿主拒绝，不外传原文。
    let message;
    try { message = typeof error === 'string' ? error : error?.message; }
    catch { /* 消息不可读，按网络失败处理。 */ }
    if (typeof message === 'string') {
        if (message.startsWith('当前JS脚本不允许使用HTTP请求，请在调度器通用设置中启用')) {
            return new BgiHttpAccessError('无 JS HTTP 权限。修改通用配置 → 启用');
        }
        if (message.startsWith('当前JS脚本没有配置允许请求的URL，') || message.startsWith('当前JS脚本不允许请求此URL:')) {
            return new BgiHttpAccessError('HTTP 允许列表不匹配，请核对脚本清单');
        }
    }
    return new HttpError(0, '网络请求未取得响应，请检查网络连接。');
}

function hasChallengeHeader(headers) {
    if (!headers) return false;
    const match = key => typeof key === 'string' && key.toLowerCase() === 'x-rpc-aigis';
    const names = ['x-rpc-aigis', 'X-Rpc-Aigis', 'X-RPC-AIGIS'];
    // 宿主可能返回 .NET 字典。只枚举键，不读取挑战值。
    if (typeof headers.ContainsKey === 'function') {
        if (names.some(name => headers.ContainsKey(name))) return true;
        const keys = headers.Keys;
        if (keys && typeof keys[Symbol.iterator] === 'function') {
            for (const key of keys) if (match(key)) return true;
        } else if (keys && typeof keys.GetEnumerator === 'function') {
            const cursor = keys.GetEnumerator();
            try { while (cursor.MoveNext()) if (match(cursor.Current)) return true; }
            finally { if (typeof cursor.Dispose === 'function') cursor.Dispose(); }
        }
        return false;
    }
    return Object.keys(headers).some(match) || names.some(name => name in headers);
}

// body 已按发送字节签名；仅序列化 headers。先检查挑战与状态，再读取响应体。
export function makeSend(request) {
    return async (method, url, body, headers) => {
        if (!permitted(method, url) || (method === 'GET' ? body !== null : typeof body !== 'string')) {
            throw new CheckinError('请求不符合固定接口约定。');
        }
        let reply;
        try {
            const outgoing = { ...headers };
            // BetterGI 的 StringContent 自行补充 charset。
            if (method === 'POST') outgoing['Content-Type'] = JSON_TYPE;
            reply = await request(method, url, body, JSON.stringify(outgoing));
        } catch (error) { throw rejectedRequest(error); }

        let status, challenged;
        try { status = reply?.status_code; }
        catch { throw new HttpError(0, '网络请求未取得响应。'); }
        try { challenged = hasChallengeHeader(reply?.headers); }
        catch { throw new HttpError(403, UNREADABLE_CHALLENGE); }
        if (challenged) throw new HttpError(403, CHALLENGED);
        if (status === 401) throw new HttpError(status, '登录授权失效，请重新扫码。');
        if (status === 403 || status === 429) throw new HttpError(status, '请求受限，请在官方米游社人工处理。');
        if (!Number.isInteger(status) || status < 200 || status >= 300) {
            throw new HttpError(Number.isInteger(status) ? status : 0, '官方接口未返回成功状态，已停止。');
        }

        let packet;
        try {
            const raw = reply.body;
            if (typeof raw === 'string' && raw.length <= 1024 * 1024) packet = JSON.parse(raw);
        } catch { /* 不把响应原文写入异常。 */ }
        if (!record(packet)) throw new CheckinError(INVALID_JSON);
        return packet;
    };
}

// 对外原因不得包含 URL、票据或调用方已知的凭据；UID 单独校验和显示。
export function publicReason(reason, secrets) {
    if (typeof reason !== 'string' || !reason.trim() || reason.length > 80) return null;
    if (/[\x00-\x1f\x7f]|[a-z][a-z\d+.\-]*:\/\/|data:|v2_[!-~]+|(?:cookie|authorization|stoken|ltoken|mid|ticket|token)\s*[:=]|[a-z\d+/_=-]{48,}/i.test(reason) ||
        secrets.some(value => reason.trim() === value || (value?.length >= 4 && reason.includes(value)))) return null;
    return reason.trim();
}

// RFC 1321 MD5 的独立实现，仅用于 DS 协议兼容，不依赖宿主的加密或编码 API。
const ROT = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Uint32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000));
const HEX = '0123456789abcdef';

function md5(text) {
    if (typeof text !== 'string') throw new TypeError('摘要输入必须是文本');
    const bytes = [];
    // 孤立的代理码位按 UTF-8 替换字符编码。
    for (const ch of text) {
        let c = ch.codePointAt(0);
        if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
        if (c < 0x80) bytes.push(c);
        else if (c < 0x800) bytes.push(0xc0 | c >> 6, 0x80 | c & 63);
        else if (c < 0x10000) bytes.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
        else bytes.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    const bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 0; i < 8; i++) bytes.push(Math.floor(bits / (256 ** i)) & 255);

    const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
    const w = new Uint32Array(16);
    for (let pos = 0; pos < bytes.length; pos += 64) {
        for (let j = 0; j < 16; j++) {
            const p = pos + j * 4;
            w[j] = bytes[p] | bytes[p + 1] << 8 | bytes[p + 2] << 16 | bytes[p + 3] << 24;
        }
        let [a, b, c, d] = h;
        for (let i = 0; i < 64; i++) {
            let f, j;
            if (i < 16) { f = (b & c) | (~b & d); j = i; }
            else if (i < 32) { f = (d & b) | (~d & c); j = (5 * i + 1) & 15; }
            else if (i < 48) { f = b ^ c ^ d; j = (3 * i + 5) & 15; }
            else { f = c ^ (b | ~d); j = (7 * i) & 15; }
            const t = (a + f + K[i] + w[j]) | 0;
            const s = ROT[(i >> 4) * 4 + (i & 3)];
            const next = (b + ((t << s) | (t >>> (32 - s)))) | 0;
            a = d; d = c; c = b; b = next;
        }
        h[0] = (h[0] + a) | 0;
        h[1] = (h[1] + b) | 0;
        h[2] = (h[2] + c) | 0;
        h[3] = (h[3] + d) | 0;
    }
    let digest = '';
    for (const word of h) {
        for (let i = 0; i < 32; i += 8) {
            const byte = word >>> i & 255;
            digest += HEX[byte >> 4] + HEX[byte & 15];
        }
    }
    return digest;
}

const SALT = Object.freeze({
    exchange: 'JwYDpKvLj6MrMqqYU6jTKF17KNO2PXoS',
    web: 'G1ktdwFL4IyGkHuuWSmz0wUe9Db9scyK',
    passport: 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs',
    x6: 't0qEgfub6cvueAPgR5m9aQWWVciEer7v',
});

function pick(random, count) {
    const n = random();
    if (!(typeof n === 'number' && n >= 0 && n < 1)) throw new Error('随机源不可用');
    return Math.floor(n * count);
}

function uuid4(random) {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch =>
        HEX[ch === 'x' ? pick(random, 16) : 8 + pick(random, 4)]);
}

function signature(kind, body, now, random) {
    if (!Object.prototype.hasOwnProperty.call(SALT, kind)) throw new Error('不支持的签名类型');
    const t = Math.floor(now() / 1000);
    if (!Number.isSafeInteger(t) || t < 0) throw new Error('时间源不可用');
    let r;
    if (kind === 'passport') {
        r = 100000 + pick(random, 100001);
    } else if (kind === 'x6') {
        r = 100001 + pick(random, 100000);
    } else {
        const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
        r = '';
        for (let i = 0; i < 6; i++) r += chars[pick(random, chars.length)];
    }
    const canonical = `salt=${SALT[kind]}&t=${t}&r=${r}` + (kind === 'web' ? '' : `&b=${body}&q=`);
    return `${t},${r},${md5(canonical)}`;
}

// 业务错误和扫码提示只取本地文案，不转述服务端 message。
const messages = {
    roleList: '角色列表无效', signState: 'is_sign 无效', firstFlag: '首次绑定标记无效', communityState: '打卡状态无效',
    communityAuth: '社区未接受本次授权',
    input: '登录资料无效', unknown: '返回格式异常', rejected: '接口拒绝', network: '网络无响应', login: '登录失效',
    expired: '登录码已过期', manual: '需人工验证', redirect: '接口重定向', first: '请先手动首签',
    reauthCancelled: '重新扫码已取消', reauthFailed: '重新扫码未完成', reauthMismatch: '扫码账号不符',
};
const qrMessages = Object.freeze({
    input: '扫码：登录参数无效', network: '扫码：网络请求失败', login: '扫码：登录授权失效', manual: '扫码：需要人工验证',
    redirect: '扫码：请求被重定向', expired: '扫码：已过期', cancelled: '扫码：已取消',
    qrStatus: '扫码：返回状态无法解析', qrFields: '取码：缺少有效的二维码地址或票据', qrUrl: '取码：官方地址或票据校验失败',
    qrCredentials: '扫码：未获得通行证凭据', qrRejected: '扫码：接口返回非零状态',
    qrLimited: '扫码：请求被拒绝或受限', qrHttp: '扫码：HTTP 请求未成功',
});

export function qrErrorReason(reason) {
    return Object.values(qrMessages).includes(reason) ? reason : qrMessages.qrStatus;
}

class Fault extends Error {
    constructor(kind, retcode) {
        super(messages[kind] ?? qrMessages[kind]);
        this.kind = kind;
        if (Number.isSafeInteger(retcode) && retcode !== 0) this.retcode = retcode;
    }
}

function fail(kind, retcode) { throw new Fault(kind, retcode); }

function failure(error) {
    if (error instanceof Fault) return error;
    throw error; // 宿主拒绝和程序错误交给入口，不转换为某一账号的结果。
}

function qrFailure(error) {
    const fault = failure(error);
    const safe = new CheckinError(qrMessages[fault.kind] ?? qrMessages.qrStatus);
    safe.kind = fault.kind;
    if (fault.retcode !== undefined) safe.retcode = fault.retcode;
    return safe;
}

function expiredQrStatus(status) { return status === 'Expired' || status === 'Timeout'; }
function cancelledQrStatus(status) { return status === 'Cancelled' || status === 'Canceled'; }

export function record(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
export function id(v) { return typeof v === 'string' && v.length > 0 && v.length <= 25 && v[0] !== '0' && !/[^0-9]/.test(v); }
export function atom(v) {
    return typeof v === 'string' && v.length > 0 && v.length <= 8192 && !/[^\x21-\x7e]|[";,\\]/.test(v);
}
export function identity(account, invalid = 'input') {
    if (!record(account) || !id(account.stuid) || !atom(account.mid) || !atom(account.stoken) ||
        !account.stoken.startsWith('v2_') || account.stoken.length <= 3) fail(invalid);
    return { stuid: account.stuid, mid: account.mid, stoken: account.stoken };
}

function challenge(obj) {
    return record(obj) && (['gt', 'challenge', 'captcha', 'aigis', 'is_risk', 'gt_result'].some(k => Boolean(obj[k])) ||
        ![undefined, null, 0, '0', ''].includes(obj.risk_code));
}

function httpFailure(error, qr) {
    if (error instanceof BgiHttpAccessError) throw error;
    const status = error && error.status;
    if (Number.isInteger(status) && status >= 300 && status < 400) fail('redirect');
    if (status === 401) fail('login');
    // 只有适配层已辨明的挑战和解析失败才细分，不能信任远端的错误文本。
    if (qr && error instanceof CheckinError) {
        if (status === 403 && error.message === CHALLENGED) fail('manual');
        if (error.message === INVALID_JSON || error.message === UNREADABLE_CHALLENGE) fail('qrStatus');
    }
    if (status === 403 || status === 429) fail(qr ? 'qrLimited' : 'manual');
    if (qr && Number.isInteger(status) && status >= 400 && status < 600) fail('qrHttp');
    fail('network');
}

const alreadyCode = { sign: -5003, community: 1008 };

function envelope(op, p, qr) {
    if (!record(p)) fail('unknown');
    if (p.retcode === 1034 || challenge(p) || challenge(p.data)) fail('manual', qr ? p.retcode : undefined);
    const write = op === 'sign' || op === 'community';
    // 写回包中的挑战或不明标记优先于 -100；不能当作可重试的登录失效。
    if (write && record(p.data) && 'success' in p.data) {
        if (p.data.success === 1) fail('manual');
        if (p.data.success !== 0) fail('unknown');
    }
    if (p.retcode === -100) fail('login', qr ? p.retcode : undefined);
    if (!Number.isSafeInteger(p.retcode)) fail('unknown');
    if (p.retcode !== 0 && !(write && p.retcode === alreadyCode[op])) {
        if (op === 'poll') {
            if (cancelledQrStatus(p.data?.status)) fail('cancelled', p.retcode);
            if (expiredQrStatus(p.data?.status) || ['expired', 'QR login expired', '二维码已失效', '二维码已过期'].includes(p.message)) {
                fail('expired', p.retcode);
            }
        }
        fail(qr ? 'qrRejected' : 'rejected', p.retcode);
    }
    if (write && p.data != null && !record(p.data)) fail('unknown');
    return p;
}

function validatedQrUrl(url, ticket) {
    const prefix = 'https://user.mihoyo.com/login-platform/mobile.html?';
    if (!atom(ticket) || typeof url !== 'string' || url.length > 8192 || !url.startsWith(prefix)) return null;
    // 仅在已知键前修复 Zig 的三种分隔符拼写；修复后仍校验字段、票据和路由。
    url = url.replace(/(?:\\u0026|u0026|0026)(?=(?:app_name|bbs|biz_key|expire|ticket|tk|token_types)=)/g, '&');
    if (/[^\x21-\x7e]|[\\"<>]/.test(url)) return null;
    const parts = url.slice(prefix.length).split('#');
    if (parts.length !== 2 || parts[1] !== '/login/qr') return null;
    const fields = new Map();
    try {
        for (const field of parts[0].split('&')) {
            const i = field.indexOf('=');
            if (i < 1) return null;
            const name = field.slice(0, i);
            const value = decodeURIComponent(field.slice(i + 1).replace(/\+/g, ' '));
            if (!['tk', 'expire', 'token_types', 'app_name', 'bbs'].includes(name) || fields.has(name) || !value) return null;
            if (name === 'tk' && (!atom(value) || value !== ticket)) return null;
            if (name === 'expire' && /[^0-9]/.test(value)) return null;
            // token_types 是扫码授权范围，不代替轮询确认时的凭据检查。
            if (name === 'token_types' && value.split(',').some(t => !t || /[^0-9]/.test(t))) return null;
            if (name === 'app_name' && (value.length > 160 || /[^\p{L}\p{M}\p{N} _().-]/u.test(value) || !value.trim())) return null;
            if (name === 'bbs' && (value.length > 64 || /[^a-zA-Z0-9_.-]/.test(value))) return null;
            fields.set(name, value);
        }
    } catch { return null; }
    return fields.get('tk') === ticket ? url : null;
}

// 同一次登录的取码、轮询与后续业务共用设备 ID。
function protocol(send, device, now, random) {
    const deviceId = device && device.id;
    if (typeof deviceId !== 'string' || deviceId.length !== 36 ||
        !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(deviceId)) fail('input');
    const headerId = { 'x-rpc-device_id': deviceId };
    const app = { ...headerId, 'x-rpc-app_id': 'bll8iq97cem8', 'x-rpc-game_biz': 'bbs_cn' };
    const webGame = {
        ...headerId, Origin: 'https://act.mihoyo.com', Referer: 'https://act.mihoyo.com/',
        'x-rpc-client_type': '5', 'x-rpc-channel': 'miyousheluodi',
        'x-rpc-signgame': 'hk4e', 'x-rpc-app_version': BBS_VERSION,
    };
    const ds = (kind, body) => signature(kind, body, now, random);

    async function request(op, body, headers, suffix = '') {
        const [method, url] = routes[op];
        const loginRequest = op === 'create' || op === 'poll';
        const defaults = loginRequest ? {} : { 'Accept-Language': 'zh-CN', 'User-Agent': 'MiyousheCheckin/1' };
        const outgoing = { Accept: JSON_TYPE, ...defaults, ...headers };
        if (body !== null) outgoing['Content-Type'] = JSON_TYPE;
        let response;
        try { response = await send(method, url + suffix, body, outgoing); }
        catch (error) { httpFailure(error, loginRequest); }
        return envelope(op, response, loginRequest);
    }

    async function qr(op, data) {
        const body = JSON.stringify(data);
        return (await request(op, body, {
            ...app, 'User-Agent': 'Mozilla/5.0 miHoYoBBS/' + PASSPORT_APP_VERSION + ' Capture/2.2.0',
            'Accept-Language': 'zh-cn', 'x-rpc-client_type': '3', 'x-rpc-app_version': PASSPORT_APP_VERSION,
            'x-rpc-sdk_version': PASSPORT_APP_VERSION, 'x-rpc-account_version': PASSPORT_APP_VERSION,
            DS: ds('passport', body),
        })).data;
    }

    async function daily(account) {
        const { stuid, mid, stoken } = identity(account);
        const lifecycle = uuid4(random);
        async function exchange(type) {
            const body = JSON.stringify({ dst_token_type: type, src_token: { token: stoken, token_type: 1 }, mid });
            const p = await request('exchange', body, {
                ...app, 'x-rpc-client_type': '2', 'x-rpc-app_version': BBS_VERSION,
                'x-rpc-sdk_version': SDK_VERSION, 'x-rpc-account_version': SDK_VERSION,
                'x-rpc-lifecycle_id': lifecycle, DS: ds('exchange', body),
            });
            const token = p.data && p.data.token;
            if (!record(token) || !atom(token.token) || ('token_type' in token && token.token_type !== type)) fail('unknown');
            return token.token;
        }

        // 同一 lifecycle 先换 2 再换 4；任一步失败都不发布业务接口。
        const ltoken = await exchange(2);
        const cookieToken = await exchange(4);
        const cookie = `account_id_v2=${stuid}; account_mid_v2=${mid}; cookie_token_v2=${cookieToken}; ` +
            `ltmid_v2=${mid}; ltoken_v2=${ltoken}; ltuid_v2=${stuid}`;
        // 只有社区接口拒绝授权时，不把换票已通过的通行证判为失效。
        async function communityRequest(op, body, headers) {
            try { return await request(op, body, headers); }
            catch (error) {
                if (failure(error).kind === 'login') fail('communityAuth');
                throw error;
            }
        }
        const gameHeaders = () => ({ ...webGame, Cookie: cookie, DS: ds('web', '') });
        return {
            roles: async () => (await request('roles', null, gameHeaders())).data,
            info: async role => (await request('info', null, gameHeaders(),
                `${encodeURIComponent(role.region)}&uid=${encodeURIComponent(role.game_uid)}`)).data,
            sign: role => request('sign', JSON.stringify({ act_id: ACT, region: role.region, uid: role.game_uid }), gameHeaders()),
            communityStatus: async () => (await communityRequest('communityStatus', null, {
                Cookie: cookie, Origin: 'https://webstatic.mihoyo.com', Referer: 'https://webstatic.mihoyo.com',
            })).data,
            community: () => {
                const body = '{"gids":"2"}';
                return communityRequest('community', body, {
                    ...headerId, 'x-rpc-client_type': '2', 'x-rpc-app_version': COMMUNITY_APP_VERSION,
                    'User-Agent': 'okhttp/4.9.3',
                    'x-rpc-channel': 'miyousheluodi', 'x-rpc-verify_key': app['x-rpc-app_id'], 'x-rpc-csm_source': 'home',
                    Referer: 'https://app.mihoyo.com', Cookie: `stuid=${stuid};stoken=${stoken};mid=${mid}`, DS: ds('x6', body),
                });
            },
        };
    }
    return { create: () => qr('create', {}), poll: ticket => qr('poll', { ticket }), daily };
}

// 每日项目只认官方列表的首角色。空列表是未绑定，畸形首项是失败，都不向后找。
function firstRoleFrom(data) {
    const rows = data?.list;
    if (!record(data) || !Array.isArray(rows)) fail('roleList');
    if (!rows.length) return null;
    const first = rows[0];
    if (!record(first)) fail('roleList');
    const { game_uid, region } = first;
    if (!id(game_uid) || typeof region !== 'string' || /[^a-z0-9_]/.test(region) ||
        !/^cn_[a-z0-9_]{1,40}$/.test(region) || ('game_biz' in first && first.game_biz !== GAME)) fail('roleList');
    return { region, game_uid };
}

function signFlag(value, kind) {
    if ([true, 1, '1', 'true'].includes(value)) return true;
    if ([false, 0, '0', 'false'].includes(value)) return false;
    fail(kind);
}

function isSigned(data, checkEligibility) {
    if (!record(data)) fail('signState');
    if (signFlag(data.is_sign, 'signState')) return true;
    if (checkEligibility && 'first_bind' in data && signFlag(data.first_bind, 'firstFlag')) fail('first');
    return false;
}

function communitySigned(data) {
    // 原神版区是 gids=2。这里读当天的打卡标志，不从米游币任务进度推断。
    if (!record(data) || typeof data.is_signed !== 'boolean') fail('communityState');
    return data.is_signed;
}

// 角色不匹配是本地选择结果，不是登录失效。
class DifferentRole extends Error {}
class SessionFault extends Fault {}

function stopSession(error) {
    return error instanceof SessionFault || ['login', 'manual', 'redirect'].includes(failure(error).kind);
}

async function openDaily(client, device, account, reauth, gameUid, result) {
    const original = identity(account);
    let api, role, stopped;

    async function connect(device, credentials) {
        const next = await client(device).daily(credentials);
        if (gameUid !== undefined) {
            const first = firstRoleFrom(await next.roles());
            const matches = first?.game_uid === gameUid;
            // 已命中后不能因续扫核验失败而让入口改跑其他账号。
            if (result.match !== 'matched') {
                result.match = matches ? 'matched' : 'different';
                result.uid = first?.game_uid ?? null;
            }
            if (!matches) throw new DifferentRole();
            role = first;
        }
        api = next;
    }

    async function renew(error) {
        if (typeof reauth !== 'function' || (gameUid !== undefined && result.match !== 'matched')) throw error;
        if (failure(error).kind !== 'login') throw error;
        const scan = reauth;
        reauth = null; // 每轮最多一次；换票或身份复核失败也不退回旧会话。
        api = null;
        try {
            const fresh = await scan();
            if (fresh === null) fail('reauthCancelled');
            const next = identity(fresh?.account);
            if (next.stuid !== original.stuid || next.mid !== original.mid) fail('reauthMismatch');
            await connect(fresh.device, next);
        } catch (error) {
            result.acceptedLogin = false; // 入口不得保存尚未核实的新凭据。
            throw error;
        }
    }
    await connect(device, original).catch(renew);

    async function attempt(operation, afterLogin = operation) {
        if (stopped) throw stopped;
        try {
            try { return await operation(api, role); }
            catch (error) { await renew(error); }
            return await afterLogin(api, role);
        } catch (error) {
            if (!api || stopSession(error)) stopped = error;
            throw error;
        }
    }

    async function firstRole() {
        if (role === undefined) {
            role = firstRoleFrom(await attempt(a => a.roles()));
            result.uid = role?.game_uid ?? null;
        }
        return role;
    }
    return { attempt, firstRole };
}

function dailyIssue(error, phase) {
    if (error instanceof DifferentRole) {
        return phase === 'after' ? { status: 'failed', reason: '回读未确认：账号未匹配' } : { status: 'skipped', reason: '账号未匹配' };
    }
    const fault = failure(error);
    if (fault.kind === 'reauthCancelled') return { status: 'skipped', reason: messages.reauthCancelled };
    const unknownState = ['signState', 'firstFlag', 'communityState'].includes(fault.kind);
    let reason = fault.kind === 'rejected' && fault.retcode !== undefined ? `接口拒绝 ${fault.retcode}` : fault.message;
    if (phase === 'after') reason = unknownState ? '回读未确认' : `回读未确认：${reason}`;
    else if (fault.kind === 'first') reason = '需手动首签';
    else if (unknownState) reason = '状态不明，未提交';
    else if (['network', 'unknown', 'roleList'].includes(fault.kind)) {
        if (phase === 'submit') reason = `提交未确认：${reason}`;
        else if (phase === 'before') reason += '，未提交';
    }
    return { status: 'failed', reason };
}

async function dailyItem(session, apply, kind) {
    const game = kind === 'game';
    let phase = 'before';
    try {
        if (game && !await session.firstRole()) return { status: 'skipped', reason: '无绑定角色' };
        const signed = game ? async (api, role) => isSigned(await api.info(role), apply)
            : async api => communitySigned(await api.communityStatus());
        if (await session.attempt(signed)) return { status: 'already' };
        if (!apply) return { status: 'pending' };

        async function submit(api, role) {
            try { return await (game ? api.sign(role) : api.community()); }
            catch (error) {
                // 登录被明确拒绝时仍可续扫；其他提交异常不可重发。
                if (failure(error).kind !== 'login') phase = 'submit';
                throw error;
            }
        }
        async function submitAfterLogin(api, role) {
            if (await signed(api, role)) return null; // 新会话已完成，不再 POST。
            return submit(api, role);
        }
        const reply = await session.attempt(submit, submitAfterLogin);
        if (reply === null) return { status: 'already' };
        phase = 'after';
        if (!await session.attempt(signed)) return { status: 'failed', reason: '回读未确认' };
        return { status: reply.retcode === (game ? alreadyCode.sign : alreadyCode.community) ? 'already' : 'done' };
    } catch (error) { return dailyIssue(error, phase); }
}

function displayName(value) {
    if (typeof value !== 'string') return '';
    const name = value.trim();
    return name.length <= 64 && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(name) ? name : '';
}

function pollState(data) {
    if (!record(data)) fail('unknown');
    if (data.status === 'Init' || data.status === 'Created') return { state: 'waiting' };
    if (data.status === 'Scanned') return { state: 'scanned' };
    if (cancelledQrStatus(data.status)) return { state: 'cancelled' };
    if (expiredQrStatus(data.status)) return { state: 'expired' };
    if (data.status !== 'Confirmed') fail('qrStatus');

    // 登录确认只接受唯一一张整数类型 1 的 v2 票；不把其他授权带入存档。
    if (!record(data.user_info) || !Array.isArray(data.tokens)) fail('qrCredentials');
    const matches = data.tokens.filter(t => record(t) && t.token_type === 1);
    if (matches.length !== 1) fail('qrCredentials');
    const account = identity({ stuid: data.user_info.aid, mid: data.user_info.mid, stoken: matches[0].token }, 'qrCredentials');
    const nickname = displayName(data.user_info.nickname);
    return nickname ? { state: 'confirmed', account, nickname } : { state: 'confirmed', account };
}

// send(method, url, body, headers) 返回业务 JSON；构造客户端不发请求。
export function createMiyoushe(send, { now = Date.now, random = Math.random } = {}) {
    if (typeof send !== 'function' || typeof now !== 'function' || typeof random !== 'function') fail('input');
    const client = device => protocol(send, device, now, random);

    function newDevice() {
        try { return { id: uuid4(random) }; }
        catch { fail('input'); }
    }

    async function createLogin(device) {
        try {
            const data = await client(device).create();
            if (!record(data) || typeof data.url !== 'string' || !data.url || !atom(data.ticket)) fail('qrFields');
            const url = validatedQrUrl(data.url, data.ticket);
            if (!url) fail('qrUrl');
            return { url, ticket: data.ticket };
        } catch (error) { throw qrFailure(error); }
    }

    async function pollLogin(device, ticket) {
        try {
            if (!atom(ticket)) fail('input');
            return pollState(await client(device).poll(ticket));
        } catch (cause) {
            const error = qrFailure(cause);
            if (error.kind === 'cancelled') return { state: 'cancelled' };
            if (error.kind === 'login' || error.kind === 'expired') return { state: 'expired' };
            if (error.kind === 'manual') return { state: 'manual' };
            if (error.retcode === undefined) return { state: 'error', reason: error.message };
            return { state: 'error', reason: error.message, retcode: error.retcode };
        }
    }

    async function runDaily(device, account, options, reauth = null) {
        // 在首个 await 前快照写权限和目标；显式 UID 匹配前不续扫。
        const { apply, game, community, gameUid } = options ?? {};
        const result = { success: true, uid: null, community: null, game: null };
        if (gameUid !== undefined) result.match = 'unverified';
        let session;
        try {
            if (!record(options) || !record(account) || ![apply, game, community].every(v => typeof v === 'boolean') ||
                (gameUid !== undefined && !id(gameUid))) fail('input');
            if (!game && !community) return result;
            session = await openDaily(client, device, account, reauth, gameUid, result);
        } catch (error) {
            const issue = dailyIssue(error);
            if (game === true) result.game = { ...issue };
            if (community === true) result.community = { ...issue };
            // 无目标时也不能保存未通过换票的初次登录。
            if (gameUid === undefined) result.acceptedLogin = false;
            else if (result.match === 'unverified' && failure(error).kind === 'login') result.needsLogin = true;
            result.success = false;
            return result;
        }
        if (game) result.game = await dailyItem(session, apply, 'game');
        if (community) result.community = await dailyItem(session, apply, 'community');
        result.success = [result.game, result.community].every(item => !item || !['failed', 'skipped'].includes(item.status));
        return result;
    }
    // 公开资料只按通行证号读取：不发送 Cookie、SToken、设备号或游戏 UID。
    async function passportNickname(uid) {
        if (!id(uid)) return '';
        try {
            const [method, prefix] = routes.profile;
            const reply = await send(method, prefix + uid, null, { Accept: JSON_TYPE });
            const user = reply?.data?.user_info;
            if (reply?.retcode !== 0 || !record(user) || (user.uid != null && String(user.uid) !== uid)) return '';
            return displayName(user.nickname);
        } catch { return ''; } // 资料不可用不等于登录失效。
    }
    return { newDevice, createLogin, pollLogin, passportNickname, runDaily };
}
