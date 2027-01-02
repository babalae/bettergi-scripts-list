import type { FieldSchema } from '../../app/settings-schema.ts';
import { INSTRUMENT_NAMES } from '../../domain/instruments/profile.ts';

export interface ScoreField { key: string; value: string }
export interface CatalogEntry { name?: string; instruments: string[]; duration: number; fields: ScoreField[] }
export interface Payload {
    schema: FieldSchema[];
    settings: Record<string, unknown>;
    catalog: Record<string, CatalogEntry>;
    tracks: string[];
    instruments: string[];
    hotkey: string;
}

export interface HostState {
    payload: Payload;
    playing: boolean;
    paused: boolean;
    minimized: boolean;
}

export const DEFAULT_PAYLOAD: Payload = {
    schema: [],
    settings: {},
    catalog: {},
    tracks: [],
    instruments: [...INSTRUMENT_NAMES],
    hotkey: 'F8',
};

/** 只接收宿主推送中真正提供的字段，缺失项沿用当前页面已有值。 */
export function mergePayload(current: Payload, incoming: Partial<Payload>): Payload {
    return {
        schema: incoming.schema || current.schema,
        settings: incoming.settings ? { ...incoming.settings } : current.settings,
        catalog: incoming.catalog || current.catalog,
        tracks: incoming.tracks || current.tracks,
        instruments: incoming.instruments || current.instruments,
        hotkey: incoming.hotkey || current.hotkey,
    };
}

export function applyLibraryUpdate(current: Payload, update: Partial<Payload>): void {
    if (update.catalog && typeof update.catalog === 'object') current.catalog = update.catalog;
    if (Array.isArray(update.tracks)) current.tracks = update.tracks;
    if (Array.isArray(update.instruments) && update.instruments.length > 0) current.instruments = update.instruments;
    if (typeof update.hotkey === 'string') current.hotkey = update.hotkey;
}
