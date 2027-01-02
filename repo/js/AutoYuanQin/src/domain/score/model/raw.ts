export interface RawScore {
    name?: string;
    author?: string;
    instrument?: string;
    description?: string;
    type?: string;
    bpm?: string | number;
    time_signature?: string;
    ticks?: number;
    composer?: string;
    arranger?: string;
    notes?: unknown;
}

export interface ScoreInfo {
    name: string;
    author: string;
    instrument: string;
    description: string;
    composer: string;
    arranger: string;
    type: string;
    bpm: number;
    timeSignature: string;
    ticks: number;
}

export interface LoadedScore {
    info: ScoreInfo;
    raw: RawScore;
}

export function scoreInfoFromRaw(raw: RawScore): ScoreInfo {
    return {
        name: raw.name ?? '未知曲名',
        author: raw.author ?? '未知作者',
        instrument: raw.instrument ?? '风物之诗琴',
        description: raw.description ?? '无描述',
        composer: raw.composer ?? '未知作曲者',
        arranger: raw.arranger ?? '未知编曲者',
        type: raw.type ?? 'yuanqin',
        bpm: Number(raw.bpm ?? 120),
        timeSignature: String(raw.time_signature ?? '4/4'),
        ticks: Number(raw.ticks ?? 480),
    };
}
