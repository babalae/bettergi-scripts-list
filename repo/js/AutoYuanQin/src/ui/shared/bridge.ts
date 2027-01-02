/** BetterGI 0.69.0 的 htmlMask.request resolve 的是 { url, data, requestId } 消息信封；同时兼容原始响应。 */
export interface PageHtmlMask {
    request(url: string, data?: unknown): Promise<unknown>;
    onMessage?: (message: unknown) => void;
}

export interface PageWindow extends Window {
    htmlMask?: PageHtmlMask;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function unwrapBridgeMessage(value: unknown): unknown {
    let current = value;
    for (let i = 0; i < 4; i += 1) {
        if (typeof current === 'string') {
            try { current = JSON.parse(current) as unknown; continue; } catch { return current; }
        }
        if (!isRecord(current) || !Object.prototype.hasOwnProperty.call(current, 'data')) break;
        const keys = Object.keys(current);
        const isRequestEnvelope = typeof current.requestId === 'string' && typeof current.url === 'string';
        if (isRequestEnvelope || keys.length === 1 || keys.every((key) => ['data', 'status', 'statusCode', 'headers'].includes(key))) {
            current = current.data;
            continue;
        }
        break;
    }
    return current;
}

export const pageWindow = (typeof window === 'undefined' ? {} : window) as unknown as PageWindow;

export async function requestFrom(bridge: PageHtmlMask | undefined, url: string, data?: unknown): Promise<unknown> {
    if (!bridge) throw new Error('当前环境不支持 HTML 配置面板');
    let value = unwrapBridgeMessage(await bridge.request(url, data));
    if (typeof value === 'string') {
        try { value = JSON.parse(value) as unknown; } catch { return value; }
    }
    return value;
}

export function request(url: string, data?: unknown): Promise<unknown> {
    return requestFrom(pageWindow.htmlMask, url, data);
}
