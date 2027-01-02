export interface Storage {
    readText(path: string): string;
    writeText(path: string, content: string): boolean;
    readPathSync(dir: string): string[];
    isFolder(path: string): boolean;
    isExists(path: string): boolean;
    renamePath(oldPath: string, newPath: string): boolean;
    readImageMatSync(path: string): Mat;
}

export function createHostStorage(): Storage {
    return {
        readText: (path) => file.readTextSync(path),
        writeText: (path, content) => file.writeTextSync(path, content, false),
        readPathSync: (dir) => Array.from(file.readPathSync(dir)),
        isFolder: (path) => file.isFolder(path),
        isExists: (path) => file.isExists(path),
        renamePath: (oldPath, newPath) => file.renamePathSync(oldPath, newPath),
        readImageMatSync: (path) => file.readImageMatSync(path),
    };
}

export function hostSleep(ms: number): Promise<void> {
    const value = Number(ms);
    const milliseconds = Number.isFinite(value) ? (value > 0 ? Math.max(1, Math.round(value)) : 0) : 0;
    return Promise.resolve(sleep(milliseconds));
}

/** 演奏调度使用的单调时钟；宿主不提供 performance 时退回系统时间。 */
export function monotonicNow(): number {
    return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
