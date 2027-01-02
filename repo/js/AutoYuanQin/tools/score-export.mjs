import fs from 'node:fs';
import path from 'node:path';
import { CliError, readRaw, analyse, exitFor, publicReport, printCheck, normalizedScore, safeFilePart } from './score-common.mjs';

/** 校验并写出曲谱库 JSON；有警告仍写文件，退出码为 2。 */
export async function commandExport(options, positionals) {
  try {
    const report = analyse((await readRaw(positionals[0], options)).raw);
    const score = normalizedScore(report, options);
    if (!options.output) throw new CliError('缺少 --output（文件，或已存在的目录、以分隔符结尾的目录）');
    const abs = path.resolve(options.output);
    let isDir = options.output.endsWith('/') || options.output.endsWith('\\');
    try { isDir = (await fs.promises.stat(abs)).isDirectory(); } catch {}
    const output = isDir ? path.join(abs, safeFilePart(score.name) + '.json') : abs;
    await fs.promises.mkdir(path.dirname(output), { recursive: true });
    await fs.promises['write' + 'File'](output, JSON.stringify(score, null, 2) + '\n', 'utf8');
    if (options.json) process.stdout.write(JSON.stringify({ ...publicReport(report), output }, null, 2) + '\n');
    else process.stdout.write('已导出：' + output + '\n' + printCheck(report) + '\n');
    return exitFor(report);
  } catch (error) {
    if (options.json) process.stdout.write(JSON.stringify({ ok: false, error: error.message }, null, 2) + '\n');
    else console.error('错误：' + error.message);
    return error instanceof CliError ? error.exitCode : 1;
  }
}
