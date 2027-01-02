export const PlayType = {
    SingleMusicOnce: 0,
    SingleMusicRepeat: 1,
    QueueMusicOnce: 2,
    QueueMusicRepeat: 3,
} as const;

export type PlayType = typeof PlayType[keyof typeof PlayType];

export interface PlaybackSettings {
    startTime: number;
    playType: PlayType;
    musicQueue: string[];
    autoSwitch: boolean;
    queueInterval: number;
    repeatTimes: number;
    repeatInterval: number;
    debug: boolean;
    pauseHotkey: string;
    instrument: string;
    randomRhythmOffset: string;
    disableChordKeys: boolean;
    lockOctave: boolean;
    migrateLegacyScores: boolean;
}

/** 旧谱迁移默认禁用；只有设置项显式为 true 时才在读取文件时迁移并写回。 */
export function normalizeMigrationEnabled(value: unknown): boolean {
    return value === true;
}

/** 禁用和弦键与锁定八度互斥；两者同时存在时保留更严格的锁定八度。 */
export function normalizePitchFlags(disableChordKeys: unknown, lockOctave: unknown): { disableChordKeys: boolean; lockOctave: boolean } {
    const lock = lockOctave === true;
    return { disableChordKeys: lock ? false : disableChordKeys === true, lockOctave: lock };
}

export function normalizePauseHotkey(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) return 'F8';
    const order: Record<string, number> = { Ctrl: 0, Alt: 1, Shift: 2 };
    const unique = Array.from(new Set(value.split('+').map((part) => part.trim()).filter(Boolean)));
    const modifiers = unique.filter((part) => Object.prototype.hasOwnProperty.call(order, part)).sort((a, b) => order[a] - order[b]);
    const mainKeys = unique.filter((part) => !Object.prototype.hasOwnProperty.call(order, part));
    const mainKey = mainKeys[0];
    if (!mainKey) return 'F8';
    if (/^[A-Z]$/.test(mainKey) && modifiers.length === 0) return 'F8';
    const supported = /^[A-Z0-9]$/.test(mainKey) || /^F(?:[1-9]|1[0-2])$/.test(mainKey) ||
        ['Ctrl', 'Alt', 'Shift', 'Backspace', 'Tab', 'Enter', 'Space', 'PageUp', 'PageDown', 'End', 'Home',
            'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Insert', 'Delete', 'Semicolon', 'Equal', 'Comma',
            'Minus', 'Period', 'Slash', 'Backquote', 'BracketLeft', 'Backslash', 'BracketRight', 'Quote'].includes(mainKey);
    return supported ? [...modifiers, mainKey].join('+') : 'F8';
}

export function targetTimestamp(timeText: string, now = new Date()): number {
    const parts = timeText.replace(/[^0-9:]/g, '').split(':').map(Number);
    const hours = parts[0] || 0;
    const minutes = parts[1] || 0;
    const seconds = parts[2] || 0;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, seconds).getTime();
}

export function parsePlaybackSettings(raw: Record<string, unknown>, libraryNames: string[]): PlaybackSettings {
    const typeName = typeof raw.type_select === 'string' ? raw.type_select : '单曲单次执行';
    const playType = typeName === '单曲循环' ? PlayType.SingleMusicRepeat
        : typeName === '队列单次执行' ? PlayType.QueueMusicOnce
            : typeName === '队列循环' ? PlayType.QueueMusicRepeat : PlayType.SingleMusicOnce;
    let musicQueue: string[] = [];
    if (playType === PlayType.SingleMusicOnce || playType === PlayType.SingleMusicRepeat) {
        const selected = typeof raw.music_selector === 'string' ? raw.music_selector : '';
        const resolved = resolveLibraryName(selected, libraryNames);
        if (resolved) musicQueue = [resolved];
    } else if (typeof raw.music_queue === 'string') {
        musicQueue = resolveQueue(raw.music_queue, libraryNames);
    }
    const startText = typeof raw.music_start === 'string' && raw.music_start.trim() ? raw.music_start : '00:00:00';
    const repeatText = String(raw.music_repeat ?? '1').trim();
    const parsedRepeat = /^\d+$/.test(repeatText) ? Number(repeatText) : 1;
    const repeatTimes = playType === PlayType.SingleMusicOnce || playType === PlayType.QueueMusicOnce
        ? 1 : (Number.isSafeInteger(parsedRepeat) ? parsedRepeat : 1);
    const pitchFlags = normalizePitchFlags(raw.disable_chord_keys, raw.lock_octave);
    return {
        startTime: targetTimestamp(startText),
        playType,
        musicQueue,
        autoSwitch: raw.auto_switch !== false,
        queueInterval: Number.parseInt(String(raw.music_interval ?? '0'), 10) || 0,
        repeatTimes,
        repeatInterval: Number.parseInt(String(raw.repeat_interval ?? '0'), 10) || 0,
        debug: raw.debug_mode === '启用',
        pauseHotkey: normalizePauseHotkey(raw.pause_hotkey),
        instrument: typeof raw.instrument === 'string' ? raw.instrument.trim() : '',
        randomRhythmOffset: typeof raw.random_rhythm_offset === 'string' ? raw.random_rhythm_offset : '0.05 10',
        migrateLegacyScores: normalizeMigrationEnabled(raw.migrate_legacy_scores),
        ...pitchFlags,
    };
}

function displayNameOf(name: string): string {
    return name.replace(/\.json$/i, '').replace(/ - [0-9A-Za-z]{8}$/, '').replace(/^\d{4}\./, '');
}

function resolveQueue(text: string, libraryNames: string[]): string[] {
    const queue: string[] = [];
    const add = (name: string | undefined): void => { if (name && !queue.includes(name)) queue.push(name); };
    const phrases: Array<{ text: string; name: string }> = [];
    for (const name of libraryNames) {
        phrases.push({ text: name, name });
        const display = displayNameOf(name);
        const sameDisplay = libraryNames.filter((candidate) => displayNameOf(candidate) === display).length;
        if (display && display !== name && sameDisplay === 1) phrases.push({ text: display, name });
    }
    phrases.sort((a, b) => b.text.length - a.text.length);
    let position = 0;
    while (position < text.length) {
        while (position < text.length && /\s/.test(text[position])) position += 1;
        if (position >= text.length) break;
        const phrase = phrases.find((item) => text.startsWith(item.text, position) &&
            (position + item.text.length === text.length || /\s/.test(text[position + item.text.length])));
        if (phrase) {
            add(phrase.name);
            position += phrase.text.length;
            continue;
        }
        let end = position;
        while (end < text.length && !/\s/.test(text[end])) end += 1;
        const token = text.slice(position, end);
        const displayMatches = libraryNames.filter((name) => displayNameOf(name) === token);
        const exact = libraryNames.find((name) => name === token) || (displayMatches.length === 1 ? displayMatches[0] : undefined);
        if (exact) add(exact);
        else {
            const prefix = libraryNames.filter((name) => name.startsWith(token) || displayNameOf(name).startsWith(token));
            if (prefix.length === 1) add(prefix[0]);
        }
        position = end;
    }
    return queue;
}

export function resolveLibraryName(selected: string, libraryNames: string[]): string | undefined {
    if (!selected) return undefined;
    const plain = selected.replace(/\.json$/i, '');
    const exact = libraryNames.find((name) => name === selected || name === plain);
    if (exact) return exact;
    const display = displayNameOf(plain);
    const matches = libraryNames.filter((name) => displayNameOf(name) === display);
    return matches.length === 1 ? matches[0] : undefined;
}
