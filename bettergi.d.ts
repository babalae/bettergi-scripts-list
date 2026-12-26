// ==================== 基础与 OpenCV 互操作类型 ====================

/** [x, y] 二元组（C# ValueTuple<double,double> → JS 数组/thenable 可解构值） */
type JsPoint = [number, number] | { Item1: number; Item2: number };
/** .NET Dictionary<string,int> 映射到 JS 后可按普通属性访问。 */
type NumberDictionary = { [key: string]: number };
/** .NET Dictionary<string,string> 映射。 */
type StringDictionary = { [key: string]: string };

/** 提取引擎/宿主方法返回的对象键；保留给旧脚本的宽松字典类型。 */
type AnyRecord = { [key: string]: any };

/** .NET List<T> 的 ClearScript 投影：保留 JS 数组的 length/索引/push 便利，同时公开 List 的成员。 */
type DotNetList<T> = Array<T> & {
    Add(item: T): void; AddRange(items: any): void; Clear(): void; Contains(item: T): boolean;
    IndexOf(item: T): number; Remove(item: T): boolean; RemoveAt(index: number): void;
    Count: number; count: number; first(): T; First(): T;
};
/** 可接受 JS 数组或 .NET List 的输入；类实例属性赋值用。 */
type ListInput<T> = T[] | DotNetList<T>;


// ==================== 全局函数（EngineExtend.AddAllGlobalMethod） ====================

/** 使当前任务休眠指定毫秒；返回可 await 的 Task。 */
declare function sleep(millisecondsTimeout: number): Promise<void>;
/** 按下键盘按键（如 "w"、"VK_W"、"SPACE"，具体名称遵循 GlobalMethod 输入层）。 */
declare function keyDown(key: string): void;
/** 释放键盘按键。 */
declare function keyUp(key: string): void;
/** 按下后释放键盘按键。 */
declare function keyPress(key: string): void;
/** 设置本脚本上下文内模拟的游戏分辨率与 DPI（width:height 应为 16:9）；dpi 默认 1。 */
declare function setGameMetrics(width: number, height: number, dpi?: number): void;
/** 取 [width, height, dpi]（脚本上下文设置值）。 */
declare function getGameMetrics(): number[];
/** 相对当前鼠标位置移动 (x, y) 像素。 */
declare function moveMouseBy(x: number, y: number): void;
/** 移动鼠标到游戏捕获区域坐标 (x, y)。 */
declare function moveMouseTo(x: number, y: number): void;
/** 在游戏捕获区域坐标 (x, y) 点击左键。 */
declare function click(x: number, y: number): void;
declare function leftButtonClick(): void;
declare function leftButtonDown(): void;
declare function leftButtonUp(): void;
declare function rightButtonClick(): void;
declare function rightButtonDown(): void;
declare function rightButtonUp(): void;
declare function middleButtonClick(): void;
declare function middleButtonDown(): void;
declare function middleButtonUp(): void;
/** 垂直滚轮滚动，正数向上、负数向下，单位为刻度（clicks）。 */
declare function verticalScroll(scrollAmountInClicks: number): void;
/** 截取当前游戏画面。大于 1080P 时缩至 1920×1080；不高于 1080P 时保持原尺寸。记得 dispose()。 */
declare function captureGameRegion(): ImageRegion;
/** 经 OCR 识别当前出战队伍角色名（要求主界面、四人满编；识别失败项为空字符串）。 */
declare function getAvatars(): string[];
/** 向当前焦点输入文本；调用前需确保游戏聊天等输入框已激活。 */
declare function inputText(text: string): void;
/** 获取当前 BetterGI 版本号（字符串，例如 "0.69.0"）。 */
declare function getVersion(): string;

// ==================== 全局宿主对象 ====================

/** 键鼠脚本执行器（KeyMouseScript）。 */
declare const keyMouseScript: {
    /** 执行键鼠宏 JSON。 */
    run(json: string): Promise<void>;
    /** 执行相对于脚本根目录的键鼠脚本文件。 */
    runFile(path: string): Promise<void>;
    Run(json: string): Promise<void>;
    RunFile(path: string): Promise<void>;
};

/** 地图追踪脚本执行器（AutoPathingScript）。 */
declare const pathingScript: {
    /** 执行地图追踪 JSON；返回本次追踪是否成功完成。 */
    run(json: string): Promise<boolean>;
    /** 执行相对于脚本根目录的追踪文件（同目录/订阅资源）；返回是否成功。 */
    runFile(path: string): Promise<boolean>;
    /** 执行 User\AutoPathing 下用户已订阅的追踪文件；返回是否成功。 */
    runFileFromUser(path: string): Promise<boolean>;
    isExists(subPath: string): boolean;
    isFile(subPath: string): boolean;
    isFolder(subPath: string): boolean;
    /** 列出子目录（默认 "./"）的非递归路径。 */
    readPathSync(subPath?: string): string[];
    readTextSync(subPath: string): string;
    Run(json: string): Promise<boolean>;
    RunFile(path: string): Promise<boolean>;
    RunFileFromUser(path: string): Promise<boolean>;
    IsExists(subPath: string): boolean;
    IsFile(subPath: string): boolean;
    IsFolder(subPath: string): boolean;
    ReadPathSync(subPath?: string): string[];
    ReadTextSync(subPath: string): string;
};

/** 原神操作能力宿主（Genshin，绑定本次脚本运行环境）。 */
declare const genshin: {
    /** 当前游戏捕获区域宽度（只读快照）。 */
    readonly width: number;
    readonly Width: number;
    /** 当前游戏捕获区域高度。 */
    readonly height: number;
    readonly Height: number;
    /** 相对 1080P 的缩放比例。 */
    readonly scaleTo1080PRatio: number;
    readonly ScaleTo1080PRatio: number;
    /** 系统 DPI 缩放比例。 */
    readonly screenDpiScale: number;
    readonly ScreenDpiScale: number;
    /** 内部导航实例 Lazy<NavigationInstance>，普通脚本不要依赖。 */
    readonly lazyNavigationInstance: any;
    readonly LazyNavigationInstance: any;
    /** 经 OCR 读取 UID，失败返回 0。 */
    uid(): Promise<number>;
    Uid(): Promise<number>;
    /** 传送到世界坐标（字符串坐标形式，兼容旧脚本）。 */
    tp(x: string, y: string): Promise<void>;
    tp(x: string, y: string, force: boolean): Promise<void>;
    /** 传送到世界坐标（数值）。 */
    tp(x: number, y: number): Promise<void>;
    tp(x: number, y: number, force: boolean): Promise<void>;
    tp(x: number, y: number, mapName: string, force: boolean): Promise<void>;
    Tp(x: string, y: string): Promise<void>;
    Tp(x: string, y: string, force: boolean): Promise<void>;
    Tp(x: number, y: number): Promise<void>;
    Tp(x: number, y: number, force: boolean): Promise<void>;
    Tp(x: number, y: number, mapName: string, force: boolean): Promise<void>;
    /** 移动大地图到指定坐标。 */
    moveMapTo(x: number, y: number, forceCountry?: string | null): Promise<void>;
    MoveMapTo(x: number, y: number, forceCountry?: string | null): Promise<void>;
    /** 在大地图点击指定世界坐标。 */
    clickMapPoint(x: number, y: number, forceCountry?: string | null): Promise<void>;
    ClickMapPoint(x: number, y: number, forceCountry?: string | null): Promise<void>;
    /** 移动独立地图（如层岩/渊下宫等）到指定坐标。 */
    moveIndependentMapTo(x: number, y: number, mapName: string, forceCountry?: string | null): Promise<void>;
    MoveIndependentMapTo(x: number, y: number, mapName: string, forceCountry?: string | null): Promise<void>;
    getBigMapZoomLevel(): number;
    GetBigMapZoomLevel(): number;
    setBigMapZoomLevel(zoomLevel: number): Promise<void>;
    SetBigMapZoomLevel(zoomLevel: number): Promise<void>;
    tpToStatueOfTheSeven(): Promise<void>;
    TpToStatueOfTheSeven(): Promise<void>;
    /** 从大地图读位置；失败为 null。 */
    getPositionFromBigMap(): Point2f | null;
    getPositionFromBigMap(mapName: string): Point2f | null;
    GetPositionFromBigMap(): Point2f | null;
    GetPositionFromBigMap(mapName: string): Point2f | null;
    /** 从小地图读当前世界坐标（默认匹配方式/缓存时间）。 */
    getPositionFromMap(): Point2f | null;
    getPositionFromMap(mapName: string, cacheTimeMs?: number): Point2f | null;
    getPositionFromMap(mapName: string, x: number, y: number): Point2f | null;
    GetPositionFromMap(): Point2f | null;
    GetPositionFromMap(mapName: string, cacheTimeMs?: number): Point2f | null;
    GetPositionFromMap(mapName: string, x: number, y: number): Point2f | null;
    /** 用指定匹配算法从小地图读位置。 */
    getPositionFromMapWithMatchingMethod(matchingMethod: string): Point2f | null;
    getPositionFromMapWithMatchingMethod(mapName: string, matchingMethod: string, cacheTimeMs?: number): Point2f | null;
    GetPositionFromMapWithMatchingMethod(matchingMethod: string): Point2f | null;
    GetPositionFromMapWithMatchingMethod(mapName: string, matchingMethod: string, cacheTimeMs?: number): Point2f | null;
    getCameraOrientation(): number;
    GetCameraOrientation(): number;
    /** 切换队伍；返回是否成功。 */
    switchParty(partyName: string): Promise<boolean>;
    SwitchParty(partyName: string): Promise<boolean>;
    /** 切换队伍角色槽位；空串表示不换该槽，usePhysicalSlots 控制按物理位还是逻辑位。 */
    switchCharacter(slot1?: string, slot2?: string, slot3?: string, slot4?: string, usePhysicalSlots?: boolean): Promise<boolean>;
    SwitchCharacter(slot1?: string, slot2?: string, slot3?: string, slot4?: string, usePhysicalSlots?: boolean): Promise<boolean>;
    clearPartyCache(): void;
    ClearPartyCache(): void;
    blessingOfTheWelkinMoon(): Promise<void>;
    BlessingOfTheWelkinMoon(): Promise<void>;
    chooseTalkOption(option: string, skipTimes?: number, isOrange?: boolean): Promise<void>;
    ChooseTalkOption(option: string, skipTimes?: number, isOrange?: boolean): Promise<void>;
    claimBattlePassRewards(): Promise<void>;
    ClaimBattlePassRewards(): Promise<void>;
    claimEncounterPointsRewards(): Promise<boolean>;
    ClaimEncounterPointsRewards(): Promise<boolean>;
    claimMailRewards(): Promise<void>;
    ClaimMailRewards(): Promise<void>;
    claimSereniteaPotRewards(): Promise<boolean>;
    ClaimSereniteaPotRewards(): Promise<boolean>;
    goToAdventurersGuild(country: string): Promise<void>;
    GoToAdventurersGuild(country: string): Promise<void>;
    goToCraftingBench(country: string): Promise<void>;
    GoToCraftingBench(country: string): Promise<void>;
    goCraftResin(country: string): Promise<void>;
    GoCraftResin(country: string): Promise<void>;
    /** 在当前已打开的合成界面合成材料；quantity 必须大于 0。 */
    craftMaterial(materialName: string, quantity: number, materialType?: string | null, bonusType?: string | null): Promise<CraftMaterialResult>;
    CraftMaterial(materialName: string, quantity: number, materialType?: string | null, bonusType?: string | null): Promise<CraftMaterialResult>;
    returnMainUi(): Promise<void>;
    ReturnMainUi(): Promise<void>;
    autoFishing(fishingTimePolicy?: number): Promise<void>;
    AutoFishing(fishingTimePolicy?: number): Promise<void>;
    relogin(): Promise<void>;
    Relogin(): Promise<void>;
    wonderlandCycle(): Promise<void>;
    WonderlandCycle(): Promise<void>;
    setTime(hour: number, minute: number, skip?: boolean): Promise<void>;
    setTime(hour: string, minute: string, skip?: boolean): Promise<void>;
    SetTime(hour: number, minute: number, skip?: boolean): Promise<void>;
    SetTime(hour: string, minute: string, skip?: boolean): Promise<void>;
};

/** 合成材料执行结果（CraftMaterialResult）。 */
interface CraftMaterialResult {
    success: boolean;
    materialName: string;
    targetQuantity: number;
    actualQuantity: number;
    materialType: string;
    rewards: RewardItem[];
    Success: boolean;
    MaterialName: string;
    TargetQuantity: number;
    ActualQuantity: number;
    MaterialType: string;
    Rewards: RewardItem[];
}
interface RewardItem {
    name: string;
    /** 稀有度等级；-1 表示未知或不支持。 */
    qualityLevel: number;
    /** 数量；-1 表示未识别。 */
    quantity: number;
    /** 卡片在识别时的位置索引（用于去重）。 */
    positionIndex: number;
    Name: string;
    QualityLevel: number;
    Quantity: number;
    PositionIndex: number;
}
/** 日志（.NET 格式化模板 + 参数，如 log.info("x={0}", x)）。 */
declare const log: {
    debug(message?: string, ...args: any[]): void;
    info(message?: string, ...args: any[]): void;
    warn(message?: string, ...args: any[]): void;
    error(message?: string, ...args: any[]): void;
    Debug(message?: string, ...args: any[]): void;
    Info(message?: string, ...args: any[]): void;
    Warn(message?: string, ...args: any[]): void;
    Error(message?: string, ...args: any[]): void;
};

/** 受限文件读写（工作目录限制在脚本工程内；路径相对脚本根目录）。 */
declare const file: {
    /** 非递归列出目录下的文件/文件夹路径。 */
    readPathSync(folderPath: string): string[];
    createDirectory(folderPath: string): boolean;
    isFolder(path: string): boolean;
    isFile(path: string): boolean;
    isExists(path: string): boolean;
    readTextSync(path: string): string;
    readText(path: string): Promise<string>;
    readText(path: string, callbackFunc: (error: string | null, data: string | null) => void): Promise<string>;
    readImageMatSync(path: string): Mat;
    readImageMatWithResizeSync(path: string, width: number, height: number, interpolation?: number): Mat;
    writeTextSync(path: string, content: string, append?: boolean): boolean;
    writeText(path: string, content: string, append?: boolean): Promise<boolean>;
    writeText(path: string, content: string, callbackFunc: (error: string | null, success: boolean | null) => void, append?: boolean): Promise<boolean>;
    writeImageSync(path: string, mat: Mat): boolean;
    renamePathSync(oldPath: string, newPath: string): boolean;
    deletePathSync(path: string): boolean;
    ReadPathSync(folderPath: string): string[];
    CreateDirectory(folderPath: string): boolean;
    IsFolder(path: string): boolean;
    IsFile(path: string): boolean;
    IsExists(path: string): boolean;
    ReadTextSync(path: string): string;
    ReadText(path: string, callbackFunc?: (error: string | null, data: string | null) => void): Promise<string>;
    ReadImageMatSync(path: string): Mat;
    ReadImageMatWithResizeSync(path: string, width: number, height: number, interpolation?: number): Mat;
    WriteTextSync(path: string, content: string, append?: boolean): boolean;
    WriteText(path: string, content: string, appendOrCallback?: boolean | ((error: string | null, success: boolean | null) => void), callbackOrAppend?: ((error: string | null, success: boolean | null) => void) | boolean, append?: boolean): Promise<boolean>;
    WriteImageSync(path: string, mat: Mat): boolean;
    RenamePathSync(oldPath: string, newPath: string): boolean;
    DeletePathSync(path: string): boolean;
};

/** HTTP 请求（需在 manifest.json 中声明 http_allowed_urls 权限）。 */
declare const http: {
    request(method: string, url: string, body?: string | null, headersJson?: string | null): Promise<HttpResponse>;
    Request(method: string, url: string, body?: string | null, headersJson?: string | null): Promise<HttpResponse>;
};
/** HTTP 响应（注意状态码字段为 status_code，见 Http.HttpReponse）。 */
interface HttpResponse {
    status_code: number;
    headers: StringDictionary;
    body: string;
}

/** 系统通知（权限/频率/长度限制见通知文档）。 */
declare const notification: {
    send(message: string): void;
    error(message: string): void;
    Send(message: string): void;
    Error(message: string): void;
};

// ==================== HTML 遮罩 / 键鼠钩子宿主对象 ====================

/** HTML 遮罩层（WebView2）；窗口 id 省略时由宿主生成，返回实际 id。 */
declare const htmlMask: {
    /** 打开/显示遮罩窗口，返回 windowId。 */
    show(url: string, id?: string | null): string;
    close(id: string): boolean;
    closeAll(): void;
    getWindowIds(): string[];
    exists(id: string): boolean;
    setClickThrough(windowId: string, enabled: boolean): void;
    getClickThrough(windowId: string): boolean;
    toggleClickThrough(windowId: string): void;
    /** 向遮罩窗口内指定 URL 的 onMessage 监听器推送字符串。 */
    send(windowId: string, url: string, jsonData: string): void;
    /** 回应 HTML 页发出的 request。 */
    respond(windowId: string, requestId: string, jsonData: string): void;
    /** 向 HTML 页面发起请求并等待结果；timeoutMs 默认 0（不超时）。 */
    request(windowId: string, url: string, jsonData: string, timeoutMs?: number): Promise<string | null>;
    /** 等待页面推送消息；timeoutMs 默认 0（不超时）。 */
    receive(windowId: string, timeoutMs?: number): Promise<string | null>;
    /** 非阻塞取一条待处理消息，无消息返回 null。 */
    poll(windowId: string): string | null;
    /** 非阻塞取全部待处理消息（JSON 字符串）。 */
    pollAll(windowId: string): string;
    dispose(): void;
    Show(url: string, id?: string | null): string;
    Close(id: string): boolean;
    CloseAll(): void;
    GetWindowIds(): string[];
    Exists(id: string): boolean;
    SetClickThrough(windowId: string, enabled: boolean): void;
    GetClickThrough(windowId: string): boolean;
    ToggleClickThrough(windowId: string): void;
    Send(windowId: string, url: string, jsonData: string): void;
    Respond(windowId: string, requestId: string, jsonData: string): void;
    Request(windowId: string, url: string, jsonData: string, timeoutMs?: number): Promise<string | null>;
    Receive(windowId: string, timeoutMs?: number): Promise<string | null>;
    Poll(windowId: string): string | null;
    PollAll(windowId: string): string;
    Dispose(): void;
};

/** 战斗策略文件只读访问（User\AutoFight，relative subPath）。 */
declare const strategyFile: {
    isExists(subPath: string): boolean;
    isFile(subPath: string): boolean;
    isFolder(subPath: string): boolean;
    readPathSync(subPath?: string): string[];
    IsExists(subPath: string): boolean;
    IsFile(subPath: string): boolean;
    IsFolder(subPath: string): boolean;
    ReadPathSync(subPath?: string): string[];
};

/** ClearScript 自定义宿主函数（HostFunctions 子类）。 */
declare const host: {
    /** 创建指定元素类型的 dimensions 维交错数组（HostFunctions.newVar 的泛型包装）。 */
    newVarOfArr<T = any>(dimensions: number): any;
    NewVarOfArr<T = any>(dimensions: number): any;
    [name: string]: any;
};

/** manifest.json 对应 settings 提供的持久化配置对象（结构由 settings_ui 定义）。 */
declare const settings: any;

// ==================== 任务调度、取消与库存 ====================

/** 任务调度器（Dispatcher，绑定本次脚本运行时与取消令牌）。 */
declare const dispatcher: {
    /** 无参 RunTask：开启当前调度器自身任务循环（通常由宿主调用）。 */
    runTask(): void;
    /** 运行完整独立任务，customCt 可选；返回任务结果（如奖励字典）。 */
    runTask(soloTask: SoloTask, customCt?: CancellationToken | null): Promise<any>;
    /** 运行独立任务并显式传入取消令牌源。 */
    runTask(soloTask: SoloTask, customCts: CancellationTokenSource): Promise<void>;
    /** 添加实时任务并先清空此前的触发器。 */
    addTimer(timer: RealtimeTimer): void;
    /** 追加热实时触发器，不清空已有触发器。 */
    addTrigger(timer: RealtimeTimer): void;
    clearAllTriggers(): void;
    getLinkedCancellationTokenSource(): CancellationTokenSource;
    getLinkedCancellationToken(): CancellationToken;
    /** 自动秘境；返回奖励名→数量（未启用奖励识别时为空对象）。 */
    runAutoDomainTask(param: AutoDomainParam, customCt?: CancellationToken | null): Promise<NumberDictionary>;
    /** 自动首领讨伐；返回奖励名→数量（未启用奖励识别时为空对象）。 */
    runAutoBossTask(param: AutoBossParam, customCt?: CancellationToken | null): Promise<NumberDictionary>;
    runAutoFightTask(param: AutoFightParam, customCt?: CancellationToken | null): Promise<void>;
    /** 运行一段战斗脚本（如 "E,Q,鼠标左键" 等战斗策略指令）；可按指定角色。 */
    runCombatScript(script: string, avatarName?: string | null, customCt?: CancellationToken | null): Promise<void>;
    runAutoLeyLineOutcropTask(param: AutoLeyLineOutcropParam, customCt?: CancellationToken | null): Promise<void>;
    runAutoStygianOnslaughtTask(param: AutoStygianOnslaughtParam, customCt?: CancellationToken | null): Promise<void>;
    /** 背包物品计数；返回 number（单物品）或 name→quantity 字典（多物品）。 */
    runCountInventoryItemTask(param: CountInventoryItemParam, customCt?: CancellationToken | null): Promise<any | null>;
    RunTask(): void;
    RunTask(soloTask: SoloTask, customCt?: CancellationToken | null): Promise<any>;
    RunTask(soloTask: SoloTask, customCts: CancellationTokenSource): Promise<void>;
    AddTimer(timer: RealtimeTimer): void;
    AddTrigger(timer: RealtimeTimer): void;
    ClearAllTriggers(): void;
    GetLinkedCancellationTokenSource(): CancellationTokenSource;
    GetLinkedCancellationToken(): CancellationToken;
    RunAutoDomainTask(param: AutoDomainParam, customCt?: CancellationToken | null): Promise<NumberDictionary>;
    RunAutoBossTask(param: AutoBossParam, customCt?: CancellationToken | null): Promise<NumberDictionary>;
    RunAutoFightTask(param: AutoFightParam, customCt?: CancellationToken | null): Promise<void>;
    RunCombatScript(script: string, avatarName?: string | null, customCt?: CancellationToken | null): Promise<void>;
    RunAutoLeyLineOutcropTask(param: AutoLeyLineOutcropParam, customCt?: CancellationToken | null): Promise<void>;
    RunAutoStygianOnslaughtTask(param: AutoStygianOnslaughtParam, customCt?: CancellationToken | null): Promise<void>;
    RunCountInventoryItemTask(param: CountInventoryItemParam, customCt?: CancellationToken | null): Promise<any | null>;
};

/** 实时任务触发器；name 取 AutoPick/AutoFight/AutoSkip/...（见 dispatcher.md）。 */
declare class RealtimeTimer {
    name?: string | null;
    Name?: string | null;
    /** 轮询触发间隔（毫秒，默认 50）。 */
    interval: number;
    Interval: number;
    /** 任务配置（结构取决于 name，例如 AutoPick 的配置对象）。 */
    config?: any;
    Config?: any;
    constructor();
    constructor(name: string);
    constructor(name: string, config: any);
}

/** 独立任务；Name 支持 AutoFishing、AutoEat、AutoGeniusInvokation、AutoDomain、AutoBoss、AutoFight、AutoLeyLineOutcrop、AutoStygianOnslaught、AutoSkip、CountInventoryItem 等。 */
declare class SoloTask {
    name: string;
    Name: string;
    /** 任务配置（二选一：字符串名称或结构化配置）。 */
    config?: any;
    Config?: any;
    constructor(name: string);
    constructor(name: string, config: any);
}

/** 取消令牌源（.NET CancellationTokenSource 的 ClearScript 投影）。 */
declare class CancellationTokenSource {
    readonly token: CancellationToken;
    readonly Token: CancellationToken;
    readonly isCancellationRequested: boolean;
    readonly IsCancellationRequested: boolean;
    constructor();
    static createLinkedTokenSource(...tokens: CancellationToken[]): CancellationTokenSource;
    static CreateLinkedTokenSource(...tokens: CancellationToken[]): CancellationTokenSource;
    cancel(): void;
    cancel(throwOnFirstException: boolean): void;
    Cancel(throwOnFirstException?: boolean): void;
    cancelAsync(): Promise<void>;
    CancelAsync(): Promise<void>;
    cancelAfter(millisecondsDelay: number): void;
    CancelAfter(millisecondsDelay: number): void;
    tryReset(): boolean;
    TryReset(): boolean;
    dispose(): void;
    Dispose(): void;
}

/** 取消令牌（CancellationToken）；脚本通常用 new CancellationTokenSource().token 获取。 */
declare class CancellationToken {
    readonly isCancellationRequested: boolean;
    readonly IsCancellationRequested: boolean;
    readonly canBeCanceled: boolean;
    readonly CanBeCanceled: boolean;
    readonly waitHandle: any;
    readonly WaitHandle: any;
    static readonly none: CancellationToken;
    static readonly None: CancellationToken;
    register(callback: (...args: any[]) => any, state?: any, useSynchronizationContext?: boolean): any;
    Register(callback: (...args: any[]) => any, state?: any, useSynchronizationContext?: boolean): any;
    unsafeRegister(callback: (...args: any[]) => any, state?: any): any;
    UnsafeRegister(callback: (...args: any[]) => any, state?: any): any;
    throwIfCancellationRequested(): void;
    ThrowIfCancellationRequested(): void;
}

/** C# Task<T> 的 JS 投影：官方脚本一律使用 await，then 提供最小 Promise 互操作。 */
declare class Task<T = void> {
    then<TResult1 = T, TResult2 = never>(
        onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
    ): Promise<TResult1 | TResult2>;
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null): Promise<T | TResult>;
    finally(onfinally?: (() => void) | null): Promise<T>;
    Then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null): Promise<TResult1 | TResult2>;
}


/** 库存宿主：把物品当前总数写入本次任务计划运行的账户。 */
declare const inventory: {
    /** 写入“物品标准中文名→当前总数”的对象；返回成功写入项数。须由任务计划运行，否则抛异常。 */
    report(items: { [itemName: string]: number } | AnyRecord): Promise<number>;
    Report(items: { [itemName: string]: number } | AnyRecord): Promise<number>;
};

// ==================== 角色养成信息 ====================

/** 角色养成界面识别结果；未请求的分类对应字段为 null。 */
interface CharacterDevelopmentResult {
    characterName: string;
    elementType: string | null;
    level: number | null;
    levelLimit: number | null;
    weaponName: string | null;
    weaponLevel: number | null;
    weaponLevelLimit: number | null;
    attackLevel: number | null;
    attackHasBonus: boolean | null;
    skillLevel: number | null;
    skillHasBonus: boolean | null;
    burstLevel: number | null;
    burstHasBonus: boolean | null;
    CharacterName: string;
    ElementType: string | null;
    Level: number | null;
    LevelLimit: number | null;
    WeaponName: string | null;
    WeaponLevel: number | null;
    WeaponLevelLimit: number | null;
    AttackLevel: number | null;
    AttackHasBonus: boolean | null;
    SkillLevel: number | null;
    SkillHasBonus: boolean | null;
    BurstLevel: number | null;
    BurstHasBonus: boolean | null;
}
/** 角色养成信息读取；调用前应处于可进入角色界面的主界面。categories 用分号分隔，可选“属性”“武器”“天赋”，省略读取全部。 */
declare const characterDevelopmentTask: {
    getCharacter(characterName: string, categories?: string | null): Promise<CharacterDevelopmentResult>;
    /** 按顺序识别多个角色（可传 JS 字符串数组）。 */
    getMultiCharacters(characterNames: string[] | any, categories?: string | null): Promise<DotNetList<CharacterDevelopmentResult>>;
    GetCharacter(characterName: string, categories?: string | null): Promise<CharacterDevelopmentResult>;
    GetMultiCharacters(characterNames: string[] | any, categories?: string | null): Promise<DotNetList<CharacterDevelopmentResult>>;
};

// ==================== BvPage / BvLocator / BvFlow / BvImage（BgiVision） ====================

/** Locator 返回的 .NET List<Region>；同时兼容数组索引与 .NET Count/first() 读取方式。 */
type RegionList = DotNetList<Region> & { first(): Region; First(): Region };

/** 新版页面/定位对象，绑定本次运行的 GameRuntime 与取消令牌。 */
declare class BvPage {
    constructor(cancellationToken?: CancellationToken);
    /** 底层键鼠输入接口（IKeyboardInput/IMouseInput 宿主对象）。 */
    keyboard: any;
    Keyboard: any;
    mouse: any;
    Mouse: any;
    /** 本页默认识别超时（毫秒，默认 10000）。 */
    defaultTimeout: number;
    DefaultTimeout: number;
    /** 本页默认识别重试间隔（毫秒，默认 1000；BvLocator 静态默认 250）。 */
    defaultRetryInterval: number;
    DefaultRetryInterval: number;
    /** 创建链式流程；最终 .run() 返回 BvPage。 */
    flow(): BvFlow;
    Flow(): BvFlow;
    screenshot(): ImageRegion;
    Screenshot(): ImageRegion;
    wait(milliseconds: number): Promise<BvPage>;
    Wait(milliseconds: number): Promise<BvPage>;
    /** 用 BvImage 模板定位。 */
    locator(image: BvImage): BvLocator;
    /** 用 OCR 文本定位；rect 省略为全屏。 */
    locator(text: string, rect?: OpenCvSharp.Rect): BvLocator;
    /** 用 RecognitionObject 定位。 */
    locator(ro: RecognitionObject): BvLocator;
    Locator(image: BvImage): BvLocator;
    Locator(text: string, rect?: OpenCvSharp.Rect): BvLocator;
    Locator(ro: RecognitionObject): BvLocator;
    /** 文字定位简写（text 默认空字符串）。 */
    getByText(text?: string, rect?: OpenCvSharp.Rect): BvLocator;
    GetByText(text?: string, rect?: OpenCvSharp.Rect): BvLocator;
    /** 任一文本命中即可。 */
    getByAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect): BvLocator;
    GetByAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect): BvLocator;
    getByImage(image: BvImage): BvLocator;
    GetByImage(image: BvImage): BvLocator;
    /** 在 rect（默认全屏）内做 OCR 并返回所有 Region。 */
    ocr(rect?: OpenCvSharp.Rect): RegionList;
    Ocr(rect?: OpenCvSharp.Rect): RegionList;
    /** 直接点击游戏窗口坐标。 */
    click(x: number, y: number): void;
    Click(x: number, y: number): void;
}

/** 模板/图像包装；模板素材名格式为 "功能名:文件名"，由运行时按当前截图分辨率加载。 */
declare class BvImage {
    constructor(templateAssert: string, roi?: OpenCvSharp.Rect, threshold?: number);
    recognitionObject: RecognitionObject;
    RecognitionObject: RecognitionObject;
    toRecognitionObject(): RecognitionObject;
    ToRecognitionObject(): RecognitionObject;
}

/** 元素定位器；支持模板匹配与 OCR。方法同时提供 PascalCase/camelCase。 */
declare class BvLocator {
    /** 新建独立定位器：ro 必填，cancellationToken 必填（推荐经 BvPage.locator 创建）。 */
    constructor(recognitionObject: RecognitionObject, cancellationToken: CancellationToken);
    recognitionObject: RecognitionObject;
    RecognitionObject: RecognitionObject;
    retryAction?: ((regions: RegionList) => void | Promise<void>) | null;
    RetryAction?: ((regions: RegionList) => void | Promise<void>) | null;
    /** 默认识别超时（毫秒，默认 10000）。 */
    static defaultTimeout: number;
    static DefaultTimeout: number;
    /** 默认识别重试间隔（毫秒，默认 250）。 */
    static defaultRetryInterval: number;
    static DefaultRetryInterval: number;
    /** 立即查找所有匹配；无结果时返回空列表。 */
    findAll(): RegionList;
    FindAll(): RegionList;
    /** 立即判断是否存在。 */
    isExist(): boolean;
    IsExist(): boolean;
    /** 等待出现并点击第一个结果；超时/取消抛异常；返回被点击 Region。 */
    click(timeout?: number | null): Promise<Region>;
    Click(timeout?: number | null): Promise<Region>;
    /** 元素存在时持续点击直到消失；返回最后点击的 Region。 */
    clickUntilDisappears(timeout?: number | null): Promise<Region>;
    ClickUntilDisappears(timeout?: number | null): Promise<Region>;
    /** 等待出现并双击第一个结果。 */
    doubleClick(timeout?: number | null): Promise<Region>;
    DoubleClick(timeout?: number | null): Promise<Region>;
    /** 等待出现，返回全部匹配；超时/取消抛异常。 */
    waitFor(timeout?: number | null): Promise<RegionList>;
    WaitFor(timeout?: number | null): Promise<RegionList>;
    /** 等待出现但不抛异常；超时返回空列表。 */
    tryWaitFor(timeout?: number | null): Promise<RegionList>;
    TryWaitFor(timeout?: number | null): Promise<RegionList>;
    /** 等待消失；超时/取消抛异常。 */
    waitForDisappear(timeout?: number | null): Promise<void>;
    WaitForDisappear(timeout?: number | null): Promise<void>;
    /** 等待消失但不抛异常。 */
    tryWaitForDisappear(timeout?: number | null): Promise<void>;
    TryWaitForDisappear(timeout?: number | null): Promise<void>;
    /** 重设 ROI：可传固定 Rect 或 (原 Rect)=>新 Rect 的函数。返回 this。 */
    withRoi(rect: OpenCvSharp.Rect | ((rect: OpenCvSharp.Rect) => OpenCvSharp.Rect)): BvLocator;
    WithRoi(rect: OpenCvSharp.Rect | ((rect: OpenCvSharp.Rect) => OpenCvSharp.Rect)): BvLocator;
    /** 每次重试时执行的回调（参数为当前所有匹配 Region）。 */
    withRetryAction(action?: ((regions: RegionList) => void | Promise<void>) | null): BvLocator;
    WithRetryAction(action?: ((regions: RegionList) => void | Promise<void>) | null): BvLocator;
    withTimeout(timeout: number): BvLocator;
    WithTimeout(timeout: number): BvLocator;
    withRetryInterval(retryInterval: number): BvLocator;
    WithRetryInterval(retryInterval: number): BvLocator;
}

/** 链式流程；动作返回 BvFlowAction，条件等待返回 BvFlow，最后 run() 得到 Promise<BvPage>。 */
declare class BvFlow {
    withDefaultTimeout(milliseconds: number): BvFlow;
    WithDefaultTimeout(milliseconds: number): BvFlow;
    withDefaultRetryInterval(milliseconds: number): BvFlow;
    WithDefaultRetryInterval(milliseconds: number): BvFlow;
    /** 执行同步/异步回调（如 async()=>await ...）；可继续接条件。 */
    do(action: () => any): BvFlowAction;
    Do(action: () => any): BvFlowAction;
    keyPress(key: string): BvFlowAction;
    KeyPress(key: string): BvFlowAction;
    /** 无参用最近匹配中心；带参用指定窗口坐标。 */
    click(): BvFlowAction;
    click(x: number, y: number): BvFlowAction;
    Click(x?: number, y?: number): BvFlowAction;
    rightClick(): BvFlowAction;
    rightClick(x: number, y: number): BvFlowAction;
    RightClick(x?: number, y?: number): BvFlowAction;
    middleClick(): BvFlowAction;
    middleClick(x: number, y: number): BvFlowAction;
    MiddleClick(x?: number, y?: number): BvFlowAction;
    moveTo(): BvFlowAction;
    moveTo(x: number, y: number): BvFlowAction;
    MoveTo(x?: number, y?: number): BvFlowAction;
    /** 四坐标拖拽，duration 毫秒（默认 300）。 */
    drag(fromX: number, fromY: number, toX: number, toY: number, duration?: number): BvFlowAction;
    Drag(fromX: number, fromY: number, toX: number, toY: number, duration?: number): BvFlowAction;
    dragTo(toX: number, toY: number, duration?: number): BvFlowAction;
    DragTo(toX: number, toY: number, duration?: number): BvFlowAction;
    dragFrom(fromX: number, fromY: number, duration?: number): BvFlowAction;
    DragFrom(fromX: number, fromY: number, duration?: number): BvFlowAction;
    waitUntilText(text: string, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilText(text: string, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntil(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntil(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilAny(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilAny(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilDisappear(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilDisappear(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilAllDisappear(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilAllDisappear(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    wait(milliseconds: number): BvFlow;
    Wait(milliseconds: number): BvFlow;
    /** 执行链式流程；超时/脚本取消会抛异常。 */
    run(): Promise<BvPage>;
    Run(): Promise<BvPage>;
}

/** 动作后追加参数/执行重复动作直到条件满足；until 系列必须接在动作后。 */
declare class BvFlowAction {
    withTimeout(milliseconds: number): BvFlowAction;
    WithTimeout(milliseconds: number): BvFlowAction;
    withRetryInterval(milliseconds: number): BvFlowAction;
    WithRetryInterval(milliseconds: number): BvFlowAction;
    do(action: () => any): BvFlowAction;
    Do(action: () => any): BvFlowAction;
    keyPress(key: string): BvFlowAction;
    KeyPress(key: string): BvFlowAction;
    click(): BvFlowAction;
    click(x: number, y: number): BvFlowAction;
    Click(x?: number, y?: number): BvFlowAction;
    rightClick(): BvFlowAction;
    rightClick(x: number, y: number): BvFlowAction;
    RightClick(x?: number, y?: number): BvFlowAction;
    middleClick(): BvFlowAction;
    middleClick(x: number, y: number): BvFlowAction;
    MiddleClick(x?: number, y?: number): BvFlowAction;
    moveTo(): BvFlowAction;
    moveTo(x: number, y: number): BvFlowAction;
    MoveTo(x?: number, y?: number): BvFlowAction;
    drag(fromX: number, fromY: number, toX: number, toY: number, duration?: number): BvFlowAction;
    Drag(fromX: number, fromY: number, toX: number, toY: number, duration?: number): BvFlowAction;
    dragTo(toX: number, toY: number, duration?: number): BvFlowAction;
    DragTo(toX: number, toY: number, duration?: number): BvFlowAction;
    dragFrom(fromX: number, fromY: number, duration?: number): BvFlowAction;
    DragFrom(fromX: number, fromY: number, duration?: number): BvFlowAction;
    /** 重复前面动作直到文本出现。 */
    untilText(text: string, rect?: OpenCvSharp.Rect): BvFlow;
    UntilText(text: string, rect?: OpenCvSharp.Rect): BvFlow;
    untilAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect): BvFlow;
    UntilAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect): BvFlow;
    until(target: BvLocator): BvFlow;
    Until(target: BvLocator): BvFlow;
    untilAny(targets: BvLocator[] | any): BvFlow;
    UntilAny(targets: BvLocator[] | any): BvFlow;
    untilDisappear(target: BvLocator): BvFlow;
    UntilDisappear(target: BvLocator): BvFlow;
    untilAllDisappear(targets: BvLocator[] | any): BvFlow;
    UntilAllDisappear(targets: BvLocator[] | any): BvFlow;
    waitUntilText(text: string, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilText(text: string, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilAnyText(texts: string[] | any, rect?: OpenCvSharp.Rect, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntil(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntil(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilAny(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilAny(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilDisappear(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilDisappear(target: BvLocator, timeout?: number | null, retryInterval?: number | null): BvFlow;
    waitUntilAllDisappear(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    WaitUntilAllDisappear(targets: BvLocator[] | any, timeout?: number | null, retryInterval?: number | null): BvFlow;
    wait(milliseconds: number): BvFlow;
    Wait(milliseconds: number): BvFlow;
    run(): Promise<BvPage>;
    Run(): Promise<BvPage>;
}

// ==================== YOLO ONNX 推理 ====================

/** YOLO 推理可选项（ScriptObject）；键名同 YoloConfiguration，采用 camelCase。 */
interface YoloPredictorOptions {
    /** 置信度阈值（默认 0.3）。 */
    confidence?: number;
    /** NMS 的 IoU 阈值（默认 0.45）。 */
    iou?: number;
    /** 是否保持宽高比并留边（默认 true）。 */
    keepAspectRatio?: boolean;
    /** 是否按图像方向标记校正（默认 true）。 */
    applyAutoOrient?: boolean;
    /** 是否等待并发推理（默认 false）。 */
    suppressParallelInference?: boolean;
    Confidence?: number;
    IoU?: number;
    KeepAspectRatio?: boolean;
    ApplyAutoOrient?: boolean;
    SuppressParallelInference?: boolean;
    [key: string]: any;
}
/** YOLO 工厂；创建的预测器都对本脚本运行环境的当前画面推理。 */
declare const yolo: {
    /** 从相对于脚本根目录的 ONNX 模型创建预测器；options 省略时用 YoloConfiguration 默认值。 */
    createPredictor(modelPath: string, options?: YoloPredictorOptions | null): ScriptYoloPredictor;
    CreatePredictor(modelPath: string, options?: YoloPredictorOptions | null): ScriptYoloPredictor;
};
/** 脚本 YOLO 预测器；用完后 dispose()。 */
declare class ScriptYoloPredictor {
    /** 对当前游戏画面做目标检测；options 可覆盖置信度、IoU 等推理参数。 */
    detect(options?: YoloPredictorOptions | null): DotNetList<YoloRegion>;
    Detect(options?: YoloPredictorOptions | null): DotNetList<YoloRegion>;
    /** 返回按置信度从高到低排列的全部类别（confidence/iou 不筛选分类结果）。 */
    classify(options?: YoloPredictorOptions | null): DotNetList<YoloClassification>;
    Classify(options?: YoloPredictorOptions | null): DotNetList<YoloClassification>;
    dispose(): void;
    Dispose(): void;
}
/** YOLO 检测框：Region 子类，带类别 id、名称、置信度。 */
declare class YoloRegion extends Region {
    readonly id: number;
    readonly name: string;
    readonly confidence: number;
    readonly Id: number;
    readonly Name: string;
    readonly Confidence: number;
}
/** YOLO 分类结果。 */
declare class YoloClassification {
    readonly id: number;
    readonly name: string;
    readonly confidence: number;
    readonly Id: number;
    readonly Name: string;
    readonly Confidence: number;
}

// ==================== 自动任务参数与枚举（EngineExtend 注册的自有类型） ====================

/** 自动战斗参数（AutoFightParam）。可 new AutoFightParam() 使用当前全局配置，或传策略名。 */
declare class AutoFightParam {
    /** 固定策略名 "自动连招（实验）"（C# public const）。 */
    static readonly comboStrategyName: string;
    static readonly ComboStrategyName: string;
    constructor();
    constructor(strategyName?: string | null);
    /** 策略路径（SetCombatStrategyPath 解析后）。 */
    combatStrategyPath: string;
    CombatStrategyPath: string;
    /** 战斗结束识别配置对象。 */
    finishDetectConfig: FightFinishDetectConfig;
    FinishDetectConfig: FightFinishDetectConfig;
    fightFinishDetectEnabled: boolean;
    FightFinishDetectEnabled: boolean;
    pickDropsAfterFightEnabled: boolean;
    PickDropsAfterFightEnabled: boolean;
    pickDropsAfterFightSeconds: number;
    PickDropsAfterFightSeconds: number;
    battleThresholdForLoot: number;
    BattleThresholdForLoot: number;
    timeout: number;
    Timeout: number;
    kazuhaPickupEnabled: boolean;
    KazuhaPickupEnabled: boolean;
    actionSchedulerByCd: string;
    ActionSchedulerByCd: string;
    kazuhaPartyName: string;
    KazuhaPartyName: string;
    onlyPickEliteDropsMode: string;
    OnlyPickEliteDropsMode: string;
    guardianAvatar: string;
    GuardianAvatar: string;
    guardianCombatSkip: boolean;
    GuardianCombatSkip: boolean;
    guardianAvatarHold: boolean;
    GuardianAvatarHold: boolean;
    checkBeforeBurst: boolean;
    CheckBeforeBurst: boolean;
    isFirstCheck: boolean;
    IsFirstCheck: boolean;
    rotaryFactor: number;
    RotaryFactor: number;
    burstEnabled: boolean;
    BurstEnabled: boolean;
    qinDoublePickUp: boolean;
    QinDoublePickUp: boolean;
    /** 全局自动战斗配置的游泳开关（C# 为 static 属性）。 */
    static swimmingEnabled: boolean;
    static SwimmingEnabled: boolean;
    enableCombatTargeting: boolean;
    EnableCombatTargeting: boolean;
    targetingDetectionInterval: number;
    TargetingDetectionInterval: number;
    drawRecognitionResults: boolean;
    DrawRecognitionResults: boolean;
    lockLostWaitTime: number;
    LockLostWaitTime: number;
    damageNumberRecognitionMode: DamageNumberRecognitionMode;
    DamageNumberRecognitionMode: DamageNumberRecognitionMode;
    expBasedPickupEnabled: boolean;
    ExpBasedPickupEnabled: boolean;
    /** 本地化对象（运行时由 BaseTaskParam 提供，脚本一般无需使用）。 */
    gameCultureInfo: any;
    GameCultureInfo: any;
    stringLocalizer: any;
    StringLocalizer: any;
    /** 读自动战斗策略路径（与全局配置一起解析）；strategyName 省略用当前配置。 */
    setCombatStrategyPath(strategyName?: string | null): void;
    SetCombatStrategyPath(strategyName?: string | null): void;
    /** 把当前本体配置写入参数。 */
    setDefault(): void;
    SetDefault(): void;
    static resolveStrategyPath(strategyName: string): any;
    static ResolveStrategyPath(strategyName: string): any;
}
/** 战斗结束/继续判断参数；字段是公开字段，可通过 AutoFightParam.finishDetectConfig 修改。 */
interface FightFinishDetectConfig {
    fastCheckEnabled: boolean;
    fastCheckParams: string;
    checkAfterSwitchAvatar: boolean;
    checkEndDelay: string;
    beforeDetectDelay: string;
    rotateFindEnemyEnabled: boolean;
    skipFightEndCheckWhenEnemyVisible: boolean;
    blockCheckBeforeBattleSeconds: number;
    paimonEndCheckEnabled: boolean;
    paimonEndCheckDelay: number;
    FastCheckEnabled: boolean;
    FastCheckParams: string;
    CheckAfterSwitchAvatar: boolean;
    CheckEndDelay: string;
    BeforeDetectDelay: string;
    RotateFindEnemyEnabled: boolean;
    SkipFightEndCheckWhenEnemyVisible: boolean;
    BlockCheckBeforeBattleSeconds: number;
    PaimonEndCheckEnabled: boolean;
    PaimonEndCheckDelay: number;
}
/** 伤害数字识别方式（AutoFightParam.damageNumberRecognitionMode）。 */
declare enum DamageNumberRecognitionMode { Disabled = 0, Ocr = 1, Color = 2 }

/** 自动秘境参数（AutoDomainParam）；属性会与本体配置合并/替换，见 dispatcher.md。 */
declare class AutoDomainParam {
    constructor();
    constructor(domainRoundNum: number);
    constructor(domainRoundNum: number, path: string);
    /** 树脂使用策略值对象（0.69.0 起统一入口）。 */
    resinUsage: ResinUsage;
    ResinUsage: ResinUsage;
    /** 养成目标 JSON 字符串 / 设置该 JSON。 */
    trainingTargetsJson: string | null;
    TrainingTargetsJson: string | null;
    setTrainingTargets(json: string): void;
    SetTrainingTargets(json: string): void;
    domainRoundNum: number;
    DomainRoundNum: number;
    /** 战斗配置对象（CombatSetup；一般用它的 partyName/strategy 等属性）。 */
    combat: any;
    Combat: any;
    combatStrategyPath: string;
    CombatStrategyPath: string;
    partyName: string;
    PartyName: string;
    domainName: string;
    DomainName: string;
    sundaySelectedValue: string;
    SundaySelectedValue: string;
    autoArtifactSalvage: boolean;
    AutoArtifactSalvage: boolean;
    maxArtifactStar: string;
    MaxArtifactStar: string;
    specifyResinUse: boolean;
    SpecifyResinUse: boolean;
    /** 例如 ["浓缩树脂", "原粹树脂"]。 */
    get resinPriorityList(): DotNetList<string>;
    set resinPriorityList(value: ListInput<string>);
    get ResinPriorityList(): DotNetList<string>;
    set ResinPriorityList(value: ListInput<string>);
    originalResinUseCount: number;
    OriginalResinUseCount: number;
    originalResin20UseCount: number;
    OriginalResin20UseCount: number;
    originalResin40UseCount: number;
    OriginalResin40UseCount: number;
    condensedResinUseCount: number;
    CondensedResinUseCount: number;
    transientResinUseCount: number;
    TransientResinUseCount: number;
    fragileResinUseCount: number;
    FragileResinUseCount: number;
    rewardRecognitionEnabled: boolean;
    RewardRecognitionEnabled: boolean;
    fightEndDelay: number;
    FightEndDelay: number;
    shortMovement: boolean;
    ShortMovement: boolean;
    walkToF: boolean;
    WalkToF: boolean;
    leftRightMoveTimes: number;
    LeftRightMoveTimes: number;
    autoEat: boolean;
    AutoEat: boolean;
    reviveRetryCount: number;
    ReviveRetryCount: number;
    get targetItems(): DotNetList<TargetItem>;
    set targetItems(value: ListInput<TargetItem>);
    get TargetItems(): DotNetList<TargetItem>;
    set TargetItems(value: ListInput<TargetItem>);
    trainingGuideCalculateRunsEnabled: boolean;
    TrainingGuideCalculateRunsEnabled: boolean;
    trainingGuideRunPreference: number;
    TrainingGuideRunPreference: number;
    trainingGuideCraftingBonusReservePercent: number;
    TrainingGuideCraftingBonusReservePercent: number;
    trainingGuideRewardRecognitionEnabled: boolean;
    TrainingGuideRewardRecognitionEnabled: boolean;
    trainingGuideRewardFailureBudgetEnabled: boolean;
    TrainingGuideRewardFailureBudgetEnabled: boolean;
    trainingGuideDiagnosticsEnabled: boolean;
    TrainingGuideDiagnosticsEnabled: boolean;
    trainingGuideLowARAdaptationEnabled: boolean;
    TrainingGuideLowARAdaptationEnabled: boolean;
    trainingGuideFallbackDomainName: string;
    TrainingGuideFallbackDomainName: string;
    trainingGuideFallbackSundaySelectedValue: string;
    TrainingGuideFallbackSundaySelectedValue: string;
    materialOverflowDomainName: string;
    MaterialOverflowDomainName: string;
    blessingOverflowDomainName: string;
    BlessingOverflowDomainName: string;
    gameCultureInfo: any;
    GameCultureInfo: any;
    stringLocalizer: any;
    StringLocalizer: any;
    setCombatStrategyPath(strategyName?: string | null): string;
    SetCombatStrategyPath(strategyName?: string | null): string;
    setResinPriorityList(...priorities: string[]): void;
    SetResinPriorityList(...priorities: string[]): void;
    setAutoDomainConfig(config: any): void;
    SetAutoDomainConfig(config: any): void;
    shouldRecognizeRewards(): boolean;
    ShouldRecognizeRewards(): boolean;
    resolveResinUsage(): void;
    ResolveResinUsage(): void;
    setDefault(): void;
    SetDefault(): void;
}

/** 自动首领讨伐参数（AutoBossParam）；0.69.0 新增树脂统一策略、奖励目标等。 */
declare class AutoBossParam {
    constructor();
    constructor(combatStrategyPath: string);
    resinUsage: ResinUsage;
    ResinUsage: ResinUsage;
    /** CombatSetup 对象。 */
    combat: any;
    Combat: any;
    bossName: string;
    BossName: string;
    strategyName: string;
    StrategyName: string;
    combatStrategyPath: string;
    CombatStrategyPath: string;
    teamName: string;
    TeamName: string;
    specifyRunCount: boolean;
    SpecifyRunCount: boolean;
    runCount: number;
    RunCount: number;
    useTransientResin: boolean;
    UseTransientResin: boolean;
    useFragileResin: boolean;
    UseFragileResin: boolean;
    reviveRetryCount: number;
    ReviveRetryCount: number;
    returnToStatueAfterEachRound: boolean;
    ReturnToStatueAfterEachRound: boolean;
    rewardRecognitionEnabled: boolean;
    RewardRecognitionEnabled: boolean;
    timeout: number;
    Timeout: number;
    fightConfig: any;
    FightConfig: any;
    get targetItems(): DotNetList<TargetItem>;
    set targetItems(value: ListInput<TargetItem>);
    get TargetItems(): DotNetList<TargetItem>;
    set TargetItems(value: ListInput<TargetItem>);
    gameCultureInfo: any;
    GameCultureInfo: any;
    stringLocalizer: any;
    StringLocalizer: any;
    setDefault(): void;
    SetDefault(): void;
    setAutoBossConfig(config: any): void;
    SetAutoBossConfig(config: any): void;
    setCombatStrategyPath(strategyName?: string | null): void;
    SetCombatStrategyPath(strategyName?: string | null): void;
}

/** 自动地脉花/藏金之花参数（AutoLeyLineOutcropParam）。 */
declare class AutoLeyLineOutcropParam {
    constructor();
    constructor(count: number, country: string, leyLineOutcropType: string);
    resinUsage: ResinUsage;
    ResinUsage: ResinUsage;
    count: number;
    Count: number;
    country: string;
    Country: string;
    leyLineOutcropType: string;
    LeyLineOutcropType: string;
    openModeCountMin: boolean;
    OpenModeCountMin: boolean;
    isResinExhaustionMode: boolean;
    IsResinExhaustionMode: boolean;
    friendshipTeam: string;
    FriendshipTeam: string;
    combat: any;
    Combat: any;
    team: string;
    Team: string;
    timeout: number;
    Timeout: number;
    seekEnemyEnabled: boolean;
    SeekEnemyEnabled: boolean;
    seekEnemyIntervalSeconds: number;
    SeekEnemyIntervalSeconds: number;
    seekEnemyRotaryFactor: number;
    SeekEnemyRotaryFactor: number;
    kazuhaPickupEnabled: boolean;
    KazuhaPickupEnabled: boolean;
    qinDoublePickUp: boolean;
    QinDoublePickUp: boolean;
    fightConfig: any;
    FightConfig: any;
    isGoToSynthesizer: boolean;
    IsGoToSynthesizer: boolean;
    useFragileResin: boolean;
    UseFragileResin: boolean;
    useTransientResin: boolean;
    UseTransientResin: boolean;
    scanDropsAfterRewardEnabled: boolean;
    ScanDropsAfterRewardEnabled: boolean;
    scanDropsAfterRewardSeconds: number;
    ScanDropsAfterRewardSeconds: number;
    oneDragonMode: boolean;
    OneDragonMode: boolean;
    get targetItems(): DotNetList<TargetItem>;
    set targetItems(value: ListInput<TargetItem>);
    get TargetItems(): DotNetList<TargetItem>;
    set TargetItems(value: ListInput<TargetItem>);
    gameCultureInfo: any;
    GameCultureInfo: any;
    stringLocalizer: any;
    StringLocalizer: any;
    resolveResinUsage(): void;
    ResolveResinUsage(): void;
    resolveFightConfig(): void;
    ResolveFightConfig(): void;
    setDefault(): void;
    SetDefault(): void;
    setAutoLeyLineOutcropConfig(config: any): void;
    SetAutoLeyLineOutcropConfig(config: any): void;
}

/** 自动幽境危战参数（AutoStygianOnslaughtParam）。 */
declare class AutoStygianOnslaughtParam {
    constructor();
    constructor(combatScriptBagPath: string);
    resinUsage: ResinUsage;
    ResinUsage: ResinUsage;
    bossNum: number;
    BossNum: number;
    direPrestigeTarget: number;
    DirePrestigeTarget: number;
    autoArtifactSalvage: boolean;
    AutoArtifactSalvage: boolean;
    maxArtifactStar: string | null;
    MaxArtifactStar: string | null;
    specifyResinUse: boolean;
    SpecifyResinUse: boolean;
    get resinPriorityList(): DotNetList<string>;
    set resinPriorityList(value: ListInput<string>);
    get ResinPriorityList(): DotNetList<string>;
    set ResinPriorityList(value: ListInput<string>);
    originalResinUseCount: number;
    OriginalResinUseCount: number;
    condensedResinUseCount: number;
    CondensedResinUseCount: number;
    transientResinUseCount: number;
    TransientResinUseCount: number;
    fragileResinUseCount: number;
    FragileResinUseCount: number;
    combat: any;
    Combat: any;
    fightTeamName: string;
    FightTeamName: string;
    combatScriptBagPath: string;
    CombatScriptBagPath: string;
    strategyName: string | null;
    StrategyName: string | null;
    gameCultureInfo: any;
    GameCultureInfo: any;
    stringLocalizer: any;
    StringLocalizer: any;
    setDefault(): void;
    SetDefault(): void;
    setAutoStygianOnslaughtConfig(config: any): void;
    SetAutoStygianOnslaughtConfig(config: any): void;
    setResinPriorityList(...priorities: string[]): void;
    SetResinPriorityList(...priorities: string[]): void;
    setCombatStrategyPath(strategyName?: string | null): void;
    SetCombatStrategyPath(strategyName?: string | null): void;
}

// ==================== 自动跳过、背包计数与奖励目标 ====================

/** AutoSkipConfig：自动剧情/对话/邀约/弹窗跳过设置（由脚本 new AutoSkipConfig() 使用）。 */
declare class AutoSkipConfig {
    constructor();
    propertyChanged: any;
    PropertyChanged: any;
    propertyChanging: any;
    PropertyChanging: any;
    enabled: boolean;
    Enabled: boolean;
    quicklySkipConversationsEnabled: boolean;
    QuicklySkipConversationsEnabled: boolean;
    /** 剧情梗概（新版）。 */
    synopsisEnabled: boolean;
    SynopsisEnabled: boolean;
    synopsisStyle: string;
    SynopsisStyle: string;
    synopsisDisplayDurationTimeSecond: number;
    SynopsisDisplayDurationTimeSecond: number;
    synopsisDisplaySpeedUpSecond: number;
    SynopsisDisplaySpeedUpSecond: number;
    synopsisPerformance: string;
    SynopsisPerformance: string;
    afterChooseOptionSleepDelay: number;
    AfterChooseOptionSleepDelay: number;
    autoWaitDialogueOptionVoiceEnabled: boolean;
    AutoWaitDialogueOptionVoiceEnabled: boolean;
    dialogueOptionVoiceMaxWaitSeconds: number;
    DialogueOptionVoiceMaxWaitSeconds: number;
    dialogueOptionVoiceVadDiagnosticEnabled: boolean;
    DialogueOptionVoiceVadDiagnosticEnabled: boolean;
    beforeClickConfirmDelay: number;
    BeforeClickConfirmDelay: number;
    autoGetDailyRewardsEnabled: boolean;
    AutoGetDailyRewardsEnabled: boolean;
    autoReExploreEnabled: boolean;
    AutoReExploreEnabled: boolean;
    autoReExploreCharacter: string;
    AutoReExploreCharacter: string;
    clickChatOption: string;
    ClickChatOption: string;
    customPriorityOptionsEnabled: boolean;
    CustomPriorityOptionsEnabled: boolean;
    customPriorityOptions: string;
    CustomPriorityOptions: string;
    autoHangoutEventEnabled: boolean;
    AutoHangoutEventEnabled: boolean;
    autoHangoutCharacterChoose: string;
    AutoHangoutCharacterChoose: string;
    autoHangoutEndChoose: string;
    AutoHangoutEndChoose: string;
    autoHangoutChooseOptionSleepDelay: number;
    AutoHangoutChooseOptionSleepDelay: number;
    autoHangoutPressSkipEnabled: boolean;
    AutoHangoutPressSkipEnabled: boolean;
    runBackgroundEnabled: boolean;
    RunBackgroundEnabled: boolean;
    bringGameToFrontAfterBackgroundDialogEnabled: boolean;
    BringGameToFrontAfterBackgroundDialogEnabled: boolean;
    submitGoodsEnabled: boolean;
    SubmitGoodsEnabled: boolean;
    pictureInPictureEnabled: boolean;
    PictureInPictureEnabled: boolean;
    pictureInPictureSourceType: string;
    PictureInPictureSourceType: string;
    closePopupPagedEnabled: boolean;
    ClosePopupPagedEnabled: boolean;
    skipBuiltInClickOptions: boolean;
    SkipBuiltInClickOptions: boolean;
    isClickFirstChatOption(): boolean;
    IsClickFirstChatOption(): boolean;
    isClickRandomChatOption(): boolean;
    IsClickRandomChatOption(): boolean;
    isClickNoneChatOption(): boolean;
    IsClickNoneChatOption(): boolean;
}
/** AutoSkipConfig.pictureInPictureSourceType 的 C# 枚举名称。 */
declare enum PictureSourceType { TriggerDispatcher = 0, CaptureLoop = 1 }
declare enum SynopsisStyleType { Serious = 0, Funny = 1 }

/** 背包物品计数任务参数（CountInventoryItemParam）。可传给 dispatcher.runCountInventoryItemTask，或作为 SoloTask("CountInventoryItem", param) 的配置。 */
declare class CountInventoryItemParam {
    constructor();
    /** 指定背包分类页；为 null 时按物品数据自动分多页扫描。 */
    gridScreenName: GridScreenName | null;
    GridScreenName: GridScreenName | null;
    /** 要计数的物品标准中文名列表；实际为 List<string>，可用 Add() 或直接赋 JS 数组。 */
    get itemNames(): DotNetList<string>;
    set itemNames(value: ListInput<string>);
    get ItemNames(): DotNetList<string>;
    set ItemNames(value: ListInput<string>);
    iconRecognitionMode: ItemIconRecognitionMode;
    IconRecognitionMode: ItemIconRecognitionMode;
    /** 默认 false；true 时当前页目标均有 sort_order 可提前结束本页扫描。 */
    stopByItemSort: boolean;
    StopByItemSort: boolean;
    /** 校验参数（由调度器调用；非法时抛异常）。 */
    validate(): void;
    Validate(): void;
}
/** 背包标签页（CountInventoryItemParam.gridScreenName）。 */
declare enum GridScreenName {
    Weapons = 0, Artifacts = 1, CharacterDevelopmentItems = 2, Food = 3, Materials = 4,
    Gadget = 5, Quest = 6, PreciousItems = 7, Furnishings = 8, ArtifactSalvage = 9,
    ArtifactSetFilter = 10, Crafting = 11, PartySetupCharacters = 12
}
declare enum ItemIconRecognitionMode { GridIcon = 0, Item = 1 }

/** 奖励停止目标：物品名 + 目标数量。用于 AutoDomainParam.targetItems / AutoBossParam.targetItems 等。 */
declare class TargetItem {
    constructor();
    constructor(itemName: string, targetCount: number);
    itemName: string;
    ItemName: string;
    /** 目标数量（最小为 1）。 */
    targetCount: number;
    TargetCount: number;
    static cloneAll(source?: TargetItem[] | null): TargetItem[];
    static CloneAll(source?: TargetItem[] | null): TargetItem[];
}

// ==================== 统一树脂策略（0.69.0） ====================

/** 每类树脂对应的值；ResinUsage.allowed 为 ResinKindValues<boolean>，counts 为 ResinKindValues<number>。 */
interface ResinKindValues<T> {
    condensed: T; original: T; transient: T; fragile: T;
    Condensed: T; Original: T; Transient: T; Fragile: T;
}
/** 所有任务共用的树脂策略值对象；可 new ResinUsage() 后修改属性。 */
declare class ResinUsage {
    constructor();
    /** Exhaust=刷至允许的树脂耗尽；RunCount=指定成功领奖次数；PerType=按种类指定次数。 */
    mode: ResinUsageMode;
    Mode: ResinUsageMode;
    runCount: number;
    RunCount: number;
    allowed: ResinKindValues<boolean>;
    Allowed: ResinKindValues<boolean>;
    counts: ResinKindValues<number>;
    Counts: ResinKindValues<number>;
    originalTier: OriginalResinTier;
    OriginalTier: OriginalResinTier;
    validate(capability: any): string | null;
    Validate(capability: any): string | null;
}
/** 树脂种类（固定顺序：浓缩、原粹、须臾、脆弱）。 */
declare enum ResinKind { Condensed = 0, Original = 1, Transient = 2, Fragile = 3 }
/** 树脂使用目标控制方式。 */
declare enum ResinUsageMode { Exhaust = 0, RunCount = 1, PerType = 2 }
/** 原粹树脂领奖档位策略。 */
declare enum OriginalResinTier { Default = 0, Prefer40 = 1, Only20 = 2 }

/**
 * OpenCV Mat 图像矩阵
 */
declare class Mat {
    // ==================== 实例属性 ====================

    /** 标志位 */
    readonly flags: any;
    /** 矩阵维度 */
    readonly dims: any;
    /** 行数 */
    readonly rows: any;
    /** 列数 */
    readonly cols: any;
    /** 图像宽度 */
    readonly width: number;
    /** 图像高度 */
    readonly height: number;
    /** 像素数据 */
    readonly data: any;
    /** 数据指针 */
    readonly dataPointer: any;
    /** 数据起始位置 */
    readonly dataStart: any;
    /** 数据结束位置 */
    readonly dataEnd: any;
    /** 数据限制位置 */
    readonly dataLimit: any;
    /** 原生指针 */
    readonly cvPtr: any;
    /** 是否已释放 */
    readonly isDisposed: any;
    /** 是否启用释放 */
    readonly isEnabledDispose: any;

    // ==================== 静态属性 ====================

    /** 索引器 */
    static readonly indexer: any;
    /** 非安全索引器 */
    static readonly unsafeIndexer: any;

    // ==================== 静态方法 ====================

    /**
     * 从原生指针创建 Mat
     * @param pointer 原生指针
     */
    static fromNativePointer(pointer: any): Mat;

    /**
     * 从像素数据创建 Mat
     * @param width 宽度
     * @param height 高度
     * @param data 像素数据
     */
    static fromPixelData(width: number, height: number, data: any): Mat;

    /**
     * 从像素数据创建 Mat
     * @param width 宽度
     * @param height 高度
     * @param type 数据类型
     * @param data 像素数据
     */
    static fromPixelData(width: number, height: number, type: number, data: any): Mat;

    /**
     * 从像素数据创建 Mat
     * @param width 宽度
     * @param height 高度
     * @param type 数据类型
     * @param data 像素数据
     * @param step 步长
     */
    static fromPixelData(width: number, height: number, type: number, data: any, step: any): Mat;

    /**
     * 从流创建 Mat
     * @param stream 流对象
     */
    static fromStream(stream: any): Mat;

    /**
     * 从流创建 Mat
     * @param stream 流对象
     * @param mode 读取模式
     */
    static fromStream(stream: any, mode: any): Mat;

    /**
     * 解码图像数据
     * @param data 图像数据
     */
    static imDecode(data: any): Mat;

    /**
     * 解码图像数据
     * @param data 图像数据
     * @param flags 解码标志
     */
    static imDecode(data: any, flags: any): Mat;

    /**
     * 从图像数据创建 Mat
     * @param imageData 图像数据
     */
    static fromImageData(imageData: any): Mat;

    /**
     * 从图像数据创建 Mat
     * @param imageData 图像数据
     * @param flags 标志
     */
    static fromImageData(imageData: any, flags: any): Mat;

    /**
     * 创建对角矩阵
     * @param mat 输入矩阵
     */
    static diag(mat: Mat): Mat;

    /**
     * 创建零矩阵
     * @param size 尺寸对象
     * @param type 数据类型
     */
    static zeros(size: any, type: number): Mat;

    /**
     * 创建零矩阵
     * @param rows 行数
     * @param cols 列数
     * @param type 数据类型
     */
    static zeros(rows: number, cols: number, type: number): Mat;

    /**
     * 创建全1矩阵
     * @param size 尺寸对象
     * @param type 数据类型
     */
    static ones(size: any, type: number): Mat;

    /**
     * 创建全1矩阵
     * @param rows 行数
     * @param cols 列数
     * @param type 数据类型
     */
    static ones(rows: number, cols: number, type: number): Mat;

    /**
     * 创建单位矩阵
     * @param size 尺寸对象
     * @param type 数据类型
     */
    static eye(size: any, type: number): Mat;

    /**
     * 创建单位矩阵
     * @param rows 行数
     * @param cols 列数
     * @param type 数据类型
     */
    static eye(rows: number, cols: number, type: number): Mat;

    /**
     * 从数组创建 Mat
     * @param array 数组
     */
    static fromArray(array: any[]): Mat;

    // ==================== 生命周期方法 ====================

    /** 释放资源 */
    release(): void;
    /** 释放资源 */
    dispose(): void;
    /** 如果已释放则抛出异常 */
    throwIfDisposed(): void;

    // ==================== 算术运算 ====================

    /** 一元正运算 */
    plus(): any;
    /** 取反 */
    negate(): any;
    /**
     * 矩阵加法
     * @param other 另一个矩阵或标量值
     * @returns 相加后的新矩阵
     */
    add(other: Mat | any): Mat;
    /**
     * 矩阵减法
     * @param other 另一个矩阵或标量值
     * @returns 相减后的新矩阵
     */
    subtract(other: Mat | any): Mat;
    /**
     * 矩阵乘法
     * @param other 另一个矩阵或标量值
     * @returns 相乘后的新矩阵
     */
    multiply(other: Mat | any): Mat;
    /**
     * 矩阵除法
     * @param other 另一个矩阵或标量值
     * @returns 相除后的新矩阵
     */
    divide(other: Mat | any): Mat;

    // ==================== 位运算 ====================

    /**
     * 按位与运算
     * @param other 另一个矩阵或标量值
     * @returns 按位与后的新矩阵
     */
    bitwiseAnd(other: Mat | any): Mat;
    /**
     * 按位或运算
     * @param other 另一个矩阵或标量值
     * @returns 按位或后的新矩阵
     */
    bitwiseOr(other: Mat | any): Mat;
    /**
     * 按位异或运算
     * @param other 另一个矩阵或标量值
     * @returns 按位异或后的新矩阵
     */
    xor(other: Mat | any): Mat;
    /** 按位取反 */
    onesComplement(): any;

    // ==================== 比较运算 ====================

    /**
     * 逐元素小于比较
     * @param other 另一个矩阵或标量值
     * @returns 比较结果矩阵
     */
    lessThan(other: Mat | any): Mat;
    /**
     * 逐元素小于等于比较
     * @param other 另一个矩阵或标量值
     * @returns 比较结果矩阵
     */
    lessThanOrEqual(other: Mat | any): Mat;
    /**
     * 逐元素不等于比较
     * @param other 另一个矩阵或标量值
     * @returns 比较结果矩阵
     */
    notEquals(other: Mat | any): Mat;
    /**
     * 逐元素大于比较
     * @param other 另一个矩阵或标量值
     * @returns 比较结果矩阵
     */
    greaterThan(other: Mat | any): Mat;
    /**
     * 逐元素大于等于比较
     * @param other 另一个矩阵或标量值
     * @returns 比较结果矩阵
     */
    greaterThanOrEqual(other: Mat | any): Mat;

    // ==================== 行列访问 ====================

    /**
     * 获取 UMat
     * @param accessFlag 访问标志
     * @param usageFlags 用途标志
     * @returns UMat 对象
     */
    getUMat(accessFlag: number, usageFlags: number): any;
    /**
     * 获取指定列
     * @param x 列索引
     * @returns 列矩阵
     */
    col(x: number): Mat;
    /**
     * 获取列范围
     * @param range 列范围对象
     * @returns 列范围子矩阵
     */
    colRange(range: any): Mat;
    /**
     * 获取列范围
     * @param startCol 起始列索引
     * @param endCol 结束列索引
     * @returns 列范围子矩阵
     */
    colRange(startCol: number, endCol: number): Mat;
    /**
     * 获取指定行
     * @param y 行索引
     * @returns 行矩阵
     */
    row(y: number): Mat;
    /**
     * 获取行范围
     * @param range 行范围对象
     * @returns 行范围子矩阵
     */
    rowRange(range: any): Mat;
    /**
     * 获取行范围
     * @param startRow 起始行索引
     * @param endRow 结束行索引
     * @returns 行范围子矩阵
     */
    rowRange(startRow: number, endRow: number): Mat;
    /**
     * 获取对角线
     * @param d 对角线索引，0 表示主对角线，正值表示上方，负值表示下方
     * @returns 对角线矩阵
     */
    diag(d?: number): Mat;
    /**
     * 获取子矩阵（通过 Rect）
     * @param rect 矩形区域
     * @returns 子矩阵
     */
    subMat(rect: any): Mat;
    /**
     * 获取子矩阵（通过行列范围）
     * @param rowRange 行范围
     * @param colRange 列范围
     * @returns 子矩阵
     */
    subMat(rowRange: any, colRange: any): Mat;
    /**
     * 获取子矩阵（通过行列起止索引）
     * @param rowStart 起始行
     * @param rowEnd 结束行
     * @param colStart 起始列
     * @param colEnd 结束列
     * @returns 子矩阵
     */
    subMat(rowStart: number, rowEnd: number, colStart: number, colEnd: number): Mat;

    // ==================== 矩阵操作 ====================

    /**
     * 克隆矩阵
     * @returns 矩阵的深拷贝
     */
    clone(): Mat;
    /**
     * 克隆矩阵的 ROI 区域
     * @param roi 感兴趣区域（Rect）
     * @returns ROI 区域的深拷贝
     */
    clone(roi: any): Mat;
    /**
     * 拷贝到目标矩阵
     * @param dst 目标矩阵
     * @param mask 掩码矩阵
     */
    copyTo(dst: Mat, mask: Mat): void;
    /**
     * 转换数据类型
     * @param dst 目标矩阵
     * @param rtype 目标类型（如 CV_8U, CV_32F 等）
     * @param alpha 缩放因子
     * @param beta 偏移量
     */
    convertTo(dst: Mat, rtype: number, alpha: number, beta: number): void;
    /**
     * 赋值给目标矩阵
     * @param dst 目标矩阵
     * @param type 目标类型
     */
    assignTo(dst: Mat, type: number): void;
    /**
     * 设置矩阵值
     * @param value 要设置的值（Scalar）
     * @param mask 掩码（可选的 InputArray）
     * @returns 当前矩阵
     */
    setTo(value: any, mask: any): Mat;
    /**
     * 改变矩阵形状
     * @param cn 新的通道数
     * @param rows 新的行数（0 表示不变）
     * @returns 重塑后的矩阵
     */
    reshape(cn: number, rows: number): Mat;
    /** 转置 (返回 MatExpr) */
    t(): any;
    /**
     * 求逆矩阵
     * @param method 求逆方法（如 DECOMP_LU, DECOMP_SVD 等）
     * @returns 逆矩阵（MatExpr）
     */
    inv(method: number): any;
    /**
     * 逐元素乘法
     * @param m 另一个矩阵（InputArray）
     * @param scale 缩放因子
     * @returns 逐元素乘积（MatExpr）
     */
    mul(m: any, scale: number): any;
    /**
     * 叉积
     * @param m 另一个矩阵
     * @returns 叉积结果矩阵
     */
    cross(m: Mat): Mat;
    /**
     * 点积
     * @param m 另一个矩阵
     * @returns 点积结果
     */
    dot(m: Mat): number;

    // ==================== 矩阵创建与尺寸 ====================

    /**
     * 创建矩阵（通过 Size）
     * @param size 矩阵尺寸
     * @param type 矩阵类型（如 CV_8UC3）
     */
    create(size: any, type: number): void;
    /**
     * 创建矩阵（通过行列数）
     * @param rows 行数
     * @param cols 列数
     * @param type 矩阵类型（如 CV_8UC3）
     */
    create(rows: number, cols: number, type: number): void;
    /**
     * 预留行空间
     * @param sz 预留的行数
     */
    reserve(sz: number): void;
    /**
     * 预留缓冲区空间
     * @param sz 预留的字节数
     */
    reserveBuffer(sz: number): void;
    /**
     * 调整矩阵大小
     * @param sz 新的行数
     */
    resize(sz: number): void;
    /**
     * 调整矩阵大小并用值填充
     * @param sz 新的行数
     * @param s 填充值（Scalar）
     */
    resize(sz: number, s: any): void;
    /**
     * 调整矩阵大小并指定边界
     * @param sz 新的行数
     * @param s 填充值（Scalar）
     * @param top 上边界
     * @param bottom 下边界
     */
    resize(sz: number, s: any, top: number, bottom: number): void;
    /**
     * 删除末尾行
     * @param nelems 要删除的行数
     */
    popBack(nelems: number): void;
    /**
     * 追加行
     * @param m 要追加的矩阵
     */
    pushBack(m: Mat): void;

    // ==================== ROI 操作 ====================

    /**
     * 定位 ROI 在父矩阵中的位置
     * @param wholeSize 输出：父矩阵尺寸（Size）
     * @param ofs 输出：ROI 偏移量（Point）
     */
    locateROI(wholeSize: any, ofs: any): void;
    /**
     * 调整 ROI 边界
     * @param dtop 上边界调整量
     * @param dbottom 下边界调整量
     * @param dleft 左边界调整量
     * @param dright 右边界调整量
     * @returns 调整后的矩阵
     */
    adjustROI(dtop: number, dbottom: number, dleft: number, dright: number): Mat;

    // ==================== 矩阵信息 ====================

    /** 是否连续存储 */
    isContinuous(): any;
    /** 是否为子矩阵 */
    isSubmatrix(): any;
    /** 单个元素字节大小 */
    elemSize(): any;
    /** 单通道元素字节大小 */
    elemSize1(): any;
    /** 获取矩阵类型 */
    type(): any;
    /** 获取矩阵深度 */
    depth(): any;
    /** 获取通道数 */
    channels(): any;
    /**
     * 获取归一化步长
     * @param i 维度索引
     * @returns 归一化后的步长值
     */
    step1(i: number): number;
    /** 是否为空矩阵 */
    empty(): any;
    /**
     * 获取元素总数
     * @returns 矩阵中所有元素的数量
     */
    total(): number;
    /**
     * 获取指定维度范围的元素总数
     * @param startDim 起始维度
     * @param endDim 结束维度
     * @returns 元素数量
     */
    total(startDim: number, endDim: number): number;
    /**
     * 检查向量
     * @param elemChannels 期望的通道数
     * @param depth 期望的深度
     * @param requireContinuous 是否要求连续存储
     * @returns 向量长度，如果不是向量则返回 -1
     */
    checkVector(elemChannels: number, depth: number, requireContinuous: boolean): number;
    /**
     * 获取数据指针（单维索引）
     * @param i0 第一维索引
     * @returns 数据指针
     */
    ptr(i0: number): any;
    /**
     * 获取数据指针（二维索引）
     * @param i0 第一维索引
     * @param i1 第二维索引
     * @returns 数据指针
     */
    ptr(i0: number, i1: number): any;
    /**
     * 获取数据指针（三维索引）
     * @param i0 第一维索引
     * @param i1 第二维索引
     * @param i2 第三维索引
     * @returns 数据指针
     */
    ptr(i0: number, i1: number, i2: number): any;
    /**
     * 获取矩阵尺寸
     * @returns Size 对象
     */
    size(): any;
    /**
     * 获取指定维度的大小
     * @param dim 维度索引
     * @returns 该维度的大小
     */
    size(dim: number): number;
    /**
     * 获取步长
     * @returns 步长值
     */
    step(): number;
    /**
     * 获取指定维度的步长
     * @param dim 维度索引
     * @returns 该维度的步长
     */
    step(dim: number): number;

    // ==================== 数据输出与克隆 ====================

    /**
     * 转储矩阵内容为字符串
     * @param format 输出格式（DumpFormat）
     * @returns 矩阵内容的字符串表示
     */
    dump(format: any): string;
    /** 创建同类型空矩阵 */
    emptyClone(): any;

    // ==================== 索引器与元素访问 ====================

    /** 获取通用索引器 */
    getGenericIndexer(): any;
    /** 获取非安全通用索引器 */
    getUnsafeGenericIndexer(): any;
    /**
     * 获取元素值（一维索引）
     * @param i0 第一维索引
     * @returns 元素值
     */
    get(i0: number): any;
    /**
     * 获取元素值（二维索引）
     * @param i0 行索引
     * @param i1 列索引
     * @returns 元素值
     */
    get(i0: number, i1: number): any;
    /**
     * 获取元素值（三维索引）
     * @param i0 第一维索引
     * @param i1 第二维索引
     * @param i2 第三维索引
     * @returns 元素值
     */
    get(i0: number, i1: number, i2: number): any;
    /**
     * 获取元素值（一维索引，get 的别名）
     * @param i0 第一维索引
     * @returns 元素值
     */
    at(i0: number): any;
    /**
     * 获取元素值（二维索引，get 的别名）
     * @param i0 行索引
     * @param i1 列索引
     * @returns 元素值
     */
    at(i0: number, i1: number): any;
    /**
     * 获取元素值（三维索引，get 的别名）
     * @param i0 第一维索引
     * @param i1 第二维索引
     * @param i2 第三维索引
     * @returns 元素值
     */
    at(i0: number, i1: number, i2: number): any;
    /**
     * 设置元素值（一维索引）
     * @param i0 第一维索引
     * @param value 要设置的值
     */
    set(i0: number, value: any): void;
    /**
     * 设置元素值（二维索引）
     * @param i0 行索引
     * @param i1 列索引
     * @param value 要设置的值
     */
    set(i0: number, i1: number, value: any): void;
    /**
     * 设置元素值（三维索引）
     * @param i0 第一维索引
     * @param i1 第二维索引
     * @param i2 第三维索引
     * @param value 要设置的值
     */
    set(i0: number, i1: number, i2: number, value: any): void;
    /**
     * 获取数组数据
     * @param idx 索引数组
     * @returns 数组数据
     */
    getArray(idx: any): any;
    /**
     * 获取二维数组数据
     * @param idx 索引数组
     * @returns 二维数组数据
     */
    getRectangularArray(idx: any): any;
    /**
     * 设置数组数据
     * @param data 要设置的数组数据
     */
    setArray(data: any): void;
    /**
     * 设置二维数组数据
     * @param data 要设置的二维数组数据
     */
    setRectangularArray(data: any): void;
    /**
     * 索引器访问
     * @param i0 第一维索引
     * @param i1 第二维索引（可选）
     * @param i2 第三维索引（可选）
     * @returns 元素值
     */
    item(i0: number, i1?: number, i2?: number): any;

    // ==================== 序列化 ====================

    /**
     * 转换为字节数组
     * @param ext 图像格式扩展名（如 ".png", ".jpg"）
     * @param prms 编码参数
     * @returns 字节数组
     */
    toBytes(ext: string, prms: any): any;
    /**
     * 转换为内存流
     * @param ext 图像格式扩展名（如 ".png", ".jpg"）
     * @param prms 编码参数
     * @returns 内存流
     */
    toMemoryStream(ext: string, prms: any): any;
    /**
     * 写入流
     * @param stream 目标流
     * @param ext 图像格式扩展名（如 ".png", ".jpg"）
     * @param prms 编码参数
     */
    writeToStream(stream: any, ext: string, prms: any): void;

    // ==================== 其他工具方法 ====================

    /**
     * 获取对齐信息
     * @param value 对齐值
     * @returns 对齐后的值
     */
    alignment(value: number): number;
    /** 类型转换 */
    cast(): any;
    /** 作为 Span 返回 */
    asSpan(): any;

    // ==================== forEach 遍历方法 ====================

    /**
     * 按字节遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsByte(callback: Function): void;
    /**
     * 按 Vec2b 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec2b(callback: Function): void;
    /**
     * 按 Vec3b 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec3b(callback: Function): void;
    /**
     * 按 Vec4b 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec4b(callback: Function): void;
    /**
     * 按 Vec6b 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec6b(callback: Function): void;
    /**
     * 按 Int16 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsInt16(callback: Function): void;
    /**
     * 按 Vec2s 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec2s(callback: Function): void;
    /**
     * 按 Vec3s 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec3s(callback: Function): void;
    /**
     * 按 Vec4s 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec4s(callback: Function): void;
    /**
     * 按 Vec6s 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec6s(callback: Function): void;
    /**
     * 按 Int32 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsInt32(callback: Function): void;
    /**
     * 按 Vec2i 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec2i(callback: Function): void;
    /**
     * 按 Vec3i 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec3i(callback: Function): void;
    /**
     * 按 Vec4i 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec4i(callback: Function): void;
    /**
     * 按 Vec6i 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec6i(callback: Function): void;
    /**
     * 按 Float 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsFloat(callback: Function): void;
    /**
     * 按 Vec2f 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec2f(callback: Function): void;
    /**
     * 按 Vec3f 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec3f(callback: Function): void;
    /**
     * 按 Vec4f 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec4f(callback: Function): void;
    /**
     * 按 Vec6f 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec6f(callback: Function): void;
    /**
     * 按 Double 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsDouble(callback: Function): void;
    /**
     * 按 Vec2d 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec2d(callback: Function): void;
    /**
     * 按 Vec3d 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec3d(callback: Function): void;
    /**
     * 按 Vec4d 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec4d(callback: Function): void;
    /**
     * 按 Vec6d 遍历矩阵元素
     * @param callback 回调函数
     */
    forEachAsVec6d(callback: Function): void;

    // ==================== 数学运算 ====================

    /** 取绝对值 */
    abs(): any;
    /** 缩放并取绝对值 */
    convertScaleAbs(alpha: number, beta: number): Mat;
    /** 查找表变换 */
    lUT(lut: Mat): Mat;
    /** 求和 */
    sum(): any;
    /** 统计非零元素个数 */
    countNonZero(): any;
    /** 查找非零元素 */
    findNonZero(): any;
    /** 求均值 */
    mean(mask: Mat): any;
    /** 求均值和标准差 */
    meanStdDev(mean: any, stddev: any, mask: any): void;
    /** 求范数 */
    norm(normType: number, mask: any): number;
    /** 归一化 */
    normalize(alpha: number, beta: number, normType: number, dtype: number, mask: any): Mat;
    /** 求最小最大值及位置 */
    minMaxLoc(minVal: any, maxVal: any): void;
    minMaxLoc(minVal: any, maxVal: any, minLoc: any, maxLoc: any, mask: any): void;
    /** 求最小最大值及索引 */
    minMaxIdx(minVal: any, maxVal: any): void;
    minMaxIdx(minVal: any, maxVal: any, minIdx: any, maxIdx: any, mask: any): void;
    /** 矩阵规约 */
    reduce(dim: number, rtype: number, dtype: number): Mat;

    // ==================== 通道操作 ====================

    /** 分离通道 */
    split(): any;
    /** 提取通道 */
    extractChannel(coi: number): Mat;
    /** 插入通道 */
    insertChannel(ch: Mat, coi: number): void;

    // ==================== 元素级运算 ====================

    /** 翻转矩阵 */
    flip(flipCode: number): Mat;
    /** 重复矩阵 */
    repeat(ny: number, nx: number): Mat;
    /** 范围检测 */
    inRange(lowerb: any, upperb: any): Mat;
    /** 开方 */
    sqrt(): any;
    /** 幂运算 */
    pow(power: number): Mat;
    /** 指数运算 */
    exp(): any;
    /** 对数运算 */
    log(): any;
    /** 检查值范围 */
    checkRange(quiet: boolean): boolean;
    checkRange(quiet: boolean, pos: any, minVal: number, maxVal: number): boolean;
    /** 修补 NaN 值 */
    patchNaNs(val: number): void;

    // ==================== 线性代数 ====================

    /** 计算转置矩阵乘积 */
    mulTransposed(aTa: boolean, delta: any, scale: number, dtype: number): Mat;
    /** 转置 */
    transpose(): any;
    /** 变换 */
    transform(m: Mat): Mat;
    /** 透视变换 */
    perspectiveTransform(m: Mat): Mat;
    /** 补全对称矩阵 */
    completeSymm(lowerToUpper: boolean): void;
    /** 设置为单位矩阵 */
    setIdentity(s: any): void;
    /** 求行列式 */
    determinant(): any;
    /** 求迹 */
    trace(): any;

    // ==================== 排序 ====================

    /** 排序 */
    sort(flags: number): Mat;
    /** 排序并返回索引 */
    sortIdx(flags: number): Mat;

    // ==================== 频域变换 ====================

    /** 离散傅里叶变换 */
    dft(flags: number, nonzeroRows: number): Mat;
    /** 逆离散傅里叶变换 */
    idft(flags: number, nonzeroRows: number): Mat;
    /** 离散余弦变换 */
    dct(flags: number): Mat;
    /** 逆离散余弦变换 */
    idct(flags: number): Mat;

    // ==================== 随机数 ====================

    /** 生成均匀分布随机数 */
    randu(low: any, high: any): void;
    /** 生成正态分布随机数 */
    randn(mean: any, stddev: any): void;
    /** 随机打乱 */
    randShuffle(iterFactor: number): void;
    randShuffle(iterFactor: number, rng: any): void;

    // ==================== 绘图方法 ====================

    /** 画线 */
    line(x1: number, y1: number, x2: number, y2: number, color: any, thickness: number): void;
    line(x1: number, y1: number, x2: number, y2: number, color: any, thickness: number, lineType: number, shift: number): void;
    /** 画矩形 */
    rectangle(pt1: any, pt2: any, color: any, thickness: number, lineType: number): void;
    rectangle(rect: any, color: any, thickness: number, lineType: number, shift: number, param6: any): void;
    /** 画圆 */
    circle(centerX: number, centerY: number, radius: number, color: any, thickness: number, lineType: number): void;
    circle(centerX: number, centerY: number, radius: number, color: any, thickness: number, lineType: number, shift: number): void;
    /** 画椭圆 */
    ellipse(box: any, color: any, thickness: number, lineType: number): void;
    ellipse(center: any, axes: any, angle: number, startAngle: number, endAngle: number, color: any, thickness: number, lineType: number, shift: number): void;
    /** 画标记 */
    drawMarker(position: any, color: any, markerType: number, markerSize: number, thickness: number, lineType: number): void;
    /** 填充凸多边形 */
    fillConvexPoly(pts: any, color: any, lineType: number, shift: number): void;
    /** 填充多边形 */
    fillPoly(pts: any, color: any, lineType: number, shift: number, offset: any): void;
    /** 画折线/多边形 */
    polylines(pts: any, isClosed: boolean, color: any, thickness: number, lineType: number, shift: number): void;
    /** 绘制文字 */
    putText(text: string, org: any, fontFace: number, fontScale: number, color: any, thickness: number, lineType: number, bottomLeftOrigin: boolean): void;

    // ==================== 图像编解码与保存 ====================

    /** 编码图像 */
    imEncode(ext: string, prms: any): any;
    /** 写入图像文件 */
    imWrite(fileName: string, prms: any): boolean;
    /** 保存图像 */
    saveImage(fileName: string, prms: any): boolean;

    // ==================== 边界与滤波 ====================

    /** 扩展边界 */
    copyMakeBorder(top: number, bottom: number, left: number, right: number, borderType: number, value: any): Mat;
    /** 中值滤波 */
    medianBlur(ksize: number): Mat;
    /** 高斯模糊 */
    gaussianBlur(ksize: any, sigmaX: number, sigmaY: number, borderType: number): Mat;
    /** 双边滤波 */
    bilateralFilter(d: number, sigmaColor: number, sigmaSpace: number, borderType: number): Mat;
    /** 方框滤波 */
    boxFilter(ddepth: number, ksize: any, anchor: any, normalize: boolean, borderType: number): Mat;
    /** 均值模糊 */
    blur(ksize: any, anchor: any, borderType: number): Mat;
    /** 自定义卷积滤波 */
    filter2D(ddepth: number, kernel: Mat, anchor: any, delta: number, borderType: number): Mat;
    /** 可分离滤波 */
    sepFilter2D(ddepth: number, kernelX: Mat, kernelY: Mat, anchor: any, delta: number, borderType: number): Mat;

    // ==================== 边缘检测与梯度 ====================

    /** Sobel 算子 */
    sobel(ddepth: number, dx: number, dy: number, ksize: number, scale: number, delta: number, borderType: number): Mat;
    /** Scharr 算子 */
    scharr(ddepth: number, dx: number, dy: number, scale: number, delta: number, borderType: number): Mat;
    /** Laplacian 算子 */
    laplacian(ddepth: number, ksize: number, scale: number, delta: number, borderType: number): Mat;
    /** Canny 边缘检测 */
    canny(threshold1: number, threshold2: number, apertureSize: number, l2Gradient: boolean): Mat;

    // ==================== 角点检测 ====================

    /** 角点特征值和特征向量 */
    cornerEigenValsAndVecs(blockSize: number, ksize: number, borderType: number): Mat;
    /** 预角点检测 */
    preCornerDetect(ksize: number, borderType: number): Mat;
    /** 亚像素角点精确化 */
    cornerSubPix(corners: any, winSize: any, zeroZone: any, criteria: any): void;
    /** 检测优质特征点 */
    goodFeaturesToTrack(maxCorners: number, qualityLevel: number, minDistance: number, mask: any, blockSize: number, useHarrisDetector: boolean, k: number): any;

    // ==================== 霍夫变换 ====================

    /** 霍夫直线变换 */
    houghLines(rho: number, theta: number, threshold: number, srn: number, stn: number): Mat;
    /** 概率霍夫直线变换 */
    houghLinesP(rho: number, theta: number, threshold: number, minLineLength: number, maxLineGap: number): Mat;
    /** 霍夫圆变换 */
    houghCircles(method: number, dp: number, minDist: number, param1: number, param2: number, minRadius: number, maxRadius: number): Mat;

    // ==================== 形态学操作 ====================

    /** 膨胀 */
    dilate(element: Mat, anchor: any, iterations: number, borderType: number, borderValue: any): Mat;
    /** 腐蚀 */
    erode(element: Mat, anchor: any, iterations: number, borderType: number, borderValue: any): Mat;
    /** 形态学变换 */
    morphologyEx(op: number, element: Mat, anchor: any, iterations: number, borderType: number, borderValue: any): Mat;

    // ==================== 几何变换 ====================

    /** 仿射变换 */
    warpAffine(m: Mat, dsize: any, flags: number, borderMode: number, borderValue: any): Mat;
    /** 透视变换 */
    warpPerspective(m: Mat, dsize: any, flags: number, borderMode: number, borderValue: any): Mat;
    /** 重映射 */
    remap(map1: Mat, map2: Mat, interpolation: number, borderMode: number, borderValue: any): Mat;
    /** 反转仿射变换 */
    invertAffineTransform(): any;
    /** 获取子像素精度矩形 */
    getRectSubPix(patchSize: any, center: any, patchType: number): Mat;

    // ==================== 累积操作 ====================

    /** 累积 */
    accumulate(mask: Mat): void;
    /** 平方累积 */
    accumulateSquare(mask: Mat): void;
    /** 创建汉宁窗 */
    createHanningWindow(winSize: any, type: number): void;

    // ==================== 阈值处理 ====================

    /** 阈值处理 */
    threshold(thresh: number, maxval: number, type: number): Mat;
    /** 自适应阈值处理 */
    adaptiveThreshold(maxValue: number, adaptiveMethod: number, thresholdType: number, blockSize: number, c: number): Mat;

    // ==================== 图像金字塔 ====================

    /** 下采样 */
    pyrDown(dstSize: any, borderType: number): Mat;
    /** 上采样 */
    pyrUp(dstSize: any, borderType: number): Mat;
    /** 构建金字塔 */
    buildPyramid(maxLevel: number, borderType: number): any;

    // ==================== 相机标定与校正 ====================

    /** 去畸变 */
    undistort(cameraMatrix: Mat, distCoeffs: Mat, newCameraMatrix: Mat): Mat;
    /** 获取默认新相机矩阵 */
    getDefaultNewCameraMatrix(imgSize: any, centerPrincipalPoint: boolean): Mat;
    /** 去畸变点 */
    undistortPoints(cameraMatrix: Mat, distCoeffs: Mat, r: Mat, p: Mat): Mat;

    // ==================== 直方图处理 ====================

    /** 直方图均衡化 */
    equalizeHist(): any;

    // ==================== 图像分割 ====================

    /** 分水岭算法 */
    watershed(markers: Mat): void;
    /** 均值漂移滤波 */
    pyrMeanShiftFiltering(sp: number, sr: number, maxLevel: number, termcrit: any): Mat;
    /** GrabCut 分割 */
    grabCut(mask: Mat, rect: any, bgdModel: Mat, fgdModel: Mat, iterCount: number, mode: number): void;
    /**
     * 漫水填充
     * @param seedPoint 种子点
     * @param newVal 填充的新颜色值
     */
    floodFill(seedPoint: any, newVal: any): number;
    /**
     * 漫水填充
     * @param seedPoint 种子点
     * @param newVal 填充的新颜色值
     * @param rect 输出的最小包围矩形
     */
    floodFill(seedPoint: any, newVal: any, rect: any): number;
    /**
     * 漫水填充（完整参数）
     * @param seedPoint 种子点
     * @param newVal 填充的新颜色值
     * @param rect 输出的最小包围矩形
     * @param loDiff 下界差值
     * @param upDiff 上界差值
     * @param flags 标志位
     */
    floodFill(seedPoint: any, newVal: any, rect: any, loDiff: any, upDiff: any, flags: number): number;
    /**
     * 漫水填充（带掩码）
     * @param seedPoint 种子点
     * @param newVal 填充的新颜色值
     * @param rect 输出的最小包围矩形
     * @param loDiff 下界差值
     * @param upDiff 上界差值
     * @param flags 标志位
     * @param mask 掩码矩阵
     */
    floodFill(seedPoint: any, newVal: any, rect: any, loDiff: any, upDiff: any, flags: number, mask: Mat): number;

    // ==================== 颜色空间转换 ====================

    /** 颜色空间转换 */
    cvtColor(code: number, dstCn: number): Mat;

    // ==================== 图像矩与模板匹配 ====================

    /** 计算图像矩 */
    moments(binaryImage: boolean): any;
    /** 模板匹配 */
    matchTemplate(templ: Mat, method: number, mask: Mat): Mat;

    // ==================== 连通域分析 ====================

    /** 连通域标记 */
    connectedComponents(labels: Mat, connectivity: number): number;
    connectedComponents(labels: Mat, connectivity: number, ltype: number): number;
    /** 连通域标记（带统计信息） */
    connectedComponentsWithStats(labels: Mat, stats: Mat, centroids: Mat, connectivity: number): number;
    connectedComponentsWithStats(labels: Mat, stats: Mat, centroids: Mat, connectivity: number, ltype: number): number;
    /** 连通域标记（扩展版） */
    connectedComponentsEx(connectivity: number): any;

    // ==================== 轮廓操作 ====================

    /** 查找轮廓 */
    findContours(contours: any, hierarchy: any, mode: number, method: number, offset: any): void;
    /** 查找轮廓（返回数组） */
    findContoursAsArray(mode: number, method: number, offset: any): any;
    /** 查找轮廓（返回 Mat） */
    findContoursAsMat(mode: number, method: number, offset: any): any;
    /** 绘制轮廓 */
    drawContours(contours: any, contourIdx: number, color: any, thickness: number, lineType: number, hierarchy: any, maxLevel: number, offset: any): void;

    // ==================== 形状分析 ====================

    /** 多边形逼近 */
    approxPolyDP(epsilon: number, closed: boolean): Mat;
    /** 计算弧长 */
    arcLength(closed: boolean): number;
    /** 计算外接矩形 */
    boundingRect(): any;
    /** 计算轮廓面积 */
    contourArea(oriented: boolean): number;
    /** 最小面积外接矩形 */
    minAreaRect(): any;
    /** 最小外接圆 */
    minEnclosingCircle(center: any, radius: any): void;
    /** 凸包 */
    convexHull(hull: Mat, clockwise: boolean): void;
    /** 凸包点集 */
    convexHullPoints(clockwise: boolean): any;
    /** 凸包浮点点集 */
    convexHullFloatPoints(clockwise: boolean): any;
    /** 凸包索引 */
    convexHullIndices(clockwise: boolean): any;
    /** 凸缺陷 */
    convexityDefects(convexHull: Mat): Mat;
    /** 凸缺陷（Vec 格式） */
    convexityDefectsAsVec(convexHull: Mat): any;
    /** 是否为凸轮廓 */
    isContourConvex(): any;
    /** 拟合椭圆 */
    fitEllipse(): any;
    /** 拟合二维直线 */
    fitLine2D(distType: number, param: number, reps: number, aeps: number): any;
    /** 拟合三维直线 */
    fitLine3D(distType: number, param: number, reps: number, aeps: number): any;
    /** 点与多边形的关系测试 */
    pointPolygonTest(pt: any, measureDist: boolean): number;

    // ==================== 距离变换 ====================

    /** 距离变换 */
    distanceTransform(distanceType: number, maskSize: number): Mat;

    // ==== BEGIN AUTO-GENERATED ALIASES ====
    declare readonly Flags: typeof Mat.prototype.flags;

    declare readonly Dims: typeof Mat.prototype.dims;
    declare readonly Rows: typeof Mat.prototype.rows;
    declare readonly Cols: typeof Mat.prototype.cols;
    declare readonly Width: typeof Mat.prototype.width;
    declare readonly Height: typeof Mat.prototype.height;
    declare readonly Data: typeof Mat.prototype.data;
    declare readonly DataPointer: typeof Mat.prototype.dataPointer;
    declare readonly DataStart: typeof Mat.prototype.dataStart;
    declare readonly DataEnd: typeof Mat.prototype.dataEnd;
    declare readonly DataLimit: typeof Mat.prototype.dataLimit;
    declare readonly CvPtr: typeof Mat.prototype.cvPtr;
    declare readonly IsDisposed: typeof Mat.prototype.isDisposed;
    declare readonly IsEnabledDispose: typeof Mat.prototype.isEnabledDispose;
    declare static readonly Indexer: typeof Mat.indexer;
    declare static readonly UnsafeIndexer: typeof Mat.unsafeIndexer;
    declare static FromNativePointer: typeof Mat.fromNativePointer;
    declare static FromPixelData: typeof Mat.fromPixelData;
    declare static FromStream: typeof Mat.fromStream;
    declare static ImDecode: typeof Mat.imDecode;
    declare static FromImageData: typeof Mat.fromImageData;
    declare static Diag: typeof Mat.diag;
    declare static Zeros: typeof Mat.zeros;
    declare static Ones: typeof Mat.ones;
    declare static Eye: typeof Mat.eye;
    declare static FromArray: typeof Mat.fromArray;
    declare Release: typeof Mat.prototype.release;
    declare Dispose: typeof Mat.prototype.dispose;
    declare ThrowIfDisposed: typeof Mat.prototype.throwIfDisposed;
    declare Plus: typeof Mat.prototype.plus;
    declare Negate: typeof Mat.prototype.negate;
    declare Add: typeof Mat.prototype.add;
    declare Subtract: typeof Mat.prototype.subtract;
    declare Multiply: typeof Mat.prototype.multiply;
    declare Divide: typeof Mat.prototype.divide;
    declare BitwiseAnd: typeof Mat.prototype.bitwiseAnd;
    declare BitwiseOr: typeof Mat.prototype.bitwiseOr;
    declare Xor: typeof Mat.prototype.xor;
    declare OnesComplement: typeof Mat.prototype.onesComplement;
    declare LessThan: typeof Mat.prototype.lessThan;
    declare LessThanOrEqual: typeof Mat.prototype.lessThanOrEqual;
    declare NotEquals: typeof Mat.prototype.notEquals;
    declare GreaterThan: typeof Mat.prototype.greaterThan;
    declare GreaterThanOrEqual: typeof Mat.prototype.greaterThanOrEqual;
    declare GetUMat: typeof Mat.prototype.getUMat;
    declare Col: typeof Mat.prototype.col;
    declare ColRange: typeof Mat.prototype.colRange;
    declare Row: typeof Mat.prototype.row;
    declare RowRange: typeof Mat.prototype.rowRange;
    declare SubMat: typeof Mat.prototype.subMat;
    declare Clone: typeof Mat.prototype.clone;
    declare CopyTo: typeof Mat.prototype.copyTo;
    declare ConvertTo: typeof Mat.prototype.convertTo;
    declare AssignTo: typeof Mat.prototype.assignTo;
    declare SetTo: typeof Mat.prototype.setTo;
    declare Reshape: typeof Mat.prototype.reshape;
    declare T: typeof Mat.prototype.t;
    declare Inv: typeof Mat.prototype.inv;
    declare Mul: typeof Mat.prototype.mul;
    declare Cross: typeof Mat.prototype.cross;
    declare Dot: typeof Mat.prototype.dot;
    declare Create: typeof Mat.prototype.create;
    declare Reserve: typeof Mat.prototype.reserve;
    declare ReserveBuffer: typeof Mat.prototype.reserveBuffer;
    declare Resize: typeof Mat.prototype.resize;
    declare PopBack: typeof Mat.prototype.popBack;
    declare PushBack: typeof Mat.prototype.pushBack;
    declare LocateROI: typeof Mat.prototype.locateROI;
    declare AdjustROI: typeof Mat.prototype.adjustROI;
    declare IsContinuous: typeof Mat.prototype.isContinuous;
    declare IsSubmatrix: typeof Mat.prototype.isSubmatrix;
    declare ElemSize: typeof Mat.prototype.elemSize;
    declare ElemSize1: typeof Mat.prototype.elemSize1;
    declare Type: typeof Mat.prototype.type;
    declare Depth: typeof Mat.prototype.depth;
    declare Channels: typeof Mat.prototype.channels;
    declare Step1: typeof Mat.prototype.step1;
    declare Empty: typeof Mat.prototype.empty;
    declare Total: typeof Mat.prototype.total;
    declare CheckVector: typeof Mat.prototype.checkVector;
    declare Ptr: typeof Mat.prototype.ptr;
    declare Size: typeof Mat.prototype.size;
    declare Step: typeof Mat.prototype.step;
    declare Dump: typeof Mat.prototype.dump;
    declare EmptyClone: typeof Mat.prototype.emptyClone;
    declare GetGenericIndexer: typeof Mat.prototype.getGenericIndexer;
    declare GetUnsafeGenericIndexer: typeof Mat.prototype.getUnsafeGenericIndexer;
    declare Get: typeof Mat.prototype.get;
    declare At: typeof Mat.prototype.at;
    declare Set: typeof Mat.prototype.set;
    declare GetArray: typeof Mat.prototype.getArray;
    declare GetRectangularArray: typeof Mat.prototype.getRectangularArray;
    declare SetArray: typeof Mat.prototype.setArray;
    declare SetRectangularArray: typeof Mat.prototype.setRectangularArray;
    declare Item: typeof Mat.prototype.item;
    declare ToBytes: typeof Mat.prototype.toBytes;
    declare ToMemoryStream: typeof Mat.prototype.toMemoryStream;
    declare WriteToStream: typeof Mat.prototype.writeToStream;
    declare Alignment: typeof Mat.prototype.alignment;
    declare Cast: typeof Mat.prototype.cast;
    declare AsSpan: typeof Mat.prototype.asSpan;
    declare ForEachAsByte: typeof Mat.prototype.forEachAsByte;
    declare ForEachAsVec2b: typeof Mat.prototype.forEachAsVec2b;
    declare ForEachAsVec3b: typeof Mat.prototype.forEachAsVec3b;
    declare ForEachAsVec4b: typeof Mat.prototype.forEachAsVec4b;
    declare ForEachAsVec6b: typeof Mat.prototype.forEachAsVec6b;
    declare ForEachAsInt16: typeof Mat.prototype.forEachAsInt16;
    declare ForEachAsVec2s: typeof Mat.prototype.forEachAsVec2s;
    declare ForEachAsVec3s: typeof Mat.prototype.forEachAsVec3s;
    declare ForEachAsVec4s: typeof Mat.prototype.forEachAsVec4s;
    declare ForEachAsVec6s: typeof Mat.prototype.forEachAsVec6s;
    declare ForEachAsInt32: typeof Mat.prototype.forEachAsInt32;
    declare ForEachAsVec2i: typeof Mat.prototype.forEachAsVec2i;
    declare ForEachAsVec3i: typeof Mat.prototype.forEachAsVec3i;
    declare ForEachAsVec4i: typeof Mat.prototype.forEachAsVec4i;
    declare ForEachAsVec6i: typeof Mat.prototype.forEachAsVec6i;
    declare ForEachAsFloat: typeof Mat.prototype.forEachAsFloat;
    declare ForEachAsVec2f: typeof Mat.prototype.forEachAsVec2f;
    declare ForEachAsVec3f: typeof Mat.prototype.forEachAsVec3f;
    declare ForEachAsVec4f: typeof Mat.prototype.forEachAsVec4f;
    declare ForEachAsVec6f: typeof Mat.prototype.forEachAsVec6f;
    declare ForEachAsDouble: typeof Mat.prototype.forEachAsDouble;
    declare ForEachAsVec2d: typeof Mat.prototype.forEachAsVec2d;
    declare ForEachAsVec3d: typeof Mat.prototype.forEachAsVec3d;
    declare ForEachAsVec4d: typeof Mat.prototype.forEachAsVec4d;
    declare ForEachAsVec6d: typeof Mat.prototype.forEachAsVec6d;
    declare Abs: typeof Mat.prototype.abs;
    declare ConvertScaleAbs: typeof Mat.prototype.convertScaleAbs;
    declare LUT: typeof Mat.prototype.lUT;
    declare Sum: typeof Mat.prototype.sum;
    declare CountNonZero: typeof Mat.prototype.countNonZero;
    declare FindNonZero: typeof Mat.prototype.findNonZero;
    declare Mean: typeof Mat.prototype.mean;
    declare MeanStdDev: typeof Mat.prototype.meanStdDev;
    declare Norm: typeof Mat.prototype.norm;
    declare Normalize: typeof Mat.prototype.normalize;
    declare MinMaxLoc: typeof Mat.prototype.minMaxLoc;
    declare MinMaxIdx: typeof Mat.prototype.minMaxIdx;
    declare Reduce: typeof Mat.prototype.reduce;
    declare Split: typeof Mat.prototype.split;
    declare ExtractChannel: typeof Mat.prototype.extractChannel;
    declare InsertChannel: typeof Mat.prototype.insertChannel;
    declare Flip: typeof Mat.prototype.flip;
    declare Repeat: typeof Mat.prototype.repeat;
    declare InRange: typeof Mat.prototype.inRange;
    declare Sqrt: typeof Mat.prototype.sqrt;
    declare Pow: typeof Mat.prototype.pow;
    declare Exp: typeof Mat.prototype.exp;
    declare Log: typeof Mat.prototype.log;
    declare CheckRange: typeof Mat.prototype.checkRange;
    declare PatchNaNs: typeof Mat.prototype.patchNaNs;
    declare MulTransposed: typeof Mat.prototype.mulTransposed;
    declare Transpose: typeof Mat.prototype.transpose;
    declare Transform: typeof Mat.prototype.transform;
    declare PerspectiveTransform: typeof Mat.prototype.perspectiveTransform;
    declare CompleteSymm: typeof Mat.prototype.completeSymm;
    declare SetIdentity: typeof Mat.prototype.setIdentity;
    declare Determinant: typeof Mat.prototype.determinant;
    declare Trace: typeof Mat.prototype.trace;
    declare Sort: typeof Mat.prototype.sort;
    declare SortIdx: typeof Mat.prototype.sortIdx;
    declare Dft: typeof Mat.prototype.dft;
    declare Idft: typeof Mat.prototype.idft;
    declare Dct: typeof Mat.prototype.dct;
    declare Idct: typeof Mat.prototype.idct;
    declare Randu: typeof Mat.prototype.randu;
    declare Randn: typeof Mat.prototype.randn;
    declare RandShuffle: typeof Mat.prototype.randShuffle;
    declare Line: typeof Mat.prototype.line;
    declare Rectangle: typeof Mat.prototype.rectangle;
    declare Circle: typeof Mat.prototype.circle;
    declare Ellipse: typeof Mat.prototype.ellipse;
    declare DrawMarker: typeof Mat.prototype.drawMarker;
    declare FillConvexPoly: typeof Mat.prototype.fillConvexPoly;
    declare FillPoly: typeof Mat.prototype.fillPoly;
    declare Polylines: typeof Mat.prototype.polylines;
    declare PutText: typeof Mat.prototype.putText;
    declare ImEncode: typeof Mat.prototype.imEncode;
    declare ImWrite: typeof Mat.prototype.imWrite;
    declare SaveImage: typeof Mat.prototype.saveImage;
    declare CopyMakeBorder: typeof Mat.prototype.copyMakeBorder;
    declare MedianBlur: typeof Mat.prototype.medianBlur;
    declare GaussianBlur: typeof Mat.prototype.gaussianBlur;
    declare BilateralFilter: typeof Mat.prototype.bilateralFilter;
    declare BoxFilter: typeof Mat.prototype.boxFilter;
    declare Blur: typeof Mat.prototype.blur;
    declare Filter2D: typeof Mat.prototype.filter2D;
    declare SepFilter2D: typeof Mat.prototype.sepFilter2D;
    declare Sobel: typeof Mat.prototype.sobel;
    declare Scharr: typeof Mat.prototype.scharr;
    declare Laplacian: typeof Mat.prototype.laplacian;
    declare Canny: typeof Mat.prototype.canny;
    declare CornerEigenValsAndVecs: typeof Mat.prototype.cornerEigenValsAndVecs;
    declare PreCornerDetect: typeof Mat.prototype.preCornerDetect;
    declare CornerSubPix: typeof Mat.prototype.cornerSubPix;
    declare GoodFeaturesToTrack: typeof Mat.prototype.goodFeaturesToTrack;
    declare HoughLines: typeof Mat.prototype.houghLines;
    declare HoughLinesP: typeof Mat.prototype.houghLinesP;
    declare HoughCircles: typeof Mat.prototype.houghCircles;
    declare Dilate: typeof Mat.prototype.dilate;
    declare Erode: typeof Mat.prototype.erode;
    declare MorphologyEx: typeof Mat.prototype.morphologyEx;
    declare WarpAffine: typeof Mat.prototype.warpAffine;
    declare WarpPerspective: typeof Mat.prototype.warpPerspective;
    declare Remap: typeof Mat.prototype.remap;
    declare InvertAffineTransform: typeof Mat.prototype.invertAffineTransform;
    declare GetRectSubPix: typeof Mat.prototype.getRectSubPix;
    declare Accumulate: typeof Mat.prototype.accumulate;
    declare AccumulateSquare: typeof Mat.prototype.accumulateSquare;
    declare CreateHanningWindow: typeof Mat.prototype.createHanningWindow;
    declare Threshold: typeof Mat.prototype.threshold;
    declare AdaptiveThreshold: typeof Mat.prototype.adaptiveThreshold;
    declare PyrDown: typeof Mat.prototype.pyrDown;
    declare PyrUp: typeof Mat.prototype.pyrUp;
    declare BuildPyramid: typeof Mat.prototype.buildPyramid;
    declare Undistort: typeof Mat.prototype.undistort;
    declare GetDefaultNewCameraMatrix: typeof Mat.prototype.getDefaultNewCameraMatrix;
    declare UndistortPoints: typeof Mat.prototype.undistortPoints;
    declare EqualizeHist: typeof Mat.prototype.equalizeHist;
    declare Watershed: typeof Mat.prototype.watershed;
    declare PyrMeanShiftFiltering: typeof Mat.prototype.pyrMeanShiftFiltering;
    declare GrabCut: typeof Mat.prototype.grabCut;
    declare FloodFill: typeof Mat.prototype.floodFill;
    declare CvtColor: typeof Mat.prototype.cvtColor;
    declare Moments: typeof Mat.prototype.moments;
    declare MatchTemplate: typeof Mat.prototype.matchTemplate;
    declare ConnectedComponents: typeof Mat.prototype.connectedComponents;
    declare ConnectedComponentsWithStats: typeof Mat.prototype.connectedComponentsWithStats;
    declare ConnectedComponentsEx: typeof Mat.prototype.connectedComponentsEx;
    declare FindContours: typeof Mat.prototype.findContours;
    declare FindContoursAsArray: typeof Mat.prototype.findContoursAsArray;
    declare FindContoursAsMat: typeof Mat.prototype.findContoursAsMat;
    declare DrawContours: typeof Mat.prototype.drawContours;
    declare ApproxPolyDP: typeof Mat.prototype.approxPolyDP;
    declare ArcLength: typeof Mat.prototype.arcLength;
    declare BoundingRect: typeof Mat.prototype.boundingRect;
    declare ContourArea: typeof Mat.prototype.contourArea;
    declare MinAreaRect: typeof Mat.prototype.minAreaRect;
    declare MinEnclosingCircle: typeof Mat.prototype.minEnclosingCircle;
    declare ConvexHull: typeof Mat.prototype.convexHull;
    declare ConvexHullPoints: typeof Mat.prototype.convexHullPoints;
    declare ConvexHullFloatPoints: typeof Mat.prototype.convexHullFloatPoints;
    declare ConvexHullIndices: typeof Mat.prototype.convexHullIndices;
    declare ConvexityDefects: typeof Mat.prototype.convexityDefects;
    declare ConvexityDefectsAsVec: typeof Mat.prototype.convexityDefectsAsVec;
    declare IsContourConvex: typeof Mat.prototype.isContourConvex;
    declare FitEllipse: typeof Mat.prototype.fitEllipse;
    declare FitLine2D: typeof Mat.prototype.fitLine2D;
    declare FitLine3D: typeof Mat.prototype.fitLine3D;
    declare PointPolygonTest: typeof Mat.prototype.pointPolygonTest;
    declare DistanceTransform: typeof Mat.prototype.distanceTransform;
    // ==== END AUTO-GENERATED ALIASES ====
}

/**
 * 二维点坐标（浮点数）
 */
declare class Point2f {
    /** X 坐标 */
    x: number;
    /** Y 坐标 */
    y: number;

    constructor();
    constructor(x: number, y: number);

    /**
     * 转换为 Point（整数坐标）
     */
    toPoint(): any;

    /**
     * 转换为 Vec2f
     */
    toVec2f(): any;

    /**
     * 一元正运算
     */
    plus(): Point2f;

    /**
     * 取反
     */
    negate(): Point2f;

    /**
     * 加法
     * @param other 另一个点
     */
    add(other: Point2f): Point2f;

    /**
     * 减法
     * @param other 另一个点
     */
    subtract(other: Point2f): Point2f;

    /**
     * 乘法
     * @param scalar 标量
     */
    multiply(scalar: number): Point2f;

    /**
     * 计算到另一个点的距离
     * @param other 另一个点
     */
    distanceTo(other: Point2f): number;

    /**
     * 计算点积（实例方法）
     * @param other 另一个点
     */
    dotProduct(other: Point2f): number;

    /**
     * 计算点积（实例方法，静态风格）
     * @param p1 点1
     * @param p2 点2
     */
    dotProduct(p1: any, p2: any): number;

    /**
     * 计算叉积（实例方法）
     * @param other 另一个点
     */
    crossProduct(other: Point2f): number;

    /**
     * 计算叉积（实例方法，静态风格）
     * @param p1 点1
     * @param p2 点2
     */
    crossProduct(p1: any, p2: any): number;

    /**
     * 解构为 x, y
     */
    deconstruct(): [number, number];

    /**
     * 解构为 x, y（带输出参数）
     * @param x X 坐标输出
     * @param y Y 坐标输出
     */
    deconstruct(x: any, y: any): any;

    /**
     * 从 Point 创建 Point2f
     * @param point 点对象
     */
    static fromPoint(point: any): Point2f;

    /**
     * 从 Vec2f 创建 Point2f
     * @param vec Vec2f 对象
     */
    static fromVec2f(vec: any): Point2f;

    /**
     * 计算两点之间的距离
     * @param p1 点1
     * @param p2 点2
     */
    static distance(p1: Point2f, p2: Point2f): number;

    /**
     * 计算点积
     * @param p1 点或参数
     */
    static dotProduct(p1: any): number;

    /**
     * 计算点积
     * @param p1 点1
     * @param p2 点2
     */
    static dotProduct(p1: Point2f, p2: Point2f): number;

    /**
     * 计算叉积
     * @param p1 点或参数
     */
    static crossProduct(p1: any): number;

    /**
     * 计算叉积
     * @param p1 点1
     * @param p2 点2
     */
    static crossProduct(p1: Point2f, p2: Point2f): number;

    // ==== BEGIN AUTO-GENERATED ALIASES ====
    declare X: typeof Point2f.prototype.x;

    declare Y: typeof Point2f.prototype.y;
    declare ToPoint: typeof Point2f.prototype.toPoint;
    declare ToVec2f: typeof Point2f.prototype.toVec2f;
    declare Plus: typeof Point2f.prototype.plus;
    declare Negate: typeof Point2f.prototype.negate;
    declare Add: typeof Point2f.prototype.add;
    declare Subtract: typeof Point2f.prototype.subtract;
    declare Multiply: typeof Point2f.prototype.multiply;
    declare DistanceTo: typeof Point2f.prototype.distanceTo;
    declare DotProduct: typeof Point2f.prototype.dotProduct;
    declare CrossProduct: typeof Point2f.prototype.crossProduct;
    declare Deconstruct: typeof Point2f.prototype.deconstruct;
    declare static FromPoint: typeof Point2f.fromPoint;
    declare static FromVec2f: typeof Point2f.fromVec2f;
    declare static Distance: typeof Point2f.distance;
    // ==== END AUTO-GENERATED ALIASES ====
}

/**
 * 识别对象
 */

// ==================== 识别对象与区域体系 ====================

/** 识别配置（模板匹配、OCR 等）；静态工厂返回新的配置对象。 */
declare class RecognitionObject {
    constructor();
    recognitionType: number; RecognitionType: number;
    /** 感兴趣区域（OpenCV Rect）；默认全屏。 */
    regionOfInterest: OpenCvSharp.Rect; RegionOfInterest: OpenCvSharp.Rect;
    name: string | null; Name: string | null;
    /** 模板匹配参考画布尺寸（用于多分辨率归一化）。 */
    referenceImageSize: OpenCvSharp.Size | null; ReferenceImageSize: OpenCvSharp.Size | null;
    referenceBoundingBox: OpenCvSharp.Rect | null; ReferenceBoundingBox: OpenCvSharp.Rect | null;
    /** Recognition.json 中定义的高级搜索参数。 */
    searchOptions: any | null; SearchOptions: any | null;
    templateImageMat: Mat | null; TemplateImageMat: Mat | null;
    templateImageGreyMat: Mat | null; TemplateImageGreyMat: Mat | null;
    /** 模板匹配阈值（默认 0.8）。 */
    threshold: number; Threshold: number;
    use3Channels: boolean; Use3Channels: boolean;
    /** OpenCvSharp.TemplateMatchModes 数值。 */
    templateMatchMode: number; TemplateMatchMode: number;
    useMask: boolean; UseMask: boolean;
    maskColor: Color; MaskColor: Color;
    maskMat: Mat | null; MaskMat: Mat | null;
    drawOnWindow: boolean; DrawOnWindow: boolean;
    drawOnWindowPen: Pen; DrawOnWindowPen: Pen;
    maxMatchCount: number; MaxMatchCount: number;
    useBinaryMatch: boolean; UseBinaryMatch: boolean;
    binaryThreshold: number; BinaryThreshold: number;
    colorConversionCode: number; ColorConversionCode: number;
    lowerColor: OpenCvSharp.Scalar; LowerColor: OpenCvSharp.Scalar;
    upperColor: OpenCvSharp.Scalar; UpperColor: OpenCvSharp.Scalar;
    /** 颜色匹配的命中数量。 */
    matchCount: number; MatchCount: number;
    /** OCR 引擎选择（OcrEngineTypes 数值/枚举值）。 */
    ocrEngine: any; OcrEngine: any;
    /** OCR 替换字典，如 { "0": ["O","o"] }。 */
    replaceDictionary: { [key: string]: string[] }; ReplaceDictionary: { [key: string]: string[] };
    allContainMatchText: string[]; AllContainMatchText: string[];
    oneContainMatchText: string[]; OneContainMatchText: string[];
    regexMatchText: string[]; RegexMatchText: string[];
    /** OCR 精确匹配文本。 */
    text: string; Text: string;
    /** OCR 全屏/全区域快速配置对象（只读静态实例）。 */
    static readonly ocrThis: RecognitionObject; static readonly OcrThis: RecognitionObject;
    /** 根据当前 Mat 初始化模板灰度图/尺寸并返回 this（通常由 find 自动调用）。 */
    initTemplate(): this; InitTemplate(): this;
    /** 复制识别配置（不复制底层的 Mat 内容所有权）。 */
    clone(): RecognitionObject; Clone(): RecognitionObject;
    /** 模板匹配：从 Mat 创建（可选掩码/掩码颜色）；或只匹配指定区域。 */
    static templateMatch(mat: Mat): RecognitionObject;
    static templateMatch(mat: Mat, useMask: boolean, maskColor?: Color): RecognitionObject;
    static templateMatch(mat: Mat, x: number, y: number, w: number, h: number): RecognitionObject;
    static TemplateMatch(mat: Mat): RecognitionObject;
    static TemplateMatch(mat: Mat, useMask: boolean, maskColor?: Color): RecognitionObject;
    static TemplateMatch(mat: Mat, x: number, y: number, w: number, h: number): RecognitionObject;
    /** OCR 指定矩形（像素）。 */
    static ocr(x: number, y: number, w: number, h: number): RecognitionObject;
    static ocr(rect: OpenCvSharp.Rect): RecognitionObject;
    static Ocr(x: number, y: number, w: number, h: number): RecognitionObject;
    static Ocr(rect: OpenCvSharp.Rect): RecognitionObject;
    /** OCR 并匹配任一文本。 */
    static ocrMatch(x: number, y: number, w: number, h: number, ...matchTexts: string[]): RecognitionObject;
    static OcrMatch(x: number, y: number, w: number, h: number, ...matchTexts: string[]): RecognitionObject;
}

/** 区域基类：表示游戏捕获区域中的矩形或点，带坐标转换和点击能力。 */
declare class Region {
    constructor();
    constructor(x: number, y: number, width: number, height: number, owner?: Region | null, converter?: any, drawingBoard?: any);
    constructor(rect: OpenCvSharp.Rect, owner?: Region | null, converter?: any);
    x: number; X: number;
    y: number; Y: number;
    width: number; Width: number;
    height: number; Height: number;
    top: number; Top: number;
    bottom: number; Bottom: number;
    left: number; Left: number;
    right: number; Right: number;
    /** OCR 文本（若由 OCR 识别得到）。 */
    text: string; Text: string;
    /** 模板匹配得分；非模板匹配或未命中为 null。 */
    matchScore: number | null; MatchScore: number | null;
    readonly prev: Region | null; readonly Prev: Region | null;
    readonly prevConverter: any; readonly PrevConverter: any;
    /** 遮罩绘制板（通常无需脚本直接访问）。 */
    drawingBoard: any; DrawingBoard: any;
    /** 后台点击此区域中心。 */
    backgroundClick(): void; BackgroundClick(): void;
    /** 前台左键点击区域中心，返回 this；可链式 .click()。 */
    click(): this; Click(): this;
    /** 前台左键双击区域中心。 */
    doubleClick(): this; DoubleClick(): this;
    /** 点击区域内相对坐标 (x,y)；或点击子矩形 (x,y,w,h) 中心。 */
    clickTo(x: number, y: number): void; clickTo(x: number, y: number, w: number, h: number): void;
    ClickTo(x: number, y: number): void; ClickTo(x: number, y: number, w: number, h: number): void;
    /** 鼠标移到区域中心 / 区域内相对坐标 / 子矩形中心。 */
    move(): void; Move(): void;
    moveTo(x: number, y: number): void; moveTo(x: number, y: number, w: number, h: number): void;
    MoveTo(x: number, y: number): void; MoveTo(x: number, y: number, w: number, h: number): void;
    drawSelf(name: string, pen?: Pen | null): void; DrawSelf(name: string, pen?: Pen | null): void;
    drawRect(x: number, y: number, w: number, h: number, name: string, pen?: Pen | null): void;
    drawRect(rect: OpenCvSharp.Rect, name: string, pen?: Pen | null): void;
    DrawRect(x: number, y: number, w: number, h: number, name: string, pen?: Pen | null): void;
    DrawRect(rect: OpenCvSharp.Rect, name: string, pen?: Pen | null): void;
    drawLine(x1: number, y1: number, x2: number, y2: number, name: string, pen?: Pen | null): void;
    DrawLine(x1: number, y1: number, x2: number, y2: number, name: string, pen?: Pen | null): void;
    /** 以下 *MaskWindowDrawing* 返回宿主遮罩绘图对象（见 0.69.0 Region.cs）。 */
    selfToMaskWindowDrawingRect(pen?: Pen | null): any; SelfToMaskWindowDrawingRect(pen?: Pen | null): any;
    toMaskWindowDrawingRect(rect: OpenCvSharp.Rect, pen?: Pen | null): any;
    toMaskWindowDrawingRect(x: number, y: number, w: number, h: number, pen?: Pen | null): any;
    ToMaskWindowDrawingRect(rect: OpenCvSharp.Rect, pen?: Pen | null): any;
    ToMaskWindowDrawingRect(x: number, y: number, w: number, h: number, pen?: Pen | null): any;
    toMaskWindowDrawingLine(x1: number, y1: number, x2: number, y2: number, pen?: Pen | null): any;
    ToMaskWindowDrawingLine(x1: number, y1: number, x2: number, y2: number, pen?: Pen | null): any;
    convertSelfPositionToGameCaptureRegion(): OpenCvSharp.Rect;
    ConvertSelfPositionToGameCaptureRegion(): OpenCvSharp.Rect;
    convertPositionToGameCaptureRegion(x: number, y: number, w: number, h: number): OpenCvSharp.Rect;
    convertPositionToGameCaptureRegion(x: number, y: number): [number, number];
    ConvertPositionToGameCaptureRegion(x: number, y: number, w: number, h: number): OpenCvSharp.Rect;
    ConvertPositionToGameCaptureRegion(x: number, y: number): [number, number];
    convertPositionToDesktopRegion(x: number, y: number): [number, number];
    ConvertPositionToDesktopRegion(x: number, y: number): [number, number];
    toRect(): OpenCvSharp.Rect; ToRect(): OpenCvSharp.Rect;
    getScaleTo1080PRatio(): number; GetScaleTo1080PRatio(): number;
    getAssetScale(): number; GetAssetScale(): number;
    getScaleMax1080PFrameSize(): OpenCvSharp.Size; GetScaleMax1080PFrameSize(): OpenCvSharp.Size;
    toImageRegion(): ImageRegion; ToImageRegion(): ImageRegion;
    isEmpty(): boolean; IsEmpty(): boolean;
    isExist(): boolean; IsExist(): boolean;
    dispose(): void; Dispose(): void;
    derive(x: number, y: number): Region;
    derive(x: number, y: number, w: number, h: number): Region;
    derive(rect: OpenCvSharp.Rect): Region;
    Derive(x: number, y: number): Region;
    Derive(x: number, y: number, w: number, h: number): Region;
    Derive(rect: OpenCvSharp.Rect): Region;
}

/** 桌面区域：无缩放桌面坐标，主要用于鼠标操作。 */
declare class DesktopRegion extends Region {
    constructor();
    constructor(w: number, h: number);
    constructor(drawingBoard: any);
    /** 在桌面坐标 (x,y,w,h) 的矩形区域点击/移动。 */
    desktopRegionClick(x: number, y: number, w: number, h: number): void;
    DesktopRegionClick(x: number, y: number, w: number, h: number): void;
    desktopRegionMove(x: number, y: number, w: number, h: number): void;
    DesktopRegionMove(x: number, y: number, w: number, h: number): void;
    /** 静态便捷操作：以桌面坐标 (cx,cy) 点击/移动/相对移动。 */
    static DesktopRegionClick(cx: number, cy: number): void;
    static DesktopRegionMove(cx: number, cy: number): void;
    static DesktopRegionMoveBy(dx: number, dy: number): void;
    /** 继承自 Region 的派生；以及由捕获 Mat 与偏移得到游戏捕获区域。 */
    derive(x: number, y: number): Region;
    derive(x: number, y: number, w: number, h: number): Region;
    derive(rect: OpenCvSharp.Rect): Region;
    derive(captureMat: Mat, x: number, y: number): GameCaptureRegion;
    Derive(x: number, y: number): Region;
    Derive(x: number, y: number, w: number, h: number): Region;
    Derive(rect: OpenCvSharp.Rect): Region;
    Derive(captureMat: Mat, x: number, y: number): GameCaptureRegion;
}

/** 图像区域：Region + 原始 Mat，可裁剪、查找识别对象、释放。 */
declare class ImageRegion extends Region {
    constructor(mat: Mat, x: number, y: number, owner?: Region | null, converter?: any, drawingBoard?: any);
    readonly srcMat: Mat; readonly SrcMat: Mat;
    readonly cacheGreyMat: Mat; readonly CacheGreyMat: Mat;
    /** ImageSharp Image<Rgb24> 缓存；不推荐脚本直接使用。 */
    readonly cacheImage: any; readonly CacheImage: any;
    /** 裁剪子区域（像素坐标或 Rect）。 */
    deriveCrop(x: number, y: number, w: number, h: number): ImageRegion;
    deriveCrop(rect: OpenCvSharp.Rect): ImageRegion;
    DeriveCrop(x: number, y: number, w: number, h: number): ImageRegion;
    DeriveCrop(rect: OpenCvSharp.Rect): ImageRegion;
    /** 查找第一个匹配；失败返回空 Region（isEmpty()=true），可传成功/失败回调。 */
    find(ro: RecognitionObject, successAction?: ((region: Region) => void) | null, failAction?: (() => void) | null): Region;
    Find(ro: RecognitionObject, successAction?: ((region: Region) => void) | null, failAction?: (() => void) | null): Region;
    /** 查找全部匹配（List<Region>）；可传成功/失败回调。 */
    findMulti(ro: RecognitionObject, successAction?: ((regions: RegionList) => void) | null, failAction?: (() => void) | null): RegionList;
    FindMulti(ro: RecognitionObject, successAction?: ((regions: RegionList) => void) | null, failAction?: (() => void) | null): RegionList;
    dispose(): void; Dispose(): void;
}

/** 游戏捕获区域（GameCaptureRegion）：继承 ImageRegion；由 captureGameRegion()/识别返回。 */
declare class GameCaptureRegion extends ImageRegion {
    deriveTo1080P(): ImageRegion; DeriveTo1080P(): ImageRegion;
    /** 由位置计算函数 (捕获尺寸, 缩放比)=>[x,y] 点击游戏区域。 */
    static gameRegionClick(posFunc: (size: OpenCvSharp.Size, scale: number) => JsPoint): void;
    static GameRegionClick(posFunc: (size: OpenCvSharp.Size, scale: number) => JsPoint): void;
    static gameRegionMove(posFunc: (size: OpenCvSharp.Size, scale: number) => JsPoint): void;
    static GameRegionMove(posFunc: (size: OpenCvSharp.Size, scale: number) => JsPoint): void;
    static gameRegionMoveBy(deltaFunc: (size: OpenCvSharp.Size, scale: number) => JsPoint): void;
    static GameRegionMoveBy(deltaFunc: (size: OpenCvSharp.Size, scale: number) => JsPoint): void;
    /** 按 1080P 位置 (cx,cy) 点击/移动（自动乘当前缩放）。 */
    static gameRegion1080PPosClick(cx: number, cy: number): void;
    static GameRegion1080PPosClick(cx: number, cy: number): void;
    static gameRegion1080PPosMove(cx: number, cy: number): void;
    static GameRegion1080PPosMove(cx: number, cy: number): void;
}

// ==================== 自动战斗：CombatScenes / Avatar ====================

/** 战斗角色技能 CD 状态（SkillCdState 枚举的数值）。 */
type SkillCdState = number;
/** 战斗队伍场景；可 new CombatScenes()，或静态 GetCombatScenesWithRetry()/FromAvatars()。 */
declare class CombatScenes {
    constructor(predictor?: any, autoFightAssets?: any, logger?: any);
    readonly avatarCount: number; readonly AvatarCount: number;
    /** 最近识别出的出战角色下标（从 1 开始；-1 未识别）。 */
    lastActiveAvatarIndex: number; LastActiveAvatarIndex: number;
    /** 当前多人游戏状态（MultiGameStatus?）。 */
    currentMultiGameStatus: any | null; CurrentMultiGameStatus: any | null;
    /** 预期队伍人数（通常 4）。 */
    readonly expectedTeamAvatarNum: number; readonly ExpectedTeamAvatarNum: number;
    runtime: any; Runtime: any;
    /** 用当前截图识别并初始化队伍；返回 this。 */
    initializeTeam(imageRegion: ImageRegion, autoFightConfig?: any | null): this;
    InitializeTeam(imageRegion: ImageRegion, autoFightConfig?: any | null): this;
    /** 静默初始化（不打印日志）；返回 this。 */
    initializeTeamSilent(imageRegion: ImageRegion, autoFightConfig?: any | null): this;
    InitializeTeamSilent(imageRegion: ImageRegion, autoFightConfig?: any | null): this;
    /** 获取角色列表（ReadOnlyCollection<Avatar>，下标 0 对应 1 号位）。 */
    getAvatars(): Avatar[]; GetAvatars(): Avatar[];
    refreshTeamAvatarIndexRectList(imageRegion: ImageRegion): boolean;
    RefreshTeamAvatarIndexRectList(imageRegion: ImageRegion): boolean;
    classifyAvatarCnName(img: any, index: number): any; ClassifyAvatarCnName(img: any, index: number): any;
    classifyAvatarName(img: any, index: number): string; ClassifyAvatarName(img: any, index: number): string;
    checkTeamInitialized(): boolean; CheckTeamInitialized(): boolean;
    /** 按 CD 配置更新行动调度器；返回更新后的表达式列表。 */
    updateActionSchedulerByCd(cdConfig: string): string[];
    UpdateActionSchedulerByCd(cdConfig: string): string[];
    beforeTask(ct: CancellationToken): void; BeforeTask(ct: CancellationToken): void;
    afterTask(): void; AfterTask(): void;
    /** 按角色名（可用中文名）或序号选择角色；名称找不到返回 null。 */
    selectAvatar(name: string): Avatar | null;
    selectAvatar(avatarIndex: number): Avatar;
    SelectAvatar(name: string): Avatar | null;
    SelectAvatar(avatarIndex: number): Avatar;
    /** 识别当前出战角色；失败返回 null。 */
    currentAvatar(force?: boolean, region?: ImageRegion | null, ct?: CancellationToken): string | null;
    CurrentAvatar(force?: boolean, region?: ImageRegion | null, ct?: CancellationToken): string | null;
    getActiveAvatarIndex(imageRegion: ImageRegion, context: any): number;
    GetActiveAvatarIndex(imageRegion: ImageRegion, context: any): number;
    initializeTeamOldOcr(captureContent: any): this; InitializeTeamOldOcr(captureContent: any): this;
    errorOcrCorrection(name: string): string; ErrorOcrCorrection(name: string): string;
    dispose(): void; Dispose(): void;
    /** 识别当前队伍（带重试）；失败时由宿主抛异常。 */
    static getCombatScenesWithRetry(): CombatScenes;
    static GetCombatScenesWithRetry(): CombatScenes;
    /** 接管给定的 Avatar（宿主或 JS 数组）组成战斗场景（常用于自定义宏/自动战斗）。 */
    static fromAvatars(avatars: Avatar[] | any): CombatScenes;
    static FromAvatars(avatars: Avatar[] | any): CombatScenes;
}

/** 队伍中的角色（Avatar）；包含攻击、技能、切换与战斗脚本鼠标键盘封装。 */
declare class Avatar {
    /** 由战斗场景创建：所属队伍、角色名、队伍序号、名字矩形、手动技能 CD（默认 -1 自动）。 */
    constructor(combatScenes: CombatScenes, name: string, index: number, nameRect: OpenCvSharp.Rect, manualSkillCd?: number);
    name: string; Name: string;
    /** 队伍序号（1-4）。 */
    index: number; Index: number;
    /** 底层战斗角色对象（CombatAvatar）。 */
    combatAvatar: any; CombatAvatar: any;
    /** 手动技能 CD；小于 0 为自动识别。 */
    manualSkillCd: number; ManualSkillCd: number;
    enableESkillClassify: boolean; EnableESkillClassify: boolean;
    /** 上次使用技能的时间（.NET DateTime）。 */
    lastSkillTime: any; LastSkillTime: any;
    isBurstReady: boolean; IsBurstReady: boolean;
    nameRect: OpenCvSharp.Rect; NameRect: OpenCvSharp.Rect;
    indexRect: OpenCvSharp.Rect; IndexRect: OpenCvSharp.Rect;
    ct: CancellationToken; Ct: CancellationToken;
    combatScenes: CombatScenes; CombatScenes: CombatScenes;
    runtime: any; Runtime: any;
    switch(): void; Switch(): void;
    /** 尝试切换角色（默认最多 4 次）；返回是否成功。 */
    trySwitch(tryTimes?: number, needLog?: boolean): boolean; TrySwitch(tryTimes?: number, needLog?: boolean): boolean;
    /** 切换角色但不使用当前取消令牌（供特定恢复流程）。 */
    switchWithoutCts(): void; SwitchWithoutCts(): void;
    isActive(region: ImageRegion): boolean; IsActive(region: ImageRegion): boolean;
    isActiveNoIndexRect(region: ImageRegion): boolean; IsActiveNoIndexRect(region: ImageRegion): boolean;
    attack(ms?: number): void; Attack(ms?: number): void;
    /** 使用元素战技；holdPress=true 为长按。 */
    useSkill(holdPress?: boolean): void; UseSkill(holdPress?: boolean): void;
    /** 使用元素战技后的计数与 CD 更新，返回本次计数。 */
    afterUseSkill(givenRegion?: ImageRegion | null): number; AfterUseSkill(givenRegion?: ImageRegion | null): number;
    useBurst(): void; UseBurst(): void;
    /** 基于分类判断战技是否就绪；返回 (State, Code) 元组。 */
    isESkillReadyByClassify(imageRegion: ImageRegion, onlyCode01Ready?: boolean): any;
    IsESkillReadyByClassify(imageRegion: ImageRegion, onlyCode01Ready?: boolean): any;
    dash(ms?: number): void; Dash(ms?: number): void;
    /** 按方向键 walk 持续 ms 毫秒；key 如 "w"/"a"/"s"/"d"。 */
    walk(key: string, ms: number): void; Walk(key: string, ms: number): void;
    moveCamera(pixelDeltaX: number, pixelDeltaY: number): void; MoveCamera(pixelDeltaX: number, pixelDeltaY: number): void;
    wait(ms: number): void; Wait(ms: number): void;
    ready(): void; Ready(): void;
    isSkillReady(printLog?: boolean): boolean; IsSkillReady(printLog?: boolean): boolean;
    getSkillCdState(onlyCode01Ready?: boolean): SkillCdState; GetSkillCdState(onlyCode01Ready?: boolean): SkillCdState;
    resetSkillCdRecord(): void; ResetSkillCdRecord(): void;
    getSkillCdSeconds(): number; GetSkillCdSeconds(): number;
    getSkillCdSecondsV2(): number | null; GetSkillCdSecondsV2(): number | null;
    waitSkillCd(ct?: CancellationToken): Promise<void>; WaitSkillCd(ct?: CancellationToken): Promise<void>;
    jump(): void; Jump(): void;
    charge(ms?: number): void; Charge(ms?: number): void;
    /** 鼠标按下/释放/点击；key 默认 "left"，也支持 "right"/"middle"。 */
    mouseDown(key?: string): void; MouseDown(key?: string): void;
    mouseUp(key?: string): void; MouseUp(key?: string): void;
    click(key?: string): void; Click(key?: string): void;
    moveBy(x: number, y: number): void; MoveBy(x: number, y: number): void;
    scroll(scrollAmountInClicks: number): void; Scroll(scrollAmountInClicks: number): void;
    keyDown(key: string): void; KeyDown(key: string): void;
    keyUp(key: string): void; KeyUp(key: string): void;
    keyPress(key: string): void; KeyPress(key: string): void;
    /** 角色倒下时尝试恢复；由恢复流程调用。 */
    static throwWhenDefeated(region: ImageRegion, ct: CancellationToken): void;
    static ThrowWhenDefeated(region: ImageRegion, ct: CancellationToken): void;
    static tpForRecover(ct: CancellationToken, retryException: any): void;
    static TpForRecover(ct: CancellationToken, retryException: any): void;
    /** 解析角色对应的行动 CD 表达式；无对应返回 null。 */
    static parseActionSchedulerByCd(avatarName: string, input: string): number | null;
    static ParseActionSchedulerByCd(avatarName: string, input: string): number | null;
}

// ==================== 键鼠钩子、后台消息、服务器时间 ====================

/** 全局键鼠钩子；new KeyMouseHook() 后注册监听，结束时务必 removeAllListeners()/dispose()。 */
declare class KeyMouseHook {
    constructor();
    /** 键盘按下；默认 useCodeOnly=true 时回调只收到按键码，false 时收到完整事件对象。 */
    onKeyDown(callback: (keyCode: any) => void, useCodeOnly?: boolean): void; OnKeyDown(callback: (keyCode: any) => void, useCodeOnly?: boolean): void;
    onKeyUp(callback: (keyData: any) => void, useCodeOnly?: boolean): void; OnKeyUp(callback: (keyData: any) => void, useCodeOnly?: boolean): void;
    /** 鼠标按下：callback(button, x, y)。 */
    onMouseDown(callback: (button: any, x: number, y: number) => void): void; OnMouseDown(callback: (button: any, x: number, y: number) => void): void;
    /** 鼠标释放：callback(button, x, y)。 */
    onMouseUp(callback: (button: any, x: number, y: number) => void): void; OnMouseUp(callback: (button: any, x: number, y: number) => void): void;
    /** 鼠标移动：callback(x, y)，interval 为节流间隔毫秒（默认 200）。 */
    onMouseMove(callback: (x: number, y: number) => void, interval?: number): void; OnMouseMove(callback: (x: number, y: number) => void, interval?: number): void;
    /** 鼠标滚轮：callback(delta, x, y)。 */
    onMouseWheel(callback: (delta: number, x: number, y: number) => void): void; OnMouseWheel(callback: (delta: number, x: number, y: number) => void): void;
    removeAllListeners(): void; RemoveAllListeners(): void;
    dispose(): void; Dispose(): void;
}

/** 后台消息模拟输入（PostMessage），不移动系统真实鼠标。 */
declare class PostMessage {
    constructor();
    keyDown(key: string): void; KeyDown(key: string): void;
    keyUp(key: string): void; KeyUp(key: string): void;
    keyPress(key: string): void; KeyPress(key: string): void;
    click(): void; Click(): void;
}

/** 服务器时区与时间工具（静态类宿主）。 */
declare class ServerTime {
    /** 返回服务器时区相对 UTC 的小时偏移（例如国服 +8）。 */
    static getServerTimeZoneOffset(): number;
    static GetServerTimeZoneOffset(): number;
}

/**
 * 颜色
 * 表示一个 ARGB（Alpha、Red、Green、Blue）颜色
 * 对应 C# System.Drawing.Color (readonly struct)
 */
declare class Color {
    /** 表示一个 null 颜色（未初始化） */
    static readonly Empty: Color;

    /** Alpha 通道值 (0-255) */
    readonly A: number;
    /** 红色通道值 (0-255) */
    readonly R: number;
    /** 绿色通道值 (0-255) */
    readonly G: number;
    /** 蓝色通道值 (0-255) */
    readonly B: number;
    /** 颜色名称 */
    readonly Name: string;
    /** 是否为未初始化颜色 */
    readonly IsEmpty: boolean;
    /** 是否为预定义颜色（KnownColor） */
    readonly IsKnownColor: boolean;
    /** 是否为命名颜色或 KnownColor 枚举成员 */
    readonly IsNamedColor: boolean;
    /** 是否为系统颜色 */
    readonly IsSystemColor: boolean;

    // ─────────────── 静态预定义颜色 ───────────────

    /** 爱丽丝蓝 #FFF0F8FF */
    static readonly AliceBlue: Color;
    /** 古董白 #FFFAEBD7 */
    static readonly AntiqueWhite: Color;
    /** 青色/水色 #FF00FFFF */
    static readonly Aqua: Color;
    /** 碧绿色 #FF7FFFD4 */
    static readonly Aquamarine: Color;
    /** 天蓝色/蔚蓝色 #FFF0FFFF */
    static readonly Azure: Color;
    /** 米色 #FFF5F5DC */
    static readonly Beige: Color;
    /** 桔黄色/ bisque #FFFFE4C4 */
    static readonly Bisque: Color;
    /** 黑色 #FF000000 */
    static readonly Black: Color;
    /** 白杏色 #FFFFEBCD */
    static readonly BlanchedAlmond: Color;
    /** 蓝色 #FF0000FF */
    static readonly Blue: Color;
    /** 蓝紫色 #FF8A2BE2 */
    static readonly BlueViolet: Color;
    /** 棕色 #FFA52A2A */
    static readonly Brown: Color;
    /** 硬木色 #FFDEB887 */
    static readonly BurlyWood: Color;
    /** 军蓝色 #FF5F9EA0 */
    static readonly CadetBlue: Color;
    /** 黄绿色 #FF7FFF00 */
    static readonly Chartreuse: Color;
    /** 巧克力色 #FFD2691E */
    static readonly Chocolate: Color;
    /** 珊瑚色 #FFFF7F50 */
    static readonly Coral: Color;
    /** 矢车菊蓝 #FF6495ED */
    static readonly CornflowerBlue: Color;
    /** 玉米丝色 #FFFFF8DC */
    static readonly Cornsilk: Color;
    /** 深红色/猩红色 #FFDC143C */
    static readonly Crimson: Color;
    /** 蓝绿色/氰色 #FF00FFFF */
    static readonly Cyan: Color;
    /** 暗蓝色 #FF00008B */
    static readonly DarkBlue: Color;
    /** 暗青色 #FF008B8B */
    static readonly DarkCyan: Color;
    /** 暗金菊色 #FFB8860B */
    static readonly DarkGoldenrod: Color;
    /** 暗灰色 #FFA9A9A9 */
    static readonly DarkGray: Color;
    /** 暗绿色 #FF006400 */
    static readonly DarkGreen: Color;
    /** 暗卡其色 #FFBDB76B */
    static readonly DarkKhaki: Color;
    /** 暗洋红色 #FF8B008B */
    static readonly DarkMagenta: Color;
    /** 暗橄榄绿色 #FF556B2F */
    static readonly DarkOliveGreen: Color;
    /** 暗橙色 #FFFF8C00 */
    static readonly DarkOrange: Color;
    /** 暗兰花紫 #FF9932CC */
    static readonly DarkOrchid: Color;
    /** 暗红色 #FF8B0000 */
    static readonly DarkRed: Color;
    /** 暗鲑鱼色 #FFE9967A */
    static readonly DarkSalmon: Color;
    /** 暗海绿色 #FF8FBC8B */
    static readonly DarkSeaGreen: Color;
    /** 暗岩蓝色 #FF483D8B */
    static readonly DarkSlateBlue: Color;
    /** 暗岩灰色 #FF2F4F4F */
    static readonly DarkSlateGray: Color;
    /** 暗绿松石色 #FF00CED1 */
    static readonly DarkTurquoise: Color;
    /** 暗紫罗兰色 #FF9400D3 */
    static readonly DarkViolet: Color;
    /** 深粉色 #FFFF1493 */
    static readonly DeepPink: Color;
    /** 深天蓝色 #FF00BFFF */
    static readonly DeepSkyBlue: Color;
    /** 暗灰色 #FF696969 */
    static readonly DimGray: Color;
    /** 道奇蓝 #FF1E90FF */
    static readonly DodgerBlue: Color;
    /** 耐火砖色 #FFB22222 */
    static readonly Firebrick: Color;
    /** 花白色 #FFFFFAF0 */
    static readonly FloralWhite: Color;
    /** 森林绿 #FF228B22 */
    static readonly ForestGreen: Color;
    /** 紫红色/品红色 #FFFF00FF */
    static readonly Fuchsia: Color;
    /** 庚斯博罗灰 #FFDCDCDC */
    static readonly Gainsboro: Color;
    /** 幽灵白 #FFF8F8FF */
    static readonly GhostWhite: Color;
    /** 金色 #FFFFD700 */
    static readonly Gold: Color;
    /** 金菊色 #FFDAA520 */
    static readonly Goldenrod: Color;
    /** 灰色 #FF808080 */
    static readonly Gray: Color;
    /** 绿色 #FF008000 */
    static readonly Green: Color;
    /** 绿黄色 #FFADFF2F */
    static readonly GreenYellow: Color;
    /** 蜜瓜色 #FFF0FFF0 */
    static readonly Honeydew: Color;
    /** 热粉色 #FFFF69B4 */
    static readonly HotPink: Color;
    /** 印度红 #FFCD5C5C */
    static readonly IndianRed: Color;
    /** 靛蓝色 #FF4B0082 */
    static readonly Indigo: Color;
    /** 象牙白 #FFFFFFF0 */
    static readonly Ivory: Color;
    /** 卡其色 #FFF0E68C */
    static readonly Khaki: Color;
    /** 薰衣草色 #FFE6E6FA */
    static readonly Lavender: Color;
    /** 薰衣草紫红 #FFFFF0F5 */
    static readonly LavenderBlush: Color;
    /** 草绿色 #FF7CFC00 */
    static readonly LawnGreen: Color;
    /** 柠檬绸色 #FFFFFACD */
    static readonly LemonChiffon: Color;
    /** 浅蓝色 #FFADD8E6 */
    static readonly LightBlue: Color;
    /** 浅珊瑚色 #FFF08080 */
    static readonly LightCoral: Color;
    /** 浅青色 #FFE0FFFF */
    static readonly LightCyan: Color;
    /** 浅金菊黄色 #FFFAFAD2 */
    static readonly LightGoldenrodYellow: Color;
    /** 浅灰色 #FFD3D3D3 */
    static readonly LightGray: Color;
    /** 浅绿色 #FF90EE90 */
    static readonly LightGreen: Color;
    /** 浅粉色 #FFFFB6C1 */
    static readonly LightPink: Color;
    /** 浅鲑鱼色 #FFFFA07A */
    static readonly LightSalmon: Color;
    /** 浅海绿色 #FF20B2AA */
    static readonly LightSeaGreen: Color;
    /** 浅天蓝色 #FF87CEFA */
    static readonly LightSkyBlue: Color;
    /** 浅岩灰色 #FF778899 */
    static readonly LightSlateGray: Color;
    /** 浅钢蓝色 #FFB0C4DE */
    static readonly LightSteelBlue: Color;
    /** 浅黄色 #FFFFFFE0 */
    static readonly LightYellow: Color;
    /** 酸橙色/亮绿色 #FF00FF00 */
    static readonly Lime: Color;
    /** 酸橙绿色 #FF32CD32 */
    static readonly LimeGreen: Color;
    /** 亚麻色 #FFFAF0E6 */
    static readonly Linen: Color;
    /** 洋红色/品红色 #FFFF00FF */
    static readonly Magenta: Color;
    /** 栗色/褐红色 #FF800000 */
    static readonly Maroon: Color;
    /** 中碧绿色 #FF66CDAA */
    static readonly MediumAquamarine: Color;
    /** 中蓝色 #FF0000CD */
    static readonly MediumBlue: Color;
    /** 中兰花紫 #FFBA55D3 */
    static readonly MediumOrchid: Color;
    /** 中紫色 #FF9370DB */
    static readonly MediumPurple: Color;
    /** 中海绿色 #FF3CB371 */
    static readonly MediumSeaGreen: Color;
    /** 中岩蓝色 #FF7B68EE */
    static readonly MediumSlateBlue: Color;
    /** 中春绿色 #FF00FA9A */
    static readonly MediumSpringGreen: Color;
    /** 中绿松石色 #FF48D1CC */
    static readonly MediumTurquoise: Color;
    /** 中紫罗兰红 #FFC71585 */
    static readonly MediumVioletRed: Color;
    /** 午夜蓝 #FF191970 */
    static readonly MidnightBlue: Color;
    /** 薄荷奶油色 #FFF5FFFA */
    static readonly MintCream: Color;
    /** 薄雾玫瑰 #FFFFE4E1 */
    static readonly MistyRose: Color;
    /** 鹿皮色 #FFFFE4B5 */
    static readonly Moccasin: Color;
    /** 纳瓦霍白 #FFFFDEAD */
    static readonly NavajoWhite: Color;
    /** 海军蓝 #FF000080 */
    static readonly Navy: Color;
    /** 旧蕾丝色 #FFFDF5E6 */
    static readonly OldLace: Color;
    /** 橄榄色 #FF808000 */
    static readonly Olive: Color;
    /** 橄榄褐色 #FF6B8E23 */
    static readonly OliveDrab: Color;
    /** 橙色 #FFFFA500 */
    static readonly Orange: Color;
    /** 橙红色 #FFFF4500 */
    static readonly OrangeRed: Color;
    /** 兰花紫色 #FFDA70D6 */
    static readonly Orchid: Color;
    /** 灰金菊色 #FFEEE8AA */
    static readonly PaleGoldenrod: Color;
    /** 苍绿色 #FF98FB98 */
    static readonly PaleGreen: Color;
    /** 苍绿松石色 #FFAFEEEE */
    static readonly PaleTurquoise: Color;
    /** 苍紫罗兰红 #FFDB7093 */
    static readonly PaleVioletRed: Color;
    /** 番木瓜白 #FFFFEFD5 */
    static readonly PapayaWhip: Color;
    /** 桃色 #FFFFDAB9 */
    static readonly PeachPuff: Color;
    /** 秘鲁色 #FFCD853F */
    static readonly Peru: Color;
    /** 粉色 #FFFFC0CB */
    static readonly Pink: Color;
    /** 梅色/浅紫 #FFDDA0DD */
    static readonly Plum: Color;
    /** 粉蓝色 #FFB0E0E6 */
    static readonly PowderBlue: Color;
    /** 紫色 #FF800080 */
    static readonly Purple: Color;
    /** 丽贝卡紫 #FF663399 */
    static readonly RebeccaPurple: Color;
    /** 红色 #FFFF0000 */
    static readonly Red: Color;
    /** 玫瑰棕色 #FFBC8F8F */
    static readonly RosyBrown: Color;
    /** 皇家蓝 #FF4169E1 */
    static readonly RoyalBlue: Color;
    /** 马鞍棕色 #FF8B4513 */
    static readonly SaddleBrown: Color;
    /** 鲑鱼色 #FFFA8072 */
    static readonly Salmon: Color;
    /** 沙棕色 #FFF4A460 */
    static readonly SandyBrown: Color;
    /** 海绿色 #FF2E8B57 */
    static readonly SeaGreen: Color;
    /** 贝壳白 #FFFFF5EE */
    static readonly SeaShell: Color;
    /** 赭色 #FFA0522D */
    static readonly Sienna: Color;
    /** 银色 #FFC0C0C0 */
    static readonly Silver: Color;
    /** 天蓝色 #FF87CEEB */
    static readonly SkyBlue: Color;
    /** 岩蓝色 #FF6A5ACD */
    static readonly SlateBlue: Color;
    /** 岩灰色 #FF708090 */
    static readonly SlateGray: Color;
    /** 雪白色 #FFFFFAFA */
    static readonly Snow: Color;
    /** 春绿色 #FF00FF7F */
    static readonly SpringGreen: Color;
    /** 钢蓝色 #FF4682B4 */
    static readonly SteelBlue: Color;
    /** 棕褐色 #FFD2B48C */
    static readonly Tan: Color;
    /** 凫色/水鸭色 #FF008080 */
    static readonly Teal: Color;
    /** 蓟色 #FFD8BFD8 */
    static readonly Thistle: Color;
    /** 番茄色 #FFFF6347 */
    static readonly Tomato: Color;
    /** 透明色 */
    static readonly Transparent: Color;
    /** 绿松石色 #FF40E0D0 */
    static readonly Turquoise: Color;
    /** 紫罗兰色 #FFEE82EE */
    static readonly Violet: Color;
    /** 小麦色 #FFF5DEB3 */
    static readonly Wheat: Color;
    /** 白色 #FFFFFFFF */
    static readonly White: Color;
    /** 白烟色 #FFF5F5F5 */
    static readonly WhiteSmoke: Color;
    /** 黄色 #FFFFFF00 */
    static readonly Yellow: Color;
    /** 黄绿色 #FF9ACD32 */
    static readonly YellowGreen: Color;

    // ─────────────── 静态工厂方法 ───────────────

    /**
     * 从 32 位 ARGB 值创建 Color
     * @param argb 32 位 ARGB 值
     */
    static FromArgb(argb: number): Color;

    /**
     * 从指定颜色和新的 alpha 值创建 Color
     * @param alpha Alpha 值 (0-255)
     * @param baseColor 基础颜色
     * @throws alpha < 0 或 > 255 时抛出异常
     */
    static FromArgb(alpha: number, baseColor: Color): Color;

    /**
     * 从 RGB 分量创建 Color（alpha 默认为 255）
     * @param red 红色分量 (0-255)
     * @param green 绿色分量 (0-255)
     * @param blue 蓝色分量 (0-255)
     * @throws 任一分量 < 0 或 > 255 时抛出异常
     */
    static FromArgb(red: number, green: number, blue: number): Color;

    /**
     * 从 ARGB 四个分量创建 Color
     * @param alpha Alpha 分量 (0-255)
     * @param red 红色分量 (0-255)
     * @param green 绿色分量 (0-255)
     * @param blue 蓝色分量 (0-255)
     * @throws 任一分量 < 0 或 > 255 时抛出异常
     */
    static FromArgb(alpha: number, red: number, green: number, blue: number): Color;

    /**
     * 从预定义颜色（KnownColor 枚举）创建 Color
     * @param color KnownColor 枚举值
     */
    static FromKnownColor(color: number): Color;

    /**
     * 从预定义颜色名称创建 Color
     * @param name 预定义颜色名称（与 KnownColor 枚举名一致）
     */
    static FromName(name: string): Color;

    // ─────────────── 实例方法 ───────────────

    /**
     * 判断当前颜色是否与另一个 Color 相等
     * @param other 要比较的 Color
     */
    Equals(other: Color): boolean;

    /**
     * 判断指定对象是否为等价的 Color
     * @param obj 要比较的对象
     */
    EqualsObj(obj: any): boolean;

    /**
     * 获取 HSL 亮度值
     * @returns 亮度值，范围 0.0（黑）~ 1.0（白）
     */
    GetBrightness(): number;

    /**
     * 获取 HSL 色相值
     * @returns 色相值（度），范围 0.0 ~ 360.0
     */
    GetHue(): number;

    /**
     * 获取 HSL 饱和度值
     * @returns 饱和度值，范围 0.0（灰度）~ 1.0（最饱和）
     */
    GetSaturation(): number;

    /**
     * 获取 32 位 ARGB 值
     */
    ToArgb(): number;

    /**
     * 获取 KnownColor 枚举值
     * @returns 如果是预定义颜色返回对应枚举值，否则返回 0
     */
    ToKnownColor(): number;

    /**
     * 转换为可读字符串
     * @returns 预定义颜色返回名称，否则返回 ARGB 分量描述
     */
    ToString(): string;

    /**
     * 获取哈希码
     */
    GetHashCode(): number;
}

/**
 * 画笔 - 用于绘制线条和曲线的对象
 */
declare class Pen {
    constructor(color: Color);
    constructor(color: Color, width: number);

    /** 获取或设置画笔宽度 */
    Width: number;

    /** 创建此画笔的精确副本 */
    Clone(): Pen;

    /** 释放此画笔占用的资源 */
    Dispose(): void;

    /** 重置几何变换为单位矩阵 */
    ResetTransform(): void;

    /** 平移局部几何变换（默认 Prepend 顺序） */
    TranslateTransform(dx: number, dy: number): void;

    /** 缩放局部几何变换（默认 Prepend 顺序） */
    ScaleTransform(sx: number, sy: number): void;

    /** 旋转局部几何变换（默认 Prepend 顺序） */
    RotateTransform(angle: number): void;
}

/**
 * 区域
 */

// ==================== OpenCvSharp 命名空间（EngineExtend 以 HostTypeCollection 暴露） ====================
/**
 * 运行时宿主对象 OpenCvSharp 暴露 OpenCvSharp 程序集的公开类型。
 * 这里声明脚本最常用的几何结构、标量和枚举，足以通过官方文档示例的类型检查；
 * 其余第三方 OpenCvSharp 类型仍由运行时提供，本文件不声称枚举其全部 API。
 */
declare namespace OpenCvSharp {
    /** 整数二维点。 */
    class Point {
        constructor();
        constructor(x: number, y: number);
        x: number; y: number; X: number; Y: number;
    }
    /** 单精度二维点（与全局 Point2f 对应）。 */
    class Point2f {
        constructor();
        constructor(x: number, y: number);
        x: number; y: number; X: number; Y: number;
    }
    /** 双精度二维点。 */
    class Point2d {
        constructor();
        constructor(x: number, y: number);
        x: number; y: number; X: number; Y: number;
    }
    /** 二维点（整数）。 */
    class Point2i extends Point { }
    /** 三维点。 */
    class Point3f {
        constructor();
        constructor(x: number, y: number, z: number);
        x: number; y: number; z: number; X: number; Y: number; Z: number;
    }
    /** 整数尺寸。 */
    class Size {
        constructor();
        constructor(width: number, height: number);
        width: number; height: number; Width: number; Height: number;
    }
    /** 单精度尺寸。 */
    class Size2f {
        constructor();
        constructor(width: number, height: number);
        width: number; height: number; Width: number; Height: number;
    }
    /** 双精度尺寸。 */
    class Size2d {
        constructor();
        constructor(width: number, height: number);
        width: number; height: number; Width: number; Height: number;
    }
    /** 整数矩形 (x,y,width,height)。 */
    class Rect {
        constructor();
        constructor(x: number, y: number, width: number, height: number);
        constructor(location: Point, size: Size);
        x: number; y: number; width: number; height: number;
        X: number; Y: number; Width: number; Height: number;
        top: number; left: number; bottom: number; right: number;
        Top: number; Left: number; Bottom: number; Right: number;
        /** 返回左下/右下等边角点。 */
        tl(): Point; tr(): Point; bl(): Point; br(): Point;
        ToString(): string;
        [key: string]: any;
    }
    /** 单精度矩形。 */
    class Rect2f {
        constructor();
        constructor(x: number, y: number, width: number, height: number);
        x: number; y: number; width: number; height: number;
        X: number; Y: number; Width: number; Height: number;
    }
    /** 四通道标量（颜色/阈值）；可 new Scalar(v0,v1,v2,v3)。 */
    class Scalar {
        constructor();
        constructor(v0: number, v1?: number, v2?: number, v3?: number);
        val0: number; val1: number; val2: number; val3: number;
        Val0: number; Val1: number; Val2: number; Val3: number;
        [index: number]: number;
    }
    /** 浮点二维向量。 */
    class Vec2f {
        constructor();
        constructor(item0: number, item1: number);
        item0: number; item1: number; Item0: number; Item1: number;
    }
    /** OpenCV 异常类型。 */
    class OpenCVException {
        readonly err: string; readonly Err: string;
        readonly msg: string; readonly Msg: string;
        readonly func: string; readonly Func: string;
    }
    /** 把 Mat 转成其它 OpenCV 类型的表达式（多数操作可直接返回 Mat）。 */
    class MatExpr { [key: string]: any; }
    /** 图像插值标志（Mat resize 等）；脚本常用枚举值静态访问。 */
    enum InterpolationFlags { INTER_NEAREST = 0, INTER_LINEAR = 1, INTER_CUBIC = 2, INTER_AREA = 3, INTER_LANCZOS4 = 4, INTER_LINEAR_EXACT = 5 }
    /** 颜色空间转换标志。 */
    enum ColorConversionCodes { BGR2BGRA = 0, BGRA2BGR = 1, BGR2RGBA = 2, RGBA2BGR = 3, BGR2RGB = 4, RGB2BGR = 4, BGRA2RGBA = 5, BGR2GRAY = 6, RGB2GRAY = 7, GRAY2BGR = 8, BGR2HSV = 40, RGB2HSV = 41, HSV2BGR = 54, HSV2RGB = 55, BGR2HLS = 52, HLS2BGR = 58 }
    /** 阈值化类型。 */
    enum ThresholdTypes { Binary = 0, BinaryInv = 1, Trunc = 2, ToZero = 3, ToZeroInv = 4, Mask = 7, Otsu = 8, Triangle = 16 }
    /** 模板匹配算法。 */
    enum TemplateMatchModes { SqDiff = 1, SqDiffNormed = 2, CCorr = 3, CCoeff = 4, CCoeffNormed = 5 }
    /** 矩阵元素类型（CV_8UC1 等）；脚本可作静态常量传入 Mat 构造/阈值。 */
    enum MatType { CV_8U = 0, CV_8UC1 = 0, CV_8UC2 = 8, CV_8UC3 = 16, CV_8UC4 = 24, CV_8S = 1, CV_16U = 2, CV_16S = 3, CV_32S = 4, CV_32F = 5, CV_64F = 6 }
}

// ==================== 源文件索引（便于继续核对） ====================
// EngineExtend.cs, Dependence/{GlobalMethod,Genshin,Dispatcher,Inventory,YoloPredictorFactory,
//   LimitedFile,Http,Notification,Log,HtmlMask,StrategyFile,CustomHostFunctions,
//   KeyMouseHook,KeyMouseScript,AutoPathingScript,ServerTime,Simulator/PostMessage}.cs
// Core/BgiVision/{BvPage,BvLocator,BvFlow,BvFlowAction,BvImage}.cs
// GameTask/Model/Area/{Region,ImageRegion,DesktopRegion,GameCaptureRegion}.cs
// Core/Recognition/RecognitionObject.cs; GameTask/AutoFight/Model/{CombatScenes,Avatar}.cs
// GameTask/Auto{Fight,Domain,Boss,LeyLineOutcrop,StygianOnslaught,Skip}/*Param|Config*.cs
// GameTask/CharacterDevelopment/CharacterDevelopmentTask.cs
// GameTask/Common/Resin/*.cs; GameTask/Common/Reward/{RewardItem,TargetItemModels}.cs
// GameTask/Common/Job/CountInventoryItemParam.cs; GameTask/Model/GameUI/GridScreenName.cs

// ==================== 对文档示例的补充重载 ====================

/** OpenCvSharp.Mat.cvtColor 的 dstCn 默认可省略；文档 rec.md 使用单参数形式。 */
interface Mat {
    /** 转换颜色空间并返回新的 Mat（dstCn 默认 0 自动）；记得 dispose()。 */
    cvtColor(code: number): Mat;
}
// ==================== 复用切片的 camelCase 兼容补充（ClearScript 大小写不敏感） ====================

/** Color（System.Drawing.Color）实例的 camelCase 视图；与类中已声明的 PascalCase 成员同义。 */
interface Color {
    readonly a: number; readonly r: number; readonly g: number; readonly b: number;
    readonly name: string; readonly isEmpty: boolean; readonly isKnownColor: boolean;
    readonly isNamedColor: boolean; readonly isSystemColor: boolean;
    equals(other: Color): boolean; equalsObj(obj: any): boolean;
    getBrightness(): number; getHue(): number; getSaturation(): number;
    toArgb(): number; toKnownColor(): number;
}
/** Color 的静态成员 camelCase 别名与工厂方法（文档使用 new Color 的示例通常经 FromArgb/预定义色）。 */
declare namespace Color {
    const empty: Color;
    const aliceBlue: Color;
    const antiqueWhite: Color;
    const aqua: Color;
    const aquamarine: Color;
    const azure: Color;
    const beige: Color;
    const bisque: Color;
    const black: Color;
    const blanchedAlmond: Color;
    const blue: Color;
    const blueViolet: Color;
    const brown: Color;
    const burlyWood: Color;
    const cadetBlue: Color;
    const chartreuse: Color;
    const chocolate: Color;
    const coral: Color;
    const cornflowerBlue: Color;
    const cornsilk: Color;
    const crimson: Color;
    const cyan: Color;
    const darkBlue: Color;
    const darkCyan: Color;
    const darkGoldenrod: Color;
    const darkGray: Color;
    const darkGreen: Color;
    const darkKhaki: Color;
    const darkMagenta: Color;
    const darkOliveGreen: Color;
    const darkOrange: Color;
    const darkOrchid: Color;
    const darkRed: Color;
    const darkSalmon: Color;
    const darkSeaGreen: Color;
    const darkSlateBlue: Color;
    const darkSlateGray: Color;
    const darkTurquoise: Color;
    const darkViolet: Color;
    const deepPink: Color;
    const deepSkyBlue: Color;
    const dimGray: Color;
    const dodgerBlue: Color;
    const firebrick: Color;
    const floralWhite: Color;
    const forestGreen: Color;
    const fuchsia: Color;
    const gainsboro: Color;
    const ghostWhite: Color;
    const gold: Color;
    const goldenrod: Color;
    const gray: Color;
    const green: Color;
    const greenYellow: Color;
    const honeydew: Color;
    const hotPink: Color;
    const indianRed: Color;
    const indigo: Color;
    const ivory: Color;
    const khaki: Color;
    const lavender: Color;
    const lavenderBlush: Color;
    const lawnGreen: Color;
    const lemonChiffon: Color;
    const lightBlue: Color;
    const lightCoral: Color;
    const lightCyan: Color;
    const lightGoldenrodYellow: Color;
    const lightGray: Color;
    const lightGreen: Color;
    const lightPink: Color;
    const lightSalmon: Color;
    const lightSeaGreen: Color;
    const lightSkyBlue: Color;
    const lightSlateGray: Color;
    const lightSteelBlue: Color;
    const lightYellow: Color;
    const lime: Color;
    const limeGreen: Color;
    const linen: Color;
    const magenta: Color;
    const maroon: Color;
    const mediumAquamarine: Color;
    const mediumBlue: Color;
    const mediumOrchid: Color;
    const mediumPurple: Color;
    const mediumSeaGreen: Color;
    const mediumSlateBlue: Color;
    const mediumSpringGreen: Color;
    const mediumTurquoise: Color;
    const mediumVioletRed: Color;
    const midnightBlue: Color;
    const mintCream: Color;
    const mistyRose: Color;
    const moccasin: Color;
    const navajoWhite: Color;
    const navy: Color;
    const oldLace: Color;
    const olive: Color;
    const oliveDrab: Color;
    const orange: Color;
    const orangeRed: Color;
    const orchid: Color;
    const paleGoldenrod: Color;
    const paleGreen: Color;
    const paleTurquoise: Color;
    const paleVioletRed: Color;
    const papayaWhip: Color;
    const peachPuff: Color;
    const peru: Color;
    const pink: Color;
    const plum: Color;
    const powderBlue: Color;
    const purple: Color;
    const rebeccaPurple: Color;
    const red: Color;
    const rosyBrown: Color;
    const royalBlue: Color;
    const saddleBrown: Color;
    const salmon: Color;
    const sandyBrown: Color;
    const seaGreen: Color;
    const seaShell: Color;
    const sienna: Color;
    const silver: Color;
    const skyBlue: Color;
    const slateBlue: Color;
    const slateGray: Color;
    const snow: Color;
    const springGreen: Color;
    const steelBlue: Color;
    const tan: Color;
    const teal: Color;
    const thistle: Color;
    const tomato: Color;
    const transparent: Color;
    const turquoise: Color;
    const violet: Color;
    const wheat: Color;
    const white: Color;
    const whiteSmoke: Color;
    const yellow: Color;
    const yellowGreen: Color;
    function fromArgb(argb: number): Color;
    function fromArgb(alpha: number, baseColor: Color): Color;
    function fromArgb(red: number, green: number, blue: number): Color;
    function fromArgb(alpha: number, red: number, green: number, blue: number): Color;
    function fromKnownColor(color: number): Color;
    function fromName(name: string): Color;
}

/** Pen（System.Drawing.Pen）实例的 camelCase 视图，并补充 Color 属性。 */
interface Pen {
    /** 画笔颜色（System.Drawing.Color）。 */
    color: Color; Color: Color;
    width: number;
    clone(): Pen; dispose(): void; resetTransform(): void;
    translateTransform(dx: number, dy: number): void;
    scaleTransform(sx: number, sy: number): void;
    rotateTransform(angle: number): void;
}
