import { resolveLibraryName } from '../../app/playback-settings.ts';
import type { CatalogEntry, Payload, ScoreField } from './host-model.ts';

const FIELD_LABELS: Record<string, string> = {
    name: '曲名', author: '作者', instrument: '推荐乐器', description: '描述',
    time_signature: '拍号', composer: '作曲', arranger: '编曲', bpm: 'BPM',
    type: '曲谱类型', ticks: '每拍 tick 数',
};

export function formatDuration(ms: number): string {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const total = Math.floor(ms / 1000);
    return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

function trackTitle(name: string, entry: CatalogEntry): string {
    const title = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (title && title !== '未知曲名') return title;
    return name.replace(/ - [0-9A-Za-z]{8}$/, '');
}

function trackField(field: ScoreField): HTMLElement {
    const item = document.createElement('div');
    item.className = 'track-field';
    if (field.value.length > 28 || field.value.includes('\n')) item.classList.add('wide');
    const label = document.createElement('span');
    label.className = 'track-field-label';
    const localized = FIELD_LABELS[field.key];
    if (localized) {
        const title = document.createElement('span');
        title.textContent = localized;
        const code = document.createElement('code');
        code.textContent = field.key;
        label.append(title, code);
    } else {
        label.textContent = field.key;
    }
    const value = document.createElement('span');
    value.className = 'track-field-value';
    value.textContent = field.value;
    item.append(label, value);
    return item;
}

/** 右侧曲目详情：只展示宿主传来的元数据，不在页面里解析曲谱正文。 */
export function renderTrackInfo(host: HTMLElement, payload: Payload): void {
    host.replaceChildren();
    const wrapper = document.createElement('div');
    wrapper.className = 'track-summary';
    const selected = typeof payload.settings.music_selector === 'string' ? payload.settings.music_selector : '';
    const key = resolveLibraryName(selected, payload.tracks);
    const entry = key ? payload.catalog[key] : undefined;
    if (!key || !entry) {
        const empty = document.createElement('div');
        empty.className = 'track-summary-empty';
        empty.textContent = selected ? `未在曲库中找到“${selected}”，请重新选择乐曲` : '尚未选择乐曲，在左侧列表选择后会显示完整信息';
        wrapper.append(empty);
        host.append(wrapper);
        return;
    }
    const heading = document.createElement('div');
    heading.className = 'track-summary-head';
    const label = document.createElement('span');
    label.className = 'track-summary-label';
    label.textContent = '当前乐曲';
    const title = document.createElement('h3');
    title.className = 'track-summary-name';
    title.textContent = trackTitle(key, entry);
    const duration = document.createElement('span');
    duration.className = 'track-summary-duration';
    duration.textContent = `预期时长 ${formatDuration(entry.duration || 0) || '—'}`;
    heading.append(label, title, duration);
    const fields = document.createElement('div');
    fields.className = 'track-fields';
    for (const field of entry.fields) fields.append(trackField(field));
    wrapper.append(heading, fields);
    host.append(wrapper);
}

function libraryInstruments(catalog: Record<string, CatalogEntry>): string[] {
    const names = new Set<string>();
    for (const entry of Object.values(catalog)) for (const name of entry.instruments) names.add(name);
    return [...names];
}

/** 左侧曲库：搜索、乐器筛选和选中项高亮都由当前 payload 重新绘制。 */
let lastSearchKeyword = '';
let lastInstrumentFilter = '';

export function renderMusicPicker(host: HTMLElement, payload: Payload, onSelect: (name: string) => void): void {
    host.replaceChildren();
    const title = document.createElement('div');
    title.className = 'picker-title';
    title.textContent = '选择乐曲';
    host.append(title);

    const selected = typeof payload.settings.music_selector === 'string' ? payload.settings.music_selector : '';
    const selectedKey = resolveLibraryName(selected, payload.tracks) || selected;

    const row = document.createElement('div');
    row.className = 'music-picker';
    const search = document.createElement('input');
    search.placeholder = '按曲名搜索';
    search.id = 'musicSearch';
    search.value = lastSearchKeyword;
    const filter = document.createElement('select');
    filter.id = 'instrumentFilter';
    const all = document.createElement('option');
    all.value = '';
    all.textContent = '全部乐器';
    filter.append(all);
    for (const name of libraryInstruments(payload.catalog)) {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        filter.append(option);
    }
    if (lastInstrumentFilter && !Array.from(filter.options).some((option) => option.value === lastInstrumentFilter)) lastInstrumentFilter = '';
    filter.value = lastInstrumentFilter;
    row.append(search, filter);
    host.append(row);

    const list = document.createElement('div');
    list.className = 'music-list';
    list.id = 'musicList';
    const draw = (): void => {
        list.replaceChildren();
        const keyword = search.value.trim().toLowerCase();
        const instrument = filter.value;
        for (const name of payload.tracks) {
            const entry = payload.catalog[name];
            if (keyword && !name.toLowerCase().includes(keyword)) continue;
            if (instrument && !(entry?.instruments || []).includes(instrument)) continue;
            const item = document.createElement('div');
            item.className = 'music-item' + (name === selectedKey ? ' selected' : '');
            const label = document.createElement('span');
            label.textContent = name;
            const meta = document.createElement('span');
            meta.className = 'meta';
            meta.textContent = [formatDuration(entry?.duration || 0), (entry?.instruments || []).join('、')].filter(Boolean).join(' · ');
            item.append(label, meta);
            item.addEventListener('click', () => onSelect(name));
            list.append(item);
        }
        if (!list.childElementCount) {
            const empty = document.createElement('div');
            empty.className = 'hint';
            empty.style.padding = '12px';
            empty.textContent = '没有匹配的乐曲';
            list.append(empty);
        }
    };
    search.addEventListener('input', () => { lastSearchKeyword = search.value; draw(); });
    filter.addEventListener('change', () => { lastInstrumentFilter = filter.value; draw(); });
    host.append(list);
    draw();
}
