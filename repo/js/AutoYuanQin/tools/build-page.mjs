import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const mode = process.argv[2];
if (mode !== 'host' && mode !== 'offline') {
    console.error('用法: node tools/build-page.mjs host|offline');
    process.exit(1);
}

const common = { absWorkingDir: root, bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2020', charset: 'utf8', legalComments: 'none' };
async function bundle(entry) {
    const result = await build({ ...common, entryPoints: [entry] });
    return result.outputFiles[0].text;
}

/** 源码里的 </script 不能提前结束内联脚本块。 */
const escapeScript = (code) => code.replace(/<\/script/gi, '<\\/script');

const toolScripts = [
    ['notation', 'src/ui/tools/notation/notation.ts'],
    ['midi', 'src/ui/tools/midi/midi.ts'],
    ['keyboard', 'src/ui/tools/keyboard/keyboard.ts'],
];
const scriptBlocks = [];
for (const [name, entry] of toolScripts) {
    scriptBlocks.push(`<script type="text/plain" id="tool-code-${name}">${escapeScript(await bundle(entry))}</` + 'script>');
}

const toolDefinitions = [
    ['staff', 'notation', 'notation'],
    ['jianpu', 'notation', 'notation'],
    ['midi', 'midi', 'midi'],
    ['keyboard', 'keyboard', 'keyboard'],
];
const templates = [];
for (const [id, style, script] of toolDefinitions) {
    const css = read(`src/ui/tools/${style}/${style}.css`);
    const markup = read(`src/ui/tools/${style}/${style}.html`);
    const html = `<style>${css}</style>\n${markup}\n<script data-tool-script="${script}"></` + 'script>';
    templates.push(`<script type="text/template" id="tool-${id}">${escapeScript(html)}</` + 'script>');
}

const template = mode === 'host' ? 'host.html' : 'offline.html';
const app = await bundle(`src/ui/${mode}/${mode}.ts`);
const images = new Set();
for (const style of new Set(toolDefinitions.map((item) => item[1]))) {
    for (const match of read(`src/ui/tools/${style}/${style}.html`).matchAll(/__UI_ASSET_BASE__\/([^"'\s<>]+)/g)) images.add(match[1]);
}
for (const image of images) {
    if (!fs.existsSync(path.join(root, 'assets', 'images', image))) {
        console.error(`制谱页引用的图片不存在: assets/images/${image}`);
        process.exit(1);
    }
}
const assetBase = mode === 'host' ? 'images' : 'assets/images';
let html = read(`src/ui/${mode}/${template}`);
html = html
    .replace('/*__CSS__*/', () => read('src/ui/shared/theme.css'))
    .replace('<!--TOOL_SCRIPTS-->', () => scriptBlocks.join('\n'))
    .replace('<!--TOOL_TEMPLATES-->', () => templates.join('\n'))
    .replace('/*__APP__*/', () => escapeScript(app))
    .replaceAll('__UI_ASSET_BASE__', assetBase);
html = html.replace('<!DOCTYPE html>', `<!DOCTYPE html>\n<!-- 由 src/ui/${mode}/${template} 与 src/ui/${mode}/${mode}.ts 构建（${mode === 'host' ? 'BGI 宿主' : '浏览器离线'}），不要直接编辑本文件。 -->`);
process.stdout.write(html);
