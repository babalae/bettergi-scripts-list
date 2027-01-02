import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await build({
    absWorkingDir: root,
    entryPoints: ['src/main.ts'],
    bundle: true,
    // BetterGI 只有在顶层求值结果为 Promise 时才等待脚本结束；用 async IIFE 隔离内部变量并返回主流程 Promise。
    format: 'esm',
    platform: 'neutral',
    target: 'es2020',
    charset: 'utf8',
    legalComments: 'none',
    outfile: 'main.js',
    banner: { js: '// 由 esbuild 从 src/main.ts 构建；请修改 src/ 下的 .ts 源码后运行 node tools/build.mjs，不要直接编辑本文件。\n(async () => {' },
    footer: { js: 'return __autoYuanQinRunPromise;\n})();\n' },
});
console.log('main.js 构建完成');
