/** 应用层播放会话与曲单队列；按键动作通过 PlaybackIO 注入。 */
import type { KeySequence } from '../domain/score/model/key-sequence.ts';

export interface PlaybackIO {
    sleep(ms: number): Promise<void>;
    keyDown(key: string): void;
    keyUp(key: string): void;
    keyPress?(key: string): void;
    now(): number;
    random(): number;
}

export function randomRhythmOffset(duration: number, debug: boolean, config: string, random: () => number): number {
    if (!debug) return duration;
    const parts = config.split(/\s+/).filter(Boolean);
    if (parts.length < 2) return duration;
    const probability = Number.parseFloat(parts[0]);
    const rangePercent = Number.parseFloat(parts[1]);
    if (!Number.isFinite(probability) || !Number.isFinite(rangePercent) || probability < 0 || probability > 1 || rangePercent < 0) return duration;
    if (random() >= probability) return duration;
    const factor = (random() * 2 - 1) * (rangePercent / 100);
    const next = Math.round(duration * (1 + factor));
    return next >= 40 ? next : duration;
}

export interface SessionOptions {
    debug?: boolean;
    randomRhythmConfig?: string;
}

export class PlaybackSession {
    private stopped = false;
    private paused = false;
    private pausedAt: number | null = null;
    private pausedTotal = 0;
    private held = new Set<string>();
    private down = new Set<string>();
    private readonly io: PlaybackIO;

    constructor(io: PlaybackIO) { this.io = io; }
    get isPlaying(): boolean { return !this.stopped; }
    get isPaused(): boolean { return this.paused; }

    pause(): void {
        if (this.paused || this.stopped) return;
        this.paused = true;
        this.pausedAt = this.io.now();
        this.releasePhysical();
    }

    resume(): void {
        if (!this.paused || this.stopped) return;
        if (this.pausedAt !== null) {
            this.pausedTotal += Math.max(0, this.io.now() - this.pausedAt);
            this.pausedAt = null;
        }
        this.paused = false;
        for (const key of this.held) this.pressPhysical(key);
    }

    stop(): void {
        this.stopped = true;
        this.releasePhysical();
    }

    releaseAll(): void {
        this.held.clear();
        this.releasePhysical();
    }

    /** 队列/循环间隔等待：暂停期间冻结，停止后立即返回。 */
    async wait(ms: number): Promise<void> {
        if (this.stopped || ms <= 0) return;
        await this.waitUntilActive(this.activeNow() + ms);
    }

    private pressPhysical(key: string): void {
        if (this.down.has(key)) return;
        this.down.add(key);
        this.io.keyDown(key);
    }

    private releasePhysical(key?: string): void {
        if (key === undefined) {
            for (const held of this.down) this.io.keyUp(held);
            this.down.clear();
            return;
        }
        if (!this.down.delete(key)) return;
        this.io.keyUp(key);
    }

    /** 暂停期间冻结的活动时间，避免暂停把后续音符的截止时间直接吃掉。 */
    private activeNow(): number {
        if (this.paused && this.pausedAt !== null) return this.pausedAt - this.pausedTotal;
        return this.io.now() - this.pausedTotal;
    }

    /** 每次等待后按活动时间重新计算还差多少，不使用固定切片递减，避免系统误差逐次累积。 */
    private async waitUntilActive(target: number): Promise<void> {
        while (!this.stopped) {
            if (this.paused) {
                await this.io.sleep(20);
                continue;
            }
            const remaining = target - this.activeNow();
            if (remaining <= 0) return;
            await this.io.sleep(Math.min(remaining, 100));
        }
    }

    async play(plan: KeySequence, options: SessionOptions = {}): Promise<'finished' | 'stopped'> {
        this.held.clear();
        this.releasePhysical();
        const startedAt = this.activeNow();
        let elapsed = 0;
        let previous = 0;
        const debug = options.debug === true;
        const config = options.randomRhythmConfig ?? '0.05 10';
        let outcome: 'finished' | 'stopped' = 'finished';
        try {
            for (const event of plan.events) {
                if (this.stopped) break;
                const delta = Math.max(0, event.atMs - previous);
                previous = Math.max(previous, event.atMs);
                const wait = randomRhythmOffset(delta, debug, config, () => this.io.random());
                elapsed += wait;
                await this.waitUntilActive(startedAt + elapsed);
                if (this.stopped) break;
                if (this.io.keyPress && this.io.random() < 0.5) this.io.keyPress('I');
                const key = event.key;
                if (event.kind === 'down') {
                    if (!this.held.has(key)) {
                        this.held.add(key);
                        if (!this.paused) this.pressPhysical(key);
                    }
                } else if (this.held.has(key)) {
                    this.held.delete(key);
                    this.releasePhysical(key);
                }
            }
            if (!this.stopped) await this.waitUntilActive(startedAt + Math.max(plan.durationMs, elapsed));
            if (this.stopped) outcome = 'stopped';
        } finally {
            this.releaseAll();
        }
        return outcome;
    }
}

export interface PlaybackQueueOptions {
    repeatTimes: number;
    alwaysRepeat: boolean;
    queueIntervalMs: number;
    repeatIntervalMs: number;
}

/** 运行曲单队列和循环；只在还有下一首/下一轮时等待，并让间隔随会话暂停。 */
export async function runPlaybackQueue(
    session: PlaybackSession,
    songCount: number,
    playSong: (index: number) => Promise<void>,
    options: PlaybackQueueOptions,
): Promise<void> {
    if (songCount <= 0) return;
    let remaining = options.repeatTimes;
    while (session.isPlaying) {
        for (let index = 0; index < songCount; index += 1) {
            if (!session.isPlaying) return;
            await playSong(index);
            if (!session.isPlaying) return;
            if (index < songCount - 1 && options.queueIntervalMs > 0) await session.wait(options.queueIntervalMs);
        }
        if (!session.isPlaying) return;
        if (!options.alwaysRepeat) {
            remaining -= 1;
            if (remaining <= 0) return;
        }
        if (options.repeatIntervalMs > 0) await session.wait(options.repeatIntervalMs);
    }
}
