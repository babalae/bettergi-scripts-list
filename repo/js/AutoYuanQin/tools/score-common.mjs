import path from 'node:path';
import { parseArgs } from 'node:util';
import { compilePitchScore, isPitchScoreType } from '../src/domain/score/pitch/compile.ts';
import { INSTRUMENTS, getInstrument, singleKeys } from '../src/domain/instruments/profile.ts';
import { fractionText } from '../src/domain/score/model/fraction.ts';

export class CliError extends Error { constructor(message, exitCode = 1) { super(message); this.exitCode = exitCode; } }
export const COMMON_OPTIONS = { instrument: { type: 'string', short: 'i' }, json: { type: 'boolean', short: 'j' }, output: { type: 'string', short: 'o' }, image: { type: 'string' }, svg: { type: 'string' }, name: { type: 'string' }, author: { type: 'string' }, composer: { type: 'string' }, arranger: { type: 'string' }, description: { type: 'string' }, bpm: { type: 'string' }, 'time-signature': { type: 'string' }, to: { type: 'string' }, help: { type: 'boolean', short: 'h' } };
export function parseOptions(argv) { try { return parseArgs({ args: argv, options: COMMON_OPTIONS, allowPositionals: true, strict: true }); } catch (error) { throw new CliError(error.message); } }
export function noteName(pitch) { const names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']; return names[((pitch % 12) + 12) % 12] + String(Math.floor(pitch / 12) - 1); }
export function instrumentList() { return INSTRUMENTS.filter((profile) => profile.kind === 'pitched').map((profile) => { const pitches = singleKeys(profile).map((key) => key.pitches[0]); const low = Math.min(...pitches), high = Math.max(...pitches); return { name: profile.name, id: profile.id, singleKeys: pitches.length, lowestPitch: low, highestPitch: high, range: noteName(low) + '–' + noteName(high), pitchClasses: Array.from(new Set(pitches.map((pitch) => ((pitch % 12) + 12) % 12))).sort((a,b) => a - b).map((pc) => ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][pc]), chordKeys: profile.keys.filter((key) => key.chord).length }; }); }
function readAbcMeta(lines) { let title = '', bpm, timeSignature; for (const line of lines) { const t = line.match(/^\s*T:\s*(.*)$/i); if (t && !title) title = t[1].trim(); const m = line.match(/^\s*M:\s*(\d+\s*\/\s*\d+)\s*$/i); if (m && !timeSignature) timeSignature = m[1].replace(/\s+/g, ''); const q = line.match(/^\s*Q:\s*(.*)$/i); if (q && bpm === undefined) { const value = q[1].match(/(\d+(?:\.\d+)?)\s*$/); if (value) bpm = Number(value[1]); } } return { title, bpm, timeSignature }; }
function rewriteStaffOverrides(lines, bpm, timeSignature) {
    let musicStarted = false;
    return lines.map((line) => {
        if (!musicStarted) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('%')) return line;
            if (/^[A-Z]:/.test(trimmed)) {
                if (bpm !== undefined && trimmed.startsWith('Q:')) return 'Q:1/4=' + bpm;
                if (timeSignature !== undefined && trimmed.startsWith('M:')) return 'M:' + timeSignature;
                return line;
            }
            musicStarted = true;
            let pos = 0;
            let prefix = '';
            while (pos < line.length) {
                const rest = line.slice(pos);
                const space = rest.match(/^\s+/);
                if (space) { prefix += space[0]; pos += space[0].length; continue; }
                const field = rest.match(/^\[([A-Za-z]):([^\]]*)\]/);
                if (!field) break;
                const name = field[1].toUpperCase();
                if (name === 'Q' && bpm !== undefined) prefix += '[Q:1/4=' + bpm + ']';
                else if (name === 'M' && timeSignature !== undefined) prefix += '[M:' + timeSignature + ']';
                else prefix += field[0];
                pos += field[0].length;
            }
            return prefix + line.slice(pos);
        }
        return line;
    });
}

function rewriteJianpuOverrides(lines, bpm) {
    if (bpm === undefined) return lines;
    let atZero = true;
    return lines.map((line) => {
        let out = '';
        let i = 0;
        while (i < line.length) {
            const ch = line[i];
            if (/\s/.test(ch) || ch === '|') { out += ch; i += 1; continue; }
            if (ch === '/' && line[i + 1] === '/') { out += line.slice(i); break; }
            let j = i;
            while (j < line.length && !/\s/.test(line[j]) && line[j] !== '|') j += 1;
            const token = line.slice(i, j);
            if (ch === '@') {
                if (token.startsWith('@track=')) { atZero = true; out += token; }
                else if (token.startsWith('@bpm=') && atZero) out += '@bpm=' + bpm;
                else out += token;
            } else {
                atZero = false;
                out += token;
            }
            i = j;
        }
        return out;
    });
}

function rewriteMidiOverrides(lines, bpm) {
    if (bpm === undefined) return lines;
    return lines.filter((line) => !/^\s*@tempo\s*\|\s*0\s*\|/.test(line));
}

export function applyInputOverrides(raw, options) {
    const bpm = options.bpm !== undefined ? Number(options.bpm) : undefined;
    const timeSignature = options['time-signature'] !== undefined ? String(options['time-signature']) : undefined;
    if (bpm !== undefined && (!Number.isFinite(bpm) || bpm <= 0)) throw new CliError('--bpm 必须是大于 0 的数字');
    if (bpm !== undefined) raw.bpm = bpm;
    if (timeSignature !== undefined) raw.time_signature = timeSignature;
    if (!Array.isArray(raw.notes)) return raw;
    if (raw.type === 'staff') raw.notes = rewriteStaffOverrides(raw.notes, bpm, timeSignature);
    else if (raw.type === 'jianpu') raw.notes = rewriteJianpuOverrides(raw.notes, bpm);
    else if (raw.type === 'midi') raw.notes = rewriteMidiOverrides(raw.notes, bpm);
    return raw;
}

export async function readRaw(input, options) { if (!input) throw new CliError('缺少输入曲谱文件'); const abs = path.resolve(input); let source; try { source = await fsPromisesRead(abs); } catch { throw new CliError('无法读取输入文件：' + abs); } source = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source; let raw; if (/\.abc$/i.test(abs)) { const notes = source.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n'); const meta = readAbcMeta(notes); raw = { name: meta.title || path.basename(abs, path.extname(abs)), author: '', instrument: undefined, description: '无', bpm: meta.bpm === undefined ? 120 : meta.bpm, time_signature: meta.timeSignature || '4/4', composer: '无', arranger: '无', type: 'staff', ticks: 480, notes }; } else { try { raw = JSON.parse(source); } catch (error) { throw new CliError('JSON 解析失败：' + error.message); } if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new CliError('曲谱 JSON 顶层必须是对象'); } if (options.name !== undefined) raw.name = String(options.name); if (options.author !== undefined) raw.author = String(options.author); if (options.composer !== undefined) raw.composer = String(options.composer); if (options.arranger !== undefined) raw.arranger = String(options.arranger); if (options.description !== undefined) raw.description = String(options.description); if (options.instrument !== undefined) raw.instrument = String(options.instrument); applyInputOverrides(raw, options); return { raw, abs }; }
async function fsPromisesRead(file) { const fs = await import('node:fs/promises'); return fs.readFile(file, 'utf8'); }
export function analyse(raw) { const compiled = compilePitchScore(raw, raw.instrument); const profile = getInstrument(raw.instrument); const diagnostics = compiled.diagnostics.map((item) => { const result = { severity: item.severity, code: item.code, message: item.message }; if (item.line !== undefined) result.line = item.line; if (item.column !== undefined) result.column = item.column; if (item.at) result.at = { bar: item.at.bar, beat: fractionText(item.at.beat) }; return result; }); const warnings = diagnostics.filter((item) => item.severity === 'warning').length; const errors = diagnostics.filter((item) => item.severity === 'error').length; const mismatches = compiled.fit.notes.filter((note) => note.residualDelta !== 0).map((note) => ({ voice: note.voice, bar: note.start.bar, beat: fractionText(note.start.beat), duration: fractionText(note.duration), originalPitch: note.pitch, originalNote: noteName(note.pitch), transposedPitch: note.pitch + compiled.fit.transposition, targetPitch: note.targetPitch, targetNote: noteName(note.targetPitch), delta: note.residualDelta, key: note.key })); const summary = { notes: compiled.document.notes.length, events: compiled.sequence.events.length, durationMs: compiled.sequence.durationMs, transposition: compiled.fit.transposition, chordUses: compiled.fit.chordUses.length, adjustedNotes: mismatches.length, warnings, errors }; return { ok: true, ready: warnings === 0 && errors === 0, instrument: profile.name, summary, diagnostics, mismatches, raw, compiled }; }
export function exitFor(report) { return report.summary.errors > 0 ? 1 : report.summary.warnings > 0 ? 2 : 0; }
export function publicReport(report) { return { ok: report.ok, ready: report.ready, instrument: report.instrument, summary: report.summary, diagnostics: report.diagnostics, mismatches: report.mismatches }; }
export function printCheck(report) { const s = report.summary; const lines = ['目标乐器：' + report.instrument, '音符 ' + s.notes + ' · 按键事件 ' + s.events + ' · 时长 ' + (s.durationMs / 1000).toFixed(2) + 's · 整体移调 ' + (s.transposition > 0 ? '+' : '') + s.transposition + ' 半音', s.chordUses ? '使用和弦键 ' + s.chordUses + ' 处' : '未使用和弦键']; if (report.diagnostics.length) { lines.push('诊断（' + report.diagnostics.length + '）：'); for (const item of report.diagnostics) lines.push('  [' + (item.severity === 'error' ? '错误' : '警告') + '] ' + item.code + '：' + item.message); } else lines.push('无诊断。'); if (report.mismatches.length) { lines.push('被就近替换的音（调性移调前的原音）：'); for (const item of report.mismatches) lines.push('  第' + item.bar + '小节第' + item.beat + '拍 声部 ' + item.voice + '：' + item.originalNote + '(' + item.originalPitch + ') → ' + item.targetNote + '(' + item.targetPitch + ')，偏移 ' + (item.delta > 0 ? '+' : '') + item.delta + ' 半音，键 ' + item.key); } lines.push(report.ready ? '结论：无警告，可按目标乐器无修改演奏。' : '结论：存在警告，不能视为按原谱无修改演奏。'); return lines.join('\n'); }
export function safeFilePart(text) { return String(text).trim().replace(/[\\/:*?"<>|]+/g, '_') || '曲谱'; }
export function normalizedScore(report, options) { const raw = report.raw; const name = String(raw.name ?? '').trim(); const author = String(raw.author ?? '').trim(); if (!name || name === '未命名曲谱') throw new CliError('导出前必须填写有意义的曲名（--name）'); if (!author || author === '未填写') throw new CliError('导出前必须填写录谱人（--author）'); if (!isPitchScoreType(String(raw.type ?? ''))) throw new CliError('不支持的乐谱类型：' + String(raw.type)); if (!Array.isArray(raw.notes) || raw.notes.some((line) => typeof line !== 'string')) throw new CliError('notes 必须是字符串列表'); return { name, author, instrument: report.instrument, description: raw.description === undefined ? '无' : String(raw.description), bpm: Number(raw.bpm ?? 120), time_signature: String(raw.time_signature ?? '4/4'), composer: raw.composer === undefined ? '无' : String(raw.composer), arranger: raw.arranger === undefined ? '无' : String(raw.arranger), type: raw.type, ticks: raw.ticks === undefined ? 480 : Number(raw.ticks), notes: raw.notes }; }
