import { initThemePicker } from '../shared/theme.ts';
import { initInlineToolShell } from '../tools/tool-mount.ts';

initThemePicker();
initInlineToolShell({
    container: document.getElementById('toolHost') as HTMLElement,
    buttons: Array.from(document.querySelectorAll<HTMLButtonElement>('#toolTabs .tab')),
});
document.documentElement.dataset.ready = 'true';
