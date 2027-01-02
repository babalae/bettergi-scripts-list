let toastTimer: number | undefined;

/** 页面底部的一次性状态提示。 */
export function showToast(message: string, error = false, duration = 2400): void {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('error', error);
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), duration);
}
