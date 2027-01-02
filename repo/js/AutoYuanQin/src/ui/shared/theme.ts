const STORAGE_KEY = 'yuanqin-html-theme';
const THEMES = ['浅蓝', '粉红', '深灰', '绿色'] as const;
type Theme = typeof THEMES[number];

function isTheme(value: string): value is Theme {
    return (THEMES as readonly string[]).includes(value);
}

export function applyTheme(theme: string): void {
    document.documentElement.dataset.theme = isTheme(theme) ? theme : '浅蓝';
}

/** 四色主题只影响当前页面，偏好保存在浏览器本地。 */
export function initThemePicker(): void {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="htmlTheme"]'));
    let saved = '浅蓝';
    try { saved = window.localStorage.getItem(STORAGE_KEY) || saved; } catch { /* 仅显示偏好 */ }
    applyTheme(saved);
    for (const input of inputs) {
        input.checked = input.value === document.documentElement.dataset.theme;
        input.addEventListener('change', () => {
            if (!input.checked) return;
            applyTheme(input.value);
            try { window.localStorage.setItem(STORAGE_KEY, input.value); } catch { /* 仅显示偏好 */ }
        });
    }
}
