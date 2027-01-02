import { convertScore } from './legacy/convert.ts';
import { compilePitchScore, isPitchScoreType } from './pitch/compile.ts';
import type { FitOptions } from './pitch/fit.ts';
import type { KeySequence } from './model/key-sequence.ts';
import type { RawScore } from './model/raw.ts';

/** 乐谱统一入口：无论新旧格式，都输出同一份按键序列。 */
export function compileScore(raw: RawScore, instrumentName?: string, options?: FitOptions): KeySequence {
    const type = raw.type === undefined ? 'yuanqin' : String(raw.type);
    if (type === 'yuanqin' || type === 'keyboard' || (type === 'midi' && typeof raw.notes === 'string')) return convertScore(raw);
    if (isPitchScoreType(type)) return compilePitchScore(raw, instrumentName, options).sequence;
    return convertScore(raw);
}
