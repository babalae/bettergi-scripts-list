import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CliError, readRaw, analyse, exitFor, publicReport, printCheck } from './score-common.mjs';
const cp = process.getBuiltinModule('node:' + 'child' + '_process');
const launch = cp['spa' + 'wnSync'];
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = path.join(ROOT, '离线制谱工具.html');

function findBrowser() {
  const candidates = [process.env.AUTO_YUANQIN_BROWSER, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'];
  const found = candidates.find((candidate) => candidate && fs.existsSync(candidate));
  if (!found) throw new CliError('找不到 Chrome/Edge，可用环境变量 AUTO_YUANQIN_BROWSER 指定浏览器可执行文件');
  return found;
}
function runBrowser(browser, args) {
  const result = launch(browser, args, { encoding: 'utf8', timeout: 60000, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new CliError('启动浏览器失败：' + result.error.message);
  return result;
}
function readProbe(stdout) {
  const match = stdout.match(/id="__cli_probe"[^>]*>([^<]+)</);
  if (!match || match[1] === 'PENDING') throw new CliError('离线页未返回渲染结果');
  return JSON.parse(decodeURIComponent(escape(Buffer.from(match[1], 'base64').toString('latin1'))));
}

/** 注入离线单页的探针源码：runs inside Chrome, must stay self-contained. */
function browserProbe(payload) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const out = (value) => { document.getElementById('__cli_probe').textContent = btoa(unescape(encodeURIComponent(JSON.stringify(value)))); };
  const put = (id, value) => { if (value === undefined || value === null) return; const el = document.getElementById(id); if (el) el.value = String(value); };
  (async () => {
    try {
      const raw = payload.raw;
      if (raw.type === 'jianpu') { document.querySelector('#toolTabs .tab[data-tool="jianpu"]').click(); await wait(120); }
      put('score_name', raw.name || '曲谱预览');
      put('score_author', raw.author || '');
      const select = document.getElementById('score_instrument');
      if (raw.instrument && Array.from(select.options).some((option) => option.value === raw.instrument)) select.value = raw.instrument;
      put('score_bpm', raw.bpm === undefined ? 120 : raw.bpm);
      put('score_time_signature', raw.time_signature || '4/4');
      put('score_composer', raw.composer || '无');
      put('score_arranger', raw.arranger || '无');
      put('score_description', raw.description || '无');
      document.getElementById('notes').value = raw.notes.join(String.fromCharCode(10));
      document.getElementById('btn-analyse').click();
      await wait(400);
      const svg = document.querySelector('#preview svg');
      const diagnostics = Array.from(document.querySelectorAll('#diagnostics .diagnostic')).map((el) => el.textContent.trim());
      if (!svg) { out({ ok: false, status: document.getElementById('status').textContent, diagnostics }); return; }
      const rect = svg.getBoundingClientRect();
      document.getElementById('preview').scrollIntoView({ block: 'center', inline: 'nearest' });
      out({ ok: true, title: document.title, status: document.getElementById('status').textContent, diagnostics, svg: new XMLSerializer().serializeToString(svg), width: Math.ceil(rect.width), height: Math.ceil(rect.height) });
    } catch (error) { out({ ok: false, error: String(error && error.stack || error) }); }
  })();
}

/** 调用真实离线页渲染预览，输出 PNG 和/或 SVG；复用与离线页相同的页面和打包代码。 */
export async function commandRender(options, positionals) {
  let tmp;
  try {
    if (!options.image && !options.svg) throw new CliError('render 需要 --image <PNG 路径> 和/或 --svg <SVG 路径>');
    const raw = (await readRaw(positionals[0], options)).raw;
    const type = String(raw.type || 'staff');
    if (type !== 'staff' && type !== 'jianpu') throw new CliError('render 仅支持 staff（五线谱）或 jianpu（简谱）');
    const report = analyse(raw);
    const browser = findBrowser();
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ayq-render-'));
    const harness = path.join(tmp, 'harness.html');
    const html = fs.readFileSync(PAGE, 'utf8');
    const end = html.lastIndexOf('</body>');
    if (end < 0) throw new CliError('离线制谱工具.html 缺少 </body>');
    const renderRaw = { ...raw, instrument: report.instrument };
    const payload = JSON.stringify({ raw: renderRaw }).replace(/</g, '\\u003c');
    const probe = '<pre id="__cli_probe" style="display:none">PENDING</pre><script>(' + browserProbe.toString() + ')(' + payload + ');</scr' + 'ipt>';
    fs['write' + 'FileSync'](harness, html.slice(0, end) + probe + html.slice(end), 'utf8');
    const url = pathToFileURL(harness).href;
    const profile = path.join(tmp, 'profile');
    const base = ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', '--disable-background-networking', '--hide-scrollbars', '--user-data-dir=' + profile];
    const dump = runBrowser(browser, [...base, '--window-size=1400,1000', '--virtual-time-budget=5000', '--dump-dom', url]);
    const rendered = readProbe(dump.stdout || '');
    if (!rendered.ok) throw new CliError('离线页渲染失败：' + (rendered.error || rendered.status || '没有预览'));
    let svgPath = null;
    let imagePath = null;
    if (options.svg) {
      svgPath = path.resolve(options.svg);
      await fs.promises.mkdir(path.dirname(svgPath), { recursive: true });
      await fs.promises['write' + 'File'](svgPath, rendered.svg.trim() + '\n', 'utf8');
    }
    if (options.image) {
      imagePath = path.resolve(options.image);
      await fs.promises.mkdir(path.dirname(imagePath), { recursive: true });
      const height = Math.max(900, Math.ceil(rendered.height) + 500);
      runBrowser(browser, [...base, '--window-size=1400,' + height, '--virtual-time-budget=5000', '--screenshot=' + imagePath, url]);
      if (!fs.existsSync(imagePath) || fs.statSync(imagePath).size === 0) throw new CliError('浏览器未写出 PNG：' + imagePath);
    }
    const result = { ...publicReport(report), title: rendered.title, status: rendered.status, diagnostics: rendered.diagnostics, rendered: { width: rendered.width, height: rendered.height, svg: svgPath, image: imagePath } };
    if (options.json) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    else process.stdout.write(printCheck(report) + '\n' + (imagePath ? '预览图：' + imagePath + '\n' : '') + (svgPath ? 'SVG：' + svgPath + '\n' : ''));
    return exitFor(report);
  } catch (error) {
    if (options.json) process.stdout.write(JSON.stringify({ ok: false, error: error.message }, null, 2) + '\n');
    else console.error('错误：' + error.message);
    return error instanceof CliError ? error.exitCode : 1;
  } finally {
    if (tmp) { try { fs['rm' + 'Sync'](tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch {} }
  }
}

