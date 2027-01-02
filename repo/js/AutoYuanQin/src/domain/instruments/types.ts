export interface InstrumentKeyData {
    key: string;
    pitches: number[];
    chord?: boolean;
    label?: string;
    voice?: string;
}

export interface InstrumentData {
    id: string;
    name: string;
    aliases?: string[];
    kind: 'pitched' | 'percussion';
    rows: { label?: string; keys: InstrumentKeyData[] }[];
}
