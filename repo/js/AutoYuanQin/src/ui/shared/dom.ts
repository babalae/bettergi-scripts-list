/** 浏览器界面共用的 DOM、下载与剪贴板操作。 */

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) throw new Error('页面缺少元素 #' + id);
    return element as T;
}

export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export type DownloadHandler = (filename: string, blob: Blob) => boolean;

let downloadHandler: DownloadHandler | null = null;

/** 宿主可接管导出（例如写入曲谱库），返回 true 表示已处理，不再触发浏览器下载。 */
export function setDownloadHandler(handler: DownloadHandler | null): void {
    downloadHandler = handler;
}

export function downloadBlob(filename: string, blob: Blob): void {
    if (downloadHandler?.(filename, blob)) return;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(filename: string, text: string, type = 'application/json'): void {
    downloadBlob(filename, new Blob([text], { type: type + ';charset=utf-8' }));
}

/** 优先使用异步剪贴板；BGI 等受限 WebView 退回当前文档内选中复制。 */
export async function copyPlainText(text: string): Promise<void> {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try { await navigator.clipboard.writeText(text); return; } catch { /* 尝试页面内复制 */ }
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } finally { area.remove(); }
    if (!copied) throw new Error('当前浏览器不允许写入剪贴板');
}

/** 临时把按钮文案改为操作结果，随后恢复。 */
export function flashLabel(button: HTMLButtonElement, label: string, duration = 1800): void {
    if (!button.dataset.originalLabel) button.dataset.originalLabel = button.textContent || '';
    window.clearTimeout(Number(button.dataset.flashTimer || '0'));
    button.textContent = label;
    const timer = window.setTimeout(() => {
        button.textContent = button.dataset.originalLabel || '';
        delete button.dataset.flashTimer;
    }, duration);
    button.dataset.flashTimer = String(timer);
}
