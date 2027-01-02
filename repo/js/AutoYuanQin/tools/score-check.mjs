import fs from 'node:fs';
import path from 'node:path';
import { CliError, readRaw, analyse, exitFor, publicReport, printCheck, normalizedScore, safeFilePart } from './score-common.mjs';

export async function commandCheck(options, positionals) {
    let report;
    try { report = analyse((await readRaw(positionals[0], options)).raw); }
    catch (error) {
        if (options.json) process.stdout.write(JSON.stringify({ ok: false, error: error.message }, null, 2) + '\n');
        else console.error('错误：' + error.message);
        return 1;
    }
    if (options.json) process.stdout.write(JSON.stringify(publicReport(report), null, 2) + '\n');
    else process.stdout.write(printCheck(report) + '\n');
    return exitFor(report);
}
