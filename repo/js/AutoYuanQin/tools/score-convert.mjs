import fs from 'node:fs';
import path from 'node:path';
import { CliError, readRaw, safeFilePart } from './score-common.mjs';
import { reverseLegacyScore } from '../src/domain/score/legacy/reverse.ts';

/** 将旧 yuanqin/旧 midi 按推荐乐器反推为五线谱或简谱 JSON。 */
export async function commandConvert(options, positionals) {
    try {
        const format = String(options.to ?? '');
        if (format !== 'staff' && format !== 'jianpu' && format !== 'midi') throw new CliError('--to 必须是 staff、jianpu 或 midi');
        const { raw } = await readRaw(positionals[0], options);
        const result = reverseLegacyScore(raw, format);
        if (!options.output) throw new CliError('缺少 --output（文件，或已存在的目录、以分隔符结尾的目录）');
        const abs = path.resolve(options.output);
        let isDir = options.output.endsWith('/') || options.output.endsWith('\\');
        try { isDir = (await fs.promises.stat(abs)).isDirectory(); } catch {}
        const output = isDir ? path.join(abs, safeFilePart(result.score.name) + '.json') : abs;
        await fs.promises.mkdir(path.dirname(output), { recursive: true });
        await fs.promises['write' + 'File'](output, JSON.stringify(result.score, null, 2) + '\n', 'utf8');
        if (options.json) {
            process.stdout.write(JSON.stringify({ ok: true, output, format: result.format, instrument: result.instrument, summary: result.summary, diagnostics: result.diagnostics }, null, 2) + '\n');
        } else {
            const s = result.summary;
            process.stdout.write('已转换：' + output + '\n目标格式：' + result.format + ' · 推荐乐器：' + result.instrument +
                '\n按键区间 ' + s.keyIntervals + ' · 音高事件 ' + s.notes + ' · 声部 ' + s.tracks + ' · 变速点 ' + s.tempoChanges + '\n');
            if (result.diagnostics.length) {
                process.stdout.write('诊断（' + result.diagnostics.length + '）：\n');
                for (const item of result.diagnostics) process.stdout.write('  [' + (item.severity === 'warning' ? '警告' : '提示') + '] ' + item.code + '：' + item.message + '\n');
            } else process.stdout.write('无诊断。\n');
        }
        return 0;
    } catch (error) {
        if (options.json) process.stdout.write(JSON.stringify({ ok: false, error: error.message }, null, 2) + '\n');
        else console.error('错误：' + error.message);
        return error instanceof CliError ? error.exitCode : 1;
    }
}
