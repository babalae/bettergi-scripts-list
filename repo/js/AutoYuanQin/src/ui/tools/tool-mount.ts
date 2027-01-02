/** 将制谱工具直接挂载到顶层文档；BGI WebView 中 iframe/srcdoc 的内联脚本不可靠。 */

const TOOL_SELECTOR = '#toolHost';

/** 工具样式只作用于挂载容器，避免 .btn/.card 等通用类污染宿主页面。 */
function scopeToolCss(css: string, scope: string): string {
    return css.replace(/([^{}]+)\{/g, (match, selectors: string) => {
        const text = selectors.trim();
        if (!text || text.startsWith('@') || text === 'from' || text === 'to' || /^\d+%$/.test(text)) return match;
        const scoped = text.split(',').map((part) => {
            const selector = part.trim();
            if (!selector) return selector;
            if (selector === ':root' || selector === 'html' || selector === 'body') return scope;
            if (/^(?:html|body)\s+/.test(selector)) return scope + ' ' + selector.replace(/^(?:html|body)\s+/, '');
            return scope + ' ' + selector;
        }).join(', ');
        return match.replace(text, scoped);
    });
}

function readTemplates(): Record<string, string> {
    const templates: Record<string, string> = {};
    for (const element of Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="text/template"][id^="tool-"]'))) {
        const id = element.id.slice('tool-'.length);
        templates[id] = (element.textContent || '').replace(/<\\\/script/gi, '</script');
    }
    return templates;
}

function readScripts(): Record<string, string> {
    const scripts: Record<string, string> = {};
    for (const element of Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="text/plain"][id^="tool-code-"]'))) {
        scripts[element.id.slice('tool-code-'.length)] = element.textContent || '';
    }
    return scripts;
}

export function initInlineToolShell(options: {
    container: HTMLElement;
    buttons: HTMLButtonElement[];
    templates?: Record<string, string>;
    scripts?: Record<string, string>;
}): void {
    const { container, buttons } = options;
    const templates = options.templates || readTemplates();
    const scripts = options.scripts || readScripts();
    container.id = TOOL_SELECTOR.slice(1);

    const select = (id: string): void => {
        for (const button of buttons) button.classList.toggle('active', button.dataset.tool === id);
        document.querySelectorAll<HTMLStyleElement>('style[data-inline-tool]').forEach((element) => element.remove());
        container.replaceChildren();
        const html = templates[id];
        if (!html) { container.textContent = '缺少制谱页面：' + id; return; }

        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const style = document.createElement('style');
        style.dataset.inlineTool = id;
        style.textContent = Array.from(parsed.querySelectorAll('style')).map((element) => scopeToolCss(element.textContent || '', TOOL_SELECTOR)).join('\n');
        document.head.append(style);

        const placeholders = Array.from(parsed.querySelectorAll<HTMLScriptElement>('script'));
        const scriptKey = placeholders[0]?.dataset.toolScript || id;
        for (const placeholder of placeholders) placeholder.remove();
        document.body.dataset.scoreType = id;
        container.innerHTML = parsed.body.innerHTML;

        const code = scripts[scriptKey];
        if (!code) { container.append('缺少脚本：' + scriptKey); return; }
        const script = document.createElement('script');
        script.dataset.toolRuntime = scriptKey;
        script.textContent = code;
        container.append(script);
        if (id === 'staff' || id === 'jianpu') document.title = id === 'jianpu' ? '简谱制谱器' : '五线谱制谱器';
        else document.title = id === 'midi' ? 'MIDI制谱器' : '键盘谱转换器';
    };

    for (const button of buttons) button.addEventListener('click', () => select(button.dataset.tool || ''));
    select(buttons[0]?.dataset.tool || 'staff');
}
