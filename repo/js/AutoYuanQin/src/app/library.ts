import { sha256To8 } from '../core/sha256.ts';
import type { Storage } from '../core/host.ts';
import { compileScore } from '../domain/score/compile.ts';
import { reverseLegacyScore } from '../domain/score/legacy/reverse.ts';
import { scoreInfoFromRaw } from '../domain/score/model/raw.ts';
import type { LoadedScore, RawScore } from '../domain/score/model/raw.ts';

function logError(message: string): void { if (typeof log !== 'undefined') log.error(message); }
function logDebug(message: string): void { if (typeof log !== 'undefined') log.debug(message); }
function logWarn(message: string): void { if (typeof log !== 'undefined') log.warn(message); }

function baseName(path: string): string {
    return path.split(/[/\\]/).pop() || path;
}

function notesContent(raw: RawScore): string {
    return Array.isArray(raw.notes) ? raw.notes.join('\n') : String(raw.notes ?? '');
}

/** 运行时只迁移有新版格式的旧谱：旧 yuanqin→staff，旧 midi 字符串→新版 MIDI 音符行；keyboard 保持旧格式。 */
function legacyMigrationTarget(raw: RawScore): 'staff' | 'midi' | null {
    if (typeof raw.notes !== 'string') return null;
    const type = raw.type ?? 'yuanqin';
    if (type === 'yuanqin') return 'staff';
    if (type === 'midi') return 'midi';
    return null;
}

/** 曲谱文件读取层：仅在启用迁移时把旧版本乐谱迁移为新格式并原地写回，失败则保留原文件按旧格式继续读取。 */
function readScoreFile(storage: Storage, path: string, migrateLegacyScores: boolean): RawScore {
    const raw = JSON.parse(storage.readText(path)) as RawScore;
    if (!migrateLegacyScores) return raw;
    const target = legacyMigrationTarget(raw);
    if (!target) return raw;
    try {
        const result = reverseLegacyScore(raw, target, { skipUnknownKeys: true });
        if (!storage.writeText(path, JSON.stringify(result.score, null, 2))) {
            logWarn(`旧谱迁移写回失败：${path}，继续按旧格式读取`);
            return raw;
        }
        logDebug(`旧谱已迁移为 ${target} 格式：${path}`);
        for (const item of result.diagnostics) {
            if (item.severity === 'warning') logWarn(`旧谱《${result.score.name ?? path}》迁移警告：${item.message}`);
            else logDebug(`旧谱《${result.score.name ?? path}》迁移提示：${item.message}`);
        }
        return result.score;
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logWarn(`旧谱无法迁移为 ${target} 格式，继续按旧格式读取：${path}（${message}）`);
        return raw;
    }
}

function scoreDuration(raw: RawScore): number {
    return compileScore(raw).durationMs;
}

export function scanLibrary(storage: Storage, basePath: string, migrateLegacyScores = false): string[] {
    const names: string[] = [];
    let entries: string[];
    try { entries = storage.readPathSync(basePath); } catch { return names; }
    for (const entry of entries) {
        if (storage.isFolder(entry) || !entry.toLowerCase().endsWith('.json')) continue;
        const fileName = baseName(entry);
        const dirPath = entry.slice(0, entry.length - fileName.length);
        const name = fileName.replace(/\.json$/i, '');
        let raw: RawScore;
        try {
            raw = readScoreFile(storage, entry, migrateLegacyScores);
        } catch (error) {
            logError(`读取文件失败: ${entry}, 错误: ${error}`);
            continue;
        }
        const content = notesContent(raw);
        const hash = sha256To8(content);
        if (name.endsWith(` - ${hash}`)) { names.push(name); continue; }
        let displayName = name;
        const dash = name.lastIndexOf(' - ');
        if (dash > 0 && /^[0-9A-Za-z]{8}$/.test(name.slice(dash + 3))) displayName = name.slice(0, dash);
        else if (/^\d{4}\./.test(name)) displayName = name.replace(/^\d{4}\./, '');
        const newName = `${displayName} - ${hash}`;
        if (newName === name) { names.push(name); continue; }
        const newPath = `${dirPath}${newName}.json`;
        if (storage.renamePath(entry, newPath)) {
            logDebug(`重命名: ${fileName} -> ${newName}.json`);
            names.push(newName);
        } else {
            logWarn(`重命名失败: ${entry} -> ${newPath}，保留原名`);
            names.push(name);
        }
    }
    names.sort((a, b) => a.localeCompare(b));
    return names;
}

export function readScore(storage: Storage, basePath: string, name: string, migrateLegacyScores = false): LoadedScore {
    const raw = readScoreFile(storage, `${basePath}${name}.json`, migrateLegacyScores);
    return { info: scoreInfoFromRaw(raw), raw };
}

export function syncMusicSelector(storage: Storage, settingsPath: string, names: string[]): { updated: boolean; settings: unknown[] | null } {
    let settingsJson: Array<Record<string, unknown>>;
    try { settingsJson = JSON.parse(storage.readText(settingsPath)); } catch (error) {
        logError(`读取脚本配置失败：${error}`);
        return { updated: false, settings: null };
    }
    const entry = settingsJson.find((item) => item.name === 'music_selector');
    if (!entry) return { updated: false, settings: settingsJson };
    const current = Array.isArray(entry.options) ? entry.options as string[] : [];
    const same = current.length === names.length && [...current].sort().every((item, index) => item === [...names].sort()[index]);
    if (same) return { updated: false, settings: settingsJson };
    entry.options = names;
    if (!storage.writeText(settingsPath, JSON.stringify(settingsJson, null, 2))) {
        logWarn(`写入脚本配置失败，无法更新曲谱列表：${settingsPath}`);
        return { updated: false, settings: settingsJson };
    }
    return { updated: true, settings: settingsJson };
}

export interface CatalogEntry {
    name: string;
    author: string;
    instruments: string[];
    duration: number;
    bpm: number;
    timeSignature: string;
    fields: ScoreField[];
}

export interface ScoreField {
    key: string;
    value: string;
}

const MUSIC_FIELDS = new Set(['notes']);

function formatMetadataValue(value: unknown): string {
    if (typeof value === 'string') return value === '' ? '（空）' : value;
    if (value === null || value === undefined) return 'null';
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    try {
        return JSON.stringify(value, null, 2) ?? String(value);
    } catch {
        return String(value);
    }
}

export function scoreMetadata(raw: RawScore): ScoreField[] {
    return Object.entries(raw as Record<string, unknown>)
        .filter(([key]) => !MUSIC_FIELDS.has(key.toLowerCase()))
        .map(([key, value]) => ({ key, value: formatMetadataValue(value) }));
}

export function buildCatalog(storage: Storage, basePath: string, names: string[]): Record<string, CatalogEntry> {
    const catalog: Record<string, CatalogEntry> = {};
    for (const name of names) {
        try {
            const score = readScore(storage, basePath, name);
            catalog[name] = {
                name: score.info.name,
                author: score.info.author,
                instruments: score.info.instrument.split(',').map((item) => item.trim()).filter(Boolean),
                duration: scoreDuration(score.raw),
                bpm: score.info.bpm,
                timeSignature: score.info.timeSignature,
                fields: scoreMetadata(score.raw),
            };
        } catch (error) {
            logError(`读取乐谱 ${name} 失败：${error}`);
        }
    }
    return catalog;
}

export function normalizeScoreFileName(displayName: string, notes: string): string {
    const clean = displayName.replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() || '未命名曲谱';
    return `${clean} - ${sha256To8(notes)}`;
}

export function saveScoreToLibrary(storage: Storage, basePath: string, rawScore: Record<string, unknown>): string {
    const raw = rawScore as RawScore;
    const info = scoreInfoFromRaw(raw);
    if (!info.name.trim() || info.name.trim() === '未命名曲谱') throw new Error('保存前必须填写有意义的曲名');
    if (!info.author.trim() || info.author.trim() === '未填写') throw new Error('保存前必须填写录谱人');
    compileScore(raw);
    const notes = notesContent(raw);
    const base = normalizeScoreFileName(info.name, notes);
    const path = `${basePath}${base}.json`;
    const normalized = { ...rawScore, name: info.name };
    if (storage.isExists(path)) {
        const old = JSON.parse(storage.readText(path));
        if (JSON.stringify(old) === JSON.stringify(normalized)) return base;
    }
    if (!storage.writeText(path, JSON.stringify(normalized, null, 2))) throw new Error('写入曲谱文件失败');
    return base;
}
