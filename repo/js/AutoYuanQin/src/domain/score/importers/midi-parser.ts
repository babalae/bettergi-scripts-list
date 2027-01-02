/** 标准 MIDI 文件字节解析器；只产出事件，不负责曲谱转换。 */
export interface RawMidiNoteOn { channel: number; noteNumber: number; velocity: number }
export interface RawMidiNoteOff { channel: number; noteNumber: number }
export interface RawMidiEvent {
    delta: number;
    absTime: number;
    meta?: boolean;
    type?: number;
    data?: Uint8Array;
    trackName?: string;
    tempo?: number;
    numerator?: number;
    denominator?: number;
    clocks?: number;
    notated32?: number;
    noteOn?: RawMidiNoteOn;
    noteOff?: RawMidiNoteOff;
}
export interface ParsedMidiTrack { events: RawMidiEvent[] }
export interface ParsedMidi { header: { format: number; trackCount: number; ticksPerBeat: number }; tracks: ParsedMidiTrack[] }

/** 解析标准 MIDI 文件字节，保留轨道内绝对 tick、音符、速度和拍号事件。 */
export function parseMidiFile(data: Uint8Array): ParsedMidi {
    let p = 0;
    const ensure = (count: number): void => { if (count < 0 || p + count > data.length) throw new Error('MIDI 文件意外结束'); };
    const read8 = (): number => { ensure(1); return data[p++]; };
    const read16 = (): number => { ensure(2); const n = (data[p] << 8) | data[p + 1]; p += 2; return n; };
    const read32 = (): number => { ensure(4); const n = ((data[p] << 24) | (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3]) >>> 0; p += 4; return n; };
    const readVar = (): number => {
        let result = 0;
        for (let i = 0; i < 4; i += 1) {
            const b = read8();
            result = (result << 7) | (b & 0x7F);
            if ((b & 0x80) === 0) return result;
        }
        throw new Error('非法 MIDI 可变长度数值');
    };
    const tag = (): number => read32();
    if (tag() !== 0x4D546864) throw new Error('Invalid MIDI header (MThd)');
    const headerSize = read32();
    if (headerSize < 6) throw new Error('Incomplete header');
    ensure(headerSize - 6);
    const format = read16();
    const trackCount = read16();
    const timeDivision = read16();
    if ((timeDivision & 0x8000) !== 0) throw new Error('不支持 SMPTE 时间制的 MIDI 文件，请先转换为 PPQN 格式');
    if (timeDivision === 0) throw new Error('非法 MIDI 时间分割：每拍 tick 数不能为 0');
    const ticksPerBeat = timeDivision;
    p = 8 + headerSize;
    const tracks: ParsedMidiTrack[] = [];
    for (let t = 0; t < trackCount; t += 1) {
        if (tag() !== 0x4D54726B) throw new Error('Invalid track header (MTrk)');
        const trackLen = read32();
        const trackEnd = p + trackLen;
        if (trackEnd > data.length) throw new Error('MIDI 轨道数据不完整');
        const events: RawMidiEvent[] = [];
        let absTime = 0;
        let runningStatus: number | null = null;
        while (p < trackEnd) {
            const delta = readVar();
            absTime += delta;
            const event: RawMidiEvent = { delta, absTime };
            let status = read8();
            if (status < 0x80) {
                if (runningStatus === null) throw new Error('MIDI 缺少运行状态');
                status = runningStatus;
                p -= 1;
            } else if (status >= 0x80 && status <= 0xEF) {
                runningStatus = status;
            } else if (status === 0xF0 || status === 0xF7 || status === 0xFF) {
                runningStatus = null;
            }
            if (status === 0xFF) {
                const metaType = read8();
                const len = readVar();
                ensure(len);
                const metaData = data.subarray(p, p + len);
                p += len;
                event.meta = true;
                event.type = metaType;
                event.data = metaData;
                if (metaType === 0x03) event.trackName = new TextDecoder().decode(metaData);
                else if (metaType === 0x51) {
                    if (len < 3) throw new Error('非法 MIDI 速度事件');
                    event.tempo = (metaData[0] << 16) | (metaData[1] << 8) | metaData[2];
                } else if (metaType === 0x58) {
                    if (len < 2) throw new Error('非法 MIDI 拍号事件');
                    event.numerator = metaData[0];
                    event.denominator = 1 << metaData[1];
                    event.clocks = metaData[2];
                    event.notated32 = metaData[3];
                }
            } else if (status === 0xF0 || status === 0xF7) {
                const len = readVar();
                ensure(len);
                p += len;
            } else {
                const type = status & 0xF0;
                const channel = status & 0x0F;
                if (type === 0x80) {
                    event.noteOff = { channel, noteNumber: read8() };
                    read8();
                } else if (type === 0x90) {
                    const noteNumber = read8();
                    const velocity = read8();
                    event.noteOn = { channel, noteNumber, velocity };
                    if (velocity === 0) event.noteOff = { channel, noteNumber };
                } else if (type === 0xA0 || type === 0xB0 || type === 0xE0) {
                    read8(); read8();
                } else if (type === 0xC0 || type === 0xD0) {
                    read8();
                } else if (status === 0xF1 || status === 0xF3) {
                    read8();
                } else if (status === 0xF2) {
                    read8(); read8();
                } else if (status < 0xF0) {
                    event.meta = true;
                    event.type = 0x99;
                } else if (status !== 0xF6 && status < 0xF8) {
                    throw new Error('不支持的 MIDI 系统事件');
                }
            }
            events.push(event);
        }
        if (p !== trackEnd) throw new Error('MIDI 轨道长度不匹配');
        tracks.push({ events });
    }
    return { header: { format, trackCount, ticksPerBeat }, tracks };
}
