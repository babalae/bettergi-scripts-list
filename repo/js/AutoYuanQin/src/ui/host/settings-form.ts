import type { FieldSchema } from '../../app/settings-schema.ts';
import { normalizePauseHotkey } from '../../app/playback-settings.ts';
import { INSTRUMENT_NAMES } from '../../domain/instruments/profile.ts';
import { showToast } from '../shared/toast.ts';

const NAMED_KEYS = new Set(['Backspace', 'Tab', 'Enter', 'Space', 'PageUp', 'PageDown', 'End', 'Home',
    'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Insert', 'Delete', 'Semicolon', 'Equal',
    'Comma', 'Minus', 'Period', 'Slash', 'Backquote', 'BracketLeft', 'Backslash', 'BracketRight', 'Quote']);

function hotkeyMainKey(event: KeyboardEvent): string | null {
    const code = event.code;
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^F(?:[1-9]|1[0-2])$/.test(code)) return code;
    return NAMED_KEYS.has(code) ? code : null;
}

type FieldValue = unknown;
type ChangeField = (name: string, value: FieldValue) => void;

function checkboxControl(field: FieldSchema, value: FieldValue, onChange: ChangeField): HTMLElement {
    const switchBox = document.createElement('div');
    switchBox.className = 'switch';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = field.name;
    input.checked = value === undefined ? field.default === true : value === true;
    const text = document.createElement('span');
    const syncText = (): void => { text.textContent = input.checked ? '已启用' : '已禁用'; };
    syncText();
    input.addEventListener('change', () => { syncText(); onChange(field.name, input.checked); });
    switchBox.append(input, text);
    return switchBox;
}

function selectControl(field: FieldSchema, value: FieldValue, onChange: ChangeField): HTMLElement {
    const select = document.createElement('select');
    select.id = field.name;
    const options = field.name === 'instrument' ? ['', ...(field.options || INSTRUMENT_NAMES)] : (field.options || []);
    for (const option of options) {
        const element = document.createElement('option');
        element.value = option;
        element.textContent = option === '' ? '按曲谱推荐' : option;
        select.append(element);
    }
    select.value = typeof value === 'string' ? value : (options[0] || '');
    select.addEventListener('change', () => onChange(field.name, select.value));
    return select;
}

function hotkeyControl(field: FieldSchema, value: FieldValue, onChange: ChangeField): HTMLElement {
    const input = document.createElement('input');
    input.type = 'text';
    input.id = field.name;
    input.readOnly = true;
    input.placeholder = '点击后按下快捷键，例如 F8 或 Ctrl+Shift+P';
    input.value = typeof value === 'string' ? value : (typeof field.default === 'string' ? field.default : 'F8');
    input.addEventListener('click', () => input.focus());
    input.addEventListener('keydown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return;
        if (event.metaKey) { showToast('不支持 Meta/Command 键', true); return; }
        const mainKey = hotkeyMainKey(event);
        if (!mainKey) { showToast('不支持的快捷键', true); return; }
        if (/^[A-Z]$/.test(mainKey) && !event.ctrlKey && !event.altKey && !event.shiftKey) {
            showToast('单独字母键容易误触发，请加 Ctrl、Alt 或 Shift', true);
            return;
        }
        const parts: string[] = [];
        if (event.ctrlKey) parts.push('Ctrl');
        if (event.altKey) parts.push('Alt');
        if (event.shiftKey) parts.push('Shift');
        parts.push(mainKey);
        const raw = parts.join('+');
        const normalized = normalizePauseHotkey(raw);
        if (normalized === 'F8' && raw !== 'F8') { showToast('不支持的快捷键', true); return; }
        input.value = normalized;
        onChange(field.name, normalized);
    });
    return input;
}

function textControl(field: FieldSchema, value: FieldValue, onChange: ChangeField): HTMLElement {
    const input = document.createElement('input');
    input.type = 'text';
    input.id = field.name;
    input.value = typeof value === 'string' ? value : '';
    input.addEventListener('input', () => onChange(field.name, input.value));
    return input;
}

/** 把宿主配置 schema 的一项渲染成对应输入控件。 */
export function renderSettingField(field: FieldSchema, value: FieldValue, onChange: ChangeField): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'field' + (field.name === 'music_queue' ? ' wide' : '');
    const label = document.createElement('label');
    label.textContent = field.label;
    wrapper.append(label);
    if (field.type === 'checkbox') wrapper.append(checkboxControl(field, value, onChange));
    else if (field.type === 'select' || field.name === 'instrument') wrapper.append(selectControl(field, value, onChange));
    else if (field.type === 'hotkey') wrapper.append(hotkeyControl(field, value, onChange));
    else wrapper.append(textControl(field, value, onChange));
    return wrapper;
}
