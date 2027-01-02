import type { InstrumentData, InstrumentKeyData } from './types.ts';

const naturalHigh: InstrumentKeyData[] = [
    { key: 'Q', pitches: [72] }, { key: 'W', pitches: [74] }, { key: 'E', pitches: [76] },
    { key: 'R', pitches: [77] }, { key: 'T', pitches: [79] }, { key: 'Y', pitches: [81] },
    { key: 'U', pitches: [83] },
];
const naturalMiddle: InstrumentKeyData[] = [
    { key: 'A', pitches: [60] }, { key: 'S', pitches: [62] }, { key: 'D', pitches: [64] },
    { key: 'F', pitches: [65] }, { key: 'G', pitches: [67] }, { key: 'H', pitches: [69] },
    { key: 'J', pitches: [71] },
];
const naturalLow: InstrumentKeyData[] = [
    { key: 'Z', pitches: [48] }, { key: 'X', pitches: [50] }, { key: 'C', pitches: [52] },
    { key: 'V', pitches: [53] }, { key: 'B', pitches: [55] }, { key: 'N', pitches: [57] },
    { key: 'M', pitches: [59] },
];
const naturalRows = [
    { label: '高音', keys: naturalHigh },
    { label: '中音', keys: naturalMiddle },
    { label: '低音', keys: naturalLow },
];
const chordRow: InstrumentKeyData[] = [
    { key: 'Q', pitches: [48, 52, 55], chord: true, label: 'C' },
    { key: 'W', pitches: [50, 53, 57], chord: true, label: 'Dm' },
    { key: 'E', pitches: [52, 55, 59], chord: true, label: 'Em' },
    { key: 'R', pitches: [53, 57, 60], chord: true, label: 'F' },
    { key: 'T', pitches: [55, 59, 62], chord: true, label: 'G' },
    { key: 'Y', pitches: [57, 60, 64], chord: true, label: 'Am' },
    { key: 'U', pitches: [59, 62, 65], chord: true, label: 'Bdim' },
];
const hornHigh: InstrumentKeyData[] = [
    { key: 'Q', pitches: [60] }, { key: 'W', pitches: [62] }, { key: 'E', pitches: [64] },
    { key: 'R', pitches: [65] }, { key: 'T', pitches: [67] }, { key: 'Y', pitches: [69] },
    { key: 'U', pitches: [71] },
];
const hornLow: InstrumentKeyData[] = [
    { key: 'A', pitches: [48] }, { key: 'S', pitches: [50] }, { key: 'D', pitches: [52] },
    { key: 'F', pitches: [53] }, { key: 'G', pitches: [55] }, { key: 'H', pitches: [57] },
    { key: 'J', pitches: [59] },
];
const hornRows = [
    { label: '高音谱号', keys: hornHigh },
    { label: '低音谱号', keys: hornLow },
];
const chordLyreRows = [
    { label: '和弦', keys: chordRow },
    { label: '中音', keys: naturalMiddle },
    { label: '低音', keys: naturalLow },
];

export const INSTRUMENT_DATA: InstrumentData[] = [
    { id: 'windsong-lyre', name: '风物之诗琴', aliases: ['风物诗琴'], kind: 'pitched', rows: naturalRows },
    { id: 'floral-zither', name: '镜花之琴', kind: 'pitched', rows: naturalRows },
    { id: 'harmony-clavier', name: '谐律键琴', kind: 'pitched', rows: naturalRows },
    { id: 'sprightly-lyre', name: '跃律琴', kind: 'pitched', rows: naturalRows },
    {
        id: 'vintage-lyre', name: '老旧的诗琴', kind: 'pitched', rows: [
            {
                label: '高音', keys: [
                    { key: 'Q', pitches: [72] }, { key: 'W', pitches: [73] }, { key: 'E', pitches: [75] },
                    { key: 'R', pitches: [77] }, { key: 'T', pitches: [79] }, { key: 'Y', pitches: [80] },
                    { key: 'U', pitches: [82] },
                ]
            },
            {
                label: '中音', keys: [
                    { key: 'A', pitches: [60] }, { key: 'S', pitches: [62] }, { key: 'D', pitches: [63] },
                    { key: 'F', pitches: [65] }, { key: 'G', pitches: [67] }, { key: 'H', pitches: [69] },
                    { key: 'J', pitches: [70] },
                ]
            },
            {
                label: '低音', keys: [
                    { key: 'Z', pitches: [48] }, { key: 'X', pitches: [50] }, { key: 'C', pitches: [51] },
                    { key: 'V', pitches: [53] }, { key: 'B', pitches: [55] }, { key: 'N', pitches: [57] },
                    { key: 'M', pitches: [58] },
                ]
            },
        ]
    },
    { id: 'evening-horn', name: '晚风圆号', kind: 'pitched', rows: hornRows },
    { id: 'yuco-lyre', name: '悠可琴', kind: 'pitched', rows: chordLyreRows },
    { id: 'lingering-echo', name: '余音', kind: 'pitched', rows: chordLyreRows },
    {
        id: 'festive-drum', name: '荒泷·盛世豪鼓', kind: 'percussion', rows: [
            {
                label: '鼓', keys: [
                    { key: 'S', pitches: [], voice: 'don' }, { key: 'A', pitches: [], voice: 'ka' },
                ]
            },
        ]
    },
    {
        id: 'banquet-drum', name: '绮筵之鼓', kind: 'percussion', rows: [
            {
                label: '鼓', keys: [
                    { key: 'A', pitches: [], voice: 'ka' }, { key: 'S', pitches: [], voice: 'don' },
                    { key: 'K', pitches: [], voice: 'don-2' }, { key: 'L', pitches: [], voice: 'ka-2' },
                ]
            },
        ]
    },
    {
        id: 'juju-drum', name: '聚聚鼓', kind: 'percussion', rows: [
            {
                label: '上排', keys: [
                    { key: 'Q', pitches: [], voice: 'bass' }, { key: 'W', pitches: [], voice: 'snare' },
                    { key: 'I', pitches: [], voice: 'hi-hat' }, { key: 'O', pitches: [], voice: 'triplet' },
                ]
            },
            {
                label: '下排', keys: [
                    { key: 'A', pitches: [], voice: 'bass-2' }, { key: 'S', pitches: [], voice: 'snare-2' },
                    { key: 'K', pitches: [], voice: 'hi-hat-2' }, { key: 'L', pitches: [], voice: 'triplet-2' },
                ]
            },
        ]
    },
];
