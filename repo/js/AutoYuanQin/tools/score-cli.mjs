#!/usr/bin/env node
/** AutoYuanQin 曲谱命令行入口：agent 通过子命令调用乐器、检查、导出和渲染。 */
import { CliError, parseOptions, instrumentList } from './score-common.mjs';
import { commandCheck } from './score-check.mjs'; import { commandExport } from './score-export.mjs';
import { commandConvert } from './score-convert.mjs';
const USAGE = [
 '用法：node tools/score-cli.mjs <命令> [参数]',
 '  instruments [--json]                         列出可选游戏音高乐器与单键范围',
 '  check <曲谱.json|曲谱.abc> [--instrument 乐器] [--json]',
 '                                               解析、拟合、调度；零警告退出 0，有警告退出 2，失败退出 1',
 '  export <曲谱.json|曲谱.abc> --output <文件或目录> [--instrument 乐器] [选项] [--json]',
 '                                               校验并写出曲谱库 JSON；有警告仍退出 2',
 '  convert <旧曲谱.json> --to <staff|jianpu|midi> --output <文件或目录> [--instrument 乐器] [--json]',
 '                                               按推荐乐器把旧 yuanqin/旧 midi 反推为 ABC、简谱或新版 MIDI JSON',
 '  render <曲谱.json|曲谱.abc> (--image <PNG> 和/或 --svg <SVG>) [--instrument 乐器] [--json]',
 '                                               用真实离线页无头渲染预览；零警告退出 0，有警告退出 2，失败退出 1',
 '输入覆盖：--instrument --name --author --composer --arranger --description --bpm --time-signature',
].join('\n');
export { USAGE };
async function main() {
 const argv = process.argv.slice(2);
 if (!argv.length || argv[0] === '--help' || argv[0] === '-h' || argv[0] === 'help') { process.stdout.write(USAGE + '\n'); return 0; }
 const command = argv.shift();
 if (command === 'instruments') {
  const list = instrumentList();
  if (parseOptions(argv).values.json) process.stdout.write(JSON.stringify({ ok: true, instruments: list }, null, 2) + '\n');
  else process.stdout.write(list.map((item) => item.name + '：' + item.singleKeys + ' 个单音键，' + item.range + '，可用音名 ' + item.pitchClasses.join(' ') + (item.chordKeys ? '，另有 ' + item.chordKeys + ' 个和弦键' : '')).join('\n') + '\n\n单音键只含自然音；是否可演奏以 check 结果为准。\n');
  return 0;
 }
 const parsed = parseOptions(argv);
 if (parsed.values.help) { process.stdout.write(USAGE + '\n'); return 0; }
 if (command === 'check') return commandCheck(parsed.values, parsed.positionals); if (command === 'export') return commandExport(parsed.values, parsed.positionals);
 if (command === 'convert') return commandConvert(parsed.values, parsed.positionals);
 if (command === 'render') { const { commandRender } = await import('./score-render.mjs'); return commandRender(parsed.values, parsed.positionals); }
 throw new CliError('未知命令：' + command + '\n\n' + USAGE);
}
main().then((code) => { process.exitCode = code; }).catch((error) => { console.error(error instanceof CliError ? '错误：' + error.message : '内部错误：' + (error && error.stack ? error.stack : String(error))); process.exitCode = error instanceof CliError ? error.exitCode : 1; });
