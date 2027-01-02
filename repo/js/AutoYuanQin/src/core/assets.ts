export const SCORE_DIR = 'assets/score_file/';
export const SETTINGS_PATH = 'settings.json';
export const OPERATION_SNAPSHOT_PATH = 'assets/operation-snapshot.json';
export const HOST_PANEL_PAGE = 'assets/index.html';
export const HOST_PANEL_ID = 'auto-yuan-qin-panel';

export function recognitionImage(name: 'setting.png' | 'slide_bar_main_up.png' | 'slide_bar_main_down.png'): string {
    return `assets/images/recognition/${name}`;
}

export function instrumentImage(name: string): string {
    return `assets/images/instruments/${name}.png`;
}
