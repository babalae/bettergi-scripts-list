import { INSTRUMENT_DATA } from './data.ts';
import type { InstrumentData, InstrumentKeyData } from './types.ts';

export interface InstrumentKey {
    key: string;
    pitches: number[];
    chord: boolean;
    label?: string;
    voice?: string;
}

export interface InstrumentProfile {
    id: string;
    name: string;
    aliases: string[];
    kind: 'pitched' | 'percussion';
    keys: InstrumentKey[];
}

function flattenKey(data: InstrumentKeyData): InstrumentKey {
    return {
        key: data.key,
        pitches: data.pitches,
        chord: data.chord === true,
        label: data.label,
        voice: data.voice,
    };
}

function toProfile(data: InstrumentData): InstrumentProfile {
    return {
        id: data.id,
        name: data.name,
        aliases: data.aliases ?? [],
        kind: data.kind,
        keys: data.rows.flatMap((row) => row.keys.map(flattenKey)),
    };
}

export const INSTRUMENTS: InstrumentProfile[] = INSTRUMENT_DATA.map(toProfile);

/** 面板和制谱工具可选择的音高乐器；鼓类尚无鼓谱格式，暂不提供选择。 */
export const INSTRUMENT_NAMES: string[] = INSTRUMENTS.filter((profile) => profile.kind === 'pitched').map((profile) => profile.name);
export const DEFAULT_INSTRUMENT = '风物之诗琴';

export function findInstrument(name?: string): InstrumentProfile | undefined {
    if (!name) return INSTRUMENTS.find((profile) => profile.name === DEFAULT_INSTRUMENT);
    for (const candidate of name.split(',').map((part) => part.trim()).filter(Boolean)) {
        const found = INSTRUMENTS.find((profile) => profile.id === candidate || profile.name === candidate || profile.aliases.includes(candidate));
        if (found) return found;
    }
    return undefined;
}

export function getInstrument(name?: string): InstrumentProfile {
    const profile = findInstrument(name);
    if (!profile) throw new Error('未知乐器 ' + (name ?? ''));
    return profile;
}

export function singleKeys(profile: InstrumentProfile): InstrumentKey[] {
    return profile.keys.filter((key) => !key.chord && key.pitches.length === 1);
}

export function chordKeys(profile: InstrumentProfile): InstrumentKey[] {
    return profile.keys.filter((key) => key.chord);
}

export function nearestPitchKey(profile: InstrumentProfile, pitch: number): { key: InstrumentKey; pitch: number } | undefined {
    let best: { key: InstrumentKey; pitch: number } | undefined;
    for (const key of singleKeys(profile)) {
        const candidate = key.pitches[0];
        if (!best || Math.abs(candidate - pitch) < Math.abs(best.pitch - pitch) ||
            (Math.abs(candidate - pitch) === Math.abs(best.pitch - pitch) && candidate < best.pitch)) {
            best = { key, pitch: candidate };
        }
    }
    return best;
}
