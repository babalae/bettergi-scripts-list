export interface ParsedNote {
    note: string;
    type: string | number;
    chord: boolean;
    spl: string;
}

export interface KeyboardNote {
    offset: number;
    key: string;
    time: number;
}

export type KeyboardBar = [number, ...KeyboardNote[]];

/** 与旧 parseMusicSheet 保持相同规则：按小节拆分，逐字符解析音符、时值、和弦与特殊记号。 */
export function parseMusicSheet(sheet: string): ParsedNote[] {
    const result: ParsedNote[] = [];
    for (const bar of sheet.split('|')) {
        let i = 0;
        while (i < bar.length) {
            let note = '';
            let type: string | number = '';
            let chord = false;
            let spl = 'none';
            if (bar[i] === '(') {
                chord = true;
                i += 1;
                while (i < bar.length && bar[i] !== ')') { note += bar[i]; i += 1; }
                if (i >= bar.length) throw new Error('和弦括号未闭合');
                i += 1;
            } else if (bar[i] === '@' || bar[i] === '%') {
                note = bar[i];
                i += 1;
            } else {
                note = bar[i];
                i += 1;
            }
            if (bar[i] === '[') {
                i += 1;
                let rawType = '';
                while (i < bar.length && bar[i] !== ']') { rawType += bar[i]; i += 1; }
                if (i >= bar.length) throw new Error('时值括号未闭合');
                i += 1;
                type = rawType;
            }
            if (typeof type === 'string' && type.includes('-')) {
                const index = type.indexOf('-');
                spl = type.slice(index + 1);
                type = parseInt(type.slice(0, index), 10);
            } else if (type === '^' || type === '&') {
                spl = type;
            }
            result.push({ note, type, chord, spl });
        }
    }
    return result;
}

interface GroupNode { type: string; listKey: Array<string | GroupNode>; mult?: number }

/** 与旧 keySheetSerialization 保持相同规则，生成按小节分组的键盘谱音符。 */
export function keySheetSerialization(stringSheet: string): KeyboardBar[] {
    const isLeftBrackets = (char: string) => char.length === 1 && /[\(\[\{]/.test(char);
    const isRightBrackets = (char: string) => char.length === 1 && /[\)\]\}]/.test(char);
    class GroupProcess {
        stack: GroupNode[] = [{ type: 'ROOT', listKey: [] }];
        current: GroupNode = this.stack[0];
        push(char: string): this {
            if (isLeftBrackets(char)) {
                const group: GroupNode = { type: char, listKey: [] };
                this.current.listKey.push(group);
                this.stack.push(group);
                this.current = group;
            } else if (isRightBrackets(char)) {
                if (this.stack.length > 1) {
                    this.stack.pop();
                    this.current = this.stack[this.stack.length - 1];
                }
            } else if (char !== '-') {
                this.current.listKey.push(char);
            }
            return this;
        }
        invalidMatch(): boolean { return this.stack.length === 1 && this.stack[0].listKey.length !== 0; }
        clear(): void { this.stack = [{ type: 'ROOT', listKey: [] }]; this.current = this.stack[0]; }
        genAll(): GroupNode {
            let out = this.stack[0].listKey[0];
            if (typeof out === 'string') out = { type: '{', listKey: [out] };
            out.mult = 1;
            this.clear();
            return out;
        }
    }
    const keySheetProcess = (input: string): string => input
        .replace(/\/\(([^)]+)\)/g, '{$1}')
        .replace(/\/([A-Z])/g, '{$1}')
        .replace(/ /g, '0')
        .replace(/\/\[([^\]]+)\]/g, '{[$1]}')
        .replace(/[\/>]/g, '');
    const processed = keySheetProcess(stringSheet);
    const group = new GroupProcess();
    const groups: GroupNode[] = [];
    for (let i = 0; i < processed.length; i += 1) {
        const char = processed[i];
        if (char !== '-') group.push(char);
        else groups[groups.length - 1].mult = (groups[groups.length - 1].mult ?? 1) + 1;
        if (group.invalidMatch()) groups.push(group.genAll());
    }
    interface Unfolded { beats: number; offset: number; key: string; time: number }
    const unfolded: Unfolded[] = [];
    const processGroup = (node: GroupNode, mult: number, beats: number, baseOffset: number): void => {
        let offset = baseOffset;
        if (node.type === '{') offset += 0.001;
        if (node.type === '[') {
            const unitTime = mult / node.listKey.length;
            node.listKey.forEach((item, index) => {
                const itemOffset = offset + index * unitTime;
                if (typeof item === 'string') {
                    if (item !== '0') unfolded.push({ beats, offset: itemOffset, key: item, time: unitTime });
                } else processGroup(item, unitTime, beats, itemOffset);
            });
        } else {
            node.listKey.forEach((item) => {
                if (typeof item === 'string') {
                    if (item !== '0') unfolded.push({ beats, offset, key: item, time: mult });
                } else processGroup(item, mult, beats, offset);
            });
        }
    };
    let cumulativeBeats = 0;
    for (const item of groups) {
        const beats = cumulativeBeats;
        cumulativeBeats += item.mult ?? 1;
        processGroup(item, item.mult ?? 1, beats, 0);
    }
    const buckets: Record<string, Unfolded[]> = {};
    for (const note of unfolded) (buckets[note.key] ??= []).push({ ...note });
    const merged: Unfolded[] = [];
    for (const bucket of Object.values(buckets)) {
        bucket.sort((a, b) => (a.beats + a.offset) - (b.beats + b.offset));
        let i = 0;
        while (i < bucket.length - 1) {
            const current = bucket[i];
            const next = bucket[i + 1];
            if (Math.abs((current.beats + current.time) - (next.beats + next.offset)) < 0.01) {
                current.time += next.time;
                bucket.splice(i + 1, 1);
            } else i += 1;
        }
        merged.push(...bucket);
    }
    merged.sort((a, b) => a.beats !== b.beats ? a.beats - b.beats : a.offset - b.offset);
    const wholeBeats = Math.floor(merged[merged.length - 1].beats / 4) + 1;
    const grouped: KeyboardBar[] = [];
    for (let i = 0; i < wholeBeats; i += 1) grouped.push([4]);
    for (const note of merged) {
        grouped[Math.floor(note.beats / 4)].push({ offset: note.beats % 4 + note.offset, key: note.key, time: note.time });
    }
    return grouped;
}
