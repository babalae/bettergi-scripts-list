import { convertScore } from '../legacy/convert.ts';
import { findInstrument, singleKeys } from '../../instruments/profile.ts';

/** 默认乐器风物之诗琴的 21 键布局；其他乐器按所选档案的可用单音键位校验。 */
export const KEY_ROWS = ['QWERTYU', 'ASDFGHJ', 'ZXCVBNM'];
export const VALID_KEYS = new Set(KEY_ROWS.join('').split(''));

const TOKEN = { NOTE: 'note', CHORD: 'chord', REST: 'rest', BAR: 'bar' } as const;
const PAYLOAD_PATTERN = /^\d+(?:-(?:\*|#|\d+\.[36]|\d+\.\$|\d+\.[36]\$))?$/;

export interface KeyboardIssue { at: string; message: string }
export interface KeyboardToken { kind: 'note' | 'chord' | 'rest' | 'bar'; keys: string[]; units: number; payload: string | null; at: string }
export interface KeyboardParseOptions { spaceAsRest?: boolean; strictKeys?: boolean; instrument?: string }
export interface KeyboardParseResult { tokens: KeyboardToken[]; errors: KeyboardIssue[]; warnings: KeyboardIssue[] }
export interface KeyboardBuildOptions { noteValue?: number; barPerLine?: boolean }
export interface KeyboardStats { ms: number; counts: { notes: number; chords: number; rests: number; bars: number; maxChord: number } }
export interface KeyboardScore {
    name: string; author: string; instrument: string; description: string; bpm: string;
    time_signature: string; composer: string; arranger: string; notes: string; type: 'yuanqin'; ticks: number;
}
export interface KeyboardConvertOptions extends KeyboardParseOptions, KeyboardBuildOptions {
    bpm?: number; timeSignature?: string; instrument?: string; name?: string; author?: string;
    composer?: string; arranger?: string; description?: string;
}
export interface KeyboardConvertResult {
    ok: boolean; errors: KeyboardIssue[]; warnings: KeyboardIssue[]; notes: string; json: string; score: KeyboardScore; stats: KeyboardStats;
}

const isDigit = (ch: string): boolean => ch >= '0' && ch <= '9';
const isLetter = (ch: string): boolean => (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');

/** 把 units 个 baseValue 分音符时值转成可写进方括号的载荷。 */
export function notateUnits(units: number, baseValue: number): { payloads: string[]; pieces: number; warning: boolean } {
    if (!Number.isFinite(units) || units <= 0) return { payloads: [], pieces: 0, warning: false };
    if ((units & (units - 1)) === 0) {
        const denom = baseValue / units;
        if (Number.isInteger(denom) && denom >= 1) return { payloads: [String(denom)], pieces: 1, warning: false };
    } else if (units % 3 === 0) {
        const per = units / 3;
        if ((per & (per - 1)) === 0) {
            const denom = (1.5 * baseValue) / units;
            if (Number.isInteger(denom) && denom >= 1) return { payloads: [denom + '-*'], pieces: 1, warning: false };
        }
    }
    const payloads: string[] = [];
    let remaining = units;
    while (remaining > 0) {
        let best: { u: number; payload: string } | null = null;
        for (let k = 0; ; k += 1) {
            const u = Math.pow(2, k);
            if (u > remaining) break;
            const denom = baseValue / u;
            if (Number.isInteger(denom) && denom >= 1) best = { u, payload: String(denom) };
        }
        for (let k = 0; ; k += 1) {
            const u = 3 * Math.pow(2, k);
            if (u > remaining) break;
            const denom = (1.5 * baseValue) / u;
            if (Number.isInteger(denom) && denom >= 1 && (!best || u > best.u)) best = { u, payload: denom + '-*' };
        }
        if (best === null) break;
        payloads.push(best.payload);
        remaining -= best.u;
    }
    return { payloads, pieces: payloads.length, warning: payloads.length > 1 || remaining > 0 };
}

/** 解析键盘谱文本；时值载荷使用主流程支持的旧谱写法。 */
export function parseKeyboardScore(text: unknown, options?: KeyboardParseOptions): KeyboardParseResult {
    const opts = Object.assign({ spaceAsRest: false, strictKeys: true }, options || {});
    const src = String(text == null ? '' : text);
    const tokens: KeyboardToken[] = [];
    const errors: KeyboardIssue[] = [];
    const warnings: KeyboardIssue[] = [];
    let validKeys = VALID_KEYS;
    let allowedKeysText = KEY_ROWS.join(' / ');
    let instrumentLabel = '原神乐器';
    const selectedInstrument = typeof opts.instrument === 'string' ? opts.instrument.trim() : '';
    if (selectedInstrument) {
        const profile = findInstrument(selectedInstrument);
        if (!profile || profile.kind !== 'pitched') {
            errors.push({ at: '1:1', message: '未知或不支持的乐器：' + selectedInstrument });
        } else {
            const keys = singleKeys(profile).map((key) => key.key);
            validKeys = new Set(keys);
            allowedKeysText = keys.join(' / ');
            instrumentLabel = profile.name;
        }
    }
    const keyDescription = instrumentLabel + '可用键位（' + allowedKeysText + '）';

    let i = 0;
    let line = 1;
    let col = 1;
    let cellHasContent = false;

    const at = (): string => line + ':' + col;
    const lastMeaningful = (): KeyboardToken | null => {
        for (let k = tokens.length - 1; k >= 0; k -= 1) {
            if (tokens[k].kind === TOKEN.BAR) return null;
            return tokens[k];
        }
        return null;
    };
    const pushToken = (kind: KeyboardToken['kind'], keys?: string[]): KeyboardToken => {
        const token: KeyboardToken = { kind, keys: keys || [], units: 1, payload: null, at: at() };
        tokens.push(token);
        cellHasContent = true;
        return token;
    };
    const pushBar = (): void => {
        if (tokens.length === 0) return;
        const last = tokens[tokens.length - 1];
        if (last.kind === TOKEN.BAR) return;
        tokens.push({ kind: TOKEN.BAR, keys: [], units: 0, payload: null, at: at() });
    };
    const flushEmptyCell = (): void => {
        if (!cellHasContent) pushToken(TOKEN.REST, []);
    };
    const advance = (): void => {
        if (src[i] === '\n') { line += 1; col = 1; } else { col += 1; }
        i += 1;
    };

    while (i < src.length) {
        const ch = src[i];
        if (ch === '/' && src[i + 1] === '/') {
            while (i < src.length && src[i] !== '\n') advance();
            continue;
        }
        if (ch === '\n' || ch === '|') {
            pushBar();
            cellHasContent = false;
            advance();
            continue;
        }
        if (ch === '/' || ch === '>') {
            flushEmptyCell();
            cellHasContent = false;
            advance();
            continue;
        }
        if (ch === ' ' || ch === '\t' || ch === '\r') {
            if (opts.spaceAsRest) pushToken(TOKEN.REST, []);
            advance();
            continue;
        }
        if (ch === ']') {
            errors.push({ at: at(), message: '多余的 "]"（时值方括号必须紧跟音符，如 A[8]）' });
            advance();
            continue;
        }
        if (ch === '(' || ch === '[' || ch === '{') {
            const closing = ch === '(' ? ')' : (ch === '[' ? ']' : '}');
            const startAt = at();
            advance();
            let content = '';
            let closed = false;
            while (i < src.length) {
                const c = src[i];
                if (c === closing) { closed = true; advance(); break; }
                if (c === '\n') { line += 1; col = 1; i += 1; continue; }
                content += c;
                advance();
            }
            if (!closed) errors.push({ at: startAt, message: '括号未闭合：' + ch });
            if (content !== '' && isDigit(content[0])) {
                const target = lastMeaningful();
                const payload = content.replace(/\s+/g, '');
                if (!PAYLOAD_PATTERN.test(payload)) {
                    errors.push({ at: startAt, message: '时值写法无法识别："' + payload + '"（示例：4 / 8 / 4-* / 16-# / 4-8.3）' });
                } else if (target === null || target.kind === TOKEN.BAR) {
                    errors.push({ at: startAt, message: '时值 "[' + payload + ']" 前面没有音符' });
                } else if (target.payload !== null) {
                    errors.push({ at: startAt, message: '音符 "[' + target.payload + ']" 之后又指定了一次时值' });
                } else {
                    target.payload = payload;
                }
                cellHasContent = true;
                continue;
            }
            const keys: string[] = [];
            let bad: string | null = null;
            for (let k = 0; k < content.length; k += 1) {
                const c = content[k];
                if (c === ' ' || c === '\t') continue;
                if (c === '-') continue;
                if (isLetter(c)) {
                    const up = c.toUpperCase();
                    keys.push(up);
                    if (!validKeys.has(up)) bad = up;
                } else {
                    bad = c;
                }
            }
            if (keys.length === 0) {
                errors.push({ at: startAt, message: '空和弦：括号内没有键位' });
            } else if (bad !== null && opts.strictKeys) {
                errors.push({ at: startAt, message: '和弦中的 "' + bad + '" 不是' + keyDescription });
                pushToken(keys.length > 1 ? TOKEN.CHORD : TOKEN.NOTE, keys);
            } else {
                if (bad !== null) warnings.push({ at: startAt, message: '和弦中的 "' + bad + '" 不是' + keyDescription + '（已按原样保留）' });
                pushToken(keys.length > 1 ? TOKEN.CHORD : TOKEN.NOTE, keys);
            }
            continue;
        }
        if (ch === '@' || ch === '0') {
            pushToken(TOKEN.REST, []);
            advance();
            continue;
        }
        if (ch === '-') {
            const target = lastMeaningful();
            if (target === null) {
                warnings.push({ at: at(), message: '开头的 "-" 没有可延长的音符，已按休止符处理' });
                pushToken(TOKEN.REST, []);
            } else if (target.payload !== null) {
                errors.push({ at: at(), message: '带显式时值的音符后不能再用 "-" 延长：' + target.keys.join('') + '[' + target.payload + ']' });
                cellHasContent = true;
            } else {
                target.units += 1;
                cellHasContent = true;
            }
            advance();
            continue;
        }
        if (isLetter(ch)) {
            const up = ch.toUpperCase();
            if (!validKeys.has(up)) {
                if (opts.strictKeys) {
                    errors.push({ at: at(), message: '未知键位 "' + ch + '"（' + keyDescription + '）' });
                } else {
                    warnings.push({ at: at(), message: '未知键位 "' + ch + '" 不是' + keyDescription + '（已按原样保留）' });
                }
            }
            pushToken(TOKEN.NOTE, [up]);
            advance();
            continue;
        }
        errors.push({ at: at(), message: '无法识别的字符 "' + ch + '"' });
        advance();
    }
    return { tokens, errors, warnings };
}

/** 将解析后的记号序列化为旧谱 notes；时值表达式由 parseMusicSheet/convertScore 最终把关。 */
export function buildNotes(tokens: KeyboardToken[], options?: KeyboardBuildOptions): { notes: string; warnings: KeyboardIssue[] } {
    const opts = Object.assign({ noteValue: 4, barPerLine: false }, options || {});
    const warnings: KeyboardIssue[] = [];
    const parts: string[] = [];
    for (const token of tokens) {
        if (token.kind === TOKEN.BAR) { parts.push('|'); continue; }
        const notePart = token.kind === TOKEN.REST
            ? '@'
            : (token.kind === TOKEN.CHORD ? '(' + token.keys.join('') + ')' : token.keys[0]);
        if (token.payload !== null) {
            parts.push(notePart + '[' + token.payload + ']');
            continue;
        }
        const resolved = notateUnits(token.units, opts.noteValue || 4);
        if (resolved.payloads.length === 0) {
            warnings.push({ at: token.at, message: '时值 ' + token.units + ' 个单位无法用当前「几分音符」表达，已跳过' });
            continue;
        }
        if (resolved.warning) {
            warnings.push({
                at: token.at,
                message: '时值 ' + token.units + ' 个单位无法用单个音符表示，已拆成 ' + resolved.payloads.join(' + ')
                    + '（同键连击；若要连成一体请改用更小的「几分音符」）',
            });
        }
        for (const payload of resolved.payloads) parts.push(notePart + '[' + payload + ']');
    }
    let notes = parts.join('');
    if (notes !== '' && !notes.endsWith('|')) notes += '|';
    if (opts.barPerLine) notes = notes.split('|').join('|\n').replace(/\|\n$/, '|');
    return { notes, warnings };
}

/** 键盘谱转旧谱 JSON；生成后用 convertScore 完整校验，不合法的连音等不会导出。 */
export function convert(text: string, options?: KeyboardConvertOptions): KeyboardConvertResult {
    const opts = Object.assign({
        bpm: 120, noteValue: 4, timeSignature: '4/4', instrument: '风物之诗琴', name: '未命名曲谱',
        author: '键盘谱转换器', composer: '无', arranger: '无', description: '无',
        spaceAsRest: false, strictKeys: true, barPerLine: false,
    }, options || {});
    const parsed = parseKeyboardScore(text, opts);
    const built = buildNotes(parsed.tokens, opts);
    const errors = parsed.errors.slice();
    const warnings = parsed.warnings.concat(built.warnings);
    if (parsed.tokens.filter((token) => token.kind !== TOKEN.BAR).length === 0) {
        errors.push({ at: '1:1', message: '没有解析到任何音符' });
    }
    if (!Number.isFinite(Number(opts.bpm)) || Number(opts.bpm) <= 0) {
        errors.push({ at: '1:1', message: 'BPM 必须是大于 0 的数字' });
    }
    const counts = { notes: 0, chords: 0, rests: 0, bars: 0, maxChord: 0 };
    for (const token of parsed.tokens) {
        if (token.kind === TOKEN.CHORD) {
            counts.chords += 1;
            counts.maxChord = Math.max(counts.maxChord, token.keys.length);
        } else if (token.kind === TOKEN.NOTE) counts.notes += 1;
        else if (token.kind === TOKEN.REST) counts.rests += 1;
        else if (token.kind === TOKEN.BAR) counts.bars += 1;
    }
    const stats: KeyboardStats = { ms: 0, counts };
    const score: KeyboardScore = {
        name: opts.name, author: opts.author, instrument: opts.instrument, description: opts.description,
        bpm: String(opts.bpm), time_signature: opts.timeSignature, composer: opts.composer,
        arranger: opts.arranger, notes: built.notes, type: 'yuanqin', ticks: 480,
    };
    if (errors.length === 0) {
        try {
            stats.ms = convertScore(score).durationMs;
        } catch (error) {
            errors.push({ at: '1:1', message: '生成的曲谱无法通过主流程校验：' + (error instanceof Error ? error.message : String(error)) });
        }
    }
    return {
        ok: errors.length === 0, errors, warnings, notes: built.notes,
        json: JSON.stringify(score, null, 2) + '\n', score, stats,
    };
}
