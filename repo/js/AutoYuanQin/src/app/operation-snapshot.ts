import { SETTINGS_SCHEMA } from './settings-schema.ts';
import type { Storage } from '../core/host.ts';

export const OPERATION_SNAPSHOT_VERSION = 1;

export interface OperationSnapshot {
    version: number;
    savedAt: string;
    config: Record<string, unknown>;
}

export interface LoadedOperationSnapshot {
    exists: boolean;
    config: Record<string, unknown>;
    error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeConfig(value: unknown): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    if (!isRecord(value)) return result;
    for (const field of SETTINGS_SCHEMA) {
        if (!Object.prototype.hasOwnProperty.call(value, field.name)) continue;
        const item = value[field.name];
        if (field.type === 'checkbox') {
            if (typeof item === 'boolean') result[field.name] = item;
        } else if (typeof item === 'string') {
            result[field.name] = item;
        }
    }
    return result;
}

export function loadOperationSnapshot(storage: Storage, path: string): LoadedOperationSnapshot {
    if (!storage.isExists(path)) return { exists: false, config: {} };
    try {
        const parsed: unknown = JSON.parse(storage.readText(path));
        if (!isRecord(parsed) || parsed.version !== OPERATION_SNAPSHOT_VERSION || !isRecord(parsed.config)) {
            return { exists: true, config: {}, error: '文件版本或结构无效' };
        }
        return { exists: true, config: sanitizeConfig(parsed.config) };
    } catch (error) {
        return { exists: true, config: {}, error: error instanceof Error ? error.message : String(error) };
    }
}

export function saveOperationSnapshot(storage: Storage, path: string, config: Record<string, unknown>): boolean {
    const snapshot: OperationSnapshot = {
        version: OPERATION_SNAPSHOT_VERSION,
        savedAt: new Date().toISOString(),
        config: sanitizeConfig(config),
    };
    try {
        return storage.writeText(path, JSON.stringify(snapshot, null, 2) + '\n');
    } catch {
        return false;
    }
}
