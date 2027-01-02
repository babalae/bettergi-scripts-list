import { chordKeys, nearestPitchKey, singleKeys } from '../../instruments/profile.ts';
import type { InstrumentKey, InstrumentProfile } from '../../instruments/profile.ts';
import { positionKey } from './notation.ts';
import { fractionText } from '../model/fraction.ts';
import type { Fraction } from '../model/fraction.ts';
import type { Diagnostic, PitchNote } from './notation.ts';

export interface FittedNote extends PitchNote {
    targetPitch: number;
    key: string;
    chord: boolean;
    residualDelta: number;
}

export interface FitChange {
    voice: string;
    originalPitch: number;
    transposedPitch: number;
    targetPitch: number;
    residualDelta: number;
    key: string;
}

export interface ChordUse {
    key: string;
    label: string;
    voices: string[];
    targetPitchClasses: number[];
    coveredPitchClasses: number[];
    extraPitchClasses: number[];
    soundingPitches: number[];
}

export interface FitResult {
    notes: FittedNote[];
    transposition: number;
    changes: FitChange[];
    chordUses: ChordUse[];
    diagnostics: Diagnostic[];
}

export interface FitOptions {
    /** 全部使用单音键，不再把同拍音符折叠为和弦键。 */
    disableChordKeys?: boolean;
    /** 禁止整体移调，并拒绝会让音符跨八度发声的和弦键；与 disableChordKeys 互斥。 */
    lockOctave?: boolean;
}

function chooseTransposition(notes: PitchNote[], profile: InstrumentProfile): number {
    let bestOffset = 0;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let offset = -36; offset <= 36; offset += 1) {
        let cost = 0;
        for (const note of notes) {
            const desired = note.pitch + offset;
            const nearest = nearestPitchKey(profile, desired);
            if (!nearest) throw new Error('乐器没有可用的单音键');
            cost += Math.abs(nearest.pitch - desired);
        }
        if (cost < bestCost || (cost === bestCost && Math.abs(offset) < Math.abs(bestOffset))) {
            bestCost = cost;
            bestOffset = offset;
        }
    }
    return bestOffset;
}

function pitchSetText(pitches: number[]): string {
    return pitches.join(',');
}

export function fitNotes(notes: PitchNote[], profile: InstrumentProfile, options: FitOptions = {}): FitResult {
    if (profile.kind !== 'pitched' || singleKeys(profile).length === 0) {
        throw new Error('目标乐器 ' + profile.name + ' 没有可用的音高键，不能拟合音高乐谱');
    }
    const disableChordKeys = options.disableChordKeys === true;
    const lockOctave = options.lockOctave === true;
    if (disableChordKeys && lockOctave) throw new Error('禁用和弦键与锁定八度不能同时启用');
    const transposition = lockOctave ? 0 : chooseTransposition(notes, profile);
    const fitted: FittedNote[] = notes.map((note) => {
        const transposedPitch = note.pitch + transposition;
        const nearest = nearestPitchKey(profile, transposedPitch);
        if (!nearest) throw new Error('乐器没有可用的单音键');
        return {
            ...note,
            targetPitch: nearest.pitch,
            key: nearest.key.key,
            chord: false,
            residualDelta: nearest.pitch - transposedPitch,
        };
    });
    const chordDiagnostics: Diagnostic[] = [];
    const chordUses = disableChordKeys ? [] : applyChordKeys(fitted, profile, chordDiagnostics, transposition, lockOctave);
    const changes: FitChange[] = fitted
        .filter((note) => note.residualDelta !== 0)
        .map((note) => ({
            voice: note.voice,
            originalPitch: note.pitch,
            transposedPitch: note.pitch + transposition,
            targetPitch: note.targetPitch,
            residualDelta: note.residualDelta,
            key: note.key,
        }));
    const diagnostics: Diagnostic[] = [];
    if (transposition !== 0) {
        diagnostics.push({ severity: 'warning', code: 'transpose', message: '为适配乐器，整体移调 ' + transposition + ' 半音' });
    }
    if (changes.length > 0) {
        const maxDelta = changes.reduce((max, change) => Math.max(max, Math.abs(change.residualDelta)), 0);
        diagnostics.push({ severity: 'warning', code: 'nearest-pitch', message: changes.length + ' 个音不在乐器可演奏音高上，已就近匹配，最大偏移 ' + maxDelta + ' 半音' });
    }
    diagnostics.push(...chordDiagnostics);
    return { notes: fitted, transposition, changes, chordUses, diagnostics };
}

function applyChordKeys(notes: FittedNote[], profile: InstrumentProfile, diagnostics: Diagnostic[], transposition: number, lockOctave: boolean): ChordUse[] {
    const groups = new Map<string, FittedNote[]>();
    for (const note of notes) {
        const key = note.absoluteBeat !== undefined
            ? 'b:' + fractionText(note.absoluteBeat) + ':' + fractionText(note.duration)
            : positionKey(note.start, note.duration);
        const group = groups.get(key);
        if (group) group.push(note);
        else groups.set(key, [note]);
    }
    const uses: ChordUse[] = [];
    for (const group of groups.values()) {
        const targetPitchClasses = Array.from(new Set(group.map((note) => ((note.targetPitch % 12) + 12) % 12))).sort((a, b) => a - b);
        if (targetPitchClasses.length < 2) continue;
        let best: { chord: InstrumentKey; coveredPitchClasses: number[]; extraPitchClasses: number[]; score: number } | undefined;
        for (const chord of chordKeys(profile)) {
            const chordClasses = Array.from(new Set(chord.pitches.map((pitch) => ((pitch % 12) + 12) % 12))).sort((a, b) => a - b);
            const coveredPitchClasses = targetPitchClasses.filter((pitchClass) => chordClasses.includes(pitchClass));
            const extraPitchClasses = chordClasses.filter((pitchClass) => !targetPitchClasses.includes(pitchClass));
            const savings = coveredPitchClasses.length - 1;
            if (coveredPitchClasses.length < 2 || savings <= extraPitchClasses.length) continue;
            const score = savings - extraPitchClasses.length;
            if (!best || score > best.score ||
                (score === best.score && extraPitchClasses.length < best.extraPitchClasses.length) ||
                (score === best.score && extraPitchClasses.length === best.extraPitchClasses.length && coveredPitchClasses.length > best.coveredPitchClasses.length)) {
                best = { chord, coveredPitchClasses, extraPitchClasses, score };
            }
        }
        if (!best) continue;
        const chosen = best;
        const chordClassSet = new Set(chosen.chord.pitches.map((pitch) => ((pitch % 12) + 12) % 12));
        if (lockOctave) {
            const chordPitchByClass = new Map<number, number>();
            for (const pitch of chosen.chord.pitches) {
                const pitchClass = ((pitch % 12) + 12) % 12;
                if (!chordPitchByClass.has(pitchClass)) chordPitchByClass.set(pitchClass, pitch);
            }
            const changesOctave = group.some((note) => {
                const pitchClass = ((note.targetPitch % 12) + 12) % 12;
                if (!chordClassSet.has(pitchClass)) return false;
                const soundingPitch = chordPitchByClass.get(pitchClass);
                return soundingPitch === undefined || Math.floor(soundingPitch / 12) !== Math.floor(note.targetPitch / 12);
            });
            if (changesOctave) continue;
        }
        for (const note of group) {
            const pitchClass = ((note.targetPitch % 12) + 12) % 12;
            if (chordClassSet.has(pitchClass)) {
                const soundingPitch = chosen.chord.pitches.find((pitch) => ((pitch % 12) + 12) % 12 === pitchClass);
                note.key = chosen.chord.key;
                note.chord = true;
                if (soundingPitch !== undefined) {
                    note.targetPitch = soundingPitch;
                    note.residualDelta = soundingPitch - (note.pitch + transposition);
                }
            }
        }
        const label = chosen.chord.label ?? chosen.chord.key;
        const use: ChordUse = {
            key: chosen.chord.key,
            label,
            voices: Array.from(new Set(group.map((note) => note.voice))),
            targetPitchClasses,
            coveredPitchClasses: chosen.coveredPitchClasses,
            extraPitchClasses: chosen.extraPitchClasses,
            soundingPitches: chosen.chord.pitches,
        };
        uses.push(use);
        if (chosen.extraPitchClasses.length > 0) {
            diagnostics.push({ severity: 'warning', code: 'chord-extra', message: '和弦键 ' + label + '（' + chosen.chord.key + '）比源谱多出音级 ' + pitchSetText(chosen.extraPitchClasses) + '，仍按匹配度使用' });
        } else if (chosen.coveredPitchClasses.length < targetPitchClasses.length) {
            diagnostics.push({ severity: 'warning', code: 'chord-partial', message: '和弦键 ' + label + '（' + chosen.chord.key + '）只覆盖部分音，其余音继续用单键演奏' });
        }
    }
    return uses;
}
