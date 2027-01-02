/** 两条曲谱路径共同产出的按键序列数据，不包含调度实现。 */
export interface KeyEvent {
    atMs: number;
    kind: 'down' | 'up';
    key: string;
}

export interface KeySequence {
    events: KeyEvent[];
    durationMs: number;
}
