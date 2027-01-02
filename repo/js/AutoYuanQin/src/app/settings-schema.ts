import { INSTRUMENT_NAMES } from '../domain/instruments/profile.ts';

export interface FieldSchema {
    name: string;
    type: 'input-text' | 'select' | 'checkbox' | 'hotkey' | 'hidden';
    label: string;
    default?: string | boolean;
    options?: string[];
}

/** 游戏内面板字段定义；面板据此生成表单、快捷键录入控件和默认值。 */
export const SETTINGS_SCHEMA: FieldSchema[] = [
    { name: 'music_start', type: 'input-text', label: '定时启动时间（示例 19:19:10 默认：不启用）' },
    { name: 'pause_hotkey', type: 'hotkey', label: '暂停/继续快捷键（点击后按键录入）', default: 'F8' },
    { name: 'type_select', type: 'select', label: '播放模式（默认：单曲单次执行）', options: ['单曲单次执行', '单曲循环', '队列单次执行', '队列循环'] },
    { name: 'instrument', type: 'select', label: '选择乐器（默认按曲谱推荐）', options: INSTRUMENT_NAMES },
    { name: 'music_selector', type: 'hidden', label: '选择的乐曲', options: [] },
    { name: 'auto_switch', type: 'checkbox', label: '演奏前自动更换推荐乐器', default: true },
    { name: 'disable_chord_keys', type: 'checkbox', label: '禁用和弦键（全部改用单音键，仍自动移调；与锁定八度互斥）', default: false },
    { name: 'lock_octave', type: 'checkbox', label: '锁定八度（不整体移调，和弦键仅在原八度发声；与禁用和弦键互斥）', default: false },
    { name: 'migrate_legacy_scores', type: 'checkbox', label: '读取旧版乐谱时自动迁移并写回新版（旧 yuanqin→staff、旧 midi→新版 midi；默认：禁用）', default: false },
    { name: 'music_queue', type: 'input-text', label: '队列执行（输入曲名或文件名，空格隔开，不填默认不启用）' },
    { name: 'music_interval', type: 'input-text', label: '队列内间隔时间（单位：s, 队列模式中有效）' },
    { name: 'music_repeat', type: 'input-text', label: '循环执行次数（值为0时无限循环 默认：1）' },
    { name: 'repeat_interval', type: 'input-text', label: '循环间隔时间（单位：s, 循环模式中生效，默认：0s）' },
    { name: 'debug_mode', type: 'select', label: '调试模式（默认：禁用）', options: ['禁用', '启用'] },
    { name: 'random_rhythm_offset', type: 'input-text', label: '随机节奏偏移（示例 0.05 10）', default: '0.05 10' },
];
