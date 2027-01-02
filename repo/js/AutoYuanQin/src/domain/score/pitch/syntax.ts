/** 新版音高谱使用的音名、调号与调式表。 */
export const LETTER_SEMITONES: Record<string, number> = {
    C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

export const MAJOR_SCALE: number[] = [0, 2, 4, 5, 7, 9, 11];

export const PITCH_CLASS_NAMES: string[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const STAFF_OCTAVE_BASE: Record<string, number> = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71 };

export const MAJOR_KEY_SIGNATURES: Record<string, string[]> = {
    C: [],
    G: ['F#'],
    D: ['F#', 'C#'],
    A: ['F#', 'C#', 'G#'],
    E: ['F#', 'C#', 'G#', 'D#'],
    B: ['F#', 'C#', 'G#', 'D#', 'A#'],
    'F#': ['F#', 'C#', 'G#', 'D#', 'A#', 'E#'],
    'C#': ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'],
    F: ['Bb'],
    Bb: ['Bb', 'Eb'],
    Eb: ['Bb', 'Eb', 'Ab'],
    Ab: ['Bb', 'Eb', 'Ab', 'Db'],
    Db: ['Bb', 'Eb', 'Ab', 'Db', 'Gb'],
    Gb: ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'],
    Cb: ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'],
};

/** 调式主音到同调号大调主音的半音差。 */
export const MODE_TO_MAJOR: Record<string, number> = {
    ionian: 0, major: 0,
    dorian: -2,
    phrygian: -4,
    lydian: -5,
    mixolydian: -7,
    aeolian: -9, minor: -9, min: -9,
    locrian: -11,
};
