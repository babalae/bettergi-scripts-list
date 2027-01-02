import { getInstrument } from '../../instruments/profile.ts';
import type { InstrumentProfile } from '../../instruments/profile.ts';
import { parseStaff } from './formats/staff.ts';
import { parseJianpu } from './formats/jianpu.ts';
import { parseMidi } from './formats/midi.ts';
import { fitNotes } from './fit.ts';
import type { FitOptions, FitResult } from './fit.ts';
import { scheduleKeys } from './schedule.ts';
import type { KeySequence } from '../model/key-sequence.ts';
import type { Diagnostic, NoteDocument } from './notation.ts';
import type { RawScore } from '../model/raw.ts';
import { cmp, frac } from '../model/fraction.ts';

export type PitchScoreType = 'staff' | 'jianpu' | 'midi';

export function isPitchScoreType(type: string): type is PitchScoreType {
    return type === 'staff' || type === 'jianpu' || type === 'midi';
}

export interface PitchAnalysis {
    document: NoteDocument;
    fit: FitResult;
    diagnostics: Diagnostic[];
}

export interface CompiledPitchScore extends PitchAnalysis {
    sequence: KeySequence;
}

function numberOrUndefined(value: unknown, name: string): number | undefined {
    if (value === undefined) return undefined;
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) throw new Error('非法 ' + name);
    return number;
}

function parsePitchScore(raw: RawScore): { document: NoteDocument; diagnostics: Diagnostic[] } {
    const type = String(raw.type ?? '');
    if (!isPitchScoreType(type)) throw new Error('不支持的音高乐谱类型 ' + type);
    if (!Array.isArray(raw.notes) || raw.notes.some((line) => typeof line !== 'string')) {
        throw new Error(type + ' notes 必须是字符串列表');
    }
    const lines = raw.notes as string[];
    const timeSignature = String(raw.time_signature ?? '4/4');
    const ticks = raw.ticks === undefined ? 480 : Number(raw.ticks);
    if (!Number.isFinite(ticks) || ticks <= 0) throw new Error('非法 ticks');
    const bpm = numberOrUndefined(raw.bpm, 'bpm');
    const context = { bpm, timeSignature, ticks };
    const parsed = type === 'staff' ? parseStaff(lines, context)
        : type === 'jianpu' ? parseJianpu(lines, context)
            : parseMidi(lines, context);
    if (parsed.document.notes.length === 0) throw new Error('曲谱没有音符');
    for (const note of parsed.document.notes) {
        if (cmp(note.duration, frac(0)) <= 0) throw new Error('音符时值必须大于 0');
    }
    for (const change of parsed.document.tempoChanges) {
        if (!Number.isFinite(change.bpm) || change.bpm <= 0) throw new Error('非法 BPM');
    }
    return parsed;
}

function analyse(raw: RawScore, instrumentName?: string, options?: FitOptions): { document: NoteDocument; fit: FitResult; sequence: KeySequence; diagnostics: Diagnostic[] } {
    const parsed = parsePitchScore(raw);
    const profile: InstrumentProfile = getInstrument(instrumentName ?? raw.instrument);
    const fit = fitNotes(parsed.document.notes, profile, options);
    const scheduled = scheduleKeys(fit.notes, parsed.document);
    return {
        document: parsed.document,
        fit,
        sequence: scheduled.sequence,
        diagnostics: [...parsed.diagnostics, ...fit.diagnostics, ...scheduled.diagnostics],
    };
}

/** 纯函数编译：解析 → 拟合 → 按键调度。 */
export function compilePitchScore(raw: RawScore, instrumentName?: string, options?: FitOptions): CompiledPitchScore {
    return analyse(raw, instrumentName, options);
}
