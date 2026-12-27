/**
 * 小地图连续追踪 v1.0.0（链式路标 + BGI 式路径点执行）
 *
 * 定位/建标（本脚本特色）：
 *   - 打开大地图一次，按输入路径追踪脚本的路线折线，以 CONFIG.chain.spacingUnits（默认约 52 世界单位）间距铺满
 *     自定义「!」标记（最后一个路径点不建标，避免点到传送点/七天神像；不点「追踪」）。
 *     小地图同时出现多个「!」图标，与设计坐标做线性回归同时估计角色位置 P 与建标比例修正 ρ。
 *   - 链标横向侧偏（CONFIG.chain.side / sideOffsetUnits）：沿路线切线法线偏移到路线旁边（默认行进方向右侧
 *     32 世界单位），避免被小地图中心角色箭头挡住；弯道/折返距离过近或落点超出大地图安全区时自动翻侧或跳过。
 *     定位数学（ρ 回归、比例自适应、全局重定位）只依赖 designX/designY，与侧偏无关。
 *   - 小地图朝向自动判定（固定方向 / 跟随视角，不进游戏设置）；纯黑地图可用，导航不依赖 getPositionFromMap。
 *   - 自适应小地图比例：主城等区域小地图放大约 3 倍时自动标定 kScale（1.0 / 3.0 等），单个图标也能定位；
 *     行走中按多比例网格与图标距离做全局重定位在 1x/3x 等之间切换。
 *   - 路线到达目标后，自动开大地图用游戏自带「批量删除」清空地图上全部自定义标记（会连同手动标的其它标记一起删）。
 *   - 转向用 genshin.getCameraOrientation()，比例转向（BGI CameraRotateTask：>90°→40% >30°→30% >5°→20% 其余 10%）。
 *
 * 路径执行（照 BGI PathExecutor / TrapEscaper / CombatScript 等源码移植）：
 *   - 路径点按 JSON 顺序逐点执行：所有非传送点先 MoveTo（< 4 单位）；type=target 再 MoveCloseTo
 *     （最多 25 步，每步先对准 ≤2° 再按 W 60ms、停顿 20ms，< 2 单位停，结束停顿 1s）。
 *   - move_mode（BGI 行为）：
 *       walk（默认/其他/泳） 按住 W + 距点 >20 时自动短冲刺（右键点按，2.5s 冷却）
 *       dash                 距点 >20 且冷却 1s 后点按冲刺（右键）
 *       run                  距点 >20 按住右键冲刺，≤20 松开
 *       fly                  每帧检测移动状态（右下角 Space/X 按键图标模板，照 BGI BvStatus.GetMotionStatus），
 *                            非飞行则按 Space（200ms）再等 100ms，不冲刺
 *       jump                 每帧按 Space（200ms 间隔）
 *       climb                只走+转向不做冲刺（Space+X 图标 → 攀爬；自动每 1s 按 Space 辅助爬墙）
 *   - 动作：
 *       log_output        MoveTo 前打印 action_params
 *       stop_flying       （fly 模式下 MoveTo 之后、MoveCloseTo 之前）可选自由落体 → 左键攻击 → 轮询到非飞行
 *       fight             dispatcher.runTask(new SoloTask("AutoFight"))，结束后统一等 1s
 *       combat_script     移植 BGI 简易策略脚本解析/执行（e/q/attack/charge/wait/ready/walk/w/a/s/d/dash/jump、
 *                         宏 keydown/keyup/keypress/click/mousedown/mouseup/moveby/scroll、角色名+指令按 1~4 切人）
 *       其他 action（mining/pick_around/...）未实现，打日志跳过
 *   - 卡死脱困（照 BGI TrapEscaper）：非 climb 模式每 1s 采样位置，8 次历史曼哈顿位移 < 3 判卡死 →
 *     松 W、X 下落、普攻、按 后/左/右 + 跳 移动、带随机偏角（30~45°）脱离重走；累计 3 次则跳过动作重试整条路线（最多 2 次）。
 *   - 大偏角兜底（BGI）：MoveTo 超 2s 且 ≥5 帧后，|偏角|>5° 连续 ≥3 帧且持续 >2s → 松 W 站定转到 2° 再走。
 *
 * 可选前置流程（runPathing options.preSteps 或 CONFIG.chain.preSteps，默认全部关闭）：
 *   teleportToAnchor  按路线首点从 assets/teleportAnchors.json（提瓦特传送锚点/七天神像/秘境 819 点，取自 BGI
 *                     tp.json）找最近点并传送：打开大地图 → 右下角地区按钮 OCR 选国家（落到固定中心坐标）→
 *                     setBigMapZoomLevel 缩到最远 → 按 BGI 拖动公式（鼠标像素 = +(锚点−中心)×2.361×0.977/zoom）
 *                     在安全区内分步拖动把锚点拖到屏幕中心 → 放大到 4.4 → 模板匹配图标取离中心最近者点击 → 按 F 确认
 *                     → 轮询主界面图标等传送完成。纯 UI 操作 + 坐标推算，不依赖大地图整图识别，纯黑地图可用。
 *                     放大后有像素反馈精修（小步慢拖、生效比例补偿重试、候选锁定）；每次拖动前模板检测屏幕图标框，
 *                     起点/终点压图标时自动避让（起点压在图标上会被游戏当成点选图标导致拖不动）。
 *                     秘境两个模板（teleportDomain/Domain2.png）合并去重匹配，点击后同样按 F。
 *   deleteAllPins     开局先开大地图用「批量删除」清空全部自定义标记（含手动标的）。
 *   forceFixedFacing  跳过小地图朝向自动判定，强制按固定地图方向处理（仅游戏内小地图方向本身设为固定方向时正确）。
 *
 * OCR 结束模式与绕圈法（CONFIG.statue）：
 *   - 末点=目标位置（七天神像）：走到接近点后按住 W 朝目标直行并持续 OCR，命中 stopKeyword 即停；
 *     options.pressFOnStop=true（或 CONFIG.statue.pressFOnStop=true）时命中后按 F。
 *   - 到目标附近仍松 W 且未 OCR 命中 → 绕圈法（CONFIG.statue.circleSweep）：相对当前朝向按 左→上→右→下
 *     （A/W/D/S）循环，段长按 1,1,2,2,3,3… 倍 baseTapMs 递增成方形螺旋，按住与停顿期间持续 OCR；
 *     走完/超时仍未命中 → 清理链标后抛错提示未成功。
 *
 * 实测常数：小地图正常区域 k≈0.595 px/单位（主城约 3 倍，scaleAdapt 自适应）；大地图最大缩放 ≈2.306/zoom
 *   （scaleCalibration=0.977），建标后 ρ≈1。
 *
 * 定位鲁棒性：预测视野内链标匹配失败/不完整/残差偏大（或动作位移后强制）时做「全局重定位」：
 *   逐一假设 候选图标 × 链标 反推位置 P0，取能匹配最多链标（再比残差、离预测远近）的假设，避免图标串号。
 *
 * 输入：assets/ 下的 BGI 路径追踪脚本（positions 格式）；入口在 main.js 底部。
 */

//scaleCalibration
(async function () {
    // =====================================================================
    // 1. 配置区
    // =====================================================================
    const CONFIG = {
        resolution: { width: 1920, height: 1080 },
        templates: {
            minimapPin: "assets/task3.png",      // 小地图上的自定义标记「!」图标（16x21）
            mapPin: "assets/mapPin.png",         // 大地图上的自定义标记「!」旗（34x36）
            keySpace: "assets/key_space.png",    // 右下角按键提示「Space」（BGI Common/Element key_space.png 60x23）
            keyX: "assets/key_x.png",            // 右下角按键提示「X」（BGI key_x.png 27x23）
        },

        minimap: {
            cropX: 58,
            cropY: 15,
            size: 220,
            centerX: 110,              // 裁剪区内的中心（全屏 168,125）
            centerY: 110,
            pxPerUnit: 0.595,          // 1080p 小地图比例（v4 诊断 158 个观测拟合 0.595；v3 独立拟合 0.588~0.596）
            dedupePx: 8,               // 同一图标重复匹配合并半径
            iconVisibleRadiusPx: 104,  // 预测半径超过该值的链标不参与匹配（小地图裁剪半径 110）
            matchGatePx: 10,           // 图标观测与预测位置的匹配门限（链标间距约 31px，10px 不会串号）
            // v6.5.0：自适应小地图比例（主城/城区小地图会放大，常见约 3 倍，视野变窄可能只剩 1 个图标）
            scaleAdapt: {
                enabled: true,
                kMin: 0.5,                 // kScale 搜索下限（倍）
                kMax: 4.5,                 // 搜索上限
                gridStep: 1.12,            // 全局重定位比例网格步进（倍率）
                snapMin: 0.88,             // 起步标定落在此区间→视为正常比例 1.0（小误差交给 ρ）
                snapMax: 1.12,
                knownScales: [1.0, 1.5, 2.0, 3.0, 4.0], // 接近这些倍数时吸附（城市小地图≈3.0）
                knownTol: 0.14,            // 吸附相对容差
                updateAlpha: 0.25,         // 多图标在线更新 kScale 的 EMA 系数
                updateMinDelta: 0.15,      // 与当前 ρ 推算的比例差超过该相对值才更新 kScale（小误差继续交给 ρ）
                switchResidualGainPx: 0.8, // 换比例需残差至少改善这么多
                switchGuessGainUnits: 8,   // 单图标换比例需比当前比例的位置猜测更接近上一帧这么多
                singleIconSwitchMaxGuessUnits: 80, // 单图标换比例时新位置离上一帧的上限
                logIntervalMs: 1000,
            },
        },

        // 链式路标与连续行走
        chain: {
            spacingUnits: 52,          // 链标沿路线弧长的间距（世界单位）：小地图约 31px，图标不重叠、下一标始终可见
            // v6.6.0：链标横向侧偏到路线旁边（放路线正上方会被小地图中心角色箭头挡住）
            side: "right",             // 默认偏移侧：right=行进方向右侧 / left=左侧（世界坐标法线 (-ty,tx) 为右；与屏幕视图一致）
            sideOffsetUnits: 32,       // 链标中心到路线的横向距离（世界单位；1x≈19px，主城3x≈57px）
            sideAvoid: true,           // 弯道/折返与已放链标过近、或落点超出大地图安全区时自动翻到另一侧；两侧都不行则跳过该链标
            sideMinGapUnits: 28,       // 自动避让：链标之间最小间距（世界单位，小于则视为过近）
            sideRouteClearUnits: 24,   // 自动避让：落点距「弧长 ±sideOffsetUnits 以外的路线」不得小于该值（防弯道内侧/折返踏到其它路段被挡）
            sideSafePadPx: 12,         // 自动避让：落点在地图安全区（bigMap.safeMarginPx）基础上再加的像素边距
            // v6.2.0：所有路径追踪的最后一个点都不建标（避免点到传送点/七天神像）；末个链标在终点前约一个间距（≈50 单位≈30px，仍在可见半径 104px 内）
            cleanupAfterRoute: true,   // v6.2.0：到达目标后开大地图删除本次创建的链标
            cleanupAfterLeaveMap: true,// 删除后回主界面
            cleanupAfterTolUnits: 15,  // 删除判断：标记距路线折线或设计链标 ≤ 该值（世界单位）视为本次创建
            posSmoothAlpha: 0.5,       // 位置 EMA 平滑系数（合并多帧模板量化噪声）
            rhoInit: 1.0,              // 建标比例修正初值
            rhoMin: 0.82,
            rhoMax: 1.22,
            rhoPriorWeight: 1200,      // ρ 正则权重（世界单位²）：λ/(varD+λ) 为先验占比，多图标/间隔大时数据主导
            lostGraceMs: 3000,         // 连续多久匹配不到任何链标就报错终止
            lostRetryMs: 100,
            cleanupExisting: true,     // 测试方便：开局清掉路线附近旧的自定义「!」标记（上次运行遗留），不再干扰识别
            cleanupRadiusUnits: 150,   // 旧标记距路线折线 ≤ 该值即删除（v4 的 B 辅标记最远约 111 单位）
            cleanupSettleMs: 150,
            maxPins: 140,              // 单条路线链标上限（防超游戏标记上限/误操作）
            // v6.5.0：可选的前置流程（默认全部关闭；调用 runPathing 时用 options.preSteps 开启）
            //   风险提示：deleteAllPins=true 会调用游戏「批量删除」清空大地图上全部自定义标记（包括玩家手动标的其它标记）；
            //            forceFixedFacing=true 只会强制按「固定方向」处理小地图，要求游戏内小地图方向本身已设为固定方向。
            preSteps: {
                forceFixedFacing: false,   // true=跳过自动朝向模式探测，直接按固定地图方向（需游戏内设置匹配）
                deleteAllPins: false,      // true=开局先开大地图批量删除全部自定义标记，再建本次链标
                teleportToAnchor: false,   // v6.7.0：true=开局先按路线首点自动找最近传送锚点并点击传送（纯 UI 坐标推算，详见 CONFIG.teleport）
            },
        },

        // 行走（照 BGI PathExecutor.MoveTo 与各 MoveMode 分支）
        track: {
            matchThreshold: 0.8,       // 小地图「!」图标模板阈值
            walkLoopMs: 50,            // BGI hurryFrameInterval 默认 50ms
            autoRunEnabled: true,      // BGI PartyConfig.AutoRunEnabled：walk/默认/游泳 自动短冲刺
            autoRunMinUnits: 20,       // BGI：distance > 20 才自动冲刺
            autoRunCooldownMs: 2500,   // BGI：自动短冲刺冷却 2500ms
            dashMinUnits: 20,          // BGI Dash：distance > 20 才点冲刺
            dashCooldownMs: 1000,      // BGI Dash：冷却 1000ms
            runMinUnits: 20,           // BGI Run：distance > 20 持续冲刺（右键按住）
            maxRouteMs: 1800000,       // 整条路线最大耗时 30 分钟
            maxIterations: 60000,

            // 末段神像直行 + OCR
            straightWalkPollMs: 120,
            straightWalkMaxMs: 90000,
            straightWalkMaxIterations: 900,

            // 诊断（仅 getPositionFromMap 可用时；黑图自动停用）
            realPosCheck: true,
            realPosSampleMs: 1000,

            // 动作（战斗/策略）后位置可能大幅变化：下一帧强制走全局重定位（候选 × 链标假设检验）
            forceGlobalAfterAction: true,
        },

        // getCameraOrientation 转向闭环（0=右，90=下，180=左，270=上）
        // v5.1.0：参考 BGI CameraRotateTask 的「按比例转向」：
        //   行走中按住 W 不停步，每轮按剩余偏角的比例（10%/20%/30%/40%）微调鼠标，不追求一轮到位；
        //   仅当偏角 > bigDeviationDeg 持续 bigDeviationFrames 帧且超过 bigDeviationMs 才松 W 站定转向；
        //   每个路径点出发前/到达后先站定转到 waypointFaceTolDeg 以内再继续走。
        camera: {
            alignTolDeg: 2.0,              // 精确对准容差（终点/神像直行/小碎步）
            steerFracNear: 0.10,           // |diff| ≤ steerMidDeg：每轮修正剩余偏角的 10%（BGI controlRatio=1）
            steerFracMid: 0.20,            // |diff| > steerMidDeg：20%（BGI ratio=2）
            steerFracFar: 0.30,            // |diff| > steerFarDeg：30%（BGI ratio=3）
            steerFracVeryFar: 0.40,        // |diff| > steerVeryFarDeg：40%（BGI ratio=4）
            // v6.1.1：站定转向（faceToBearing）比例增益回调为 0.35/0.45/0.55/0.65，并加单轮像素上限与过冲减增益；
            // 行走中的连续微调仍用上面的 steerFrac*（每 50ms 一轮，保守比例避免镜头抖动）
            faceFracNear: 0.35,
            faceFracMid: 0.45,
            faceFracFar: 0.55,
            faceFracVeryFar: 0.65,
            faceMaxPxPerTick: 600,         // v6.1.1 站定转向单轮鼠标位移上限（约 63°@0.105°/px，避免一跳 ~90° 过冲）
            walkMaxPxPerTick: 120,         // v6.1.1 行走中连续转向单轮位移上限（约 12.6°@0.105°/px）
            steerMidDeg: 5,                // BGI：>5° → ratio 2
            steerFarDeg: 30,               // BGI：>30° → ratio 3
            steerVeryFarDeg: 90,           // BGI：>90° → ratio 4
            steerDeadbandDeg: 0.35,        // 偏角小于该值不动鼠标（像素取整为 0 时同样不动）
            waypointFaceTolDeg: 5,         // 中间路径点出发/到达后站定对准容差（BGI WaitUntilRotatedTo 默认 5°）
            faceLoopMs: 50,                // 站定转向每轮间隔（BGI Delay 50ms）
            faceMaxTries: 50,              // 站定转向最大轮数（BGI maxTryTimes=50 → 2.5s）
            bigDeviationDeg: 5,            // 行走中偏角超过该值视为大偏角（BGI）
            bigDeviationFrames: 3,         // 大偏角持续帧数（BGI）
            bigDeviationMs: 2000,          // 大偏角持续时长（BGI）
            degPerPxInit: 0.105,
            degPerPxMin: 0.02,
            degPerPxMax: 0.6,
            // v6.1.1：在线灵敏度校准收紧（防止镜头画面未转完时把 degPerPx 拖小 → 转向越算越大、来回过冲）
            degCalibMinScale: 0.8,         // 在线值限制在开机标定值的 0.8~1.2 倍
            degCalibMaxScale: 1.2,
            degUpdateMinPx: 30,            // 只有 |px|≥30 的大转动才参与在线校准
            degUpdateMinDeg: 2.0,          // 且实测相机变化 ≥2°
            degUpdateAlpha: 0.15,          // 慢速 EMA
            degUpdateMaxStepScale: 0.10,   // 单次最多改 10%
            calibProbePx: 120,             // 开机校准：鼠标右移像素（约 10°）
            calibWaitMs: 350,
        },

        // 小地图朝向模式："auto"（开机转镜头探测）| "fixed"（固定方向）| "player"（跟随视角）
        facing: {
            mode: "auto",
        },

        statue: {
            ocrX: 1210,
            ocrY: 515,
            ocrW: 200,
            ocrH: 50,
            keyword: "七天神像",
            ocrIntervalMs: 150,
            // v6.1.1：神像直行闭环（链标定位 → 朝神像世界坐标轻度纠偏；接近后停止转向）
            walkSteerTolDeg: 4,            // 偏角超过该值才用低增益修正（配合距神像≤6 不转向，避免近距噪声摆头）
            walkSteerSmoothAlpha: 0.5,     // 目标方位 EMA 平滑系数（抑制链标定位抖动）
            walkSteerDistUnits: 6,         // 距神像 ≤ 该值不再转向（近距方位对定位噪声极敏感）
            walkStopDistUnits: 1.5,        // 距神像 ≤ 该值：松开 W 原地等 OCR，避免越过坐标后方位翻 180°
            // v6.2.0：停下后不再干等：多次点按 W 微微前进试探 OCR，仍识别不到才按「已到神像附近」完成
            walkNudgeEnabled: true,
            walkNudgeTapMs: 100,           // 每次点按 W 的时长（微微前进）
            walkNudgePauseMs: 250,         // 每次点按后停顿，让下一帧 OCR 识别提示
            walkNudgeMaxTaps: 24,          // 最多点按次数
            walkNudgeMaxUnits: 8,          // 累计前移超过该值（世界单位）则不再点按
            walkStopOcrWaitMs: 12000,      // 停下后总等待上限（含点按 W 试探/绕圈法）；超时按已到神像附近处理（绕圈法下按未成功处理）
            walkSteerMinIntervalMs: 200,   // 两次纠偏的最小间隔
            // v6.7.2：神像附近停稳后仍未 OCR 命中 → 方形螺旋「绕圈法」慢速扫掠（只按方向键，不看地图、不转向）
            circleSweep: {
                enabled: true,             // false=退回旧的点按 W 微微前进试探（walkNudge*）
                directions: ["A", "W", "D", "S"], // 左→上→右→下 循环（相对角色当前朝向）
                baseTapMs: 160,            // 第 1 段按住时长；每 2 段加 1 倍基础时长（160,160,320,320,480…）
                pauseMs: 240,              // 每段松开后的停顿（让 OCR 识别提示）
                maxLegs: 16,               // 最多段数（每 4 段一圈：16 段=4 圈，v6.7.3 由 8 段加到 16 段）
                totalMaxMs: 20000,         // 扫掠总时长上限（ms）；留空/≤0 时退回 walkStopOcrWaitMs(12000)（16 段约需 15s）
                maxTapMs: 1200,            // 单段按住时长上限
                ocrIntervalMs: 110,        // 扫掠期间 OCR 间隔
            },
            // v6.7.2：OCR 命中关键字后可选按 F（runPathing options.pressFOnStop 传参覆盖；默认关闭）
            pressFOnStop: false,
            pressFKey: "F",
            pressFDelayMs: 250,            // 命中后等待多久再按 F
            pressFAfterWaitMs: 800,        // 按 F 后等待（让游戏响应）
        },

        // BGI 路径追踪脚本换算 + 路径点执行参数（照 BGI PathExecutor）
        pathing: {
            stopMode: "ocr",               // "ocr"=末点=目标位置，走到接近点后直行并 OCR 停止；"arrive"=到达末点即结束
            stopKeyword: "",               // 留空用 CONFIG.statue.keyword
            statueApproachOffsetUnits: 32, // 接近点离目标（神像）距离；末段 <64 单位时取一半
            moveToTolUnits: 4,             // BGI MoveTo：distance < 4 break
            closeToTolUnits: 2,            // BGI MoveCloseTo：distance < 2 break
            closeToMaxSteps: 25,           // BGI MoveCloseTo：stepsTaken > 25 超时
            closeToPressMs: 60,            // BGI MoveCloseTo：W KeyDown 60ms
            closeToPauseMs: 20,            // BGI MoveCloseTo：再 Delay(20ms)
            closeToEndDelayMs: 1000,       // BGI MoveCloseTo：结束后停顿 1s
            closeToFaceTolDeg: 5,          // v6.1.0：精确接近方位滞回：偏角连续 2 步 > 该值才转向（避免近距离定位噪声每步乱转）
            closeToSmoothAlpha: 0.45,      // v6.1.0：精确接近目标方位 EMA 平滑系数
            closeToNoSteerDistUnits: 4,    // v6.1.1：距目标 < 该值时仅大偏角且会偏出容差圈才转向（避免近距定位噪声带着来回摆）
            closeToBigDiffDeg: 30,         // v6.1.1：近距允许转向的偏角阈值
            closeToPassLateralUnits: 1.5,  // v6.1.1：近距横向偏差 ≤ 该值时直行即可进入 <2 容差圈，不转向
            closeToLogSteps: true,         // v6.1.0：打印精确接近每步耗时（定位/转向/按键），方便确认性能
            moveNoSteerDistUnits: 6,       // v6.1.1：MoveTo 距目标 < 该值不再转向，直行进入 <4 容差圈（防绕目标转圈）
            waypointTimeoutMs: 240000,     // BGI MoveTo：单点 240s 超时
            afterActionDelayMs: 1000,      // BGI AfterMoveToTarget：动作后统一 Delay(1000)
            retryTimes: 2,                 // BGI Pathing：路线重试次数
        },

        // 移动状态（照 BGI BvStatus.GetMotionStatus：右下角按键提示图标模板匹配）
        //   keyTip ROI = rect(cw-350*s, ch-70*s, 200*s, 70*s) @1080p → (1570, 1010, 200, 70)
        //   Space 与 X 同时出现 → 攀爬；只有 Space → 飞行；都没有 → 普通
        motion: {
            roiX: 1570,
            roiY: 1010,
            roiW: 200,
            roiH: 70,
            threshold: 0.8,
            logChanges: true,
        },

        // 攀爬辅助（自动按 Space 爬墙；状态由上面的图标识别判定）
        climb: {
            spaceIntervalMs: 1000,
            logIntervalMs: 3000,
        },

        // 卡死脱困（照 BGI TrapEscaper）
        trap: {
            detectWindowMs: 1000,      // BGI：每 1000ms 采样一次位置
            detectHistory: 8,          // BGI：prevPositions.Count > 8，比较最新与 8 次前
            stuckMoveUnits: 3,         // BGI：|dx|+|dy| < 3 视为卡死
            maxInTrap: 2,              // BGI：累计 > 2 次则重试整条路线
            escapeMaxSeconds: 25,      // BGI：脱困 MoveTo 最长 25s
            escapeIdleBreakSeconds: 5, // BGI：距上次脱困动作 > 5s 退出脱困
            angleResetSeconds: 1.5,    // BGI：randomAngle 在 LastActionTime 1.5s 后归零
            angleStepMin: 30,
            angleStepMax: 45,
        },

        // 简易策略脚本（combat_script，照 BGI CombatScriptParser / CombatCommand / Avatar）
        combatScript: {
            // 队伍角色名：留空 = 开局 OCR 右侧队伍名字；识别失败可手填 4 个角色名（顺序=1~4号位）
            teamNames: [],
            teamOcrSlots: [
                { x: 1620, y: 225, w: 160, h: 60 },
                { x: 1620, y: 325, w: 160, h: 60 },
                { x: 1620, y: 425, w: 160, h: 60 },
                { x: 1620, y: 525, w: 160, h: 60 },
            ],
            switchDelayMs: 350,        // 切人后等待（BGI Switch 每 250ms 检测直到生效）
            skillHoldMs: 1000,         // BGI KeyType.Hold = 按下 1000ms 再抬起
            skillWaitMs: 1000,         // e(wait) 近似（无法读技能 CD）
            burstDelayMs: 200,         // BGI UseBurst：按 Q 后 200ms
            burstAfterMs: 1500,        // BGI UseBurst：成功后 1500ms
            readyWaitMs: 300,          // ready 近似等待
            verbose: false,            // 打印每条策略指令
        },

        bigMap: {
            centerX: 962,
            centerY: 542,
            centerCalibX: 0,
            centerCalibY: 0,
            scalePxPerUnit: 2.361,     // BGI TpConfig.MapScaleFactor
            scaleCalibration: 0.977,   // 实际基准 ≈ 2.306（2.361×0.977）= 实战拟合 实际比例×zoom读数（v3/v4 两次一致）
            zoomInButton: [48, 442],
            targetZoom: 1.0,
            zoomTolerance: 0.05,
            zoomMaxClicks: 24,
            zoomClickMs: 220,

            mapPinThreshold: 0.8,
            mapPinDedupePx: 14,
            pinMatchTolPx: 14,

            chooseIconAt: [1582, 135],     // 标记面板图标网格第一行第二个「!」
            confirmCreateAt: [1672, 1007],
            deleteButtonAt: [1551, 1007],
            deleteSettleMs: 300,
            safeMarginPx: 8,

            // v6.3.0：批量删除（按用户键鼠录制 BetterGI_GCM_202612222312263787.json，1920×1080，必须先打开大地图）
            //   录制点击： (633,30) 点中一个自定义标记 → (1874,932) 侧边栏右下角进入批量删除
            //              → (1422,1010) 批量模式「批量选择/全选」→ (443,909) 再点一个标记
            //              → (1688,1020) 批量模式「删除」→ (1235,761) 确认弹窗「确认」
            //   本脚本：标记点击改用扫描到的链标屏幕坐标（不再用固定坐标），其余按钮沿用录制坐标
            batchDelete: {
                enabled: true,
                entryClick: [1872, 928],       // v6.3.3：选中标记后，右侧边栏右下角「批量删除」入口
                selectAllClick: [1422, 1010],  // 旧流程兜底（批量选择 OCR 失败时点击）
                deleteClick: [1688, 1020],     // 旧流程兜底（删除 OCR 失败时点击）
                confirmClick: [1180, 763],     // v6.3.3：删除确认弹窗「确认」
                useSelectAll: false,           // false=只勾选本次创建的链标（保留其它自定义标记）；true=全选（会删光当前筛选的全部自定义标记）
                firstPinAutoSelected: true,    // 进入批量模式时，最初点选的标记是否默认已被勾选（录制推断为已勾选）
                selectedOcr: [40, 970, 520, 90], // 底部「已选 X/Y」OCR 区域（尽力而为，读不到就按 firstPinAutoSelected）
                // v6.3.1：第一步改为点大地图空白处（自动新建一个临时标记），用右下角「确认」按钮 OCR 校验没点到传送点/七天神像等
                confirmTextOcr: [1540, 965, 340, 90], // 右下角「确认」按钮 OCR 区域
                blankClickStart: [633, 30],    // v6.3.3：首次空白点击位置（按用户实测坐标，原 760,180）
                blankClickStepPx: 50,          // 失败（未出现确认）按 ESC 后，y 下移 50px 重试
                blankClickMaxTries: 14,        // 最多尝试次数（y: 180 → 830）
                iconClick: [1582, 140],        // v6.3.2：空白点击确认成功后，再点一次标记图标（「!」）位置
                iconClickMs: 600,              // v6.3.2：点图标后等待
                // v6.3.6：按用户要求恢复原延迟（撤销 v6.3.2 的 2 倍放慢）
                confirmCheckMs: 350,           // 点击后等「确认」出现的等待
                escDelayMs: 250,               // ESC 后等待
                panelOpenMs: 600,              // 点标记后等侧边栏出现
                batchModeMs: 800,              // 点批量删除入口后等批量模式生效
                selectGapMs: 220,              // 勾选各标记之间的间隔
                beforeDeleteMs: 350,           // 勾选完等 UI 刷新
                deletePauseMs: 700,            // 点「删除」后等确认弹窗
                confirmSettleMs: 1000,         // 点「确认」后等删除生效
                // v6.3.3：点击 + OCR 点击混合流程（用户指定）
                selectAllText: "批量选择",      // 批量模式：OCR 找这两个字并点击
                deleteText: "删除",            // 删除按钮：OCR 找这两个字并点击
                selectPinGrid: { startX: 435, stepX: 165, count: 7, y: 920 }, // 勾选位置：x=435+165*i, y=920, i=0..6
                selectHoldMs: 500,             // 长按标记的按住时长（click 太短选不中，必须按住）
                selectMoveSettleMs: 120,       // 移鼠标到标记后、按下前的停顿
                preClickWaitMs: 200,           // v6.4.0：每个点击（含 OCR 点击、长按）前再等 200ms，防卡顿跳步
            },
        },

        // 可选前置流程「根据路线首点选择最近传送锚点并传送」（不依赖大地图整图识别，纯黑地图可用）
        // ⚠️ 测试功能：依赖固定 UI 坐标 / 模板匹配 / OCR，可靠性不是特别高；不想要时可关闭（不传 preSteps.teleportToAnchor）
        //    改为用键鼠脚本等方式自行选择锚点/传送到起点。
        teleport: {
            anchorsFile: "assets/teleportAnchors.json", // BGI tp.json 抽取的提瓦特传送锚点/七天神像/秘境（[x, y, "W"|"G"|"D", 国家, 名称]）
            includeDomains: true,          // v6.7.4：最近点搜索是否包含秘境（type=D，74 个）；false 则只用锚点/神像
            templates: {
                waypoint: "assets/teleportWaypoint.png", // BGI QuickTeleport/Assets/1920x1080/TeleportWaypoint.png（30x43）
                statue: "assets/teleportStatue.png",     // BGI QuickTeleport/Assets/1920x1080/StatueOfTheSeven.png（18x43）
                domain: "assets/teleportDomain.png",     // v6.7.4 BGI QuickTeleport Domain.png（25x24 圆形秘境图标）
                domain2: "assets/teleportDomain2.png",   // v6.7.4 BGI QuickTeleport Domain2.png（21x27 菱形秘境图标）
                mainUi: "assets/mainUiPaimon.png",       // 主界面左上角派蒙菜单图标（判断传送完成已回主界面）
            },
            templateThreshold: 0.65,       // BGI TpTask.NearbyMapIconTemplateThreshold
            mainUiThreshold: 0.8,
            mainUiRoi: [0, 0, 640, 384],   // 主界面图标检测区域（左上角）
            // 各国家地区按钮点击后地图所处的固定中心坐标（BGI MapLazyAssets.cs CountryPositions 原值）
            countries: {
                "蒙德": [-876, 2278],
                "璃月": [270, -666],
                "稻妻": [-4400, -3050],
                "须弥": [2877, -374],
                "枫丹": [4515, 3631],
                "纳塔": [8973.5, -1879.1],
                "挪德卡莱": [9542.25, 1661.84],
                "至冬": [6755.051, 9480.659],
            },
            // 地区选择（照 BGI TpTask.TrySwitchArea：点右下角按钮展开国家列表 → 右侧 OCR 点击国家名）
            areaButton: [1760, 1020],      // 右下角地区选择按钮（1920×1080 下 = (W-160, H-60)）
            areaOpenWaitMs: 700,           // 点开后等抽屉展开
            areaListOcr: [1250, 100, 660, 930], // 国家列表所在区域（全屏坐标系；只框右侧地区列表面板，避开左侧地图上的地名文字如「蒙德城」）
            areaOcrMaxTries: 8,            // 最多 OCR 轮询次数
            areaOcrIntervalMs: 140,
            areaSelectWaitMs: 1400,        // 点国家后等地图跳到固定中心
            // 缩放（BGI setBigMapZoomLevel：靠左侧缩放条/滚轮，不依赖整图识别；1.0=最放大，6.0=缩到最小视野最广；传送点图标需 zoom≤4.4 才显示）
            zoomOutLevel: 6.0,
            displayZoom: 4.4,
            zoomSettleMs: 500,
            // 拖动地图（BGI TpTask.MapScaleFactor=2.361：鼠标像素 = 世界单位 × 2.361 / zoom）
            dragScaleFactor: 2.361,
            dragScaleCalibration: 0.977,   // 与 bigMap.scaleCalibration 一致（实测屏幕比例 2.306/zoom）
            dragStepPxPerStep: 48,         // BGI MapDragPixelsPerStep
            dragFastDistanceRatio: 0.85,   // BGI MapDragFastDistanceRatio
            dragStepDelayMs: 16,           // 每小步间隔（BGI 默认 20ms 级别）
            dragPressDelayMs: 60,          // 按下前/后停顿
            dragAfterWaitMs: 350,          // 一次拖动结束后等待地图稳定
            dragMaxIterMs: 6,              // 需要多屏拖动时最多拆几次
            dragSafeArea: [440, 130, 1740, 950], // 可拖动安全区（避开左上地图信息区、右侧列表栏、顶/底按钮条）
            dragStopThresholdPx: 6,        // 剩余位移小于该值即停止拖动
            // v6.7.4 拖动起点避让地图图标：起点按在图标上会「选中图标弹面板」而不是拖动（地图不动/生效 0%）
            dragAvoidIcons: true,          // true=拖动前检测屏幕上的锚点/神像/秘境/自定义标记图标框，起点与终点避开
            dragAvoidPaddingPx: 10,        // 图标框外扩安全边距（图标 30~44px 宽，10px 足够避开热区）
            dragAvoidStepPx: 8,            // 避让候选位置搜索步长（以起点为圆心逐圈外扩）
            dragAvoidMaxShiftPx: 240,      // 起点最大平移距离（超过仍找不到干净起点则回退原起点并警告）
            // 锚点图标点击与传送确认
            screenCenter: [962, 542],      // 大地图屏幕中心（与 bigMap.centerX/Y 一致）
            iconPickMaxDistPx: 260,        // 匹配图标离屏幕中心超过该值视为没拖到位/识别错误，不点
            // v6.7.1 像素反馈精修：按实测图标位置把它再拖到屏幕中心（像素 1:1，不依赖缩放系数），消除拖图系数误差
            fineTuneMaxIter: 5,            // 最多精修轮数（0=关闭）
            fineTuneTolerancePx: 18,       // 图标距屏幕中心 ≤ 该值即不再精修
            // v6.7.3 精细拖动（只用于精修阶段，首轮大拖动保持原参数）：小步慢拖 + 尾部零头合并 + 无进展重试
            fineStepPx: 6,                 // 精修每步移动上限（px），步数=ceil(位移/该值)（不再强制最少 5 步）
            fineStepDelayMs: 32,           // 精修每步间隔（约 2 帧，避免鼠标事件被合并）
            finePressDelayMs: 90,          // 精修按下前/后停顿
            fineHoldMs: 120,               // 精修到位后停顿再松手（让游戏采样到终点）
            fineRetryMax: 2,               // 连续「拖动几乎没生效」的最大重试次数（不占精修轮数）
            fineCompMax: 2.0,              // 被吞时下一轮位移补偿倍率上限
            fineLockRadiusPx: 80,          // 精修时锁定上一轮图标，只接受离预测位置 ≤ 该值内的候选
            iconClickWaitMs: 650,          // 点图标后等右侧传送面板弹出
            confirmKey: "F",               // BGI TpTask.PressTeleportConfirmKey（F 键确认传送）
            confirmDelayMs: 300,
            // 传送完成判定：按 F 后先等传送开始，再轮询左上角派蒙图标模板（主界面才有）；模板不可用时退化为 getPositionFromMap 探测
            waitMainUiStartDelayMs: 2200,  // 按 F 后先等传送开始（避免残留主界面误判）
            waitMainUiTimeoutMs: 40000,
            waitMainUiIntervalMs: 500,
            afterTeleportSettleMs: 1200,   // 回到主界面后再等一会儿让角色可操作
        },

        timing: {
            openMapMs: 1200,
            createClickMs: 450,            // v6.0.2：建标点击后等待 900→450（用户要求点击延迟砍半）
            iconPanelMs: 300,              // v6.0.2：图标选择后等待 600→300
            deleteClickMs: 400,            // v6.0.2：删除确认点击后等待 800→400
            leaveMapMs: 700,
        },

        diagnostics: {
            progressLogMs: 1000,
        },
    };

    // =====================================================================
    // 2. 运行时状态与通用工具
    // =====================================================================
    let minimapPinTemplate = null;
    let minimapPinRecognition = null;
    let mapPinTemplate = null;
    let mapPinRecognition = null;
    let keySpaceTemplate = null;
    let keySpaceRecognition = null;
    let keyXTemplate = null;
    let keyXRecognition = null;
    let teleportWaypointTemplate = null;
    let teleportWaypointRecognition = null;
    let teleportStatueTemplate = null;
    let teleportStatueRecognition = null;
    let teleportDomainTemplate = null;
    let teleportDomainRecognition = null;
    let teleportDomain2Template = null;
    let teleportDomain2Recognition = null;
    let mainUiPaimonTemplate = null;
    let mainUiPaimonRecognition = null;
    let teleportAnchorsCache = null;

    function fmt(n, digits) {
        const d = digits === undefined ? 1 : digits;
        return Number(n).toFixed(d);
    }

    function isFiniteNumber(n) {
        return typeof n === "number" && Number.isFinite(n);
    }

    function clampNum(v, lo, hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    function normDeg(a) {
        let d = a;
        while (d > 180) d -= 360;
        while (d <= -180) d += 360;
        return d;
    }

    function normDeg360(a) {
        let d = a % 360;
        if (d < 0) d += 360;
        return d;
    }

    /** 屏幕坐标系角度（度）：0=右，90=下，180=左，270=上；与 getCameraOrientation 一致 */
    function screenAngleDeg(dx, dy) {
        return normDeg360(Math.atan2(dy, dx) * 180 / Math.PI);
    }

    /** 屏幕坐标向量按角度旋转（y 向下，角度顺时针增大：R(90°)(1,0)=(0,1)） */
    function rotateVec(x, y, deg) {
        const r = deg * Math.PI / 180;
        const c = Math.cos(r), s = Math.sin(r);
        return { x: x * c - y * s, y: x * s + y * c };
    }

    function readCameraOrientationSafe() {
        try {
            if (typeof genshin.getCameraOrientation !== "function") return null;
            const v = Number(genshin.getCameraOrientation());
            if (Number.isFinite(v)) return normDeg360(v);
        } catch (e) { /* ignore */ }
        return null;
    }

    // v6.0.1：genshin.getCameraOrientation() 每次都会重新截屏 + 计算视角（BGI Genshin.cs 实现），
    // 而角色镜头只在脚本自己移动鼠标时才会变化，所以缓存视角：只有 moveMouseBy 之后才重新读取。
    function invalidateCameraCache(shared) {
        if (shared) shared.camValid = false;
    }

    function getCameraCached(shared) {
        if (!shared) return readCameraOrientationSafe();
        if (shared.camValid) return shared.camCacheCam;
        const cam = readCameraOrientationSafe();
        if (cam !== null) {
            shared.camCacheCam = cam;
            shared.camValid = true;
        } else {
            shared.camValid = false;
        }
        return cam;
    }

    function getNum(obj, names) {
        if (!obj) return NaN;
        for (let i = 0; i < names.length; i++) {
            const v = obj[names[i]];
            if (v !== undefined && v !== null) return Number(v);
        }
        return NaN;
    }

    function getSize(m) {
        return {
            x: getNum(m, ["x", "X"]),
            y: getNum(m, ["y", "Y"]),
            w: getNum(m, ["width", "Width"]),
            h: getNum(m, ["height", "Height"]),
            score: (function () { const s = getNum(m, ["matchScore", "MatchScore"]); return Number.isFinite(s) ? s : null; })(),
        };
    }

    function listCount(list) {
        if (!list) return 0;
        if (list.count !== undefined && list.count !== null) return Number(list.count) || 0;
        if (list.length !== undefined && list.length !== null) return Number(list.length) || 0;
        return 0;
    }

    function fmtScore(score) {
        return score === null || score === undefined ? "n/a" : fmt(score, 3);
    }

    function readJsonFile(path, label) {
        let text;
        try {
            text = file.ReadTextSync(path);
        } catch (e) {
            throw new Error(`读取${label}失败：${path}（${e}）`);
        }
        try {
            return JSON.parse(String(text).replace(/^\uFEFF/, ""));
        } catch (e) {
            throw new Error(`${label}不是合法 JSON：${path}（${e}）`);
        }
    }

    // =====================================================================
    // 3. 路线装载：路径脚本 → 路径点（targets）+ 沿折线密铺的链标（pins）
    // =====================================================================
    function computePolylineArc(shape) {
        const cum = [0];
        for (let i = 1; i < shape.length; i++) {
            cum.push(cum[i - 1] + Math.hypot(shape[i].x - shape[i - 1].x, shape[i].y - shape[i - 1].y));
        }
        return cum;
    }

    function pointOnPolylineAtArc(shape, cum, s, total) {
        if (s <= 0) return { x: shape[0].x, y: shape[0].y };
        const last = shape.length - 1;
        if (s >= total) return { x: shape[last].x, y: shape[last].y };
        let lo = 0;
        while (lo + 1 < cum.length && cum[lo + 1] < s) lo++;
        const a = shape[lo], b = shape[lo + 1];
        const segLen = cum[lo + 1] - cum[lo];
        const f = segLen > 1e-9 ? (s - cum[lo]) / segLen : 0;
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }

    function distToPolyline(p, shape) {
        let best = Infinity;
        for (let i = 1; i < shape.length; i++) {
            const a = shape[i - 1], b = shape[i];
            const vx = b.x - a.x, vy = b.y - a.y;
            const len2 = vx * vx + vy * vy;
            let t = len2 > 1e-9 ? ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2 : 0;
            t = t < 0 ? 0 : (t > 1 ? 1 : t);
            const qx = a.x + vx * t, qy = a.y + vy * t;
            const d = Math.hypot(p.x - qx, p.y - qy);
            if (d < best) best = d;
        }
        return best;
    }

    // ---- v6.6.0：链标横向侧偏工具 ----
    /** 折线在弧长 s 处的单位切线（取 s±δ 差分；拐角顶点处自然得到前后段平均方向） */
    function tangentOnPolylineAtArc(shape, cum, s, total) {
        if (total <= 1e-9) return { x: 1, y: 0 };
        const d = Math.min(0.25, total * 0.002);
        const a = pointOnPolylineAtArc(shape, cum, Math.max(0, s - d), total);
        const b = pointOnPolylineAtArc(shape, cum, Math.min(total, s + d), total);
        const vx = b.x - a.x, vy = b.y - a.y;
        const len = Math.hypot(vx, vy);
        if (len < 1e-9) return { x: 1, y: 0 };
        return { x: vx / len, y: vy / len };
    }

    /**
     * 行进方向的侧向单位法线（世界坐标）。
     *   右侧 = (-ty, tx)：世界坐标 y 向下（小地图像素 py = k·(P.y − W.y)），行进向上时右侧为屏幕右。
     *   若实测发现左右相反，把 CONFIG.chain.side 由 "right" 改为 "left"。
     */
    function sideNormal(tangent, side) {
        if (side === "left") return { x: tangent.y, y: -tangent.x };
        return { x: -tangent.y, y: tangent.x };
    }

    /** 按锚点为大地图中心、最大缩放预检：世界坐标点落在大地图上是否在可安全点击范围内（与 assertClickable 同口径+额外边距） */
    function isWorldPointSafeOnBigMap(worldPoint, mapCenter) {
        const BM = CONFIG.bigMap;
        const scale = bigMapScale(BM.targetZoom);
        const pos = mapScreenPos(worldPoint, mapCenter, scale);
        const m = (BM.safeMarginPx || 8) + (CONFIG.chain.sideSafePadPx || 0);
        return pos.x >= m && pos.x <= CONFIG.resolution.width - m
            && pos.y >= m && pos.y <= CONFIG.resolution.height - m;
    }

    /**
     * 点到折线「弧长 s 附近 excludeWin 以外」部分的最短距离（世界单位）。
     * 用于检查侧偏落点是否贴近路线其它路段（弯道内侧/折返）：角色走到那一段时又会踩到该图标。
     * 排除 [s-excludeWin, s+excludeWin] 是必要的：拐角处偏移点的垂足就在相邻路段上，本就天然近一些。
     */
    function minDistToPolylineOutsideArc(shape, cum, p, s, excludeWin) {
        let best = Infinity;
        for (let i = 1; i < shape.length; i++) {
            const a = shape[i - 1], b = shape[i];
            const a0 = cum[i - 1], a1 = cum[i];
            const segLen = a1 - a0;
            if (segLen <= 1e-9) continue;
            const intervals = [];
            if (a0 < s - excludeWin) intervals.push([a0, Math.min(a1, s - excludeWin)]);
            if (a1 > s + excludeWin) intervals.push([Math.max(a0, s + excludeWin), a1]);
            for (let q = 0; q < intervals.length; q++) {
                const t0 = (intervals[q][0] - a0) / segLen;
                const t1 = (intervals[q][1] - a0) / segLen;
                if (t1 - t0 <= 1e-9) continue;
                const ax = a.x + (b.x - a.x) * t0, ay = a.y + (b.y - a.y) * t0;
                const bx = a.x + (b.x - a.x) * t1, by = a.y + (b.y - a.y) * t1;
                const vx = bx - ax, vy = by - ay;
                const len2 = vx * vx + vy * vy;
                let t = len2 > 1e-9 ? ((p.x - ax) * vx + (p.y - ay) * vy) / len2 : 0;
                t = t < 0 ? 0 : (t > 1 ? 1 : t);
                const d = Math.hypot(p.x - (ax + vx * t), p.y - (ay + vy * t));
                if (d < best) best = d;
            }
        }
        return best;
    }

    /**
     * 生成链式路线：
     *   targets：按顺序要通过的路径点（中间 waypoint + 末尾 waypoint 或 statueApproach）
     *   shape  ：实际折线（锚点 + 去重后的目标点）
     *   pins   ：沿路线每 spacingUnits 弧长一个链标（采样在每段中点 (k+0.5)·step，**最后一个路径点不建标**，
     *            避免误点传送点/七天神像）；v6.6.0 每个链标横向侧偏 sideOffsetUnits 到路线旁边（默认右侧，
     *            避免行走时被小地图中心角色箭头挡住），落点过近/出界时自动翻到另一侧或跳过。
     *            世界坐标为**设计坐标**；实际坐标 = 锚点 + ρ·(设计 − 锚点)（ρ 由运行期图标几何测得）
     */
    function buildChainRoute(anchor, targets, statue, stop, source) {
        const CH = CONFIG.chain;
        if (!targets.length) throw new Error("路线没有任何目标点");
        const shape = [{ x: anchor.x, y: anchor.y }];
        for (let i = 0; i < targets.length; i++) {
            const t = targets[i];
            const last = shape[shape.length - 1];
            if (Math.hypot(t.x - last.x, t.y - last.y) > 0.5) shape.push({ x: t.x, y: t.y });
        }
        if (shape.length < 2) throw new Error("路线有效长度不足（所有路径点都与锚点重合）");
        const cum = computePolylineArc(shape);
        const total = cum[cum.length - 1];
        const spacing = CH.spacingUnits;
        let nSeg = Math.max(1, Math.round(total / spacing));
        while (nSeg > 1 && total / nSeg < spacing * 0.55) nSeg--;
        const step = total / nSeg;

        const tlist = [];
        for (let i = 0; i < targets.length; i++) {
            tlist.push({
                seq: i + 1,
                kind: targets[i].kind,
                type: targets[i].type || "path",
                x: targets[i].x,
                y: targets[i].y,
                moveMode: targets[i].moveMode || "walk",
                action: targets[i].action || "",
                actionParams: targets[i].actionParams || "",
            });
        }

        // v6.6.0：链标横向侧偏到路线旁边（放路线正上方会被小地图中心角色箭头挡住）。
        //   默认放行进方向 side（right/left）；若落点超出大地图安全区、贴近路线其它路段、或与已放链标
        //   距离 < sideMinGapUnits（弯道/折返），自动翻到另一侧；两侧都不可用则跳过该链标并在日志说明。
        //   定位算法只依赖 designX/designY，链标偏移后 ρ 回归、比例自适应、全局重定位均无需改动。
        const sideDefault = CH.side === "left" ? "left" : "right";
        const sideOther = sideDefault === "left" ? "right" : "left";
        const sideOff = isFiniteNumber(CH.sideOffsetUnits) ? Math.max(0, CH.sideOffsetUnits) : 0;
        const sideAvoid = CH.sideAvoid !== false && sideOff > 0;
        const minGap = isFiniteNumber(CH.sideMinGapUnits) ? Math.max(0, CH.sideMinGapUnits) : 0;
        const routeClear = isFiniteNumber(CH.sideRouteClearUnits) ? Math.max(0, CH.sideRouteClearUnits) : 0;
        const sideName = function (sd) { return sd === "left" ? "左" : "右"; };

        // v6.2.0：最后一个路径点不建标（避免点击到传送点/七天神像）；采样点取每段中点，最后一个点天然不会被采到。
        let flippedCount = 0, skippedCount = 0;
        const pins = [];

        function tryPinAtArc(s, side) {
            const pt = pointOnPolylineAtArc(shape, cum, s, total);
            const tg = tangentOnPolylineAtArc(shape, cum, s, total);
            const n = sideNormal(tg, side);
            const cand = { x: pt.x + n.x * sideOff, y: pt.y + n.y * sideOff };
            if (!sideAvoid) return { ok: true, pt: pt, cand: cand, reason: "" };
            if (!isWorldPointSafeOnBigMap(cand, anchor)) {
                return { ok: false, pt: pt, cand: cand, reason: "落点超出大地图可点击安全区" };
            }
            if (routeClear > 0) {
                const dOther = minDistToPolylineOutsideArc(shape, cum, cand, s, sideOff);
                if (dOther < routeClear) {
                    return { ok: false, pt: pt, cand: cand, reason: `距路线其它段仅 ${fmt(dOther, 1)} 单位（< ${fmt(routeClear, 1)}）` };
                }
            }
            for (let i = 0; i < pins.length; i++) {
                const gap = Math.hypot(pins[i].x - cand.x, pins[i].y - cand.y);
                if (gap < minGap) {
                    return { ok: false, pt: pt, cand: cand, reason: `距 ${pins[i].id} 仅 ${fmt(gap, 1)} 单位（< ${fmt(minGap, 1)}）` };
                }
            }
            return { ok: true, pt: pt, cand: cand, reason: "" };
        }

        function addPinAtArc(s) {
            const first = tryPinAtArc(s, sideDefault);
            let r = first, side = sideDefault;
            if (!r.ok) {
                const second = tryPinAtArc(s, sideOther);
                if (second.ok) {
                    r = second; side = sideOther; flippedCount++;
                    log.info(`[链标] 弧长 ${fmt(s, 1)}：默认${sideName(sideDefault)}侧不可用（${first.reason}），自动翻到${sideName(sideOther)}侧`);
                } else {
                    skippedCount++;
                    log.info(`[链标] 弧长 ${fmt(s, 1)}：跳过（默认${sideName(sideDefault)}侧：${first.reason}；${sideName(sideOther)}侧：${second.reason}）`);
                    return;
                }
            }
            pins.push({
                id: "P" + (pins.length + 1),
                seq: pins.length + 1,
                kind: "chain",
                role: "chain",
                routeX: r.pt.x, routeY: r.pt.y,
                designX: r.cand.x, designY: r.cand.y,
                x: r.cand.x, y: r.cand.y,
                arc: s,
                side: side,
            });
        }

        const arcList = [];
        // v6.6.0：采样点改为每段中点 (k+0.5)*step（而非端点 k*step）。这样任意路线位置到最近链标的沿路距离 ≤ 半个间距，
        // 侧偏后最近图标距离 √((step/2)² + sideOffset²) 在主城 3 倍小地图下也能落在可见半径 104px 内，
        // 起步标定比例时不会因为第一个链标被侧偏推远而看不到图标；同时仍保证最后路径点不建标（末标距终点半个间距）。
        for (let k = 0; k < nSeg; k++) arcList.push(Math.min((k + 0.5) * step, total - 0.01));
        for (let i = 0; i < arcList.length; i++) addPinAtArc(arcList[i]);
        if (!pins.length) {
            throw new Error(`链标全部被跳过（侧偏 ${fmt(sideOff, 1)} 单位后落点出界或间距过近）；` +
                `请减小 chain.sideOffsetUnits、改 chain.side 或关闭 chain.sideAvoid 后重试`);
        }

        const lastPinArc = pins[pins.length - 1].arc;
        const endGapUnits = total - lastPinArc;

        if (pins.length > CH.maxPins) {
            throw new Error(`链标数量 ${pins.length} 超过上限 chain.maxPins=${CH.maxPins}（路线总长 ${fmt(total, 1)} 单位），请增大间距或缩短路线`);
        }

        log.info(`[链标] 锚点(${fmt(anchor.x, 2)}, ${fmt(anchor.y, 2)})，路径点 ${tlist.length} 个（终点 ${tlist[tlist.length - 1].kind}），` +
            `折线 ${shape.length - 1} 段、总长 ${fmt(total, 1)} 单位；链标 ${pins.length} 个（弧长间距 ${fmt(step, 1)}；` +
            `侧偏 ${fmt(sideOff, 1)} 单位默认${sideName(sideDefault)}侧${flippedCount ? "、自动翻侧 " + flippedCount + " 个" : ""}${skippedCount ? "、跳过 " + skippedCount + " 个" : ""}；` +
            `最后一个点不建标，末个链标距终点 ${fmt(endGapUnits, 1)} 单位）`);
        for (let i = 0; i < pins.length; i++) {
            const p = pins[i];
            log.info(`[链标] ${p.id} 设计(${fmt(p.designX, 1)}, ${fmt(p.designY, 1)}) = 路线点(${fmt(p.routeX, 1)}, ${fmt(p.routeY, 1)}) + ${sideName(p.side)}侧 ${fmt(sideOff, 1)} 弧长=${fmt(p.arc, 1)}`);
        }
        for (let i = 0; i < tlist.length; i++) {
            const t = tlist[i];
            log.info(`[链标] 目标点#${t.seq}(${t.kind},${t.type || "path"},模式=${t.moveMode || "walk"}${t.action ? ",动作=" + t.action : ""}) (${fmt(t.x, 2)}, ${fmt(t.y, 2)})`);
        }
        return {
            anchor: { x: anchor.x, y: anchor.y },
            targets: tlist,
            shape: shape,
            totalLength: total,
            pins: pins,
            side: { defaultSide: sideDefault, offsetUnits: sideOff, flipped: flippedCount, skipped: skippedCount },
            statue: statue || null,
            stop: stop,
            source: source || "",
        };
    }

    /** 把 BGI 路径脚本（positions）换算成链式路线 */
    function buildRouteFromPathing(raw, options) {
        const P = CONFIG.pathing;
        const opt = options || {};
        const stopMode = (opt.stopMode || P.stopMode || "ocr") === "arrive" ? "arrive" : "ocr";
        const stopKeyword = (opt.stopKeyword !== undefined && opt.stopKeyword !== null && String(opt.stopKeyword).length > 0)
            ? String(opt.stopKeyword)
            : ((P.stopKeyword && String(P.stopKeyword).length > 0) ? String(P.stopKeyword) : CONFIG.statue.keyword);

        const positions = Array.isArray(raw.positions) ? raw.positions : [];
        const pts = [];
        for (let i = 0; i < positions.length; i++) {
            const p = positions[i];
            if (!p) continue;
            const x = Number(p.x), y = Number(p.y);
            if (!isFiniteNumber(x) || !isFiniteNumber(y)) continue;
            pts.push({
                type: String(p.type || "path"),
                x: x, y: y,
                moveMode: p.move_mode ? String(p.move_mode) : "walk",
                action: p.action ? String(p.action) : "",
                actionParams: (p.action_params !== undefined && p.action_params !== null) ? String(p.action_params) : "",
            });
        }
        if (pts.length < 2) throw new Error(`路径脚本有效点不足 2 个（当前 ${pts.length}）`);
        let anchorIdx = -1;
        for (let i = 0; i < pts.length; i++) { if (pts[i].type === "teleport") { anchorIdx = i; break; } }
        if (anchorIdx < 0) {
            anchorIdx = 0;
            log.info("[路径脚本] 未找到 type=teleport 的点，按第 1 个点作为锚点（传送点）");
        } else if (anchorIdx > 0) {
            log.info(`[路径脚本] 锚点取第 ${anchorIdx + 1} 个点(type=teleport)，忽略它前面的 ${anchorIdx} 个点`);
        }
        const tp = pts[anchorIdx];
        if (tp.moveMode !== "walk" || tp.action) {
            log.info(`[路径脚本] 锚点自身属性（move_mode=${tp.moveMode}, action=${tp.action || "无"}）仅作传送落点，不执行`);
        }
        const anchor = { x: tp.x, y: tp.y };
        const pathPts = pts.slice(anchorIdx + 1);
        if (pathPts.length < 1) throw new Error("路径脚本锚点之后没有路径点");

        function makeTarget(p, kind) {
            return {
                kind: kind || p.type || "path",
                type: p.type || "path",
                x: p.x, y: p.y,
                moveMode: p.moveMode || "walk",
                action: p.action || "",
                actionParams: p.actionParams || "",
            };
        }

        const targets = [];
        let statue = null;
        if (stopMode === "arrive") {
            for (let i = 0; i < pathPts.length; i++) targets.push(makeTarget(pathPts[i]));
            log.info(`[路径脚本] 结束方式=直接到达最后一个路径点（${targets.length} 个路径点，不做直行/OCR）`);
        } else {
            if (pathPts.length < 2) throw new Error("ocr 模式至少需要 1 个途经点 + 1 个终点（最后一个路径点 = 目标位置）");
            const last = pathPts[pathPts.length - 1];
            statue = { x: last.x, y: last.y };
            const wps = pathPts.slice(0, -1);
            for (let i = 0; i < wps.length; i++) targets.push(makeTarget(wps[i]));
            const prev = wps[wps.length - 1];
            const L = Math.hypot(statue.x - prev.x, statue.y - prev.y);
            if (L < 8) throw new Error(`最后一个路径点距终点仅 ${fmt(L, 2)} 世界单位，太近无法规划末段接近点（需 ≥ 8）`);
            const offset = Math.min(P.statueApproachOffsetUnits, L * 0.5);
            const ux = (statue.x - prev.x) / L, uy = (statue.y - prev.y) / L;
            targets.push({
                kind: "statueApproach", type: "path",
                x: statue.x - ux * offset, y: statue.y - uy * offset,
                moveMode: "walk", action: "", actionParams: "",
            });
            if (last.action || last.moveMode !== "walk" || last.type !== "path") {
                log.info(`[路径脚本] 末点（type=${last.type}, move_mode=${last.moveMode}, action=${last.action || "无"}）作为 OCR 目标：` +
                    `其移动方式/动作不执行，改为接近点后直行 + OCR「${stopKeyword}」`);
            }
            log.info(`[路径脚本] 结束方式=直行 + OCR「${stopKeyword}」；终点(${fmt(statue.x, 2)}, ${fmt(statue.y, 2)})，` +
                `最后路径点距终点 ${fmt(L, 2)} 单位，接近点离终点 ${fmt(offset, 2)} 单位`);
        }
        return buildChainRoute(anchor, targets, statue, { mode: stopMode, keyword: stopKeyword }, raw.info && raw.info.name ? String(raw.info.name) : "pathing");
    }

    function loadRoute(path, options) {
        const raw = readJsonFile(path, "路径追踪脚本");
        if (!raw || !Array.isArray(raw.positions)) {
            throw new Error(`不是 BGI 路径追踪脚本（缺少 positions 数组）：${path}`);
        }
        log.info(`[路线] 读取 BGI 路径追踪脚本：${path}`);
        return buildRouteFromPathing(raw, options);
    }

    // 照 BGI PathExecutor.IsTargetPoint：
    //   方位点 / up_down_grab_leaf → 不精确接近；
    //   带「强制点位类型」的 action 以 action 为准（ActionEnum.UseWaypointTypeEnum：fight=Path，各元素采集=Target，其余=Custom）；
    //   其余按点位 type == "target"。
    const ACTION_WAYPOINT_TYPE = {
        fight: "path",
        hydro_collect: "target",
        electro_collect: "target",
        anemo_collect: "target",
        pyro_collect: "target",
    };

    function isTargetPoint(target) {
        if (!target) return false;
        if (target.type === "orientation" || target.action === "up_down_grab_leaf") return false;
        const forced = ACTION_WAYPOINT_TYPE[target.action];
        if (forced === "path") return false;
        if (forced === "target") return true;
        return target.type === "target";
    }

    function normalizeMoveMode(mode) {
        const m = String(mode === undefined || mode === null ? "" : mode).trim().toLowerCase();
        return m.length ? m : "walk";
    }

    // =====================================================================
    // 4. 大地图操作（开图、缩放、建标、清旧标）
    // =====================================================================
    function bigMapScale(zoom) {
        const z = (zoom !== null && zoom > 0.5) ? zoom : CONFIG.bigMap.targetZoom;
        return (CONFIG.bigMap.scalePxPerUnit * CONFIG.bigMap.scaleCalibration) / z;
    }

    /** 世界坐标 → 大地图屏幕坐标：screen = center − (world − mapCenter) × scale */
    function mapScreenPos(worldPoint, mapCenter, scale) {
        const BM = CONFIG.bigMap;
        return {
            x: Math.round(BM.centerX + BM.centerCalibX - (worldPoint.x - mapCenter.x) * scale),
            y: Math.round(BM.centerY + BM.centerCalibY - (worldPoint.y - mapCenter.y) * scale),
        };
    }

    function worldFromMapScreen(screenPoint, mapCenter, scale) {
        const BM = CONFIG.bigMap;
        return {
            x: mapCenter.x + (BM.centerX + BM.centerCalibX - screenPoint.x) / scale,
            y: mapCenter.y + (BM.centerY + BM.centerCalibY - screenPoint.y) / scale,
        };
    }

    function assertClickable(pos, label) {
        const m = CONFIG.bigMap.safeMarginPx;
        const w = CONFIG.resolution.width;
        const h = CONFIG.resolution.height;
        if (!isFiniteNumber(pos.x) || !isFiniteNumber(pos.y)
            || pos.x < m || pos.x > w - m || pos.y < m || pos.y > h - m) {
            throw new Error(`${label} 的屏幕坐标 (${pos.x}, ${pos.y}) 超出安全范围（${m}~${w - m}, ${m}~${h - m}），` +
                `路线可能超出大地图最大缩放一屏范围；请缩短路线或从更靠近路线中点的传送点录制`);
        }
    }

    function readBigMapZoomSafe() {
        try {
            const z = Number(genshin.getBigMapZoomLevel());
            if (Number.isFinite(z) && z > 0.5 && z <= 8) return z;
        } catch (e) { /* ignore */ }
        return null;
    }

    /** 把大地图缩放到最大：优先 setBigMapZoomLevel(1.0)，读不到/不够再点左侧「+」 */
    async function ensureMaxMapZoom() {
        const BM = CONFIG.bigMap;
        let zoom = null;
        let setOk = false;
        try {
            await genshin.setBigMapZoomLevel(BM.targetZoom);
            setOk = true;
            await sleep(BM.zoomClickMs);
        } catch (e) {
            log.info(`[大地图] setBigMapZoomLevel 不可用（${e && e.message ? e.message : e}），改用点击「+」`);
        }
        zoom = readBigMapZoomSafe();
        if (zoom !== null && zoom <= BM.targetZoom + BM.zoomTolerance) return zoom;
        if (zoom === null && setOk) return BM.targetZoom;
        let clicks = 0;
        for (let i = 0; i < BM.zoomMaxClicks; i++) {
            zoom = readBigMapZoomSafe();
            if (zoom !== null && zoom <= BM.targetZoom + BM.zoomTolerance) break;
            click(BM.zoomInButton[0], BM.zoomInButton[1]);
            clicks++;
            await sleep(BM.zoomClickMs);
        }
        zoom = readBigMapZoomSafe();
        log.info(`[大地图] 点击「+」${clicks} 次，缩放等级=${zoom === null ? "未知（按 1.0）" : fmt(zoom, 2)}`);
        return zoom;
    }

    async function openBigMapMax() {
        await genshin.returnMainUi();
        keyPress("M");
        await sleep(CONFIG.timing.openMapMs);
        return await ensureMaxMapZoom();
    }

    async function leaveBigMap() {
        await genshin.returnMainUi();
    }

    /** 扫描大地图上所有自定义「!」标记（返回全屏坐标中心 cx/cy） */
    function scanMapPins() {
        const screen = captureGameRegion();
        try {
            const matches = screen.findMulti(mapPinRecognition);
            const raw = [];
            const n = listCount(matches);
            for (let i = 0; i < n; i++) {
                const m = getSize(matches[i]);
                if (!Number.isFinite(m.x) || !Number.isFinite(m.w)) continue;
                raw.push({
                    x: m.x, y: m.y, w: m.w, h: m.h,
                    cx: m.x + m.w / 2, cy: m.y + m.h / 2,
                    score: m.score,
                });
            }
            raw.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
            const dedup = [];
            for (let i = 0; i < raw.length; i++) {
                const c = raw[i];
                let dup = false;
                for (let j = 0; j < dedup.length; j++) {
                    if (Math.hypot(c.cx - dedup[j].cx, c.cy - dedup[j].cy) < CONFIG.bigMap.mapPinDedupePx) { dup = true; break; }
                }
                if (!dup) dedup.push(c);
            }
            return dedup;
        } finally {
            screen.dispose();
        }
    }

    function describeMapPins(pins) {
        return pins.map(function (c, idx) {
            return `[${idx}](${Math.round(c.cx)},${Math.round(c.cy)}) 分数=${fmtScore(c.score)}`;
        }).join(" ");
    }

    function findCandidateNear(pins, expected, tolPx) {
        let best = null, bestD = Infinity;
        for (let i = 0; i < pins.length; i++) {
            const d = Math.hypot(pins[i].cx - expected.x, pins[i].cy - expected.y);
            if (d < bestD) { bestD = d; best = pins[i]; }
        }
        return (best && bestD <= tolPx) ? { candidate: best, distance: bestD } : null;
    }

    async function createPinOnOpenMap(pin, pos, label) {
        assertClickable(pos, `创建${label}`);
        log.info(`[建标] ${label} 设计(${fmt(pin.designX, 1)}, ${fmt(pin.designY, 1)}) → 屏幕(${pos.x}, ${pos.y})`);
        click(pos.x, pos.y);
        await sleep(CONFIG.timing.createClickMs);
        click(CONFIG.bigMap.chooseIconAt[0], CONFIG.bigMap.chooseIconAt[1]);
        await sleep(CONFIG.timing.iconPanelMs);
        click(CONFIG.bigMap.confirmCreateAt[0], CONFIG.bigMap.confirmCreateAt[1]);
        await sleep(CONFIG.timing.createClickMs);
    }

    async function deletePinOnOpenMap(pos, label) {
        assertClickable(pos, `删除${label}`);
        click(pos.x, pos.y);
        await sleep(CONFIG.timing.createClickMs);
        click(CONFIG.bigMap.deleteButtonAt[0], CONFIG.bigMap.deleteButtonAt[1]);
        await sleep(CONFIG.timing.deleteClickMs + CONFIG.bigMap.deleteSettleMs);
    }

    /**
     * 在当前已打开的大地图（最大缩放、地图中心=锚点）上：
     *   1) 如开启 cleanupExisting：删除路线附近旧的自定义「!」标记（上次运行遗留，防止干扰匹配）
     *   2) 逐个创建全部链标
     *   3) 扫描校验
     */
    async function buildPinsOnOpenMap(route, mapCenter, scale) {
        const CH = CONFIG.chain;
        const existing = scanMapPins();
        if (existing.length) log.info(`[建标] 开图已有 ${existing.length} 个自定义标记：${describeMapPins(existing)}`);
        if (CH.cleanupExisting && existing.length) {
            const toDelete = [];
            for (let i = 0; i < existing.length; i++) {
                const c = existing[i];
                const w = worldFromMapScreen({ x: c.cx, y: c.cy }, mapCenter, scale);
                const d = distToPolyline(w, route.shape);
                if (d <= CH.cleanupRadiusUnits) toDelete.push({ c: c, w: w, d: d });
            }
            if (toDelete.length) {
                log.info(`[清理] 路线 ${fmt(CH.cleanupRadiusUnits, 0)} 单位内的旧标记 ${toDelete.length} 个，逐个删除`);
                for (let i = 0; i < toDelete.length; i++) {
                    const it = toDelete[i];
                    log.info(`[清理] 删除旧标记 屏幕(${Math.round(it.c.cx)}, ${Math.round(it.c.cy)}) 约世界(${fmt(it.w.x, 1)}, ${fmt(it.w.y, 1)}) 距路线 ${fmt(it.d, 1)} 单位`);
                    await deletePinOnOpenMap({ x: Math.round(it.c.cx), y: Math.round(it.c.cy) }, `旧标记${i + 1}`);
                    if (CH.cleanupSettleMs > 0) await sleep(CH.cleanupSettleMs);
                }
            } else {
                log.info(`[清理] 已有标记都不在路线 ${fmt(CH.cleanupRadiusUnits, 0)} 单位内，保留`);
            }
            const remain = scanMapPins();
            log.info(`[清理] 删除后地图上剩余 ${remain.length} 个自定义标记${remain.length ? "：" + describeMapPins(remain) : ""}`);
        }

        // 先把全部目标屏幕坐标算出来并做安全边界校验（任何超界在点鼠标前报错）
        const positions = [];
        for (let i = 0; i < route.pins.length; i++) {
            const pin = route.pins[i];
            const pos = mapScreenPos(pin, mapCenter, scale);
            assertClickable(pos, `创建${pin.id}`);
            positions.push(pos);
        }
        for (let i = 0; i < route.pins.length; i++) {
            await createPinOnOpenMap(route.pins[i], positions[i], `链标${route.pins[i].id}`);
        }

        // 校验识别结果
        const created = scanMapPins();
        log.info(`[建标] 校验：地图上识别到 ${created.length} 个自定义标记（应为 ${route.pins.length} 个）：${describeMapPins(created)}`);
        let missing = 0;
        for (let i = 0; i < route.pins.length; i++) {
            const hit = findCandidateNear(created, positions[i], CONFIG.bigMap.pinMatchTolPx);
            if (!hit) {
                missing++;
                log.info(`[建标] 警告：链标${route.pins[i].id} 理论屏幕(${positions[i].x}, ${positions[i].y}) 附近 ${CONFIG.bigMap.pinMatchTolPx}px 内未识别到标记`);
            }
        }
        if (missing > 0 || created.length !== route.pins.length) {
            log.info(`[建标] 警告：识别数量/位置与预期不一致（识别 ${created.length}/${route.pins.length}，未对上 ${missing}），继续尝试；请结合上方列表检查`);
        }
        return created;
    }

    /**
     * v6.3.0：读取批量删除模式底部「已选 X/Y」（OCR 尽力而为；读不到返回 null）
     */
    function readBatchSelectedState() {
        const BD = CONFIG.bigMap.batchDelete || {};
        const r = BD.selectedOcr || [40, 970, 520, 90];
        let screen = null, area = null;
        try {
            screen = captureGameRegion();
            area = screen.deriveCrop(r[0], r[1], r[2], r[3]);
            const res = area.find(RecognitionObject.ocrThis);
            if (!res || (res.isEmpty && res.isEmpty())) return null;
            const text = String(res.text || "");
            const m = text.match(/已?\s*选\s*(\d+)\s*[\/|]\s*(\d+)/);
            if (!m) return { raw: text, sel: null, total: null };
            return { raw: text, sel: parseInt(m[1], 10), total: parseInt(m[2], 10) };
        } catch (e) {
            return null;
        } finally {
            try { if (area) area.dispose(); } catch (e) { /* ignore */ }
            try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
    }

    /**
     * v6.3.1：读取大地图右下角按钮文字（用于确认是否出现了「确认」按钮）
     */
    function readConfirmButtonText() {
        const BD = CONFIG.bigMap.batchDelete || {};
        const r = BD.confirmTextOcr || [1540, 965, 340, 90];
        let screen = null, area = null;
        try {
            screen = captureGameRegion();
            area = screen.deriveCrop(r[0], r[1], r[2], r[3]);
            const res = area.find(RecognitionObject.ocrThis);
            if (!res || (res.isEmpty && res.isEmpty())) return "";
            return String(res.text || "").trim();
        } catch (e) {
            return "";
        } finally {
            try { if (area) area.dispose(); } catch (e) { /* ignore */ }
            try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
    }

    /**
     * v6.3.1：在大地图空白处点击（自动新建一个临时自定义标记），直到右下角出现「确认」
     *   没出现「确认」= 点到了传送点/七天神像等其它东西 → ESC 关闭，点击位置下移 50px 重试。
     *   返回成功时的 {x, y}，全部失败返回 null。
     */
    async function clickBlankToOpenPinPanel() {
        const BD = CONFIG.bigMap.batchDelete;
        const start = BD.blankClickStart || [760, 180];
        const step = BD.blankClickStepPx || 50;
        const maxTries = BD.blankClickMaxTries || 14;
        const checkMs = BD.confirmCheckMs || 350;
        const escMs = BD.escDelayMs || 250;
        let x = start[0], y = start[1];
        for (let i = 0; i < maxTries; i++) {
            // v6.3.5：原下限 60 会把起点 y=30 直接 break 掉（一次都不点）；放宽到 20
            if (y < 20 || y > CONFIG.resolution.height - 190) break;
            log.info(`[批量删除] 空白点击 ${i + 1}/${maxTries} (${x}, ${y}) → 校验右下角「确认」`);
            await clickPaced(x, y, `空白点击${i + 1}/${maxTries}`);
            await sleep(checkMs);
            const text = readConfirmButtonText();
            if (text.indexOf("确认") !== -1) {
                log.info(`[批量删除] 右下角 OCR 到「${text}」→ 空白点击成功（已新建一个临时标记）`);
                // v6.3.2：紧接第一个点击后再点一次标记图标位置
                const ic = BD.iconClick || [1582, 140];
                log.info(`[批量删除] 点标记图标(${ic[0]}, ${ic[1]})`);
                await clickPaced(ic[0], ic[1], "标记图标");
                await sleep(BD.iconClickMs || 600);
                return { x: x, y: y };
            }
            log.info(`[批量删除] 右下角未识别到「确认」（OCR「${text}」）→ 点到了其它东西：按 ESC 后位置下移 ${step}px 重试`);
            keyPress("Escape");
            await sleep(escMs);
            y += step;
        }
        return null;
    }

    /**
     * v6.4.0：在已打开的大地图上「批量删除」全部自定义标记（v6.3.6 实测通过的流程）。
     *   1) 空白点击 (633,30) 新建临时标 → OCR 右下角「确认」（失败 ESC 后 y+50 重试）→ 点图标 (1582,140)
     *   2) 点批量删除入口 (1872,928)，等批量模式
     *   3) OCR 找「批量选择」并点击（找不到回退固定坐标）
     *   4) 对 selectPinGrid（x=435+165*i, y=920，i=0..6）逐个长按勾选
     *   5) OCR 找「删除」并点击（找不到回退固定坐标）
     *   6) 点确认 (1180,763)，等删除生效
     */
    async function batchDeleteAllPinsOnOpenMap(label) {
        const BD = CONFIG.bigMap.batchDelete;
        const tag = `[批量删除]${label ? " " + label : ""}`;
        const fmtState = function (st) {
            return st && st.sel !== null ? st.sel + "/" + st.total : (st && st.raw ? "文字:" + st.raw : "未读到");
        };
        log.info(`${tag} 开始：空白点击 → 确认校验 → 图标 → 批量入口 → 批量选择 → 长按勾选 → 删除 → 确认`);
        const spot = await clickBlankToOpenPinPanel();
        if (!spot) throw new Error("多次空白点击后右下角仍未出现「确认」");

        log.info(`${tag} 点批量删除入口(${BD.entryClick[0]}, ${BD.entryClick[1]})`);
        await clickPaced(BD.entryClick[0], BD.entryClick[1], "批量删除入口");
        await sleep(BD.batchModeMs);
        let state = readBatchSelectedState();
        log.info(`${tag} 进入批量模式，底部「已选」=${fmtState(state)}`);

        log.info(`${tag} 点击「${BD.selectAllText}」（OCR 定位）`);
        const okSelect = await ocrClickText(BD.selectAllText, "批量选择");
        if (!okSelect) {
            log.warn(`${tag} 未 OCR 到「${BD.selectAllText}」，回退点击 (${BD.selectAllClick[0]}, ${BD.selectAllClick[1]})`);
            await clickPaced(BD.selectAllClick[0], BD.selectAllClick[1], "批量选择回退");
        }
        await sleep(BD.beforeDeleteMs);
        state = readBatchSelectedState();
        log.info(`${tag} 点批量选择后「已选」=${fmtState(state)}`);

        const targets = getBatchSelectTargets();
        log.info(`${tag} 长按勾选 ${targets.length} 个位置：${targets.map(function (t) { return `(${t.x},${t.y})`; }).join(" ")}`);
        for (let i = 0; i < targets.length; i++) {
            await longPressAt(targets[i].x, targets[i].y, BD.selectHoldMs, `${i + 1}/${targets.length}`);
            await sleep(BD.selectGapMs);
        }
        await sleep(BD.beforeDeleteMs);
        state = readBatchSelectedState();
        log.info(`${tag} 长按勾选后「已选」=${fmtState(state)}`);

        log.info(`${tag} 点击「${BD.deleteText}」（OCR 定位）`);
        const okDel = await ocrClickText(BD.deleteText, "删除");
        if (!okDel) {
            log.warn(`${tag} 未 OCR 到「${BD.deleteText}」，回退点击 (${BD.deleteClick[0]}, ${BD.deleteClick[1]})`);
            await clickPaced(BD.deleteClick[0], BD.deleteClick[1], "删除回退");
        }
        await sleep(BD.deletePauseMs);
        log.info(`${tag} 点确认(${BD.confirmClick[0]}, ${BD.confirmClick[1]})`);
        await clickPaced(BD.confirmClick[0], BD.confirmClick[1], "删除确认");
        await sleep(BD.confirmSettleMs + 400);
        log.info(`${tag} 批量删除点击流程完成`);
    }

    /**
     * v6.4.0：路线到达目标后，开大地图用「批量删除」清掉本次创建的链标（v6.3.6 实测流程）。
     *   注意：批量选择会选中当前列表里的全部自定义标记（包括玩家手动标的其它标记，一并删除）。
     *   删除后重新扫描；仍有本次路线附近的残留（≤ cleanupAfterTolUnits）再逐个删除兜底。
     */
    async function cleanupCreatedPinsAfterRoute(route, shared) {
        const CH = CONFIG.chain;
        if (!CH.cleanupAfterRoute) {
            log.info("[清理] cleanupAfterRoute=false，跳过删除本次创建的链标");
            return;
        }
        if (!route || !route.pins || !route.pins.length) return;
        let center = null;
        try {
            const f = senseFrame(shared);
            if (f && !f.lost && f.P) center = { x: f.P.x, y: f.P.y };
        } catch (e) { /* ignore */ }
        if (!center && shared && shared.ps) center = { x: shared.ps.x, y: shared.ps.y };
        if (!center && route.targets && route.targets.length) {
            const t = route.targets[route.targets.length - 1];
            center = { x: t.x, y: t.y };
        }
        if (!center) center = { x: route.anchor.x, y: route.anchor.y };
        log.info(`[清理] 到达目标，开大地图批量删除本次创建的 ${route.pins.length} 个链标（地图中心按当前角色位置 ` +
            `(${fmt(center.x, 1)}, ${fmt(center.y, 1)}) 估算）`);
        let opened = false;
        try {
            const zoom = await openBigMapMax();
            opened = true;
            const scale = bigMapScale(zoom);
            const scanned = scanMapPins();
            log.info(`[清理] 开图后识别到自定义「!」标记 ${scanned.length} 个${scanned.length ? "：" + describeMapPins(scanned) : ""}`);
            if (!scanned.length) {
                log.info("[清理] 大地图上没有自定义标记，无需删除");
                return;
            }
            await batchDeleteAllPinsOnOpenMap("路线结束清理");

            // 兜底：重新扫描，若有本次路线附近的残留（批量删除没生效/漏勾）再逐个删除
            const remainAfterBatch = scanMapPins();
            const leftover = [];
            for (let i = 0; i < remainAfterBatch.length; i++) {
                const c = remainAfterBatch[i];
                const w = worldFromMapScreen({ x: c.cx, y: c.cy }, center, scale);
                const dShape = distToPolyline(w, route.shape);
                let dPin = Infinity;
                for (let j = 0; j < route.pins.length; j++) {
                    const p = route.pins[j];
                    const dd = Math.hypot(w.x - p.x, w.y - p.y);
                    if (dd < dPin) dPin = dd;
                }
                const d = Math.min(dShape, dPin);
                if (d <= CH.cleanupAfterTolUnits) leftover.push({ c: c, d: d });
            }
            if (leftover.length) {
                log.warn(`[清理] 批量删除后仍识别到 ${leftover.length} 个本次链标残留，退回逐个删除兜底`);
                for (let i = 0; i < leftover.length; i++) {
                    const it = leftover[i];
                    log.info(`[清理] 兜底删除 ${i + 1}/${leftover.length} 屏幕(${Math.round(it.c.cx)}, ${Math.round(it.c.cy)}) 距路线 ${fmt(it.d, 1)} 单位`);
                    await deletePinOnOpenMap({ x: Math.round(it.c.cx), y: Math.round(it.c.cy) }, `本次链标残留${i + 1}`);
                    if (CH.cleanupSettleMs > 0) await sleep(CH.cleanupSettleMs);
                }
            }
            const remain = scanMapPins();
            log.info(`[清理] 删除后地图上剩余 ${remain.length} 个自定义标记` +
                (remain.length ? `：${describeMapPins(remain)}` : ""));
        } catch (e) {
            log.warn(`[清理] 删除本次创建的链标失败：${e && e.message ? e.message : e}`);
        } finally {
            if (opened && CH.cleanupAfterLeaveMap !== false) {
                try { await leaveBigMap(); } catch (e) { /* ignore */ }
            }
        }
    }

    /**
     * v6.5.0：独立接口——开大地图用「批量删除」清空全部自定义标记，然后关图回主界面。
     *   风险：会删除大地图上所有自定义「!」标记（包含玩家手动标的其它标记），不可恢复，请谨慎调用。
     *   供 runPathing 的 options.preSteps.deleteAllPins（或直接调用本函数）使用。
     */
    async function deleteAllCustomPins(label) {
        const tag = label || "前置清理";
        log.warn(`[前置] 风险提示：将使用游戏内「批量删除」清空大地图上全部自定义标记（包括玩家手动标的其它标记，不可恢复）`);
        let opened = false;
        try {
            await openBigMapMax();
            opened = true;
            const before = scanMapPins();
            log.info(`[前置] 开图识别到自定义「!」标记 ${before.length} 个${before.length ? "：" + describeMapPins(before) : ""}`);
            if (!before.length) {
                log.info("[前置] 地图上没有自定义标记，无需删除");
                return 0;
            }
            await batchDeleteAllPinsOnOpenMap(tag);
            const after = scanMapPins();
            log.info(`[前置] 批量删除后剩余 ${after.length} 个自定义标记${after.length ? "：" + describeMapPins(after) : ""}`);
            if (after.length) log.warn(`[前置] 仍有 ${after.length} 个标记残留，请检查批量删除流程是否成功`);
            return after.length;
        } finally {
            if (opened) {
                try { await leaveBigMap(); } catch (e) { /* ignore */ }
                await sleep(CONFIG.timing.leaveMapMs);
            }
        }
    }

    // =====================================================================
    // 5. 小地图扫描与朝向模式校准
    // =====================================================================
    /** 扫描小地图内全部「!」图标（返回裁剪区坐标 cx/cy，中心 (centerX, centerY)） */
    function scanMinimapCandidates(screenOpt) {
        const MM = CONFIG.minimap;
        const ownScreen = !screenOpt;
        const screen = screenOpt || captureGameRegion();
        let minimap = null;
        try {
            minimap = screen.deriveCrop(MM.cropX, MM.cropY, MM.size, MM.size);
            const matches = minimap.findMulti(minimapPinRecognition);
            const raw = [];
            const n = listCount(matches);
            for (let i = 0; i < n; i++) {
                const m = getSize(matches[i]);
                if (!Number.isFinite(m.x) || !Number.isFinite(m.w)) continue;
                const cx = m.x + m.w / 2;
                const cy = m.y + m.h / 2;
                const dx = cx - MM.centerX;
                const dy = cy - MM.centerY;
                raw.push({ cx: cx, cy: cy, dx: dx, dy: dy, dist: Math.hypot(dx, dy), score: m.score });
            }
            raw.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
            const dedup = [];
            for (let i = 0; i < raw.length; i++) {
                const c = raw[i];
                let dup = false;
                for (let j = 0; j < dedup.length; j++) {
                    if (Math.hypot(c.cx - dedup[j].cx, c.cy - dedup[j].cy) < MM.dedupePx) { dup = true; break; }
                }
                if (!dup) dedup.push(c);
            }
            return dedup;
        } finally {
            if (minimap) minimap.dispose();
            if (ownScreen) screen.dispose();
        }
    }

    async function waitMinimapCandidates(minCount, timeoutMs, label) {
        const t0 = Date.now();
        let cands = [];
        while (true) {
            cands = scanMinimapCandidates();
            if (cands.length >= minCount || Date.now() - t0 >= timeoutMs) break;
            await sleep(200);
        }
        if (label) log.info(`[朝向] ${label}小地图候选 ${cands.length} 个（等待 ${Date.now() - t0}ms）`);
        return cands;
    }

    function matchRotatedSetScore(pre, post, rotDeg) {
        if (!pre.length || !post.length) return { mean: Infinity, used: 0 };
        let sum = 0, used = 0;
        const taken = [];
        for (let i = 0; i < pre.length; i++) {
            const rv = rotateVec(pre[i].dx, pre[i].dy, rotDeg);
            let bestJ = -1, bestD = Infinity;
            for (let j = 0; j < post.length; j++) {
                if (taken[j]) continue;
                const d = Math.hypot(post[j].dx - rv.x, post[j].dy - rv.y);
                if (d < bestD) { bestD = d; bestJ = j; }
            }
            if (bestJ >= 0) { taken[bestJ] = true; sum += bestD; used++; }
        }
        return { mean: used > 0 ? sum / used : Infinity, used: used };
    }

    /**
     * 开机校准（不进入设置）：
     *   1) 读相机朝向 cam1 → 鼠标右移 probePx → 读 cam2，得到转动方向与 ±°/px；
     *   2) 在转动前后各扫一次小地图图标：
     *        固定方向：图标像素不动；
     *        跟随视角：图标整体绕中心旋转 −(cam2−cam1)；
     *      比较两种假设的平均匹配误差自动判定当前小地图朝向模式；
     *   3) 鼠标左移 probePx 转回原朝向。
     */
    async function calibrateCameraAndFacing(shared, facingModeOverride) {
        const C = CONFIG.camera;
        const FC = CONFIG.facing;
        const modeCfg = facingModeOverride || FC.mode;
        try { await genshin.returnMainUi(); } catch (e) { /* ignore */ }
        await sleep(300);
        if (typeof genshin.getCameraOrientation !== "function") {
            throw new Error("当前 BGI 未提供 genshin.getCameraOrientation()，无法使用镜头朝向闭环");
        }
        let c1 = readCameraOrientationSafe();
        for (let i = 0; i < 8 && c1 === null; i++) { await sleep(150); c1 = readCameraOrientationSafe(); }
        if (c1 === null) throw new Error("读取 genshin.getCameraOrientation() 失败，请确认 BGI 版本支持该接口");

        // v6.5.0：城市放大后可能只有 1 个图标；1 个也足够判定固定方向/跟随视角
        const pre = await waitMinimapCandidates(1, 2000, "校准前");
        if (!pre.length) {
            throw new Error("小地图上没有识别到任何链标「!」图标，无法校准小地图朝向（请确认标记已成功创建、小地图模板 assets/task3.png 正确）");
        }

        const probePx = C.calibProbePx;
        moveMouseBy(probePx, 0);
        await sleep(C.calibWaitMs);
        const c2 = readCameraOrientationSafe();
        if (c2 === null) throw new Error("鼠标移动后读取 genshin.getCameraOrientation() 失败");
        const dCam = normDeg(c2 - c1);
        if (Math.abs(dCam) < 0.8) {
            throw new Error(`鼠标右移 ${probePx}px 后 getCameraOrientation 仅变化 ${fmt(dCam, 2)}°（${fmt(c1, 1)}→${fmt(c2, 1)}），朝向接口未响应或被界面锁定`);
        }
        const sign = dCam > 0 ? 1 : -1;
        let degPerPx = Math.abs(dCam) / probePx;
        let usedDefault = false;
        if (!(degPerPx >= C.degPerPxMin && degPerPx <= C.degPerPxMax)) {
            log.info(`[朝向] 实测灵敏度 ${fmt(degPerPx, 4)}°/px 超出 ${C.degPerPxMin}~${C.degPerPxMax}，按默认 ${C.degPerPxInit}°/px 处理（转动方向仍用实测）`);
            degPerPx = C.degPerPxInit;
            usedDefault = true;
        }
        shared.mouseSign = sign;
        shared.degPerPx = degPerPx;
        shared.degPerPxCalib = degPerPx;
        shared.degLogged = degPerPx;

        const post = scanMinimapCandidates();
        let mode = null;
        const fixedScore = matchRotatedSetScore(pre, post, 0);
        const playerScore = matchRotatedSetScore(pre, post, -dCam);
        log.info(`[朝向] 模式检测：图标 ${pre.length}→${post.length} 个，镜头 ${fmt(c1, 1)}→${fmt(c2, 1)}°（Δ=${fmt(dCam, 1)}°）；` +
            `固定方向平均偏移=${Number.isFinite(fixedScore.mean) ? fmt(fixedScore.mean, 2) : "n/a"}px，跟随视角平均偏移=${Number.isFinite(playerScore.mean) ? fmt(playerScore.mean, 2) : "n/a"}px`);
        if (modeCfg === "fixed" || modeCfg === "player") {
            mode = modeCfg;
            log.info(`[朝向] 小地图模式按${facingModeOverride ? "前置选项" : "配置"}=${mode === "fixed" ? "固定方向" : "跟随视角"}`);
        } else if (pre.length >= 1 && post.length >= 1 && Number.isFinite(fixedScore.mean) && Number.isFinite(playerScore.mean)) {
            if (playerScore.mean + 0.8 < fixedScore.mean) mode = "player";
            else if (fixedScore.mean + 0.8 < playerScore.mean) mode = "fixed";
            else {
                mode = fixedScore.mean <= playerScore.mean ? "fixed" : "player";
                log.info(`[朝向] 警告：两种模式误差接近，暂按${mode === "fixed" ? "固定方向" : "跟随视角"}处理（可在 CONFIG.facing.mode 强制指定）`);
            }
        } else {
            mode = "player";
            log.info("[朝向] 警告：图标不足无法自动判定小地图模式，暂按 跟随视角 处理（可在 CONFIG.facing.mode 强制指定）");
        }
        shared.facing = mode;

        // 鼠标转回原朝向
        moveMouseBy(-probePx, 0);
        await sleep(C.calibWaitMs);
        const c3 = readCameraOrientationSafe();
        log.info(`[朝向] 校准完成：小地图模式=${mode === "fixed" ? "固定方向" : "跟随视角"}，方向=${sign > 0 ? "右移增大" : "右移减小"}，` +
            `灵敏度=${fmt(degPerPx, 4)}°/px${usedDefault ? "（默认）" : ""}；转回后 cam=${c3 === null ? "n/a" : fmt(c3, 1) + "°"}`);
    }

    /** v6.5.0：在锚点（未知位置=锚点）评估某个 kScale 与当前小地图图标的吻合度 */
    function evaluateScaleAtAnchor(shared, obs, kScale, rhoPrior) {
        const MM = CONFIG.minimap;
        const kpp = MM.pxPerUnit * kScale;
        let visible = 0;
        for (let i = 0; i < shared.pins.length; i++) {
            const dx = shared.pins[i].designX - shared.anchor.x;
            const dy = shared.pins[i].designY - shared.anchor.y;
            const px = -kpp * rhoPrior * dx;
            const py = -kpp * rhoPrior * dy;
            if (Math.hypot(px, py) <= MM.iconVisibleRadiusPx) visible++;
        }
        const m = collectPairsAt(shared, obs, shared.anchor, MM.matchGatePx, rhoPrior, kScale);
        const matched = m ? m.length : 0;
        const resid = m ? meanPairDist(m) : Infinity;
        // 预测可见的链标都应被看到、看到的图标都应能对应：漏一个扣分
        const score = 3 * matched - visible - obs.length;
        return { kScale: kScale, matched: matched, visible: visible, obsCount: obs.length, resid: resid, score: score };
    }

    /**
     * v6.5.0：起步标定小地图比例（角色在锚点，位置已知）。
     *   对候选 kScale（1.0、已知倍数、网格、由「图标半径 / 链标到锚点距离」直接反推的值）分别评估：
     *   匹配图标数越多越好；预测会出现在视野里却缺失的链标、以及无法对应的多余图标都会扣分。
     *   城市 3 倍时只剩 1 个图标也能正确认出（1.0 倍会把更近的链标预测在视野内却看不到 → 低分）。
     */
    function estimateKScaleAtAnchor(shared, candidates, cam) {
        const MM = CONFIG.minimap;
        const SA = MM.scaleAdapt || {};
        if (SA.enabled === false) return null;
        const obs = buildObsVector(candidates, cam, shared);
        if (!obs || !obs.length) return null;
        const rhoPrior = clampNum(shared.rhoEst, CONFIG.chain.rhoMin, CONFIG.chain.rhoMax);
        const kMin = SA.kMin || 0.5, kMax = SA.kMax || 4.5;
        const cands = [];
        const push = function (v) { if (v >= kMin && v <= kMax) cands.push(v); };
        push(1.0); push(getKScale(shared));
        const known = SA.knownScales || [1.0, 1.5, 2.0, 3.0, 4.0];
        for (let i = 0; i < known.length; i++) push(known[i]);
        const step = SA.gridStep || 1.12;
        for (let k = kMin; k <= kMax * 1.001; k *= step) push(k);
        // 直接反推：图标像素半径 ≈ k·ρ·|D|（D=链标设计坐标-锚点）
        for (let j = 0; j < obs.length; j++) {
            const rad = Math.hypot(obs[j].x, obs[j].y);
            if (rad < 5) continue;
            for (let i = 0; i < shared.pins.length; i++) {
                const dLen = Math.hypot(shared.pins[i].designX - shared.anchor.x, shared.pins[i].designY - shared.anchor.y);
                if (dLen < 4) continue;
                push(rad / (MM.pxPerUnit * rhoPrior * dLen));
            }
        }
        cands.sort(function (a, b) { return a - b; });
        const uniq = [];
        for (let i = 0; i < cands.length; i++) {
            if (uniq.length && Math.abs(cands[i] - uniq[uniq.length - 1]) / uniq[uniq.length - 1] <= 0.02) continue;
            uniq.push(cands[i]);
        }
        const evals = [];
        for (let i = 0; i < uniq.length; i++) evals.push(evaluateScaleAtAnchor(shared, obs, uniq[i], rhoPrior));
        evals.sort(function (a, b) {
            if (b.score !== a.score) return b.score - a.score;
            if (Math.abs(b.resid - a.resid) > 0.3) return a.resid - b.resid;
            return Math.abs(Math.log(a.kScale)) - Math.abs(Math.log(b.kScale));
        });
        const best = evals[0];
        const topStr = evals.slice(0, 4).map(function (e) {
            return `${fmt(e.kScale, 2)}×[匹配${e.matched}/可见${e.visible}/观测${e.obsCount} 残差${Number.isFinite(e.resid) ? fmt(e.resid, 1) : "n/a"} 分${e.score}]`;
        }).join(" ");
        log.info(`[比例] 起点候选评估（ρ先验=${fmt(rhoPrior, 3)}，图标 ${obs.length} 个）：${topStr}`);
        if (!best.matched) return null;
        const snapped = snapKScale(best.kScale);
        return { kScale: snapped, rawScale: best.kScale, best: best };
    }

    // =====================================================================
    // 6. 链标定位：多图标线性回归同时求 P 与 ρ
    // =====================================================================
    function buildObsVector(candidates, cam, shared) {
        const MM = CONFIG.minimap;
        if (shared.facing === "player" && cam === null) return null;
        const rotOff = shared.facing === "player" ? (cam - 270) : 0;
        const obs = [];
        for (let i = 0; i < candidates.length; i++) {
            const c = candidates[i];
            const vx = c.cx - MM.centerX, vy = c.cy - MM.centerY;
            const rv = rotOff === 0 ? { x: vx, y: vy } : rotateVec(vx, vy, rotOff);
            obs.push({ x: rv.x, y: rv.y, rad: Math.hypot(vx, vy) });
        }
        return obs;
    }

    // ---- v6.5.0：自适应小地图比例工具 ----
    function adaptiveEnabled() {
        const SA = CONFIG.minimap.scaleAdapt || {};
        return SA.enabled !== false;
    }

    function getKScale(shared, override) {
        const MM = CONFIG.minimap;
        const SA = MM.scaleAdapt || {};
        if (SA.enabled === false) return 1.0;
        if (isFiniteNumber(override)) return clampNum(override, SA.kMin || 0.5, SA.kMax || 4.5);
        if (shared && isFiniteNumber(shared.kScale)) return shared.kScale;
        return 1.0;
    }

    function getKEff(shared, overrideScale) {
        return CONFIG.minimap.pxPerUnit * getKScale(shared, overrideScale);
    }

    /** 把估出的 kScale 吸附到已知倍数（1.0 / 3.0 等），避免把 2~3% 的 ρ 误差固化进 kScale */
    function snapKScale(scale) {
        const SA = CONFIG.minimap.scaleAdapt || {};
        if (scale >= (SA.snapMin || 0.88) && scale <= (SA.snapMax || 1.12)) return 1.0;
        const known = SA.knownScales || [1.0, 1.5, 2.0, 3.0, 4.0];
        const tol = SA.knownTol || 0.14;
        let best = scale, bestRel = Infinity;
        for (let i = 0; i < known.length; i++) {
            const rel = Math.abs(scale - known[i]) / known[i];
            if (rel <= tol && rel < bestRel) { bestRel = rel; best = known[i]; }
        }
        return best;
    }

    /**
     * 多图标匹配后用像素观测的回归斜率更新 kScale（大偏差才改，小偏差继续交给 ρ）。
     * 模型：u = k_eff·(P−anchor) − k_eff·ρ·D ⇒ cov(u,D)/varD = −k_eff·ρ
     */
    function maybeUpdateKScaleFromMatched(shared, matched, rhoPrior) {
        const MM = CONFIG.minimap;
        const SA = MM.scaleAdapt || {};
        if (SA.enabled === false || !matched || matched.length < 2) return false;
        let dbarX = 0, dbarY = 0, ubarX = 0, ubarY = 0;
        for (let i = 0; i < matched.length; i++) {
            const m = matched[i];
            dbarX += m.dx; dbarY += m.dy; ubarX += m.obs.x; ubarY += m.obs.y;
        }
        dbarX /= matched.length; dbarY /= matched.length;
        ubarX /= matched.length; ubarY /= matched.length;
        let varD = 0, cov = 0;
        for (let i = 0; i < matched.length; i++) {
            const m = matched[i];
            const ddx = m.dx - dbarX, ddy = m.dy - dbarY;
            const uux = m.obs.x - ubarX, uuy = m.obs.y - ubarY;
            varD += ddx * ddx + ddy * ddy;
            cov += ddx * uux + ddy * uuy;
        }
        if (varD < 40) return false;
        const kProd = -cov / varD; // ≈ k_eff · ρ_true
        if (!(kProd > 0)) return false;
        const rhoRef = clampNum(rhoPrior, CONFIG.chain.rhoMin, CONFIG.chain.rhoMax);
        let target = kProd / rhoRef / MM.pxPerUnit;
        target = clampNum(target, SA.kMin || 0.5, SA.kMax || 4.5);
        target = snapKScale(target);
        const cur = getKScale(shared);
        const rel = Math.abs(target - cur) / cur;
        if (rel < (SA.updateMinDelta || 0.15)) return false;
        const alpha = SA.updateAlpha || 0.25;
        let next = cur + (target - cur) * alpha;
        next = snapKScale(clampNum(next, SA.kMin || 0.5, SA.kMax || 4.5));
        if (Math.abs(next - cur) < 0.005) return false;
        const now = Date.now();
        if (now - (shared.lastScaleLogAt || 0) >= (SA.logIntervalMs || 1000)) {
            shared.lastScaleLogAt = now;
            log.info(`[比例] 多图标更新 kScale：${fmt(cur, 3)} → ${fmt(next, 3)}（目标 ${fmt(target, 3)}，k=${fmt(MM.pxPerUnit * next, 3)}px/单位，匹配 ${matched.length} 个）`);
        }
        shared.kScale = next;
        return true;
    }

    /** 给定位置猜测 Pguess，挑选在视野内且匹配门限内的链标（贪心一对一）；kScaleOpt 可指定临时比例 */
    function collectPairsAt(shared, obs, Pguess, gate, rhoPrior, kScaleOpt) {
        const MM = CONFIG.minimap;
        const kpp = getKEff(shared, kScaleOpt);
        const anchor = shared.anchor;
        const preds = [];
        for (let i = 0; i < shared.pins.length; i++) {
            const pin = shared.pins[i];
            const dx = pin.designX - anchor.x, dy = pin.designY - anchor.y;
            const wx = anchor.x + rhoPrior * dx, wy = anchor.y + rhoPrior * dy;
            const px = kpp * (Pguess.x - wx), py = kpp * (Pguess.y - wy);
            if (Math.hypot(px, py) > MM.iconVisibleRadiusPx) continue;
            preds.push({ pin: pin, px: px, py: py, dx: dx, dy: dy });
        }
        if (!preds.length || !obs.length) return null;
        const pairs = [];
        for (let i = 0; i < preds.length; i++) {
            for (let j = 0; j < obs.length; j++) {
                const d = Math.hypot(obs[j].x - preds[i].px, obs[j].y - preds[i].py);
                if (d <= gate) pairs.push({ i: i, j: j, d: d });
            }
        }
        if (!pairs.length) return null;
        pairs.sort(function (a, b) { return a.d - b.d; });
        const usedPred = [], usedObs = [];
        const matched = [];
        for (let pi = 0; pi < pairs.length; pi++) {
            const pr = pairs[pi];
            if (usedPred[pr.i] || usedObs[pr.j]) continue;
            usedPred[pr.i] = true; usedObs[pr.j] = true;
            const pred = preds[pr.i], ob = obs[pr.j];
            matched.push({ pin: pred.pin, obs: ob, dx: pred.dx, dy: pred.dy, dist: pr.d });
        }
        return matched.length ? matched : null;
    }

    /** 多图标线性回归求 ρ 与 P */
    function resolveFromMatched(shared, matched, rhoPrior) {
        const MM = CONFIG.minimap;
        const CH = CONFIG.chain;
        const kpp = getKEff(shared);
        const anchor = shared.anchor;
        let rho = rhoPrior;
        if (matched.length >= 2) {
            let dbarX = 0, dbarY = 0, ybarX = 0, ybarY = 0;
            for (let i = 0; i < matched.length; i++) {
                const m = matched[i];
                dbarX += m.dx; dbarY += m.dy;
                ybarX += m.obs.x / kpp; ybarY += m.obs.y / kpp;
            }
            dbarX /= matched.length; dbarY /= matched.length;
            ybarX /= matched.length; ybarY /= matched.length;
            let varD = 0, cov = 0;
            for (let i = 0; i < matched.length; i++) {
                const m = matched[i];
                const ddx = m.dx - dbarX, ddy = m.dy - dbarY;
                const yyx = m.obs.x / kpp - ybarX, yyy = m.obs.y / kpp - ybarY;
                varD += ddx * ddx + ddy * ddy;
                cov += ddx * yyx + ddy * yyy;
            }
            if (varD > 40) {
                const raw = -cov / varD;
                const lam = CH.rhoPriorWeight;
                rho = clampNum((lam * rhoPrior + varD * raw) / (varD + lam), CH.rhoMin, CH.rhoMax);
            }
        }
        let sx = 0, sy = 0;
        for (let i = 0; i < matched.length; i++) {
            const m = matched[i];
            sx += m.obs.x / kpp + rho * m.dx;
            sy += m.obs.y / kpp + rho * m.dy;
        }
        const P = { x: anchor.x + sx / matched.length, y: anchor.y + sy / matched.length };
        return { P: P, rho: rho, matched: matched, global: false, globalResidual: 0 };
    }

    function meanPairDist(matched) {
        if (!matched || !matched.length) return 0;
        let sum = 0;
        for (let i = 0; i < matched.length; i++) sum += matched[i].dist;
        return sum / matched.length;
    }

    /** 在指定 kScale 下做「候选×链标」全局重定位假设搜索，返回最优匹配与评分 */
    function globalBestAtScale(shared, obs, Pguess, rhoPrior, kScale) {
        const MM = CONFIG.minimap;
        const kpp = getKEff(shared, kScale);
        let best = null, bestCount = 0, bestResidual = Infinity, bestGuessDist = Infinity;
        const maxCands = Math.min(obs.length, 8);
        for (let j = 0; j < maxCands; j++) {
            const ob = obs[j];
            for (let i = 0; i < shared.pins.length; i++) {
                const pin = shared.pins[i];
                const wx = shared.anchor.x + rhoPrior * (pin.designX - shared.anchor.x);
                const wy = shared.anchor.y + rhoPrior * (pin.designY - shared.anchor.y);
                const P0 = { x: wx + ob.x / kpp, y: wy + ob.y / kpp };
                const m = collectPairsAt(shared, obs, P0, MM.matchGatePx, rhoPrior, kScale);
                if (!m) continue;
                const residual = meanPairDist(m);
                const guessDist = Math.hypot(P0.x - Pguess.x, P0.y - Pguess.y);
                let better = false;
                if (m.length > bestCount) better = true;
                else if (m.length === bestCount) {
                    if (residual + 0.5 < bestResidual) better = true;
                    else if (Math.abs(residual - bestResidual) <= 0.5 && guessDist < bestGuessDist) better = true;
                }
                if (better) {
                    best = m; bestCount = m.length; bestResidual = residual; bestGuessDist = guessDist;
                    if (bestCount >= obs.length && bestResidual < 0.5 && guessDist < 1) { j = maxCands; break; }
                }
            }
        }
        return best ? { matched: best, count: best.length, residual: bestResidual, guessDist: bestGuessDist, kScale: kScale } : null;
    }

    /** 生成全局重定位要尝试的 kScale 候选：当前/1.0/已知倍数/网格 + 图标两两距离反推的比例 */
    function buildGlobalScaleCandidates(shared, obs, rhoPrior, curScale) {
        const MM = CONFIG.minimap;
        const SA = MM.scaleAdapt || {};
        const kMin = SA.kMin || 0.5, kMax = SA.kMax || 4.5;
        const base = [curScale, 1.0];
        const known = SA.knownScales || [1.0, 1.5, 2.0, 3.0, 4.0];
        for (let i = 0; i < known.length; i++) base.push(known[i]);
        const step = SA.gridStep || 1.12;
        for (let k = kMin; k <= kMax * 1.001; k *= step) base.push(k);

        const extras = [];
        if (obs.length >= 2 && shared.pins.length <= 40) {
            for (let j1 = 0; j1 < obs.length; j1++) {
                for (let j2 = j1 + 1; j2 < obs.length; j2++) {
                    const du = Math.hypot(obs[j1].x - obs[j2].x, obs[j1].y - obs[j2].y);
                    if (du < 4) continue;
                    for (let i1 = 0; i1 < shared.pins.length; i1++) {
                        const A = shared.pins[i1];
                        for (let i2 = i1 + 1; i2 < shared.pins.length; i2++) {
                            const B = shared.pins[i2];
                            const dd = Math.hypot(A.designX - B.designX, A.designY - B.designY);
                            if (dd < 8) continue;
                            const r = du / (MM.pxPerUnit * rhoPrior * dd);
                            if (r >= kMin && r <= kMax) extras.push(r);
                        }
                    }
                }
            }
        }
        // 两两距离反推的比例按支持度聚类，只取最可信的前若干
        if (extras.length) {
            extras.sort(function (a, b) { return a - b; });
            const clusters = [];
            let cur = [extras[0]];
            for (let i = 1; i < extras.length; i++) {
                const mean = cur.reduce(function (a, b) { return a + b; }, 0) / cur.length;
                if (Math.abs(extras[i] - mean) / mean <= 0.03) cur.push(extras[i]);
                else { clusters.push(cur); cur = [extras[i]]; }
            }
            clusters.push(cur);
            clusters.sort(function (a, b) { return b.length - a.length; });
            for (let i = 0; i < Math.min(clusters.length, 12); i++) {
                const c = clusters[i];
                base.push(c.reduce(function (a, b) { return a + b; }, 0) / c.length);
            }
        }
        base.sort(function (a, b) { return a - b; });
        const out = [];
        for (let i = 0; i < base.length; i++) {
            if (base[i] < kMin || base[i] > kMax) continue;
            if (out.length && Math.abs(base[i] - out[out.length - 1]) / out[out.length - 1] <= 0.025) continue;
            out.push(base[i]);
        }
        return out;
    }

    /**
     * 输入本帧小地图候选、相机朝向 cam、上一帧位置 Pguess；
     * 输出 { P, rho, matched:[{pin, obs, dist}], ... } 或 null（未匹配到）。
     *
     * 坐标关系（固定方向系）：
     *   固定方向：u = 像素向量 (dx, dy)
     *   跟随视角：u = R(cam − 270°) · 像素向量
     *   u = k · (P − W_pin)，W_pin = 锚点 + ρ·(设计 − 锚点)
     *   ⇒ y ≡ u/k = (P − 锚点) − ρ·(设计 − 锚点) = X − ρ·D
     *   对匹配到的多个 (D_i, y_i) 做正则线性回归求 ρ（先验=当前 rhoEst），再求 X = mean(y+ρD)，P = 锚点 + X。
     *
     * 先按 Pguess 预测视野内链标并匹配；若匹配不完整/残差大（或动作后强制），
     * 再做「全局重定位」：逐一假设 候选×链标 对应反推 P0，统计该假设下能匹配的链标数与残差，
     * 取代价更好的假设（避免 Pguess 误差接近链标间距时把图标串到相邻链标上）。
     */
    function localizeByChain(shared, candidates, cam, Pguess) {
        const MM = CONFIG.minimap;
        const CH = CONFIG.chain;
        const obs = buildObsVector(candidates, cam, shared);
        if (obs === null) return null;
        if (!obs.length || !shared.pins.length) return null;
        const rhoPrior = clampNum(shared.rhoEst, CH.rhoMin, CH.rhoMax);
        const gate = MM.matchGatePx;
        const normalMatched = collectPairsAt(shared, obs, Pguess, gate, rhoPrior);
        const normalMean = normalMatched ? meanPairDist(normalMatched) : Infinity;

        let needGlobal = false;
        if (shared.forceGlobal) needGlobal = true;
        else if (!normalMatched) needGlobal = true;
        else if (normalMatched.length < Math.min(2, obs.length)) needGlobal = true;
        else if (normalMatched.length < obs.length) needGlobal = true;
        else if (normalMean > 3.0) needGlobal = true;

        let chosen = normalMatched;
        let chosenIsGlobal = false;
        let chosenGlobalResidual = 0;
        if (needGlobal) {
            const now = Date.now();
            const SA = CONFIG.minimap.scaleAdapt || {};
            if (shared.forceGlobal || now - (shared.lastGlobalAttemptAt || 0) >= 250) {
                shared.lastGlobalAttemptAt = now;
                const curScale = getKScale(shared);
                const curG = globalBestAtScale(shared, obs, Pguess, rhoPrior, curScale);
                let gBest = curG;
                let bestScale = curScale;
                // 单图标帧：当前比例仍能匹配就不搜其它比例（否则容易把图标串到别的链标/比例上，导致突然跳位置）
                const allowScaleSearch = obs.length >= 2 || !curG;
                if (adaptiveEnabled() && allowScaleSearch) {
                    const scaleCands = buildGlobalScaleCandidates(shared, obs, rhoPrior, curScale);
                    for (let si = 0; si < scaleCands.length; si++) {
                        const k = scaleCands[si];
                        if (Math.abs(k - curScale) <= 0.04 * curScale) continue;
                        const g = globalBestAtScale(shared, obs, Pguess, rhoPrior, k);
                        if (!g) continue;
                        if (!gBest) { gBest = g; bestScale = k; continue; }
                        const gainR = SA.switchResidualGainPx || 0.8;
                        const gainG = SA.switchGuessGainUnits || 8;
                        let take = false;
                        if (g.count > gBest.count) take = true;
                        else if (g.count === gBest.count) {
                            if (g.residual + gainR < gBest.residual) take = true;
                            else if (g.residual <= gBest.residual + 0.3 && g.guessDist + gainG < gBest.guessDist) take = true;
                        }
                        if (take) { gBest = g; bestScale = k; }
                    }
                    // 单图标换比例风险控制：新位置必须离上一帧足够近
                    if (gBest && bestScale !== curScale && obs.length === 1) {
                        const maxG = SA.singleIconSwitchMaxGuessUnits || 80;
                        const ref = curG ? curG.guessDist : Infinity;
                        if (gBest.guessDist > maxG && gBest.guessDist >= ref) {
                            gBest = curG;
                            bestScale = curScale;
                        }
                    }
                }
                if (gBest) {
                    const gMean = gBest.residual;
                    let takeGlobal = false;
                    if (!normalMatched) takeGlobal = true;
                    else if (gBest.count > normalMatched.length) takeGlobal = true;
                    else if (gBest.count === normalMatched.length && gMean + 0.3 < normalMean) takeGlobal = true;
                    else if (bestScale !== curScale && gBest.count >= normalMatched.length && gBest.count >= obs.length) takeGlobal = true;
                    if (takeGlobal) {
                        chosen = gBest.matched;
                        chosenIsGlobal = true;
                        chosenGlobalResidual = gMean;
                        if (bestScale !== curScale) {
                            let kUse = snapKScale(bestScale);
                            const g2 = globalBestAtScale(shared, obs, Pguess, rhoPrior, kUse);
                            if (g2 && g2.count >= gBest.count - 1) { gBest = g2; }
                            const now2 = Date.now();
                            if (now2 - (shared.lastScaleLogAt || 0) >= ((CONFIG.minimap.scaleAdapt || {}).logIntervalMs || 1000)) {
                                shared.lastScaleLogAt = now2;
                                log.info(`[比例] 小地图比例切换：${fmt(curScale, 3)} → ${fmt(kUse, 3)}` +
                                    `（k=${fmt(CONFIG.minimap.pxPerUnit * kUse, 3)}px/单位，匹配 ${gBest.count}/${obs.length} 个图标，` +
                                    `残差 ${fmt(gBest.residual, 2)}px，候选 ${obs.length}）`);
                            }
                            shared.kScale = kUse;
                            chosen = gBest.matched;
                            chosenGlobalResidual = gBest.residual;
                        }
                    }
                }
            }
        }
        if (!chosen) return null;
        maybeUpdateKScaleFromMatched(shared, chosen, rhoPrior);
        const res = resolveFromMatched(shared, chosen, rhoPrior);
        if (chosenIsGlobal) {
            res.global = true;
            res.globalResidual = chosenGlobalResidual;
        }
        return res;
    }

    // =====================================================================
    // 7. 镜头对准、神像 OCR、攀爬检测、诊断
    // =====================================================================
    // ---- v5.1.0：BGI CameraRotateTask 式「按比例转向」 ----
    // BGI 源码（CameraRotateTask.RotateToApproach）：
    //   diff = 目标 - 当前；|diff|>90 → controlRatio=4，>30 → 3，>5 → 2，其余 1；
    //   Mouse.MoveMouseBy(-controlRatio * diff * dpi, 0)；即每轮只修正剩余偏角的一部分，
    //   天然不过冲（灵敏度估偏也只是收敛快慢），比「一步转到位」稳得多。
    /** 按剩余偏角选比例增益（返回 0~1 的修正比例） */
    function steerGainFrac(absDiff) {
        const C = CONFIG.camera;
        if (absDiff > C.steerVeryFarDeg) return C.steerFracVeryFar;
        if (absDiff > C.steerFarDeg) return C.steerFracFar;
        if (absDiff > C.steerMidDeg) return C.steerFracMid;
        return C.steerFracNear;
    }

    /** 站定转向的比例增益（v6.1.0：接近整步修正，1~2 轮到位） */
    function steerFaceFrac(absDiff) {
        const C = CONFIG.camera;
        if (absDiff > C.steerVeryFarDeg) return C.faceFracVeryFar;
        if (absDiff > C.steerFarDeg) return C.faceFracFar;
        if (absDiff > C.steerMidDeg) return C.faceFracMid;
        return C.faceFracNear;
    }

    /** 计算本轮应移动的带符号鼠标像素（0 表示不动）；useFaceGain=true 用站定转向增益，gainScale 可再缩放（过冲保护） */
    function computeSteerPx(diff, shared, allowMinPx, useFaceGain, gainScale) {
        const C = CONFIG.camera;
        const absDiff = Math.abs(diff);
        if (absDiff <= C.steerDeadbandDeg) return 0;
        const scale = (typeof gainScale === "number" && gainScale > 0) ? gainScale : 1;
        const frac = (useFaceGain ? steerFaceFrac(absDiff) : steerGainFrac(absDiff)) * scale;
        let px = Math.round(diff / (shared.degPerPx * shared.mouseSign) * frac);
        if (px === 0 && allowMinPx) px = (diff * shared.mouseSign) >= 0 ? 1 : -1;
        const cap = useFaceGain ? C.faceMaxPxPerTick : C.walkMaxPxPerTick;
        return clampNum(px, -cap, cap);
    }

    /**
     * 用「转动前相机角 camBefore + 本轮鼠标像素 px + 转动后相机角 camAfter」在线校准灵敏度。
     * v6.1.1：只接受大转动样本，慢速 EMA，单次最多改 10%，总体限制在开机标定值的 0.8~1.2 倍。
     * （原逻辑任意小转动都更新且无相对基准约束，画面未转完时读到偏小 dCam 会把 degPerPx 持续拖小，
     *   导致同样偏角算出越来越大的鼠标位移，转向过冲、左右摇摆甚至整圈翻转。）
     */
    function updateDegPerPxFromMove(camBefore, px, camAfter, shared) {
        const C = CONFIG.camera;
        if (!shared) return;
        if (camBefore === null || camBefore === undefined || camAfter === null || camAfter === undefined) return;
        if (Math.abs(px) < C.degUpdateMinPx) return;
        const dCam = normDeg(camAfter - camBefore);
        const expSign = px * shared.mouseSign;
        if (Math.abs(dCam) < C.degUpdateMinDeg || dCam * expSign <= 0) return;
        const g = Math.abs(dCam) / Math.abs(px);
        if (!(g >= C.degPerPxMin && g <= C.degPerPxMax)) return;
        const calib = shared.degPerPxCalib || C.degPerPxInit;
        const lo = Math.max(C.degPerPxMin, calib * C.degCalibMinScale);
        const hi = Math.min(C.degPerPxMax, calib * C.degCalibMaxScale);
        let next = shared.degPerPx + (g - shared.degPerPx) * C.degUpdateAlpha;
        next = clampNum(next, lo, hi);
        const maxStep = Math.max(0.001, shared.degPerPx * C.degUpdateMaxStepScale);
        if (Math.abs(next - shared.degPerPx) > maxStep) {
            next = shared.degPerPx + (next > shared.degPerPx ? maxStep : -maxStep);
        }
        next = clampNum(next, lo, hi);
        if (Math.abs(next - shared.degPerPx) < 0.0002) return;
        const before = shared.degPerPx;
        shared.degPerPx = next;
        const base = shared.degLogged || calib;
        if (Math.abs(next - base) / base >= 0.08) {
            shared.degLogged = next;
            log.info(`[朝向] 灵敏度在线微调 ${fmt(before, 4)} → ${fmt(next, 4)}°/px（标定 ${fmt(calib, 4)}，样本 ${Math.abs(px)}px/${fmt(Math.abs(dCam), 2)}°=${fmt(g, 4)}，允许 ${fmt(lo, 4)}~${fmt(hi, 4)}）`);
        }
    }

    /**
     * 站定把镜头转到 targetBearing（屏幕角 0=右，90=下）容差 tolDeg 以内。
     * 对应 BGI CameraRotateTask.WaitUntilRotatedTo：每 faceLoopMs 调一次比例转向，最多 faceMaxTries 轮。
     */
    async function faceToBearing(targetBearing, shared, label, tolDeg, timeoutMs, initialCam) {
        const C = CONFIG.camera;
        const tol = (tolDeg === undefined || tolDeg === null) ? C.alignTolDeg : tolDeg;
        const maxTries = C.faceMaxTries;
        const deadline = Date.now() + (timeoutMs || (maxTries * C.faceLoopMs + 500));
        let tries = 0;
        let lastAbsDiff = null;
        let gainScale = 1;
        // initialCam：调用方刚在同一帧读到的视角，避免重复调用 getCameraOrientation（每次都会截屏）
        let cam = (initialCam !== undefined) ? initialCam : getCameraCached(shared);
        while (tries < maxTries && Date.now() < deadline) {
            if (cam === null || cam === undefined) {
                await sleep(C.faceLoopMs);
                cam = readCameraOrientationSafe();
                if (shared) {
                    if (cam !== null) { shared.camCacheCam = cam; shared.camValid = true; } else { shared.camValid = false; }
                }
                tries++;
                continue;
            }
            const diff = normDeg(targetBearing - cam);
            const absDiff = Math.abs(diff);
            if (absDiff <= tol) return true;
            // v6.1.1 过冲保护：调整后偏角不降反升（转过头）→ 后续轮次自动减半增益，防止越摆越大
            if (lastAbsDiff !== null && absDiff > lastAbsDiff + 0.5) {
                gainScale = Math.max(0.15, gainScale * 0.5);
                log.info(`[朝向] ${label} 转向过冲（偏角 ${fmt(lastAbsDiff, 1)}° → ${fmt(absDiff, 1)}°），增益×${fmt(gainScale, 2)}（灵敏度 ${fmt(shared.degPerPx, 4)}°/px）`);
            }
            lastAbsDiff = absDiff;
            const px = computeSteerPx(diff, shared, true, true, gainScale);
            if (px === 0) return true;
            moveMouseBy(px, 0);
            invalidateCameraCache(shared);
            await sleep(C.faceLoopMs);
            const cam2 = readCameraOrientationSafe();
            updateDegPerPxFromMove(cam, px, cam2, shared);
            if (shared) {
                if (cam2 !== null) { shared.camCacheCam = cam2; shared.camValid = true; } else { shared.camValid = false; }
            }
            cam = cam2;
            tries++;
        }
        log.info(`[朝向] ${label} 站定对准方位 ${fmt(targetBearing, 1)}° 超时（${tries} 轮）`);
        return false;
    }

    function readStatuePromptText(screenOpt) {
        const s = CONFIG.statue;
        const ownScreen = !screenOpt;
        const screen = screenOpt || captureGameRegion();
        let area = null;
        try {
            area = screen.deriveCrop(s.ocrX, s.ocrY, s.ocrW, s.ocrH);
            const result = area.find(RecognitionObject.ocrThis);
            if (!result.isEmpty()) return String(result.text || "").trim();
            return "";
        } finally {
            if (area) area.dispose();
            if (ownScreen) screen.dispose();
        }
    }

    function hasStatueKeyword(text, keyword) {
        const kw = (keyword === undefined || keyword === null || String(keyword).length === 0)
            ? CONFIG.statue.keyword : String(keyword);
        return String(text).indexOf(kw) !== -1;
    }

    let motionLastState = "";
    let motionLastLogAt = 0;

    /**
     * 移动状态识别（照 BGI BvStatus.GetMotionStatus）：
     *   右下角按键提示 ROI (1570,1010,200,70)：Space+X → 攀爬；仅 Space → 飞行；都无 → 普通。
     *   模板 assets/key_space.png（60x23「Space」）/ assets/key_x.png（27x23「X」）。
     */
    function getMotionStatus(screenOpt) {
        const M = CONFIG.motion;
        if (!keySpaceRecognition || !keyXRecognition) return "normal";
        const ownScreen = !screenOpt;
        let screen = screenOpt || null, area = null;
        try {
            if (!screen) screen = captureGameRegion();
            area = screen.deriveCrop(M.roiX, M.roiY, M.roiW, M.roiH);
            const hasSpace = listCount(area.findMulti(keySpaceRecognition)) > 0;
            const hasX = listCount(area.findMulti(keyXRecognition)) > 0;
            const st = (hasSpace && hasX) ? "climb" : (hasSpace ? "fly" : "normal");
            if (st !== motionLastState) {
                const now = Date.now();
                if (motionLastState !== "" && M.logChanges && now - motionLastLogAt >= 1000) {
                    log.info(`[状态] 移动状态 ${motionLastState} → ${st}（Space=${hasSpace ? 1 : 0}, X=${hasX ? 1 : 0}）`);
                    motionLastLogAt = now;
                }
                motionLastState = st;
                if (!motionLastLogAt) motionLastLogAt = now;
            }
            return st;
        } finally {
            try { if (area) area.dispose(); } catch (e) { /* ignore */ }
            try { if (ownScreen && screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
    }

    /** v6.7.2：OCR 命中关键字后，按需按 F（options.pressFOnStop=true 或 CONFIG.statue.pressFOnStop=true） */
    async function maybePressConfirmOnStatue(label, ocrText, kw, pressF) {
        if (!pressF) return;
        const S = CONFIG.statue;
        const key = S.pressFKey || "F";
        const delay = (S.pressFDelayMs === undefined) ? 250 : Number(S.pressFDelayMs);
        if (delay > 0) await sleep(delay);
        try {
            keyPress(key);
            log.info(`[神像] ${label} OCR 命中「${kw}」（${ocrText}），pressFOnStop=true → 已按 ${key} 键`);
        } catch (e) {
            log.warn(`[神像] ${label} 按 ${key} 键失败：${e && e.message ? e.message : e}`);
        }
        const after = (S.pressFAfterWaitMs === undefined) ? 800 : Number(S.pressFAfterWaitMs);
        if (after > 0) await sleep(after);
    }

    /**
     * v6.7.2 绕圈法：停稳后仍未 OCR 命中时，按方向键做方形螺旋慢速扫掠（不看地图、不转向）：
     *   方向循环 左→上→右→下（directions），第 i 段按住 baseTapMs×(1+floor(i/2))，段间停 pauseMs；
     *   按住期间与停顿期间都每 ocrIntervalMs 做一次 OCR；检测到攀爬（Space+X）照旧每 spaceIntervalMs 按 Space；
     *   命中关键字返回 "statue"（已处理可选的 F 键），全部走完/超时仍未命中返回 "notfound"。
     */
    async function circleSweepForStatue(label, kw, pressFOnStop) {
        const S = CONFIG.statue;
        const C = S.circleSweep || {};
        const CL = CONFIG.climb;
        const dirs = (Array.isArray(C.directions) && C.directions.length)
            ? C.directions.map(function (d) { return String(d).toUpperCase(); })
            : ["A", "W", "D", "S"];
        const dirName = { A: "左", W: "上", D: "右", S: "下" };
        const baseTapMs = Number(C.baseTapMs) > 0 ? Number(C.baseTapMs) : 160;
        const pauseMs = (C.pauseMs === undefined) ? 240 : Math.max(0, Number(C.pauseMs));
        const maxLegs = Number(C.maxLegs) > 0 ? Math.floor(Number(C.maxLegs)) : 8;
        const maxTapMs = Number(C.maxTapMs) > 0 ? Number(C.maxTapMs) : 1200;
        const ocrIntervalMs = Number(C.ocrIntervalMs) > 0 ? Number(C.ocrIntervalMs) : 110;
        const cfgTotalMs = Number(C.totalMaxMs);
        const totalLimitMs = (cfgTotalMs > 0)
            ? cfgTotalMs
            : (Number(S.walkStopOcrWaitMs) > 0 ? Number(S.walkStopOcrWaitMs) : 12000);
        const startedAt = Date.now();
        let lastOcrAt = 0;
        let lastSpaceAt = 0;
        let lastMotionAt = 0;
        let lastMotion = null;
        let downKey = null;
        function upHold() {
            if (downKey) { try { keyUp(downKey); } catch (e) { /* ignore */ } downKey = null; }
        }
        // 扫掠期间统一处理「OCR + 攀爬」；返回 true 表示命中关键字（已松键并处理 F）
        async function pollOnce(ref) {
            const now = Date.now();
            if (now - lastOcrAt >= ocrIntervalMs) {
                lastOcrAt = now;
                const text = readStatuePromptText();
                if (text && hasStatueKeyword(text, kw)) {
                    upHold();
                    log.info(`[绕圈] ${label} 第 ${ref.leg + 1}/${maxLegs} 段（${ref.phase}）OCR 识别到「${text}」`);
                    await maybePressConfirmOnStatue(label, text, kw, pressFOnStop);
                    return true;
                }
            }
            // 攀爬辅助：右下角 Space+X 图标 → 每 spaceIntervalMs 按一次 Space（模板匹配较重，约 250ms 查一次）
            if (now - lastMotionAt >= 250) {
                lastMotionAt = now;
                const motion = getMotionStatus();
                if (motion !== lastMotion) {
                    if (motion === "climb") log.info(`[攀爬] ${label} 绕圈中检测到右下角 Space+X 图标（攀爬状态）`);
                    lastMotion = motion;
                }
                if (motion === "climb" && (lastSpaceAt === 0 || now - lastSpaceAt >= CL.spaceIntervalMs)) {
                    lastSpaceAt = now;
                    try { keyPress("SPACE"); } catch (e) { /* ignore */ }
                    log.info(`[攀爬] ${label} 绕圈中按 Space 辅助爬墙`);
                }
            }
            return false;
        }
        try {
            log.info(`[绕圈] ${label} 到达神像附近仍未 OCR 识别到「${kw}」→ 启动绕圈法（${dirs.map(function (d) { return (dirName[d] || d) + "(" + d + ")"; }).join("→")} 循环，` +
                `基础段 ${baseTapMs}ms、每 2 段 +1 倍、段间停 ${pauseMs}ms、最多 ${maxLegs} 段、总上限 ${fmt(totalLimitMs / 1000)}s；只按方向键，不看地图/不转向）`);
            for (let leg = 0; leg < maxLegs; leg++) {
                if (Date.now() - startedAt >= totalLimitMs) {
                    log.warn(`[绕圈] ${label} 总耗时达到上限 ${fmt(totalLimitMs / 1000)}s（已完成 ${leg} 段），停止扫掠`);
                    return "notfound";
                }
                const dir = dirs[leg % dirs.length];
                let holdMs = Math.round(baseTapMs * (1 + Math.floor(leg / 2)));
                if (holdMs > maxTapMs) holdMs = maxTapMs;
                const leftBudget = totalLimitMs - (Date.now() - startedAt);
                if (holdMs > leftBudget) holdMs = Math.max(0, leftBudget);
                log.info(`[绕圈] 第 ${leg + 1}/${maxLegs} 段：${dirName[dir] || dir}(${dir}) 按住 ${holdMs}ms`);
                const ref = { leg: leg, phase: "按住" };
                const holdEnd = Date.now() + holdMs;
                downKey = dir;
                try { keyDown(dir); } catch (e) { log.warn(`[绕圈] 按下 ${dir} 失败：${e && e.message ? e.message : e}`); }
                try {
                    while (Date.now() < holdEnd) {
                        await sleep(Math.max(10, Math.min(40, holdEnd - Date.now())));
                        if (await pollOnce(ref)) return "statue";
                        if (Date.now() - startedAt >= totalLimitMs) break;
                    }
                } finally {
                    upHold();
                }
                if (Date.now() - startedAt >= totalLimitMs) continue;
                // 段间停顿（同样持续 OCR）
                ref.phase = "停顿";
                const pauseEnd = Date.now() + pauseMs;
                while (Date.now() < pauseEnd) {
                    await sleep(Math.max(10, Math.min(40, pauseEnd - Date.now())));
                    if (await pollOnce(ref)) return "statue";
                    if (Date.now() - startedAt >= totalLimitMs) break;
                }
            }
            return "notfound";
        } finally {
            upHold();
        }
    }

    /**
     * 到达神像接近点后：按住 W 朝神像直行，但不再盲走（v6.1.0 起用链标定位闭环）：
     *   - 每轮同一帧截屏复用做三件事：链标定位 senseFrame、Space/X 攀爬状态 getMotionStatus、OCR 神像提示；
     *   - 用链标定位的 P 与神像世界坐标(shared.statue)算方位（EMA 平滑），偏角 > walkSteerTolDeg 时按比例转向修正；
     *   - OCR 命中关键字立即停止；攀爬时每 1s 按 Space；链标短暂丢失时沿用上次位置方向继续走。
     *   - v6.2.0：到达神像坐标附近（≤ walkStopDistUnits 或检测越过）后松开 W；
     *     若还没 OCR 到关键字，不再只原地干等，而是多次点按 W 微微前进（walkNudgeTapMs / walkNudgePauseMs），
     *     每次点按后重新截屏 OCR，直到识别到关键字或达到次数/距离上限，仍识别不到才按 near 完成。
     */
    async function straightWalkToStatue(label, keyword, shared, pressFOnStop) {
        const kw = (keyword === undefined || keyword === null || String(keyword).length === 0) ? CONFIG.statue.keyword : String(keyword);
        const CL = CONFIG.climb;
        const T = CONFIG.track;
        const S = CONFIG.statue;
        const statue = (shared && shared.statue) ? shared.statue : null;
        const preText = readStatuePromptText();
        if (hasStatueKeyword(preText, kw)) {
            log.info(`[神像] 直行前 OCR 已识别到「${preText}」，到达七天神像`);
            await maybePressConfirmOnStatue(label, preText, kw, pressFOnStop);
            return "statue";
        }
        const sweepOn = !(S.circleSweep && S.circleSweep.enabled === false);
        if (statue) {
            log.info(`[神像] ${label} 到达接近点，按住 W 朝神像直行：链标定位闭环（距 > ${S.walkSteerDistUnits} 单位且偏角 > ${S.walkSteerTolDeg}° 才低速纠偏，` +
                `≤ ${S.walkSteerDistUnits} 不转向，≤ ${S.walkStopDistUnits} 停 W 后` +
                (sweepOn ? `若仍未 OCR 命中则启动「绕圈法」方形螺旋慢速扫掠（pressFOnStop=${pressFOnStop ? "是" : "否"}）` : `点按 W 微微前进试探 OCR`) +
                `；攀爬图标=Space+X 时每 ${CL.spaceIntervalMs}ms 按 Space）`);
        } else {
            log.warn(`[神像] ${label} 到达接近点，但没有神像世界坐标，只能按 W 直行 + OCR「${kw}」`);
        }
        const startAt = Date.now();
        let iterations = 0;
        let lastOcrAt = 0;
        let lastLogAt = Date.now();
        let lastSteerLogAt = 0;
        let lastSpaceAt = 0;
        let lastClimbLogAt = 0;
        let lastMotion = null;
        let lostWarned = false;
        let smoothBearing = null;
        let lastSteerAt = 0;
        let stopped = false;
        let stopAt = 0;
        let stopPos = null;
        let nudgeCount = 0;
        let lastNudgeAt = 0;
        let prevDist = null;
        let passFrames = 0;
        let wDown = true;
        keyDown("W");
        function wUp() {
            if (wDown) { try { keyUp("W"); } catch (e) { /* ignore */ } wDown = false; }
        }
        try {
            while (true) {
                iterations++;
                const tFrame = Date.now();
                let f = null;
                let motion = "normal";
                let ocrText = "";
                let screen = null;
                try {
                    screen = captureGameRegion();
                    f = senseFrame(shared, screen);
                    motion = getMotionStatus(screen);
                    if (tFrame - lastOcrAt >= S.ocrIntervalMs) {
                        lastOcrAt = tFrame;
                        ocrText = readStatuePromptText(screen);
                    }
                } finally {
                    try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
                }
                if (ocrText && hasStatueKeyword(ocrText, kw)) {
                    wUp();
                    log.info(`[神像] 直行 ${fmt((Date.now() - startAt) / 1000)}s 后 OCR 识别到「${ocrText}」，已到达目标`);
                    await maybePressConfirmOnStatue(label, ocrText, kw, pressFOnStop);
                    return "statue";
                }
                const now = Date.now();
                if (stopped) {
                    // ---- v6.7.2：停稳仍未 OCR 命中 → 绕圈法（方形螺旋按键扫掠）；enabled=false 回退旧点按 W 试探 ----
                    if (S.circleSweep && S.circleSweep.enabled !== false) {
                        const sweepRes = await circleSweepForStatue(label, kw, pressFOnStop);
                        if (sweepRes === "statue") return "statue";
                        log.warn(`[神像] ${label} 绕圈法扫掠完成仍未 OCR 识别到「${kw}」，判定未成功`);
                        return "notfound";
                    }
                    // ---- 旧逻辑（circleSweep.enabled=false 回退）：多次点按 W 微微前进试探 OCR（v6.2.0） ----
                    const stoppedMs = now - stopAt;
                    let movedUnits = 0;
                    if (stopPos && shared.ps) movedUnits = Math.hypot(shared.ps.x - stopPos.x, shared.ps.y - stopPos.y);
                    const nudgeEnabled = S.walkNudgeEnabled !== false;
                    if (!nudgeEnabled || nudgeCount >= S.walkNudgeMaxTaps || movedUnits >= S.walkNudgeMaxUnits) {
                        log.warn(`[神像] 停在神像坐标附近后点按 W 微微前进 ${nudgeCount} 次（前移约 ${fmt(movedUnits, 2)} 单位），` +
                            `仍未 OCR 识别到「${kw}」，按已到达神像处理`);
                        return "near";
                    }
                    if (stoppedMs >= S.walkStopOcrWaitMs) {
                        log.warn(`[神像] 停止前进后等待 ${fmt(S.walkStopOcrWaitMs / 1000)}s（含点按 W ${nudgeCount} 次）仍未 OCR 识别到「${kw}」，按已到达神像处理`);
                        return "near";
                    }
                    if (now - lastNudgeAt >= S.walkNudgeTapMs + S.walkNudgePauseMs) {
                        lastNudgeAt = now;
                        nudgeCount++;
                        try {
                            keyDown("W");
                            await sleep(S.walkNudgeTapMs);
                        } finally {
                            try { keyUp("W"); } catch (e) { /* ignore */ }
                        }
                        lastOcrAt = 0; // 下一次循环立刻 OCR
                        log.info(`[神像] 第 ${nudgeCount}/${S.walkNudgeMaxTaps} 次点按 W ${S.walkNudgeTapMs}ms 微微前进` +
                            `（已前移约 ${fmt(movedUnits, 2)} 单位），继续 OCR「${kw}」`);
                        await sleep(S.walkNudgePauseMs);
                        continue;
                    }
                    if (now - lastLogAt >= CONFIG.diagnostics.progressLogMs) {
                        lastLogAt = now;
                        log.info(`[神像] 停在神像附近试探 OCR「${kw}」中（${fmt(stoppedMs / 1000, 1)}s，已点按 W ${nudgeCount} 次，状态=${motion}）`);
                    }
                    await sleep(T.straightWalkPollMs);
                    continue;
                }
                if (iterations > T.straightWalkMaxIterations || now - startAt > T.straightWalkMaxMs) {
                    log.info(`[神像] 直行超时：${fmt((now - startAt) / 1000)}s，仍未识别到「${kw}」`);
                    return "timeout";
                }

                // ---- 链标定位闭环：轻度纠偏；接近目标后不再转向，到达坐标附近停 W 等 OCR ----
                if (statue && shared.ps) {
                    const pos = (f && !f.lost) ? f.P : shared.ps;
                    const dist = Math.hypot(statue.x - pos.x, statue.y - pos.y);
                    if (prevDist !== null && prevDist <= S.walkStopDistUnits + 3 && dist > prevDist + 0.4) passFrames++;
                    else passFrames = 0;
                    if (dist <= S.walkStopDistUnits || passFrames >= 3) {
                        stopped = true;
                        stopAt = now;
                        stopPos = { x: pos.x, y: pos.y };
                        wUp();
                        log.info(`[神像] 距神像 ${fmt(dist, 2)} 单位（≤ ${S.walkStopDistUnits} 或检测到越过，prev=${prevDist === null ? "n/a" : fmt(prevDist, 2)} 单位），` +
                            `松开 W 停止前进（避免越过目标后方位翻转 180°），` +
                            ((S.circleSweep && S.circleSweep.enabled !== false)
                                ? `若仍未 OCR 识别到「${kw}」将启动绕圈法方形螺旋慢速扫掠`
                                : `若仍未 OCR 识别到「${kw}」将多次点按 W 微微前进试探`));
                    } else if (dist > S.walkSteerDistUnits) {
                        const rawBearing = bearingToPoint(pos, statue);
                        if (smoothBearing === null) smoothBearing = rawBearing;
                        else smoothBearing = normDeg(smoothBearing + normDeg(rawBearing - smoothBearing) * S.walkSteerSmoothAlpha);
                        const cam = (f && f.cam !== undefined && f.cam !== null) ? f.cam : getCameraCached(shared);
                        if (cam !== null && cam !== undefined && now - lastSteerAt >= S.walkSteerMinIntervalMs) {
                            const diff = normDeg(smoothBearing - cam);
                            if (Math.abs(diff) > S.walkSteerTolDeg) {
                                const px = computeSteerPx(diff, shared, false);
                                if (px !== 0) {
                                    lastSteerAt = now;
                                    moveMouseBy(px, 0);
                                    invalidateCameraCache(shared);
                                    shared.pendingCam = { cam: cam, px: px };
                                    if (now - lastSteerLogAt >= 1000) {
                                        lastSteerLogAt = now;
                                        log.info(`[神像] 直行纠偏：偏角 ${fmt(diff, 1)}°（> ${S.walkSteerTolDeg}°），鼠标 ${px}px（低增益/单轮≤${CONFIG.camera.walkMaxPxPerTick}px），` +
                                            `距神像 ${fmt(dist, 2)} 单位，灵敏度 ${fmt(shared.degPerPx, 4)}°/px`);
                                    }
                                }
                            }
                        }
                    }
                    prevDist = dist;
                    if (f && f.lost) {
                        if (!lostWarned && now - shared.lastSeenAt >= CONFIG.chain.lostGraceMs) {
                            lostWarned = true;
                            log.info(`[神像] 直行中链标连续 ${fmt((now - shared.lastSeenAt) / 1000, 1)}s 未匹配（候选=${f.candidates.length}），沿用上次位置方向继续`);
                        }
                    } else {
                        lostWarned = false;
                    }
                }

                if (motion !== lastMotion) {
                    if (motion === "climb") log.info(`[攀爬] ${label} 直行中检测到右下角 Space+X 图标（攀爬状态）`);
                    lastMotion = motion;
                }
                if (motion === "climb" && (lastSpaceAt === 0 || now - lastSpaceAt >= CL.spaceIntervalMs)) {
                    lastSpaceAt = now;
                    keyPress("SPACE");
                    if (now - lastClimbLogAt >= CL.logIntervalMs) {
                        lastClimbLogAt = now;
                        log.info(`[攀爬] ${label} 直行中按 Space 辅助爬墙`);
                    }
                }

                if (now - lastLogAt >= CONFIG.diagnostics.progressLogMs) {
                    lastLogAt = now;
                    const distText = (statue && shared.ps)
                        ? `，距神像约 ${fmt(Math.hypot(statue.x - shared.ps.x, statue.y - shared.ps.y), 2)} 单位` : "";
                    log.info(`[神像] 直行中 ${fmt((now - startAt) / 1000)}s（按住 W，状态=${motion}${distText}）`);
                }
                await sleep(T.straightWalkPollMs);
            }
        } finally {
            wUp();
        }
    }

    // ---- 诊断：仅 getPositionFromMap 可用时；黑图失败两次自动停用，不影响导航 ----
    const diagRecords = [];
    let diagRealFailCount = 0;
    let diagDisabled = !CONFIG.track.realPosCheck;

    async function tryReadRealPos(tag) {
        if (diagDisabled || diagRealFailCount >= 2) return null;
        if (typeof genshin.getPositionFromMap !== "function") { diagDisabled = true; return null; }
        try {
            let p;
            try { p = await genshin.getPositionFromMap("Teyvat", 0); }
            catch (e1) {
                try { p = await genshin.getPositionFromMap("Teyvat"); }
                catch (e2) { p = await genshin.getPositionFromMap(); }
            }
            const x = Number(p && (p.x !== undefined ? p.x : p.X));
            const y = Number(p && (p.y !== undefined ? p.y : p.Y));
            if (isFiniteNumber(x) && isFiniteNumber(y)) { diagRealFailCount = 0; return { x: x, y: y }; }
            throw new Error(`返回无效坐标 ${JSON.stringify(p)}`);
        } catch (e) {
            diagRealFailCount++;
            log.info(`[诊断] ${tag} getPositionFromMap 不可用（第${diagRealFailCount}次，${e && e.message ? e.message : e}）` +
                (diagRealFailCount >= 2 ? "，后续停用真实坐标诊断（黑图不可用属正常，导航不依赖它）" : ""));
            return null;
        }
    }

    async function diagArrival(tag, target, posEst, shared) {
        if (!target) return;
        log.info(`[诊断] ${tag} 目标(${fmt(target.x, 2)}, ${fmt(target.y, 2)})` +
            (posEst ? `，估算位置(${fmt(posEst.x, 2)}, ${fmt(posEst.y, 2)})，估算-目标=(${fmt(posEst.x - target.x, 2)}, ${fmt(posEst.y - target.y, 2)})，距离 ${fmt(Math.hypot(posEst.x - target.x, posEst.y - target.y), 2)}` : "") +
            `，ρ=${fmt(shared.rhoEst, 4)}`);
        const real = await tryReadRealPos(tag);
        if (!real) return;
        const dx = real.x - target.x, dy = real.y - target.y;
        const dist = Math.hypot(dx, dy);
        let extra = "";
        if (posEst) extra = `，估算-真实=(${fmt(posEst.x - real.x, 2)}, ${fmt(posEst.y - real.y, 2)})`;
        log.info(`[诊断] ${tag} BGI真实坐标=(${fmt(real.x, 2)}, ${fmt(real.y, 2)})，真实-目标=(${fmt(dx, 2)}, ${fmt(dy, 2)})，距离=${fmt(dist, 2)} 世界单位（≈${fmt(dist * getKEff(shared), 1)}px）${extra}`);
        diagRecords.push({ tag: tag, target: { x: target.x, y: target.y }, real: { x: real.x, y: real.y }, dx: dx, dy: dy, dist: dist, est: posEst ? { x: posEst.x, y: posEst.y } : null });
    }

    function logDiagSummary(shared) {
        if (diagDisabled || !diagRecords.length) {
            log.info(`[诊断] 无真实坐标汇总（记录 ${diagRecords.length} 个；黑图/接口不可用时属正常）`);
            return;
        }
        log.info(`[诊断] ===== 汇总（共 ${diagRecords.length} 个点）=====`);
        let s = 0, sx = 0, sy = 0;
        for (let i = 0; i < diagRecords.length; i++) {
            const d = diagRecords[i];
            s += d.dist; sx += d.dx; sy += d.dy;
            log.info(`[诊断] ${d.tag}: 真实-目标=(${fmt(d.dx, 2)}, ${fmt(d.dy, 2)}) 距离=${fmt(d.dist, 2)}` +
                (d.est ? ` 估算-真实=(${fmt(d.est.x - d.real.x, 2)}, ${fmt(d.est.y - d.real.y, 2)})` : ""));
        }
        const n = diagRecords.length;
        log.info(`[诊断] 平均偏差=(${fmt(sx / n, 2)}, ${fmt(sy / n, 2)})，平均距离=${fmt(s / n, 2)}，ρ最终=${fmt(shared.rhoEst, 4)}`);
        try { log.info(`[诊断] 原始数据JSON：${JSON.stringify(diagRecords)}`); } catch (e) { /* ignore */ }
    }

    // =====================================================================
    // 8. 主流程：建标 → 校准 → 沿链标连续走完整条路线
    // =====================================================================
    // =====================================================================
    // 8. 帧感知、BGI 式路径点执行（MoveTo / MoveCloseTo / 动作 / 脱困）
    // =====================================================================
    function makeRetryError(msg) {
        const e = new Error(msg);
        e.retry = true;
        return e;
    }

    async function releaseAllInput() {
        try { keyUp("W"); } catch (e) { /* ignore */ }
        try { rightButtonUp(); } catch (e) { /* ignore */ }
        try { leftButtonUp(); } catch (e) { /* ignore */ }
    }

    /** 世界坐标中的目标方位（屏幕角：0=右，90=下，180=左，270=上；与 getCameraOrientation 一致） */
    function bearingToPoint(pos, target) {
        return screenAngleDeg(-(target.x - pos.x), -(target.y - pos.y));
    }

    /** 每帧定位：读相机朝向（并消费上一轮转向的在线校准）→ 扫小地图 → 链标回归定位 → EMA 平滑 */
    function senseFrame(shared, screenOpt) {
        const cam = getCameraCached(shared);
        if (shared.pendingCam) {
            updateDegPerPxFromMove(shared.pendingCam.cam, shared.pendingCam.px, cam, shared);
            shared.pendingCam = null;
        }
        if (shared.facing === "player" && cam === null) {
            return { lost: true, candidates: [], cam: null };
        }
        const now = Date.now();
        const candidates = scanMinimapCandidates(screenOpt);
        const Pguess = shared.ps ? shared.ps : { x: shared.anchor.x, y: shared.anchor.y };
        const loc = localizeByChain(shared, candidates, cam, Pguess);
        if (!loc) return { lost: true, candidates: candidates, cam: cam };
        if (loc.global && now - (shared.lastGlobalLogAt || 0) >= 1000) {
            shared.lastGlobalLogAt = now;
            log.info(`[定位] 预测位置未匹配，全局重定位成功：匹配 ${loc.matched.length} 个链标（候选 ${candidates.length}），平均残差 ${fmt(loc.globalResidual, 2)}px`);
        }
        shared.rhoEst = loc.rho;
        if (!shared.ps || loc.global) {
            shared.ps = { x: loc.P.x, y: loc.P.y };
        } else {
            const a = CONFIG.chain.posSmoothAlpha;
            shared.ps.x += (loc.P.x - shared.ps.x) * a;
            shared.ps.y += (loc.P.y - shared.ps.y) * a;
        }
        shared.forceGlobal = false;
        shared.lastSeenAt = now;
        return { lost: false, P: shared.ps, loc: loc, candidates: candidates, cam: cam };
    }

    async function waitForPosition(shared, where) {
        let logged = false;
        while (true) {
            const f = senseFrame(shared);
            if (!f.lost) return f;
            const lostMs = Date.now() - shared.lastSeenAt;
            if (!logged) {
                logged = true;
                log.info(`[定位] ${where}：本帧未匹配到链标（候选=${f.candidates.length}），等待重试`);
            }
            if (lostMs >= CONFIG.chain.lostGraceMs) {
                throw new Error(`${where} 连续 ${fmt(lostMs / 1000, 1)}s 未匹配到链标（候选=${f.candidates.length}，模式=${shared.facing}，` +
                    `估算位置=${shared.ps ? `(${fmt(shared.ps.x, 2)}, ${fmt(shared.ps.y, 2)})` : "未知"}）；请检查链标是否被遮挡/删除`);
            }
            await sleep(CONFIG.chain.lostRetryMs);
        }
    }

    // ---------------------------------------------------------------------
    // 8.1 简易策略脚本（combat_script）：移植 BGI CombatScriptParser / CombatCommand
    // ---------------------------------------------------------------------
    const COMBAT_CURRENT_AVATAR = "当前角色";
    const COMBAT_OCR_REPLACE = { "监": "盐", "姐": "妲", "干": "千", "卵": "卯", "凌": "绫", "疑": "凝", "沙": "砂", "谣": "瑶", "萤": "荧", "霄": "宵" };
    const COMBAT_CHARACTERS = [
        "荧", "空", "神里绫华", "琴", "丽莎", "芭芭拉", "凯亚", "迪卢克", "雷泽", "安柏", "温迪", "香菱",
        "北斗", "行秋", "魈", "凝光", "可莉", "钟离", "菲谢尔", "班尼特", "达达利亚", "诺艾尔", "七七",
        "重云", "甘雨", "阿贝多", "迪奥娜", "莫娜", "刻晴", "砂糖", "辛焱", "罗莎莉亚", "胡桃", "枫原万叶",
        "烟绯", "宵宫", "托马", "优菈", "雷电将军", "早柚", "珊瑚宫心海", "五郎", "九条裟罗", "荒泷一斗",
        "八重神子", "鹿野院平藏", "夜兰", "绮良良", "埃洛伊", "申鹤", "云堇", "久岐忍", "神里绫人", "柯莱",
        "多莉", "提纳里", "妮露", "赛诺", "坎蒂丝", "纳西妲", "莱依拉", "流浪者", "珐露珊", "瑶瑶",
        "艾尔海森", "迪希雅", "米卡", "卡维", "白术", "琳妮特", "林尼", "菲米尼", "莱欧斯利", "那维莱特",
        "夏洛蒂", "芙宁娜", "夏沃蕾", "娜维娅", "嘉明", "闲云", "千织", "希格雯", "阿蕾奇诺", "赛索斯",
        "克洛琳德", "艾梅莉埃", "卡齐娜", "基尼奇", "玛拉妮", "希诺宁", "恰斯卡", "欧洛伦", "玛薇卡",
        "茜特菈莉", "蓝砚", "梦见月瑞希", "伊安珊", "瓦雷莎", "爱可菲", "伊法", "丝柯克", "塔利雅",
    ];
    const COMBAT_ROLE_ALIASES = {
        "万叶": "枫原万叶", "雷神": "雷电将军", "草神": "纳西妲", "水神": "芙宁娜", "风神": "温迪",
        "岩王帝君": "钟离", "公子": "达达利亚", "神里": "神里绫华", "绫华": "神里绫华", "雷军": "雷电将军",
        "夜天后": "夜兰", "海森": "艾尔海森", "草主": "旅行者", "水主": "旅行者", "风主": "旅行者",
        "雷主": "旅行者", "岩主": "旅行者", "火主": "旅行者",
    };
    const COMBAT_METHOD_ALIASES = {
        skill: "skill", e: "skill",
        burst: "burst", q: "burst",
        attack: "attack", "攻击": "attack", "普攻": "attack", "普通攻击": "attack",
        charge: "charge", "重击": "charge",
        wait: "wait", after: "wait", "等待": "wait",
        ready: "ready", "完成": "ready",
        check: "check", "检测": "check",
        walk: "walk", "行走": "walk",
        w: "w", a: "a", s: "s", d: "d",
        aim: "aim", r: "aim", "瞄准": "aim",
        dash: "dash", "冲刺": "dash",
        jump: "jump", j: "jump", "跳跃": "jump",
        mousedown: "mousedown", mouseup: "mouseup", click: "click", moveby: "moveby",
        keydown: "keydown", keyup: "keyup", keypress: "keypress",
        scroll: "scroll", verticalscroll: "scroll",
        round: "round",
    };

    function matchCharacterName(text) {
        let t = String(text === undefined || text === null ? "" : text);
        for (const k in COMBAT_OCR_REPLACE) {
            if (Object.prototype.hasOwnProperty.call(COMBAT_OCR_REPLACE, k)) {
                t = t.split(k).join(COMBAT_OCR_REPLACE[k]);
            }
        }
        t = t.replace(/[^\u4e00-\u9fa5]/g, "");
        if (!t) return "";
        let best = "";
        for (let i = 0; i < COMBAT_CHARACTERS.length; i++) {
            const n = COMBAT_CHARACTERS[i];
            if (t.indexOf(n) !== -1 || n.indexOf(t) !== -1) {
                if (n.length > best.length) best = n;
            }
        }
        return best;
    }

    async function ocrTeamNames() {
        const slots = CONFIG.combatScript.teamOcrSlots || [];
        const names = [];
        for (let i = 0; i < slots.length; i++) {
            const slot = slots[i];
            let screen = null, area = null;
            let text = "";
            try {
                screen = captureGameRegion();
                area = screen.deriveCrop(slot.x, slot.y, slot.w, slot.h);
                const r = area.find(RecognitionObject.ocrThis);
                if (!r.isEmpty()) text = String(r.text || "");
            } catch (e) {
                text = "";
            } finally {
                try { if (area) area.dispose(); } catch (e) { /* ignore */ }
                try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
            }
            names.push(matchCharacterName(text));
        }
        return names;
    }

    async function ensureTeam(shared) {
        if (shared.team) return shared.team;
        const CS = CONFIG.combatScript;
        if (Array.isArray(CS.teamNames) && CS.teamNames.length > 0) {
            shared.team = CS.teamNames.map(function (n) { return String(n || "").trim(); });
            log.info(`[策略] 使用配置队伍角色：${shared.team.map(function (n, i) { return `${i + 1}:${n || "空"}`; }).join(" ")}`);
            return shared.team;
        }
        const ocr = await ocrTeamNames();
        shared.team = ocr;
        log.info(`[策略] OCR 识别队伍角色：${ocr.map(function (n, i) { return `${i + 1}:${n || "未识别"}`; }).join(" ")}` +
            `（识别不准可在 CONFIG.combatScript.teamNames 手填 4 个角色名）`);
        return shared.team;
    }

    function parseCombatCommand(name, token) {
        const str = String(token).trim();
        let methodCode = str;
        let args = [];
        const open = str.indexOf("(");
        if (open > 0) {
            const close = str.indexOf(")", open);
            if (close === -1) throw new Error(`指令缺少右括号：${str}`);
            methodCode = str.slice(0, open).trim();
            const inner = str.slice(open + 1, close);
            args = inner.length ? inner.split(",").map(function (x) { return x.trim(); }) : [];
        }
        const method = COMBAT_METHOD_ALIASES[methodCode.toLowerCase()];
        if (!method) throw new Error(`未知策略指令：${methodCode}（${str}）`);
        return { name: name, method: method, args: args, raw: str };
    }

    function parseCombatLinePart(part, avatarName) {
        const cmds = [];
        const rawParts = String(part).split(",");
        for (let i = 0; i < rawParts.length; i++) {
            let token = String(rawParts[i]).trim();
            if (!token) continue;
            if (token.indexOf("(") !== -1 && token.indexOf(")") === -1) {
                let j = i + 1;
                while (j < rawParts.length) {
                    token += "," + String(rawParts[j]).trim();
                    const cnt = (token.match(/\(/g) || []).length;
                    if (cnt > 1) throw new Error(`指令括号无法配对：${token}`);
                    if (token.indexOf(")") !== -1) { i = j; break; }
                    j++;
                }
                if (token.indexOf("(") === -1 || token.indexOf(")") === -1) {
                    throw new Error(`指令括号不完整：${token}`);
                }
            }
            cmds.push(parseCombatCommand(avatarName, token));
        }
        return cmds;
    }

    /**
     * 照 BGI CombatScriptParser.ParseContext（validate=false 允许无角色前缀）：
     *   按行 → （）全角转半角、trim、跳过 // # 注释、含 ; 再拆行
     *   行内括号深度 0 处首个空格前为角色名（无空格前缀 = 当前角色）
     *   | 分段；, 分命令（括号内逗号合并）；round(...) 为回合标记（只执行一次脚本时略过）
     */
    function parseCombatScript(params) {
        const text = String(params === undefined || params === null ? "" : params)
            .split("（").join("(")
            .split("）").join(")")
            .split("，").join(",");
        const lines = text.split(/\r\n|\r|\n/);
        const flat = [];
        for (let i = 0; i < lines.length; i++) {
            const l = lines[i].trim();
            if (!l) continue;
            if (l.indexOf("//") === 0 || l.indexOf("#") === 0) continue;
            if (l.indexOf(";") !== -1) {
                const segs = l.split(";");
                for (let j = 0; j < segs.length; j++) {
                    const t = segs[j].trim();
                    if (t) flat.push(t);
                }
            } else {
                flat.push(l);
            }
        }
        const commands = [];
        const names = {};
        for (let i = 0; i < flat.length; i++) {
            const line = flat[i];
            let depth = 0, sep = -1;
            for (let k = 0; k < line.length; k++) {
                const ch = line[k];
                if (ch === "(") depth++;
                else if (ch === ")") depth--;
                else if (ch === " " && depth === 0) { sep = k; break; }
            }
            let role = COMBAT_CURRENT_AVATAR;
            let rest = line;
            if (sep > 0) {
                role = line.slice(0, sep).trim();
                rest = line.slice(sep + 1).trim();
            }
            const parts = rest.split("|");
            let added = 0;
            for (let p = 0; p < parts.length; p++) {
                const part = parts[p].trim();
                if (!part) continue;
                const cmds = parseCombatLinePart(part, role);
                if (cmds.length && cmds[0].method === "round") cmds.shift();
                for (let c = 0; c < cmds.length; c++) { commands.push(cmds[c]); added++; }
            }
            if (added > 0) names[role] = true;
        }
        return { commands: commands, names: Object.keys(names) };
    }

    function normalizeCombatKeyName(raw) {
        const str = String(raw === undefined || raw === null ? "" : raw).trim();
        const low = str.toLowerCase();
        const special = {
            space: "SPACE", shift: "SHIFT", leftshift: "SHIFT", ctrl: "CTRL", control: "CTRL",
            alt: "ALT", leftalt: "ALT", esc: "ESC", escape: "ESC", tab: "TAB", enter: "ENTER",
            return: "ENTER", backspace: "BACKSPACE", left: "LEFT", right: "RIGHT", up: "UP", down: "DOWN",
            mouseleft: "LEFT", mouseright: "RIGHT", middle: "MIDDLE",
        };
        if (special[low]) return special[low];
        return str.toUpperCase();
    }

    function findTeamIndex(team, roleName) {
        if (!team || !roleName) return -1;
        const want = String(roleName).trim();
        const alias = COMBAT_ROLE_ALIASES[want] || want;
        for (let i = 0; i < team.length; i++) if (team[i] && team[i] === alias) return i;
        for (let i = 0; i < team.length; i++) if (team[i] && team[i] === want) return i;
        for (let i = 0; i < team.length; i++) {
            const n = team[i];
            if (!n) continue;
            if (n.indexOf(want) !== -1 || want.indexOf(n) !== -1) return i;
            if (n.indexOf(alias) !== -1 || alias.indexOf(n) !== -1) return i;
        }
        return -1;
    }

    function combatMouseButton(raw) {
        const str = String(raw === undefined || raw === null ? "" : raw).trim().toLowerCase();
        if (str === "right" || str === "r") return "right";
        if (str === "middle" || str === "m" || str === "center") return "middle";
        return "left";
    }

    function combatMouseDown(btn) {
        if (btn === "right") rightButtonDown();
        else if (btn === "middle") {
            if (typeof middleButtonDown === "function") middleButtonDown();
            else middleButtonClick();
        }
        else leftButtonDown();
    }

    function combatMouseUp(btn) {
        if (btn === "right") rightButtonUp();
        else if (btn === "middle") {
            if (typeof middleButtonUp === "function") middleButtonUp();
            else middleButtonClick();
        }
        else leftButtonUp();
    }

    function combatMouseClick(btn) {
        if (btn === "right") rightButtonClick();
        else if (btn === "middle") middleButtonClick();
        else leftButtonClick();
    }

    async function executeCombatMethod(cmd) {
        const CS = CONFIG.combatScript;
        const args = cmd.args || [];
        const numArg = function (idx, def) {
            if (args.length <= idx) return def;
            const v = parseFloat(args[idx]);
            return isFiniteNumber(v) ? v : def;
        };
        const secMs = function (idx, defSec) {
            const sec = numArg(idx, defSec);
            return Math.max(0, Math.round(sec * 1000));
        };
        const method = cmd.method;
        if (method === "skill") {
            const hold = args.indexOf("hold") !== -1;
            const wait = args.indexOf("wait") !== -1;
            if (wait) await sleep(CS.skillWaitMs); // 无法读取技能 CD，近似等待
            if (hold) {
                keyDown("E");
                await sleep(CS.skillHoldMs);
                keyUp("E");
            } else {
                keyPress("E");
            }
        } else if (method === "burst") {
            keyPress("Q");
            await sleep(CS.burstDelayMs);
            await sleep(CS.burstAfterMs);
        } else if (method === "attack") {
            let ms = args.length > 0 ? Math.round(numArg(0, 0) * 1000) : 0;
            while (ms >= 0) {
                leftButtonClick();
                ms -= 200;
                await sleep(200);
            }
        } else if (method === "charge") {
            const ms = args.length > 0 ? secMs(0, 1) : 1000;
            leftButtonDown();
            await sleep(ms);
            leftButtonUp();
        } else if (method === "wait") {
            await sleep(secMs(0, 0));
        } else if (method === "ready") {
            await sleep(CS.readyWaitMs);
        } else if (method === "check") {
            // BGI：check 在 AutoFightTask 主循环处理，此处无操作
        } else if (method === "aim") {
            log.warn(`[策略] aim 指令未实现，跳过：${cmd.raw}`);
        } else if (method === "walk") {
            if (args.length < 2) { log.warn(`[策略] walk 需要 2 个参数（方向, 秒），跳过：${cmd.raw}`); return; }
            const key = normalizeCombatKeyName(args[0]);
            const ms = secMs(1, 0.2);
            keyDown(key);
            await sleep(ms);
            keyUp(key);
        } else if (method === "w" || method === "a" || method === "s" || method === "d") {
            const ms = secMs(0, 0.2);
            const key = method.toUpperCase();
            keyDown(key);
            await sleep(ms);
            keyUp(key);
        } else if (method === "dash") {
            const ms = args.length > 0 ? secMs(0, 0.2) : 200;
            rightButtonDown();
            await sleep(ms);
            rightButtonUp();
        } else if (method === "jump") {
            keyPress("SPACE");
        } else if (method === "mousedown") {
            combatMouseDown(combatMouseButton(args[0]));
        } else if (method === "mouseup") {
            combatMouseUp(combatMouseButton(args[0]));
        } else if (method === "click") {
            combatMouseClick(combatMouseButton(args[0]));
        } else if (method === "moveby") {
            if (args.length >= 2) moveMouseBy(Math.round(numArg(0, 0)), Math.round(numArg(1, 0)));
        } else if (method === "keydown") {
            if (args.length >= 1) keyDown(normalizeCombatKeyName(args[0]));
        } else if (method === "keyup") {
            if (args.length >= 1) keyUp(normalizeCombatKeyName(args[0]));
        } else if (method === "keypress") {
            if (args.length >= 1) keyPress(normalizeCombatKeyName(args[0]));
        } else if (method === "scroll") {
            if (args.length >= 1) verticalScroll(Math.round(numArg(0, 0)));
        } else if (method === "round") {
            // 回合标记，无操作
        } else {
            log.warn(`[策略] 未知指令 ${cmd.method}，跳过：${cmd.raw}`);
        }
    }

    async function executeCombatCommand(cmd, ctx) {
        const CS = CONFIG.combatScript;
        const method = cmd.method;
        let avatarIndex = -1;
        if (cmd.name !== COMBAT_CURRENT_AVATAR) {
            avatarIndex = findTeamIndex(ctx.team, cmd.name);
            if (avatarIndex < 0) return false;
            const roleName = ctx.team[avatarIndex];
            const last = ctx.lastCommand;
            let needSwitch;
            if (last && last.name !== cmd.name) {
                needSwitch = true;
            } else {
                needSwitch = method !== "wait" && method !== "mousedown" && method !== "mouseup" && method !== "click"
                    && method !== "moveby" && method !== "keydown" && method !== "keyup" && method !== "keypress"
                    && method !== "scroll" && method !== "ready";
            }
            if (needSwitch && ctx.activeRole !== roleName) {
                keyPress(String(avatarIndex + 1));
                await sleep(CS.switchDelayMs);
                ctx.activeRole = roleName;
            }
        }
        await executeCombatMethod(cmd);
        return true;
    }

    async function runCombatScript(target, shared) {
        const CS = CONFIG.combatScript;
        const params = String(target.actionParams || "").trim();
        if (!params) {
            log.error(`[策略] #${target.seq} combat_script 的 action_params 为空，跳过`);
            return;
        }
        let script;
        try {
            script = parseCombatScript(params);
        } catch (e) {
            log.error(`[策略] #${target.seq} 解析失败：${e && e.message ? e.message : e}；原始内容：${params}`);
            return;
        }
        if (!script.commands.length) {
            log.warn(`[策略] #${target.seq} 解析得到 0 条指令，跳过`);
            return;
        }
        log.info(`[策略] #${target.seq} 执行简易策略脚本：${script.commands.length} 条指令，涉及角色=[${script.names.join(", ")}]`);
        if (CS.verbose) {
            log.info(`[策略] 指令明细：${script.commands.map(function (c) { return `${c.name}:${c.raw}`; }).join(" | ")}`);
        }
        const team = await ensureTeam(shared);
        const ctx = { team: team, activeRole: shared.activeRole || null, lastCommand: null };
        for (let i = 0; i < script.commands.length; i++) {
            const cmd = script.commands[i];
            const ok = await executeCombatCommand(cmd, ctx);
            if (!ok) {
                log.error(`[策略] #${target.seq} 第 ${i + 1} 条指令 ${cmd.name}:${cmd.raw} 的角色「${cmd.name}」不在队伍中（队伍=[${ctx.team.join(", ")}]），中止脚本`);
                shared.activeRole = ctx.activeRole;
                return;
            }
            ctx.lastCommand = { name: cmd.name, method: cmd.method };
        }
        shared.activeRole = ctx.activeRole;
        log.info(`[策略] #${target.seq} 策略脚本执行完毕`);
    }

    // ---------------------------------------------------------------------
    // 8.2 动作处理器
    // ---------------------------------------------------------------------
    const AFTER_ACTION_NAMES = [
        "nahida_collect", "pick_around", "fight", "hydro_collect", "electro_collect", "anemo_collect", "pyro_collect",
        "combat_script", "mining", "linnea_mining", "fishing", "exit_and_relogin", "wonderland_cycle", "set_time",
        "use_gadget", "pick_up_collect",
    ];

    async function beforeMoveToTarget(target, shared) {
        const action = String(target.action || "");
        if (action === "up_down_grab_leaf") {
            log.info(`[动作] #${target.seq} up_down_grab_leaf（四叶印）：中键瞄准 + 转向（抓取处理器未移植，仅保留对准）`);
            try { middleButtonClick(); } catch (e) { /* ignore */ }
            invalidateCameraCache(shared);
            await sleep(300);
            const f = await waitForPosition(shared, `四叶印#${target.seq}`);
            const bearing = bearingToPoint(f.P, target);
            await faceToBearing(bearing, shared, `四叶印#${target.seq}`, 10);
        } else if (action === "log_output") {
            log.info(`[日志] #${target.seq} ${String(target.actionParams || "").trim()}`);
        } else if (action === "force_tp") {
            log.warn(`[动作] #${target.seq} force_tp（当前点传送）未实现，跳过`);
        }
    }

    /** 照 BGI StopFlyingHandler：可选自由落体参数 → 普攻下落攻击 → 轮询到脱离飞行（≤50×300ms） */
    async function handleStopFlying(target) {
        const raw = String(target.actionParams || "").trim();
        if (raw && /^-?\d+$/.test(raw)) {
            const waitMs = parseInt(raw, 10);
            log.info(`[动作] #${target.seq} stop_flying：参数 ${waitMs}ms，先自由落体再恢复飞行`);
            keyPress("SPACE");
            await sleep(waitMs);
            keyPress("SPACE");
            await sleep(300);
        }
        log.info(`[动作] #${target.seq} stop_flying：下落攻击`);
        leftButtonClick();
        let i = 0;
        for (; i < 50; i++) {
            if (getMotionStatus() === "fly") {
                await sleep(300);
            } else {
                break;
            }
        }
        if (i >= 50) log.warn("[动作] stop_flying 下落攻击：等待脱离飞行超时（50×300ms）");
        else log.info(`[动作] stop_flying 下落攻击结束（轮询 ${i} 次后脱离飞行）`);
    }

    async function executeAction(target, shared) {
        const action = String(target.action || "");
        if (action === "fight") {
            log.info(`[动作] #${target.seq} fight：调用 BGI 自动战斗（AutoFight，使用 BGI 自动战斗配置）`);
            if (typeof dispatcher === "undefined" || typeof SoloTask === "undefined") {
                throw new Error("当前环境缺少 dispatcher/SoloTask，无法执行 fight 动作");
            }
            await dispatcher.runTask(new SoloTask("AutoFight"));
            log.info(`[动作] #${target.seq} fight：自动战斗结束`);
        } else if (action === "combat_script") {
            await runCombatScript(target, shared);
        } else {
            log.warn(`[动作] #${target.seq} ${action} 未实现，跳过`);
        }
    }

    // ---------------------------------------------------------------------
    // 8.3 卡死脱困（照 BGI TrapEscaper）
    // ---------------------------------------------------------------------
    function trapState(shared) {
        if (!shared.trapState) {
            shared.trapState = { lastActionTime: 0, actionIndex: 0, randomAngle: 0, flip: false };
        }
        return shared.trapState;
    }

    function randomAngleStep() {
        const TR = CONFIG.trap;
        return TR.angleStepMin + Math.floor(Math.random() * (TR.angleStepMax - TR.angleStepMin + 1));
    }

    /** 照 BGI TrapEscaper.RotateAndMove：随机偏角 + 下落 + 普攻 + 后撤/左移/右移 带跳跃 */
    async function trapEscapeRotateAndMove(shared) {
        const ts = trapState(shared);
        const now = Date.now();
        ts.randomAngle += randomAngleStep();
        try { keyUp("W"); } catch (e) { /* ignore */ }
        await sleep(50);
        keyPress("X");
        await sleep(75);
        leftButtonClick();
        await sleep(500);
        if (ts.lastActionTime > 0 && now - ts.lastActionTime >= 10000) ts.actionIndex = 0;
        else if (ts.lastActionTime > 0) ts.actionIndex++;
        const extra = ts.actionIndex * 1000;
        const kind = ts.actionIndex % 3;
        if (kind === 0) {
            const delay = 1000 + extra;
            log.info(`[脱困] 后撤 ${delay}ms（S 500ms + 跳 + 继续 S ${delay}ms），随机偏角=${fmt(ts.randomAngle, 1)}°`);
            keyDown("S");
            await sleep(500);
            keyPress("SPACE");
            await sleep(delay);
            keyUp("S");
        } else if (kind === 1) {
            const delay = 700 + extra;
            log.info(`[脱困] 左移 ${delay}ms（A 300ms + 跳 + 继续 A ${delay}ms + X 下落），随机偏角=${fmt(ts.randomAngle, 1)}°`);
            keyDown("A");
            await sleep(300);
            keyPress("SPACE");
            await sleep(delay);
            keyUp("A");
            keyPress("X");
        } else {
            const delay = 700 + extra;
            log.info(`[脱困] 右移 ${delay}ms（D 300ms + 跳 + 继续 D ${delay}ms + X 下落），随机偏角=${fmt(ts.randomAngle, 1)}°`);
            keyDown("D");
            await sleep(300);
            keyPress("SPACE");
            await sleep(delay);
            keyUp("D");
            keyPress("X");
        }
        ts.lastActionTime = Date.now();
        // 下落攻击/后撤等动作可能影响镜头，脱困重走前重新读取视角
        invalidateCameraCache(shared);
    }

    /** 照 BGI TrapEscaper.MoveTo：带随机偏角重走当前目标；卡攀爬则 X 脱离 + S 后退；≤25s 或上次动作后 5s 退出 */
    async function trapEscapeMoveTo(shared, target, moveMode) {
        const TR = CONFIG.trap;
        const C = CONFIG.camera;
        const T = CONFIG.track;
        const ts = trapState(shared);
        const startAt = Date.now();
        if (!ts.lastActionTime) ts.lastActionTime = startAt;
        let lastLogAt = 0;
        let wDown = false;
        log.info(`[脱困] 带随机偏角 ${fmt(ts.randomAngle, 1)}° 重走 #${target.seq}（最多 ${TR.escapeMaxSeconds}s，或脱困动作后 ${TR.escapeIdleBreakSeconds}s 无新动作退出）`);
        try {
            while (true) {
                const now = Date.now();
                if (now - startAt > TR.escapeMaxSeconds * 1000) {
                    log.info(`[脱困] 已走 ${TR.escapeMaxSeconds}s，退出脱困行走`);
                    break;
                }
                if (now - ts.lastActionTime > TR.escapeIdleBreakSeconds * 1000) {
                    log.info(`[脱困] 距上次脱困动作 ${fmt((now - ts.lastActionTime) / 1000)}s（> ${TR.escapeIdleBreakSeconds}s），退出脱困行走`);
                    break;
                }
                const f = senseFrame(shared);
                if (f.lost) {
                    if (wDown) { try { keyUp("W"); } catch (e) { /* ignore */ } wDown = false; }
                    if (now - shared.lastSeenAt >= CONFIG.chain.lostGraceMs) {
                        log.info("[脱困] 定位丢失，退出脱困行走");
                        break;
                    }
                    await sleep(CONFIG.chain.lostRetryMs);
                    continue;
                }
                const pos = f.P;
                const dist = Math.hypot(target.x - pos.x, target.y - pos.y);
                if (dist < CONFIG.pathing.moveToTolUnits) break;
                ts.randomAngle = ts.randomAngle % 360;
                if (now - ts.lastActionTime > TR.angleResetSeconds * 1000) ts.randomAngle = 0;
                const base = bearingToPoint(pos, target);
                const desired = normDeg360(base + ts.randomAngle);
                const diff = f.cam === null ? 0 : normDeg(desired - f.cam);
                if (f.cam === null || Math.abs(diff) > C.waypointFaceTolDeg) {
                    await faceToBearing(desired, shared, `脱困#${target.seq}`, C.waypointFaceTolDeg);
                }
                if (!wDown) { keyDown("W"); wDown = true; }
                const motion = getMotionStatus();
                if (moveMode !== "climb" && moveMode !== "fly" && motion === "climb") {
                    if (wDown) { try { keyUp("W"); } catch (e) { /* ignore */ } wDown = false; }
                    log.info(`[脱困] 检测到攀爬状态（Space+X）：X 脱离 + S 后退 700ms，调整偏角`);
                    keyPress("X");
                    await sleep(75);
                    keyDown("S");
                    await sleep(700);
                    keyUp("S");
                    ts.lastActionTime = Date.now();
                    if (!ts.flip) { ts.randomAngle += randomAngleStep(); ts.flip = true; }
                    else { ts.randomAngle -= randomAngleStep(); ts.flip = false; }
                    continue;
                }
                if (now - lastLogAt >= CONFIG.diagnostics.progressLogMs) {
                    lastLogAt = now;
                    log.info(`[脱困] 走向 #${target.seq} 距离=${fmt(dist, 2)} 偏角=${fmt(ts.randomAngle, 1)}° 状态=${motion}`);
                }
                await sleep(T.walkLoopMs);
            }
        } finally {
            try { keyUp("W"); } catch (e) { /* ignore */ }
        }
    }

    // ---------------------------------------------------------------------
    // 8.4 MoveTo（照 BGI PathExecutor.MoveTo，含各 MoveMode 分支与卡死检测）
    // ---------------------------------------------------------------------
    async function moveToTarget(target, shared) {
        const P = CONFIG.pathing;
        const T = CONFIG.track;
        const C = CONFIG.camera;
        const CH = CONFIG.chain;
        const TR = CONFIG.trap;
        const CL = CONFIG.climb;
        const MO = CONFIG.motion;
        const moveMode = normalizeMoveMode(target.moveMode);
        const label = `#${target.seq}(${target.type || "path"})`;

        const startF = await waitForPosition(shared, `移动${label}起点`);
        let pos = { x: startF.P.x, y: startF.P.y };
        let dist = Math.hypot(target.x - pos.x, target.y - pos.y);
        let bearing = bearingToPoint(pos, target);
        log.info(`[移动] ${label} 开始（move_mode=${moveMode}）：位置(${fmt(pos.x, 2)}, ${fmt(pos.y, 2)}) 距离=${fmt(dist, 2)} 单位，` +
            `先站定对准 ${fmt(bearing, 1)}°（容差 ${C.waypointFaceTolDeg}°）再按 W`);
        await faceToBearing(bearing, shared, `${label}出发`, C.waypointFaceTolDeg, undefined, startF.cam);

        let wDown = false;
        let rightDown = false;
        let fastMode = false;
        let fastModeColdTime = 0;      // 0 = 从未冲刺（BGI DateTime.MinValue：条件恒真）
        const moveStartAt = Date.now();
        let lastPositionRecord = Date.now();
        const prevPositions = [];
        let distanceTooFarCount = 0;
        let num = 0;
        let beyondFrames = 0, beyondStartAt = 0;
        let lastSpaceAt = 0, lastClimbLogAt = 0;
        let lastMotion = "";
        let lastProgressLogAt = Date.now();

        function wKeyDown() { if (!wDown) { keyDown("W"); wDown = true; } }
        function wKeyUp() { if (wDown) { try { keyUp("W"); } catch (e) { /* ignore */ } wDown = false; } }
        function rightUp() { if (rightDown) { try { rightButtonUp(); } catch (e) { /* ignore */ } rightDown = false; } }

        wKeyDown();
        try {
            while (true) {
                if (!wDown) wKeyDown();
                num++;
                const now = Date.now();
                if (now - moveStartAt > P.waypointTimeoutMs) {
                    throw makeRetryError(`移动 ${label} 超时（${fmt((now - moveStartAt) / 1000, 0)}s > ${P.waypointTimeoutMs / 1000}s），放弃此次追踪`);
                }

                // ---- 定位 + 移动状态（同一帧截屏，照 BGI BvStatus.GetMotionStatus(screen)）----
                let f = null;
                let motion = "normal";
                const frameScreen = captureGameRegion();
                try {
                    f = senseFrame(shared, frameScreen);
                    motion = getMotionStatus(frameScreen);
                } finally {
                    try { frameScreen.dispose(); } catch (e) { /* ignore */ }
                }
                if (f.lost) {
                    wKeyUp();
                    const lostMs = now - shared.lastSeenAt;
                    if (lostMs >= CH.lostGraceMs) {
                        throw new Error(`移动 ${label} 时连续 ${fmt(lostMs / 1000, 1)}s 未匹配到链标（候选=${f.candidates.length}，模式=${shared.facing}，` +
                            `估算位置=${shared.ps ? `(${fmt(shared.ps.x, 2)}, ${fmt(shared.ps.y, 2)})` : "未知"}）`);
                    }
                    await sleep(CH.lostRetryMs);
                    continue;
                }
                pos = { x: f.P.x, y: f.P.y };
                const cam = f.cam;
                dist = Math.hypot(target.x - pos.x, target.y - pos.y);
                if (dist < P.moveToTolUnits) {
                    log.info(`[到达] ${label} 路径点：位置(${fmt(pos.x, 2)}, ${fmt(pos.y, 2)})，距点 ${fmt(dist, 2)} 单位（< ${P.moveToTolUnits}），` +
                        `用时 ${fmt((now - moveStartAt) / 1000)}s，匹配=${f.loc.matched.length} 个链标，ρ=${fmt(shared.rhoEst, 4)}`);
                    break;
                }
                if (dist > 500) {
                    distanceTooFarCount++;
                    if (distanceTooFarCount > 50) {
                        throw makeRetryError(`移动 ${label} 距离过远（${fmt(dist, 1)} 单位），重试 ${distanceTooFarCount} 次仍失败，重试路线`);
                    }
                    if (distanceTooFarCount % 5 === 0) {
                        log.info(`[移动] ${label} 距离过远 ${fmt(dist, 1)} 单位（第 ${distanceTooFarCount} 次），重试`);
                    }
                    await sleep(50);
                    continue;
                }

                // ---- 卡死检测（非 climb 模式；BGI：每 1000ms 采样，与 8 次前比 |dx|+|dy| < 3）----
                if (moveMode !== "climb" && now - lastPositionRecord > TR.detectWindowMs) {
                    lastPositionRecord = now;
                    prevPositions.push({ x: pos.x, y: pos.y });
                    if (prevPositions.length > TR.detectHistory) {
                        const latest = prevPositions[prevPositions.length - 1];
                        const old = prevPositions[prevPositions.length - TR.detectHistory];
                        const moved = Math.abs(latest.x - old.x) + Math.abs(latest.y - old.y);
                        if (moved < TR.stuckMoveUnits) {
                            shared.inTrap++;
                            log.warn(`[脱困] ${label} 疑似卡死：${TR.detectHistory} 次采样间位移 ${fmt(moved, 2)} 单位（< ${TR.stuckMoveUnits}），累计卡死 ${shared.inTrap} 次`);
                            if (shared.inTrap > TR.maxInTrap) {
                                throw makeRetryError(`此路线出现 ${shared.inTrap} 次卡死（> ${TR.maxInTrap}），重试路线或放弃此路线`);
                            }
                            wKeyUp();
                            rightUp();
                            await trapEscapeRotateAndMove(shared);
                            await trapEscapeMoveTo(shared, target, moveMode);
                            wKeyDown();
                            log.info("[脱困] 卡死脱离结束，重新朝目标前进");
                            continue;
                        }
                    }
                }

                // ---- 旋转视角（BGI RotateToApproach：按剩余偏角比例转向）----
                // v6.1.1：距目标 < moveNoSteerDistUnits 时不再转向，保持直行进入 <4 容差圈，避免在目标旁绕圈
                bearing = bearingToPoint(pos, target);
                let diff = 0;
                if (cam !== null && cam !== undefined) {
                    diff = normDeg(bearing - cam);
                    if (dist >= P.moveNoSteerDistUnits) {
                        const steerPx = computeSteerPx(diff, shared, false);
                        if (steerPx !== 0) {
                            moveMouseBy(steerPx, 0);
                            invalidateCameraCache(shared);
                            shared.pendingCam = { cam: cam, px: steerPx };
                        }
                    }
                }

                // ---- 大偏角兜底：运行 >2s 且 ≥5 帧；|diff|>5° 连续≥3帧且持续>2s → 松W站定转到2°再按W ----
                const elapsed = now - moveStartAt;
                if (elapsed > C.bigDeviationMs && num >= 5) {
                    if (Math.abs(diff) > C.bigDeviationDeg) {
                        if (beyondStartAt === 0) beyondStartAt = now;
                        beyondFrames++;
                    } else {
                        beyondFrames = 0;
                        beyondStartAt = 0;
                    }
                    if (beyondFrames >= C.bigDeviationFrames && now - beyondStartAt > C.bigDeviationMs) {
                        wKeyUp();
                        log.info(`[调整] ${label} 偏角 ${fmt(diff, 1)}° 连续 ${beyondFrames} 帧 / ${fmt((now - beyondStartAt) / 1000)}s，松 W 站定转向`);
                        await faceToBearing(bearing, shared, `大偏角调整${label}`, C.alignTolDeg);
                        beyondFrames = 0;
                        beyondStartAt = 0;
                        wKeyDown();
                    }
                }

                // ---- 移动状态（右下角 Space/X 图标；上面定位帧同一帧里已识别为 motion）----
                if (motion !== lastMotion) {
                    if (lastMotion !== "" && MO.logChanges) log.info(`[状态] ${label} 移动状态 ${lastMotion} → ${motion}`);
                    lastMotion = motion;
                }

                // ---- 攀爬辅助：Space+X 同时出现 → 每 climb.spaceIntervalMs 按一次 Space ----
                if (motion === "climb" && now - lastSpaceAt >= CL.spaceIntervalMs) {
                    lastSpaceAt = now;
                    keyPress("SPACE");
                    if (now - lastClimbLogAt >= CL.logIntervalMs) {
                        lastClimbLogAt = now;
                        log.info(`[攀爬] ${label} 检测到右下角 Space+X 图标，按 Space 辅助爬墙`);
                    }
                }

                // ---- 按 MoveMode 分支（照 BGI）----
                if (moveMode === "fly") {
                    if (motion !== "fly") {
                        keyPress("SPACE");
                        await sleep(200);
                    }
                    await sleep(100);
                    continue;
                }
                if (moveMode === "jump") {
                    keyPress("SPACE");
                    await sleep(200);
                    continue;
                }
                if (moveMode === "run") {
                    const wantFast = dist > T.runMinUnits;
                    if (wantFast !== fastMode) {
                        if (fastMode) rightUp();
                        else { rightButtonDown(); rightDown = true; }
                        fastMode = !fastMode;
                    }
                } else if (moveMode === "dash") {
                    if (dist > T.dashMinUnits && (fastModeColdTime === 0 || now - fastModeColdTime > T.dashCooldownMs)) {
                        fastModeColdTime = now;
                        rightButtonClick();
                    }
                } else if (moveMode !== "climb") {
                    if (dist > T.autoRunMinUnits && T.autoRunEnabled && (fastModeColdTime === 0 || now - fastModeColdTime > T.autoRunCooldownMs)) {
                        fastModeColdTime = now;
                        rightButtonClick();
                    }
                }

                if (now - lastProgressLogAt >= CONFIG.diagnostics.progressLogMs) {
                    lastProgressLogAt = now;
                    log.info(`[移动] ${label} 位置=(${fmt(pos.x, 2)}, ${fmt(pos.y, 2)}) 剩余=${fmt(dist, 2)} 偏角=${fmt(diff, 1)}° ` +
                        `相机=${cam === null ? "n/a" : fmt(cam, 1) + "°"} 模式=${moveMode} 状态=${motion} 匹配=${f.loc.matched.length}/${f.candidates.length} ρ=${fmt(shared.rhoEst, 4)}`);
                }
                await sleep(T.walkLoopMs);
            }
        } finally {
            wKeyUp();
            rightUp();
        }
    }

    // ---------------------------------------------------------------------
    // 8.5 MoveCloseTo（照 BGI PathExecutor.MoveCloseTo：精确接近目标点）
    // ---------------------------------------------------------------------
    async function moveCloseToTarget(target, shared) {
        const P = CONFIG.pathing;
        const C = CONFIG.camera;
        const label = `#${target.seq}(${target.type || "target"})`;
        log.info(`[精确] ${label} 进入精确接近：每步先对准 ≤${C.alignTolDeg}°（目标方位 EMA 平滑，偏角连续 >${P.closeToFaceTolDeg}° 才转）` +
            `再点按 W ${P.closeToPressMs}ms、停 ${P.closeToPauseMs}ms，< ${P.closeToTolUnits} 单位停，最多 ${P.closeToMaxSteps} 步`);
        let steps = 0;
        let smoothBearing = null;
        let devFrames = 0;
        const closeStartAt = Date.now();
        try {
            while (true) {
                steps++;
                if (steps > P.closeToMaxSteps) {
                    log.warn(`[精确] ${label} 精确接近超时（步数 ${steps - 1} > ${P.closeToMaxSteps}）`);
                    break;
                }
                const tStep = Date.now();
                const f = await waitForPosition(shared, `精确接近${label}`);
                const tPos = Date.now();
                const pos = f.P;
                const dist = Math.hypot(target.x - pos.x, target.y - pos.y);
                if (dist < P.closeToTolUnits) {
                    log.info(`[精确] ${label} 已到达：位置(${fmt(pos.x, 2)}, ${fmt(pos.y, 2)})，距点 ${fmt(dist, 2)} 单位（< ${P.closeToTolUnits}），` +
                        `步数 ${steps - 1}，用时 ${fmt((Date.now() - closeStartAt) / 1000)}s`);
                    break;
                }
                // 目标方位：EMA 平滑（近距离 1px 模板量化 + 位置 EMA 噪声会让方位抖 10~30°）
                const rawBearing = bearingToPoint(pos, target);
                if (smoothBearing === null) smoothBearing = rawBearing;
                else smoothBearing = normDeg(smoothBearing + normDeg(rawBearing - smoothBearing) * P.closeToSmoothAlpha);
                const diffNow = (f.cam === null || f.cam === undefined) ? null : normDeg(smoothBearing - f.cam);
                const tFace0 = Date.now();
                let didFace = false;
                // v6.1.1：距目标 < closeToNoSteerDistUnits 时，只有「偏角 > closeToBigDiffDeg 且直行会偏出容差圈（横向偏差 > closeToPassLateralUnits）」才转；
                //         否则继续直行即可进入 <2 容差圈，避免近距方位噪声带着来回摆头
                const nearTarget = dist < P.closeToNoSteerDistUnits;
                let wantSteer;
                if (nearTarget) {
                    const lateral = (diffNow === null) ? Infinity : dist * Math.abs(Math.sin(diffNow * Math.PI / 180));
                    wantSteer = (diffNow !== null && Math.abs(diffNow) > P.closeToBigDiffDeg && lateral > P.closeToPassLateralUnits);
                } else {
                    wantSteer = (diffNow === null || Math.abs(diffNow) > P.closeToFaceTolDeg);
                }
                if (wantSteer) {
                    // 滞回：连续 2 步偏角超阈值才真的转，避免定位噪声导致的单步误转
                    devFrames++;
                    if (diffNow === null || devFrames >= 2) {
                        await faceToBearing(smoothBearing, shared, `精确${label}`, C.alignTolDeg, undefined, f.cam);
                        devFrames = 0;
                        didFace = true;
                    }
                } else {
                    devFrames = 0;
                }
                const faceMs = didFace ? (Date.now() - tFace0) : 0;
                keyDown("W");
                await sleep(P.closeToPressMs);
                keyUp("W");
                if (P.closeToPauseMs > 0) await sleep(P.closeToPauseMs);
                if (P.closeToLogSteps) {
                    log.info(`[精确] ${label} 第 ${steps} 步：距点 ${fmt(dist, 2)} 单位，偏角 ${diffNow === null ? "n/a" : fmt(diffNow, 1) + "°"}` +
                        ` → ${didFace ? "已转向" : (nearTarget ? "近距不转" : "不转")}，定位 ${tPos - tStep}ms，转向 ${faceMs}ms，按键停 ${P.closeToPressMs + P.closeToPauseMs}ms`);
                }
            }
        } finally {
            try { keyUp("W"); } catch (e) { /* ignore */ }
        }
        await sleep(P.closeToEndDelayMs);
    }

    // ---------------------------------------------------------------------
    // 8.6 单个路径点执行（照 BGI Pathing 主循环顺序）
    // ---------------------------------------------------------------------
    async function executeWaypoint(target, shared, ctx) {
        const C = CONFIG.camera;
        const P = CONFIG.pathing;
        const isStatueApproach = target.kind === "statueApproach";
        const isOrientation = target.type === "orientation";

        // 1) BeforeMoveToTarget（log_output 打日志 / up_down_grab_leaf 中键对准）
        await beforeMoveToTarget(target, shared);

        // 2) 方位点只转向；up_down_grab_leaf 不 MoveTo；其余 MoveTo
        if (isOrientation) {
            const f = await waitForPosition(shared, `方位点#${target.seq}`);
            const bearing = bearingToPoint(f.P, target);
            log.info(`[路径点] #${target.seq}(orientation) 仅转向：位置(${fmt(f.P.x, 2)}, ${fmt(f.P.y, 2)})，方位=${fmt(bearing, 1)}°（容差 ${C.alignTolDeg}°）`);
            await faceToBearing(bearing, shared, `方位点#${target.seq}`, C.alignTolDeg, undefined, f.cam);
        } else if (target.action !== "up_down_grab_leaf") {
            await moveToTarget(target, shared);
            await diagArrival(`路径点#${target.seq}(${target.kind})`, target, shared.ps, shared);
        }

        // 神像接近点：转向神像后直行 + OCR 停止（路径终点）
        if (isStatueApproach) {
            const f = await waitForPosition(shared, `神像接近点#${target.seq}`);
            const st = shared.statue || target;
            const sdx = st.x - f.P.x, sdy = st.y - f.P.y;
            const sDist = Math.hypot(sdx, sdy);
            const sBearing = bearingToPoint(f.P, st);
            log.info(`[神像] 到达接近点，距神像约 ${fmt(sDist, 2)} 单位，对准方位 ${fmt(sBearing, 1)}° 后直行`);
            await faceToBearing(sBearing, shared, "神像直行", C.alignTolDeg, 4000, f.cam);
            const walkRes = await straightWalkToStatue(`终点#${target.seq}`, ctx.stopKeyword, shared, ctx.pressFOnStop === true);
            if (walkRes === "statue") return { result: "statue" };
            if (walkRes === "notfound") return { result: "statueNotFound" };
            if (walkRes === "near") return { result: "statue", near: true };
            throw new Error(`神像直行超时，未识别到「${ctx.stopKeyword}」`);
        }

        // 3) BeforeMoveCloseToTarget：fly + stop_flying → 下落攻击
        if (normalizeMoveMode(target.moveMode) === "fly" && target.action === "stop_flying") {
            await handleStopFlying(target);
            invalidateCameraCache(shared);
        }

        // 4) IsTargetPoint → MoveCloseTo
        if (isTargetPoint(target)) {
            await moveCloseToTarget(target, shared);
            await diagArrival(`精确到达#${target.seq}(${target.type})`, target, shared.ps, shared);
        }

        // 5) AfterMoveToTarget：BGI 白名单动作；重试跳过动作时仍执行 combat_script
        const action = String(target.action || "");
        if (AFTER_ACTION_NAMES.indexOf(action) !== -1 && (!ctx.skipOther || action === "combat_script")) {
            await executeAction(target, shared);
            invalidateCameraCache(shared);
            // 动作后位置可能变化：下一帧强制全局重定位重新捕获
            if (CONFIG.track.forceGlobalAfterAction) shared.forceGlobal = true;
            await sleep(P.afterActionDelayMs);
        }
        return null;
    }

    // =====================================================================
    // 9. 主流程：建标 → 校准 → 按路径点顺序执行（MoveTo → 精确接近 → 动作）
    // =====================================================================
    async function walkRoute(route, options) {
        const CH = CONFIG.chain;
        const C = CONFIG.camera;
        const P = CONFIG.pathing;
        const T = CONFIG.track;
        const S = CONFIG.statue;
        const MM = CONFIG.minimap;
        const stopMode = (route.stop && route.stop.mode) === "arrive" ? "arrive" : "ocr";
        const stopKeyword = (route.stop && route.stop.keyword) || S.keyword;
        const pressFOnStop = (options && options.pressFOnStop !== undefined)
            ? (options.pressFOnStop === true)
            : (S.pressFOnStop === true);
        const anchor = route.anchor;
        const targets = route.targets;

        const PRE = (options && options.preSteps) || CONFIG.chain.preSteps || {};
        const shared = {
            anchor: anchor,
            pins: route.pins,
            rhoEst: CH.rhoInit,
            kScale: 1.0,                 // v6.5.0：小地图比例倍数（pxPerUnit × kScale = 实际 px/单位；城市≈3）
            lastScaleLogAt: 0,
            facing: "fixed",
            mouseSign: 1,
            degPerPx: C.degPerPxInit,
            degPerPxCalib: C.degPerPxInit,
            degLogged: C.degPerPxInit,
            statue: route.statue,
            ps: null,
            lastSeenAt: Date.now(),
            lastGlobalLogAt: 0,
            pendingCam: null,
            camCacheCam: null,
            camValid: false,
            inTrap: 0,
            forceGlobal: false,
            lastGlobalAttemptAt: 0,
            trapState: null,
            team: null,
            activeRole: null,
        };

        log.info(`[路线] 链式路标：锚点(${fmt(anchor.x, 2)}, ${fmt(anchor.y, 2)})，路径点 ${targets.length} 个，链标 ${route.pins.length} 个，` +
            `来源 ${route.source || ""}，结束方式=${stopMode === "ocr" ? "末段直行 + OCR「" + stopKeyword + "」" : "到达最后一个路径点即结束"}` +
            (stopMode === "ocr" ? `（OCR 命中后按 F=${pressFOnStop ? "是" : "否"}）` : ""));
        if (route.side) {
            log.info(`[路线] 链标布局：横向侧偏 ${fmt(route.side.offsetUnits, 1)} 单位（默认${route.side.defaultSide === "left" ? "左" : "右"}侧，避开中心角色箭头）` +
                `${route.side.flipped ? "，弯道/边界自动翻侧 " + route.side.flipped + " 个" : ""}${route.side.skipped ? "，跳过 " + route.side.skipped + " 个" : ""}`);
        }
        log.info(`[路线] 路径点顺序：${targets.map(function (t) {
            const bits = [t.kind];
            if (t.type && t.type !== t.kind) bits.push("type=" + t.type);
            if (t.moveMode && t.moveMode !== "walk") bits.push(t.moveMode);
            if (t.action) bits.push("action=" + t.action);
            return `#${t.seq}(${bits.join(",")})`;
        }).join(" → ")}`);

        // ---- 9.0 v6.5.0：可选前置流程（默认关闭，接口 options.preSteps）----
        if (PRE.teleportToAnchor === true) {
            log.info("[前置] teleportToAnchor=true → 先按路线首点自动选择最近传送锚点并传送（纯 UI 坐标推算，不依赖大地图整图识别）");
            await teleportToNearestAnchor(anchor);
        }
        let fixedFacingOverride = null;
        if (PRE.forceFixedFacing === true) {
            fixedFacingOverride = "fixed";
            log.warn("[前置] 风险提示：forceFixedFacing=true → 跳过小地图朝向自动判定，强制按「固定地图方向」处理；" +
                "仅当游戏内小地图方向本身设为固定方向时正确，否则定位方向会错。");
        } else {
            log.info("[前置] 可选流程（强制固定朝向 / 清空全部旧标记 / 自动传送锚点）默认关闭（options.preSteps）");
        }
        if (PRE.deleteAllPins === true) {
            await deleteAllCustomPins("前置清理");
        }

        // ---- 9.1 开图 → 清旧标 + 建全部链标 → 关图 ----
        const zoom = await openBigMapMax();
        const buildScale = bigMapScale(zoom);
        const mapCenter = { x: anchor.x, y: anchor.y };
        log.info(`[大地图] 缩放等级=${zoom === null ? "未知(按1.0)" : fmt(zoom, 3)}；建标比例=${fmt(buildScale, 3)} px/世界单位` +
            `（scalePxPerUnit=${CONFIG.bigMap.scalePxPerUnit} × 校准=${CONFIG.bigMap.scaleCalibration} ÷ zoom）；地图中心按角色在锚点计算`);
        await buildPinsOnOpenMap(route, mapCenter, buildScale);
        await leaveBigMap();
        await sleep(CONFIG.timing.leaveMapMs);

        // ---- 9.2 相机转向 + 小地图朝向模式校准（不进设置，转动探测）----
        await calibrateCameraAndFacing(shared, fixedFacingOverride);
        shared.lastSeenAt = Date.now();

        // ---- 9.2.1 v6.5.0：起点标定小地图比例（角色在锚点，用图标与链标几何判断是否处于城市放大区域）----
        if (adaptiveEnabled()) {
            let initCands = [];
            const tInit = Date.now();
            while (true) {
                initCands = scanMinimapCandidates();
                if (initCands.length || Date.now() - tInit >= 1500) break;
                await sleep(150);
            }
            if (initCands.length) {
                const camNow = getCameraCached(shared);
                const est = estimateKScaleAtAnchor(shared, initCands, camNow);
                if (est) {
                    shared.kScale = est.kScale;
                    const isNormal = Math.abs(est.kScale - 1.0) < 0.05;
                    log.info(`[比例] 起点标定完成：kScale=${fmt(est.kScale, 3)}（实测候选 ${fmt(est.rawScale, 3)}），` +
                        `k=${fmt(MM.pxPerUnit * est.kScale, 3)}px/单位，${isNormal ? "正常比例（1.0×）" : "非标准比例（约 " + fmt(est.kScale, 2) + " 倍，疑似主城小地图放大）"}`);
                } else {
                    log.warn("[比例] 起点标定未命中任何链标，沿用 kScale=1.0");
                }
            } else {
                log.warn("[比例] 起点标定时小地图未识别到图标，沿用 kScale=1.0");
            }
        }

        log.info(`[执行] 开始：初始位置=锚点(${fmt(anchor.x, 2)}, ${fmt(anchor.y, 2)})，k=${fmt(getKEff(shared), 3)}px/单位（基准 ${fmt(MM.pxPerUnit, 3)} × 比例 ${fmt(getKScale(shared), 3)}），` +
            `小地图模式=${shared.facing === "fixed" ? "固定方向" : "跟随视角"}，初始ρ=${fmt(shared.rhoEst, 3)}`);

        const startAt = Date.now();
        let result = null;
        let skipOther = false;
        let skipUntilIdx = -1;
        let failedIdx = 0;

        for (let attempt = 0; attempt <= P.retryTimes && !result; attempt++) {
            try {
                for (let i = 0; i < targets.length; i++) {
                    if (Date.now() - startAt > T.maxRouteMs) {
                        throw new Error(`整条路线耗时超过上限 ${fmt(T.maxRouteMs / 60000, 0)} 分钟，当前 #${targets[i].seq}`);
                    }
                    if (skipOther && i >= skipUntilIdx) {
                        skipOther = false;
                        log.info(`[重试] 已回到断点路径点 #${targets[i].seq}，恢复正常动作执行`);
                    }
                    failedIdx = i;
                    const target = targets[i];
                    const res = await executeWaypoint(target, shared, { skipOther: skipOther, stopKeyword: stopKeyword, pressFOnStop: pressFOnStop });
                    if (res && (res.result === "statue" || res.result === "statueNotFound")) {
                        result = res;
                        break;
                    }
                }
                if (!result) result = { result: stopMode === "ocr" ? "statue" : "arrived" };
                break;
            } catch (e) {
                await releaseAllInput();
                if (e && e.retry && attempt < P.retryTimes) {
                    log.warn(`[重试] ${e.message}；第 ${attempt + 1}/${P.retryTimes} 次重试整条路线（重试期间跳过动作直到恢复点 #${targets[failedIdx].seq}）`);
                    skipOther = true;
                    skipUntilIdx = failedIdx;
                    continue;
                }
                throw e;
            }
        }
        const routeMs = Date.now() - startAt;
        // ---- 到达指定位置后删除本次创建的链标（v6.2.0）----
        try {
            await cleanupCreatedPinsAfterRoute(route, shared);
        } catch (e) {
            log.warn(`[清理] 收尾清理异常：${e && e.message ? e.message : e}`);
        }
        if (result && result.result === "statueNotFound") {
            log.warn(`[执行] 未成功：到达神像附近后用绕圈法扫掠仍未 OCR 识别到「${stopKeyword}」，用时 ${fmt(routeMs / 1000)}s`);
            logDiagSummary(shared);
            throw new Error(`未成功：到达神像附近后用绕圈法扫掠仍未 OCR 识别到「${stopKeyword}」`);
        }
        if (result && result.result === "statue" && stopMode === "ocr") {
            if (result.near) {
                log.info(`[执行] 已到达神像坐标附近（OCR 未命中「${stopKeyword}」），按完成处理，用时 ${fmt(routeMs / 1000)}s`);
            } else {
                log.info(`[执行] OCR 命中「${stopKeyword}」，全部完成，用时 ${fmt(routeMs / 1000)}s`);
            }
        } else {
            log.info(`[执行] 路线完成（${result ? result.result : "unknown"}），用时 ${fmt(routeMs / 1000)}s`);
        }
        logDiagSummary(shared);
        return result || { result: "done" };
    }

    // =====================================================================
    // 9.4 v6.3.3 批量删除用：OCR 点击文字 + 长按勾选
    // =====================================================================
    /** 点击前固定等待 preClickWaitMs（v6.4.0 起为 200ms），再执行 click */
    async function clickPaced(x, y, label) {
        const BD = CONFIG.bigMap.batchDelete || {};
        const wait = BD.preClickWaitMs || 0;
        if (wait > 0) {
            log.info(`[点击等待]${label ? " " + label : ""} 先等 ${wait}ms，然后点击(${x}, ${y})`);
            await sleep(wait);
        }
        click(x, y);
    }
    /**
     * 全屏 OCR 找包含 keyword 的文字，返回中心坐标（找不到返回 null）
     * v6.3.6：原实现返回第一个包含 keyword 的结果，会把说明文字（如「选择想要删除的标记类型」）
     *   当成「删除」按钮点错位置。现在收集全部候选，优先「完全等于 keyword」，其次文字最短（按钮通常最短）。
     */
    function findOcrTextOnScreen(keyword) {
        let screen = null;
        try {
            screen = captureGameRegion();
            const resList = screen.findMulti(RecognitionObject.ocrThis);
            const n = resList ? (resList.count !== undefined ? resList.count : resList.length) : 0;
            const kw = keyword.replace(/\s+/g, "");
            const cands = [];
            for (let i = 0; i < n; i++) {
                const r = resList[i];
                const text = String((r && r.text) || "");
                const norm = text.replace(/\s+/g, "");
                if (norm.indexOf(kw) === -1) continue;
                const w = Number(r.width || r.w || 0);
                const h = Number(r.height || r.h || r.Height || 0);
                cands.push({
                    cx: Math.round(Number(r.x || 0) + w / 2),
                    cy: Math.round(Number(r.y || 0) + h / 2),
                    text: text, x: r.x, y: r.y, w: w, h: h,
                    exact: norm === kw,
                    len: norm.length,
                });
            }
            if (!cands.length) return null;
            for (let i = 0; i < cands.length; i++) {
                log.info(`[OCR点击] 候选「${keyword}」：文本「${cands[i].text}」(${cands[i].x},${cands[i].y},${cands[i].w},${cands[i].h}) 完全匹配=${cands[i].exact}`);
            }
            cands.sort(function (a, b) {
                if (a.exact !== b.exact) return a.exact ? -1 : 1;
                if (a.len !== b.len) return a.len - b.len;
                return a.w - b.w;
            });
            const best = cands[0];
            log.info(`[OCR点击] 选中「${keyword}」→ 「${best.text}」中心(${best.cx}, ${best.cy})`);
            return best;
        } catch (e) {
            log.warn(`[OCR点击] 识别「${keyword}」异常：${e && e.message ? e.message : e}`);
            return null;
        } finally {
            try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
    }

    /** OCR 找到文字并点击中心（找不到返回 false） */
    async function ocrClickText(keyword, label) {
        const hit = findOcrTextOnScreen(keyword);
        if (!hit) {
            log.warn(`[OCR点击] 未识别到「${keyword}」${label ? "（" + label + "）" : ""}`);
            return false;
        }
        log.info(`[OCR点击] 找到「${keyword}」${label ? "（" + label + "）" : ""}：文本「${hit.text}」区域(${hit.x},${hit.y},${hit.w},${hit.h}) → 点击(${hit.cx}, ${hit.cy})`);
        await clickPaced(hit.cx, hit.cy, `OCR「${label || keyword}」`);
        return true;
    }

    /** 把鼠标移到 (x,y) 后按住左键 holdMs 再松开（Genshin 批量勾选必须长按才能选中） */
    async function longPressAt(x, y, holdMs, label) {
        const BD = CONFIG.bigMap.batchDelete;
        log.info(`[批量删除] 长按勾选${label ? " " + label : ""} (${x}, ${y})，按住 ${holdMs}ms`);
        if ((BD.preClickWaitMs || 0) > 0) {
            log.info(`[点击等待] 长按${label ? " " + label : ""} 先等 ${BD.preClickWaitMs}ms，再移到 (${x}, ${y}) 按住 ${holdMs}ms`);
            await sleep(BD.preClickWaitMs);
        }
        await moveMouseTo(x, y);
        await sleep(BD.selectMoveSettleMs || 120);
        leftButtonDown();
        await sleep(holdMs);
        leftButtonUp();
    }

    /** 批量模式要长按勾选的位置列表：x = startX + stepX*i, y = y, i=0..count-1 */
    function getBatchSelectTargets() {
        const G = CONFIG.bigMap.batchDelete.selectPinGrid || { startX: 435, stepX: 165, count: 7, y: 920 };
        if (Array.isArray(G)) return G.map(function (p) { return { x: p[0], y: p[1] }; });
        const list = [];
        for (let i = 0; i < (G.count || 0); i++) {
            list.push({ x: Math.round(G.startX + G.stepX * i), y: G.y });
        }
        return list;
    }

    // =====================================================================
    // 9.5 v6.7.0 前置流程：根据路线首点自动选择最近传送锚点并传送
    //   思路（用户方案）：不依赖大地图整图识别（未点亮/纯黑大地图不可用），
    //   用「右下角选地区 → 地图跳到该地区固定中心坐标 → 按比例公式拖动地图 → 放大显示锚点图标 → 模板匹配最靠近中心的锚点」。
    //   地区固定中心坐标、图标缩放显示阈值（4.4）、拖动像素公式（2.361/zoom）均取自 BGI 源码。
    // =====================================================================
    function normalizeAreaName(s) {
        return String(s || "")
            .replace(/\s+/g, "")
            .replace(/[\"“”'‘’「」]/g, "")
            .replace(/徳/g, "德")
            .replace(/娜塔/g, "纳塔")
            .replace(/須/g, "须")
            .replace(/彌/g, "弥");
    }

    function loadTeleportAnchors() {
        if (teleportAnchorsCache) return teleportAnchorsCache;
        const T = CONFIG.teleport;
        const raw = readJsonFile(T.anchorsFile, "传送锚点表");
        if (!raw || !Array.isArray(raw.points)) throw new Error(`[传送] 锚点表格式错误：${T.anchorsFile}`);
        teleportAnchorsCache = raw;
        return raw;
    }

    /** 按路线首点坐标找最近的自定义传送点（锚点 W / 七天神像 G / 秘境 D，均带图标模板） */
    function findNearestTeleportAnchor(anchor) {
        const data = loadTeleportAnchors();
        const T = CONFIG.teleport;
        const pts = data.points;
        const allowDomain = T.includeDomains !== false;
        let best = null, bestD2 = Infinity;
        for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            if (p[2] === "D" && !allowDomain) continue;
            const dx = p[0] - anchor.x, dy = p[1] - anchor.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) { bestD2 = d2; best = p; }
        }
        if (!best) throw new Error("[传送] 锚点表为空");
        const typeLabel = teleportTypeLabel(best[2]);
        const nameStr = best[4] && best[4] !== typeLabel ? `「${best[4]}」` : "";
        log.info(`[传送] 首点(${fmt(anchor.x, 2)}, ${fmt(anchor.y, 2)}) → 最近${typeLabel}${nameStr}(${fmt(best[0], 2)}, ${fmt(best[1], 2)})，` +
            `国家=${best[3]}，距离 ${fmt(Math.sqrt(bestD2), 1)} 单位`);
        return { x: best[0], y: best[1], type: best[2], country: best[3], name: best[4] || "" };
    }

    /** 传送点类型代码 → 中文名（W=传送锚点 G=七天神像 D=秘境） */
    function teleportTypeLabel(typeCode) {
        if (typeCode === "G") return "七天神像";
        if (typeCode === "D") return "秘境";
        return "传送锚点";
    }

    /** 全屏 OCR，返回指定矩形区域内（按 OCR 中心判断）的全部文字候选 */
    function readOcrItemsInRect(rect) {
        let screen = null;
        try {
            screen = captureGameRegion();
            const list = screen.findMulti(RecognitionObject.ocrThis);
            const n = listCount(list);
            const out = [];
            for (let i = 0; i < n; i++) {
                const r = list[i];
                const text = String((r && r.text) || "");
                if (!text) continue;
                const w = Number(r.width || r.w || 0);
                const h = Number(r.height || r.h || r.Height || 0);
                const x = Number(r.x || 0), y = Number(r.y || 0);
                const cx = x + w / 2, cy = y + h / 2;
                if (rect && (cx < rect[0] || cx > rect[0] + rect[2] || cy < rect[1] || cy > rect[1] + rect[3])) continue;
                out.push({ text: text, norm: normalizeAreaName(text), x: x, y: y, w: w, h: h, cx: Math.round(cx), cy: Math.round(cy) });
            }
            return out;
        } catch (e) {
            log.warn(`[传送] 地区列表 OCR 异常：${e && e.message ? e.message : e}`);
            return [];
        } finally {
            try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
    }

    /** 打开右下角地区列表并点击目标国家（照 BGI TpTask.TrySwitchArea：点 (W-160,H-60) → OCR 右侧列表 → 取 Y 最大候选点击） */
    async function selectAreaOnOpenMap(country) {
        const T = CONFIG.teleport;
        const btn = T.areaButton || [1760, 1020];
        log.info(`[传送] 打开地区列表：点击右下角 (${btn[0]}, ${btn[1]}) → 选择「${country}」`);
        await clickPaced(btn[0], btn[1], "地区选择按钮");
        await sleep(T.areaOpenWaitMs || 700);
        const want = normalizeAreaName(country);
        const rect = T.areaListOcr || [1250, 100, 660, 930];
        const maxTries = T.areaOcrMaxTries || 8;
        const interval = T.areaOcrIntervalMs || 140;
        let chosen = null;
        for (let i = 0; i < maxTries && !chosen; i++) {
            const items = readOcrItemsInRect(rect);
            // 列表项本身就是国家名的精确文字；地图上的地名（如「蒙德城」）即使漏进区域也不参与：
            // 完全匹配优先，只有完全没有完全匹配时才接受「OCR 漏字」型模糊（候选必须是国家名的子串，不接受多字）
            const exact = [], fuzzy = [];
            for (let j = 0; j < items.length; j++) {
                const it = items[j];
                const norm = it.norm;
                if (!norm) continue;
                if (norm === want) exact.push(it);
                else if (want.length >= 3 && norm.length >= 2 && want.indexOf(norm) !== -1) fuzzy.push(it);
            }
            const cands = exact.length ? exact : fuzzy;
            if (cands.length) {
                cands.sort(function (a, b) { return b.cy - a.cy; });
                chosen = cands[0];
                log.info(`[传送] 地区 OCR 候选（${exact.length ? "完全匹配" : "模糊匹配"}）：${cands.slice(0, 5).map(function (c) { return `「${c.text}」(${c.x},${c.y},${c.w},${c.h})`; }).join(" ")}`);
                break;
            }
            if (i === maxTries - 1) {
                log.warn(`[传送] 地区 OCR 未匹配「${country}」，本轮识别：${items.slice(0, 12).map(function (c) { return `「${c.text}」`; }).join(" ")}`);
            }
            await sleep(interval);
        }
        if (!chosen) throw new Error(`[传送] 地区列表里没有识别到「${country}」`);
        log.info(`[传送] 点击地区「${chosen.text}」中心(${chosen.cx}, ${chosen.cy})`);
        await clickPaced(chosen.cx, chosen.cy, `地区「${chosen.text}」`);
        await sleep(T.areaSelectWaitMs || 1400);
        return chosen;
    }

    async function setBigMapZoomSafe(target, label) {
        const T = CONFIG.teleport;
        let ok = false;
        try {
            await genshin.setBigMapZoomLevel(target);
            ok = true;
        } catch (e) {
            log.warn(`[传送] setBigMapZoomLevel(${fmt(target, 2)}) 失败：${e && e.message ? e.message : e}`);
        }
        await sleep(T.zoomSettleMs || 500);
        let z = readBigMapZoomSafe();
        if (z === null && ok) z = target;
        log.info(`[传送] 缩放${label ? "（" + label + "）" : ""}：目标=${fmt(target, 2)}，实际=${z === null ? "未知" : fmt(z, 2)}`);
        return z;
    }

    /** 生成一次拖动的步进序列：前 42% 线性快拖、其余缓出（照 BGI MapDrag 分配思路），步进之和精确等于 (dx, dy) */
    function buildDragSteps(dx, dy, n) {
        const steps = Math.max(2, n);
        const weights = [];
        const fast = Math.max(1, Math.min(steps, Math.ceil(steps * 0.42)));
        for (let i = 0; i < fast; i++) weights.push(1);
        for (let i = fast; i < steps; i++) {
            const t = (steps - fast) > 1 ? (i - fast) / (steps - fast - 1) : 1;
            weights.push(0.2 + 0.8 * Math.cos(t * Math.PI / 2));
        }
        let totalW = 0;
        for (let i = 0; i < weights.length; i++) totalW += weights[i];
        const out = [];
        let cum = 0, prevX = 0, prevY = 0;
        for (let i = 0; i < steps; i++) {
            cum += weights[i];
            const fx = i === steps - 1 ? dx : Math.round(dx * cum / totalW);
            const fy = i === steps - 1 ? dy : Math.round(dy * cum / totalW);
            out.push({ x: fx - prevX, y: fy - prevY });
            prevX = fx; prevY = fy;
        }
        // v6.7.3：尾部舍入常只剩 0~2px，游戏基本不响应，合并进前一步（总和仍精确等于 dx,dy）
        while (out.length > 2 && Math.hypot(out[out.length - 1].x, out[out.length - 1].y) < 3) {
            const tail = out.pop();
            out[out.length - 1].x += tail.x;
            out[out.length - 1].y += tail.y;
        }
        return out;
    }

    /** v6.7.4：检测屏幕上可点击的地图图标框（锚点/神像/秘境模板 + 大地图自定义标记），用于拖动起点避让 */
    function detectMapIconRects() {
        const T = CONFIG.teleport;
        if (T.dragAvoidIcons === false) return [];
        const recs = [
            teleportWaypointRecognition,
            teleportStatueRecognition,
            teleportDomainRecognition,
            teleportDomain2Recognition,
            mapPinRecognition,
        ];
        const out = [];
        let screen = null;
        try {
            screen = captureGameRegion();
            for (let k = 0; k < recs.length; k++) {
                const rec = recs[k];
                if (!rec) continue;
                let matches = null;
                try { matches = screen.findMulti(rec); } catch (e1) { continue; }
                const n = listCount(matches);
                for (let i = 0; i < n; i++) {
                    const m = getSize(matches[i]);
                    if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || !Number.isFinite(m.w) || !Number.isFinite(m.h)) continue;
                    out.push({ x: m.x, y: m.y, w: m.w, h: m.h });
                }
            }
        } catch (e) {
            log.warn(`[传送] 检测地图图标框失败（跳过起点避让）：${e && e.message ? e.message : e}`);
        } finally {
            try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
        return out;
    }

    function pointInAnyIconRect(px, py, rects, pad) {
        for (let i = 0; i < rects.length; i++) {
            const r = rects[i];
            if (px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad) return true;
        }
        return false;
    }

    /** 起点与终点都在安全区内、且都不压在图标热区上 */
    function isDragStartClear(px, py, dx, dy, bounds, rects, pad) {
        if (px < bounds.minX || px > bounds.maxX || py < bounds.minY || py > bounds.maxY) return false;
        if (pointInAnyIconRect(px, py, rects, pad)) return false;
        if (pointInAnyIconRect(px + dx, py + dy, rects, pad)) return false;
        return true;
    }

    /** v6.7.4：拖动起点避让——起点压在图标上会变成「选中图标」导致拖不动；以原起点为圆心按圈找最近的干净起点（位移不变） */
    function pickSafeDragStart(prefX, prefY, dx, dy, bounds, rects, pad, step, maxShift) {
        if (!rects || !rects.length) return { x: prefX, y: prefY, shifted: false, clear: true };
        if (isDragStartClear(prefX, prefY, dx, dy, bounds, rects, pad)) return { x: prefX, y: prefY, shifted: false, clear: true };
        const stepPx = Math.max(2, step || 8);
        const maxR = Math.max(stepPx, maxShift || 240);
        for (let r = stepPx; r <= maxR; r += stepPx) {
            for (let i = 0; i < 24; i++) {
                const a = (i * 15) * Math.PI / 180;
                const cx = Math.round(prefX + r * Math.cos(a));
                const cy = Math.round(prefY + r * Math.sin(a));
                if (isDragStartClear(cx, cy, dx, dy, bounds, rects, pad)) return { x: cx, y: cy, shifted: true, clear: true };
            }
        }
        return { x: prefX, y: prefY, shifted: false, clear: false };
    }

    /** 按住左键分步平滑拖动地图（屏幕像素位移 = 鼠标位移）；总位移超出安全区则自动拆成多次拖动
     *  opts.fine=true（v6.7.3）：精细模式 —— 每步 ≤ fineStepPx、步间 fineStepDelayMs、按下/松手前后停顿更长、步数不强制下限 5
     *  v6.7.4：每次拖动前检测屏幕图标（锚点/神像/秘境/自定义标记），起点/终点若压在图标热区则平移避让（位移不变） */
    async function dragMapBy(totalDx, totalDy, opts) {
        const T = CONFIG.teleport;
        const O = opts || {};
        const fine = O.fine === true;
        const area = T.dragSafeArea || [440, 130, 1740, 950];
        const scx = (T.screenCenter || [962, 542])[0], scy = (T.screenCenter || [962, 542])[1];
        const stopPx = T.dragStopThresholdPx || 6;
        const stepPx = fine ? (T.fineStepPx || 6) : (T.dragStepPxPerStep || 48);
        const stepDelayMs = fine ? (T.fineStepDelayMs || 32) : (T.dragStepDelayMs || 16);
        const pressDelayMs = fine ? (T.finePressDelayMs || 90) : (T.dragPressDelayMs || 60);
        const holdMs = fine ? (T.fineHoldMs || 120) : 70;
        const avoidPad = Number(T.dragAvoidPaddingPx) >= 0 ? Number(T.dragAvoidPaddingPx) : 10;
        const avoidStep = T.dragAvoidStepPx || 8;
        const avoidMax = T.dragAvoidMaxShiftPx || 240;
        let remX = totalDx, remY = totalDy;
        let iter = 0;
        while (Math.hypot(remX, remY) > stopPx && iter < (T.dragMaxIterMs || 6)) {
            iter++;
            const spanX = Math.max(1, area[2] - area[0]), spanY = Math.max(1, area[3] - area[1]);
            let sx = clampNum(remX, -spanX, spanX);
            let sy = clampNum(remY, -spanY, spanY);
            const sxi = Math.round(sx), syi = Math.round(sy);
            const startMinX = area[0] + Math.max(0, -sxi), startMaxX = area[2] - Math.max(0, sxi);
            const startMinY = area[1] + Math.max(0, -syi), startMaxY = area[3] - Math.max(0, syi);
            const x0 = Math.round(clampNum(scx - sxi / 2, startMinX, startMaxX));
            const y0 = Math.round(clampNum(scy - syi / 2, startMinY, startMaxY));
            const len = Math.hypot(sxi, syi);
            if (len < 1) break;
            // 起点避让：图标框内按下会被当成点选图标（地图拖不动），在安全区内找最近的干净起点，位移/步数不变
            const obstacles = detectMapIconRects();
            const pick = pickSafeDragStart(x0, y0, sxi, syi,
                { minX: startMinX, maxX: startMaxX, minY: startMinY, maxY: startMaxY },
                obstacles, avoidPad, avoidStep, avoidMax);
            const sx0 = pick.x, sy0 = pick.y;
            const avoidNote = pick.shifted
                ? `（起点避让图标：原(${x0}, ${y0}) → 新(${sx0}, ${sy0})，屏幕图标 ${obstacles.length} 个）`
                : (pick.clear ? "" : `（警告：起点(${x0}, ${y0}) 在图标热区内且 ${avoidMax}px 内无干净起点，仍按原点拖动）`);
            if (!pick.clear) log.warn(`[传送] 拖动 ${iter}：起点(${x0}, ${y0}) 在图标热区内（屏幕图标 ${obstacles.length} 个），${avoidMax}px 内找不到无图标起点，仍按原点拖动（可能被吞）`);
            const stepCount = fine
                ? Math.max(2, Math.min(80, Math.ceil(len / stepPx)))
                : clampNum(Math.ceil(len / stepPx), 5, 60);
            log.info(`[传送] 拖动 ${iter}${fine ? "（精修小步）" : ""}：起点(${sx0}, ${sy0}) 位移(${sxi}, ${syi})px 步数${stepCount}` +
                `${fine ? `（每步≤${fmt(stepPx, 1)}px / ${Math.round(stepDelayMs)}ms）` : ""}${avoidNote}`);
            const path = buildDragSteps(sxi, syi, stepCount);
            await moveMouseTo(sx0, sy0);
            await sleep(pressDelayMs);
            leftButtonDown();
            try {
                await sleep(pressDelayMs);
                let ax = 0, ay = 0;
                for (let i = 0; i < path.length; i++) {
                    ax += path[i].x; ay += path[i].y;
                    await moveMouseTo(sx0 + ax, sy0 + ay);
                    await sleep(stepDelayMs);
                }
                await sleep(holdMs);
            } finally {
                try { leftButtonUp(); } catch (e) { /* ignore */ }
            }
            remX -= sxi; remY -= syi;
            await sleep(T.dragAfterWaitMs || 350);
        }
        if (Math.hypot(remX, remY) > 1) {
            log.warn(`[传送] 拖动未完全到位，剩余(${fmt(remX, 1)}, ${fmt(remY, 1)})px`);
        }
    }

    /** 在大地图上模板匹配锚点/神像/秘境图标，返回离屏幕中心最近的匹配
     *  prefer（可选，v6.7.3）：{ x, y, gate } 锁定上一轮图标——只在离预测位置 ≤ gate 的候选里挑，没有则退回全体
     *  v6.7.4：typeCode="D" 秘境同时用 Domain/Domain2 两个模板（BGI QuickTeleport 两套秘境图标），同一位置去重取高分 */
    function pickAnchorIconOnScreen(typeCode, prefer) {
        const T = CONFIG.teleport;
        const recs = typeCode === "G"
            ? [teleportStatueRecognition]
            : (typeCode === "D" ? [teleportDomainRecognition, teleportDomain2Recognition] : [teleportWaypointRecognition]);
        const usable = [];
        for (let k = 0; k < recs.length; k++) if (recs[k]) usable.push(recs[k]);
        if (!usable.length) throw new Error(`[传送] ${teleportTypeLabel(typeCode)}图标模板未加载`);
        const typeLabel = teleportTypeLabel(typeCode);
        const center = T.screenCenter || [962, 542];
        let screen = null;
        try {
            screen = captureGameRegion();
            const cands = [];
            for (let k = 0; k < usable.length; k++) {
                const matches = screen.findMulti(usable[k]);
                const n = listCount(matches);
                for (let i = 0; i < n; i++) {
                    const m = getSize(matches[i]);
                    if (!Number.isFinite(m.x) || !Number.isFinite(m.w) || !Number.isFinite(m.y) || !Number.isFinite(m.h)) continue;
                    const px = m.x + m.w / 2, py = m.y + m.h / 2;
                    const score = Number(m.score) || 0;
                    // 两个模板匹配到同一图标时去重，保留得分更高者
                    let dup = -1;
                    for (let j = 0; j < cands.length; j++) {
                        if (Math.abs(cands[j].x - px) <= 8 && Math.abs(cands[j].y - py) <= 8) { dup = j; break; }
                    }
                    if (dup >= 0) {
                        if (score > cands[dup].score) cands[dup] = { x: px, y: py, w: m.w, h: m.h, score: score, dist: cands[dup].dist };
                        continue;
                    }
                    cands.push({ x: px, y: py, w: m.w, h: m.h, score: score, dist: Math.hypot(px - center[0], py - center[1]) });
                }
            }
            let pool = cands;
            if (prefer && isFiniteNumber(prefer.x) && isFiniteNumber(prefer.y)) {
                const gate = Number(prefer.gate) > 0 ? Number(prefer.gate) : 80;
                const near = [];
                for (let i = 0; i < cands.length; i++) {
                    if (Math.hypot(cands[i].x - prefer.x, cands[i].y - prefer.y) <= gate) near.push(cands[i]);
                }
                if (near.length) pool = near;
            }
            pool.sort(function (a, b) { return a.dist - b.dist; });
            const top = pool.slice(0, 5).map(function (c) {
                return `(${Math.round(c.x)},${Math.round(c.y)}) 距中心${fmt(c.dist, 1)}px 分${fmtScore(c.score)}`;
            }).join("; ");
            log.info(`[传送] ${typeLabel}图标匹配 ${cands.length} 个${prefer ? `（锁定候选 ${pool.length} 个）` : ""}${pool.length ? "：" + top : ""}`);
            return pool.length ? pool[0] : null;
        } finally {
            try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
    }

    /** 判定是否已回到主界面：左上角派蒙图标模板匹配（模板不可用时返回 null，由调用方走坐标探测） */
    function isMainUiByIcon() {
        if (!mainUiPaimonRecognition) return null;
        const T = CONFIG.teleport;
        const roi = T.mainUiRoi || [0, 0, 640, 384];
        let screen = null, crop = null;
        try {
            screen = captureGameRegion();
            crop = screen.deriveCrop(roi[0], roi[1], roi[2], roi[3]);
            return listCount(crop.findMulti(mainUiPaimonRecognition)) > 0;
        } catch (e) {
            return false;
        } finally {
            try { if (crop) crop.dispose(); } catch (e) { /* ignore */ }
            try { if (screen) screen.dispose(); } catch (e) { /* ignore */ }
        }
    }

    async function probeMainUiByPosition() {
        if (typeof genshin.getPositionFromMap !== "function") return false;
        try {
            let p;
            try { p = await genshin.getPositionFromMap("Teyvat", 0); }
            catch (e1) {
                try { p = await genshin.getPositionFromMap("Teyvat"); }
                catch (e2) { p = await genshin.getPositionFromMap(); }
            }
            const x = Number(p && (p.x !== undefined ? p.x : p.X));
            const y = Number(p && (p.y !== undefined ? p.y : p.Y));
            return isFiniteNumber(x) && isFiniteNumber(y);
        } catch (e) {
            return false;
        }
    }

    /** 按 F 后等待传送完成：先等传送开始，再轮询主界面（派蒙图标 / getPositionFromMap 兜底），连续 2 次成功才算完成 */
    async function waitForMainUiAfterTeleport() {
        const T = CONFIG.teleport;
        await sleep(T.waitMainUiStartDelayMs || 2200);
        const t0 = Date.now();
        const timeout = T.waitMainUiTimeoutMs || 40000;
        const interval = T.waitMainUiIntervalMs || 500;
        let consecutive = 0;
        while (Date.now() - t0 < timeout) {
            let ok = isMainUiByIcon();
            if (ok === null) ok = await probeMainUiByPosition();
            if (ok) {
                consecutive++;
                if (consecutive >= 2) {
                    log.info(`[传送] 传送完成，已回到主界面（等待 ${fmt((Date.now() - t0 + (T.waitMainUiStartDelayMs || 2200)) / 1000, 1)}s）`);
                    await sleep(T.afterTeleportSettleMs || 1200);
                    return;
                }
            } else {
                consecutive = 0;
            }
            await sleep(interval);
        }
        throw new Error(`[传送] 按 F 后等待回到主界面超时（${fmt(timeout / 1000, 0)}s）`);
    }

    /** 前置流程主入口：按路线首点找最近传送锚点 → 选地区 → 缩放/拖动 → 模板匹配锚点 → 点击 → F 传送 → 等主界面 */
    async function teleportToNearestAnchor(anchor) {
        const T = CONFIG.teleport;
        const info = findNearestTeleportAnchor(anchor);
        const countries = T.countries || {};
        let useCountry = info.country;
        if (!countries[useCountry]) {
            // 锚点表里的国家名不在固定中心表里（如特殊地图）→ 按坐标选最近的国家中心
            let bestC = null, bestD2 = Infinity;
            for (const name in countries) {
                if (!Object.prototype.hasOwnProperty.call(countries, name)) continue;
                const c = countries[name];
                const d2 = (c[0] - anchor.x) * (c[0] - anchor.x) + (c[1] - anchor.y) * (c[1] - anchor.y);
                if (d2 < bestD2) { bestD2 = d2; bestC = name; }
            }
            log.warn(`[传送] 国家「${info.country}」不在固定中心表内，改用最近国家中心「${bestC}」（仍拖到目标锚点坐标）`);
            useCountry = bestC;
        }
        const center = countries[useCountry];
        if (!center) throw new Error("[传送] 没有可用的国家固定中心坐标");

        log.info(`[传送] 开始：目标${teleportTypeLabel(info.type)}${info.name && info.name !== teleportTypeLabel(info.type) ? "「" + info.name + "」" : ""}` +
            `(${fmt(info.x, 2)}, ${fmt(info.y, 2)}) 国家=${useCountry}，该地区固定中心(${center[0]}, ${center[1]})`);

        // 1) 回主界面 → 开大地图
        await genshin.returnMainUi();
        await sleep(300);
        keyPress("M");
        await sleep(CONFIG.timing.openMapMs || 1200);

        // 2) 右下角选地区 → 地图跳到该地区固定中心
        await selectAreaOnOpenMap(useCountry);

        // 3) 缩到最远（视野最大），按比例公式算拖动像素
        let zoom = await setBigMapZoomSafe(T.zoomOutLevel || 6.0, "缩到最远");
        const zUse = (zoom !== null && zoom > 0.5) ? zoom : (T.zoomOutLevel || 6.0);
        const scale = (T.dragScaleFactor || 2.361) * (T.dragScaleCalibration || 0.977) / zUse;
        // 屏幕映射 screen = center − (world − mapCenter)×scale（世界 x 向西增大、y 向北增大，二者在屏幕上都是反向）
        // 照 BGI TpTask.MoveMapToCore：鼠标位移 = +(目标 − 当前中心)×MapScaleFactor/zoom，即鼠标向「目标相对中心的同号方向」拖，
        // 地图内容跟随光标移动，目标就会从左上/右下移向屏幕中心；预测中心 = 当前中心 + 鼠标位移×zoom/系数（同号）。
        const dragDx = (info.x - center[0]) * scale;
        const dragDy = (info.y - center[1]) * scale;
        log.info(`[传送] 推算：zoom=${fmt(zUse, 2)}，比例=${fmt(scale, 3)}px/单位，锚点−中心=(${fmt(info.x - center[0], 1)}, ${fmt(info.y - center[1], 1)}) 单位 → ` +
            `鼠标拖动(${fmt(dragDx, 1)}, ${fmt(dragDy, 1)})px`);
        await dragMapBy(dragDx, dragDy);

        // 4) 放大到传送点图标显示等级（提瓦特 zoom≤4.4 才显示图标）
        await setBigMapZoomSafe(T.displayZoom || 4.4, "放大到图标显示");
        await sleep(300);

        // 5) 模板匹配锚点图标 → 取离屏幕中心最近者点击
        let icon = pickAnchorIconOnScreen(info.type);
        if (!icon) throw new Error(`[传送] 拖动后屏幕中未匹配到${teleportTypeLabel(info.type)}图标（可能拖动未到位、缩放未生效或该点未解锁）`);
        const maxDist = T.iconPickMaxDistPx || 260;
        if (icon.dist > maxDist) {
            throw new Error(`[传送] 最近锚点图标距屏幕中心 ${fmt(icon.dist, 1)}px，超过上限 ${maxDist}px，判定拖动未到位，中止以免误点`);
        }
        // 5.5) 像素反馈精修（v6.7.1）：按实测图标位置把它拖到屏幕中心（像素 1:1，不依赖缩放系数/DPI），消除缩放系数与读数误差
        //      v6.7.3：精修改用「小步慢拖」+ 生效比例检测/补偿重试 + 候选锁定；首轮大拖动参数不变
        const scrC = T.screenCenter || [962, 542];
        const tolPx = T.fineTuneTolerancePx || 18;
        const maxIter = T.fineTuneMaxIter === undefined ? 5 : Math.max(0, Number(T.fineTuneMaxIter));
        const retryMax = T.fineRetryMax === undefined ? 2 : Math.max(0, Number(T.fineRetryMax));
        const compMax = Number(T.fineCompMax) > 1 ? Number(T.fineCompMax) : 2.0;
        const lockRadius = Number(T.fineLockRadiusPx) > 0 ? Number(T.fineLockRadiusPx) : 80;
        let comp = 1.0;
        let retryCount = 0;
        let round = 0;
        while (icon && icon.dist > tolPx && round < maxIter) {
            round++;
            const rawFixX = scrC[0] - icon.x, rawFixY = scrC[1] - icon.y;
            const fixX = Math.round(rawFixX * comp), fixY = Math.round(rawFixY * comp);
            const beforeX = icon.x, beforeY = icon.y;
            log.info(`[传送] 精修 ${round}/${maxIter}：图标(${Math.round(beforeX)}, ${Math.round(beforeY)})距中心 ${fmt(icon.dist, 1)}px → ` +
                `追加小步拖动(${fixX}, ${fixY})px${comp > 1.05 ? `（补偿×${fmt(comp, 2)}）` : ""}`);
            await dragMapBy(fixX, fixY, { fine: true });
            // 预期图标位置 = 拖动前位置 + 本次位移；只在该位置 lockRadius 内找候选，避免拖动被吞时误锁定旁边别的图标
            const predX = beforeX + (rawFixX * comp), predY = beforeY + (rawFixY * comp);
            const icon2 = pickAnchorIconOnScreen(info.type, { x: predX, y: predY, gate: lockRadius });
            if (!icon2) {
                log.warn(`[传送] 精修 ${round} 后未再匹配到图标，停止精修`);
                icon = null;
                break;
            }
            const movedX = icon2.x - beforeX, movedY = icon2.y - beforeY;
            const fixLen = Math.hypot(fixX, fixY) || 1;
            const effect = (movedX * fixX + movedY * fixY) / (fixLen * fixLen); // 1 = 完整生效，0 = 完全没动，负 = 反向
            log.info(`[传送] 精修 ${round} 结果：图标(${Math.round(icon2.x)}, ${Math.round(icon2.y)})距中心 ${fmt(icon2.dist, 1)}px，` +
                `实际移动(${fmt(movedX, 1)}, ${fmt(movedY, 1)})px，生效比例 ${fmt(effect * 100, 0)}%`);
            icon = icon2;
            if (effect < 0.35) {
                retryCount++;
                comp = Math.min(compMax, Math.max(comp * 1.6, 1.4));
                if (retryCount > retryMax) {
                    log.warn(`[传送] 精修拖动连续 ${retryCount} 轮生效不足（被吞），超过重试上限 ${retryMax}，停止精修`);
                    break;
                }
                round--; // 被吞的重试不占精修轮数，下一轮用放大后的位移
                log.warn(`[传送] 精修拖动生效不足（${fmt(effect * 100, 0)}%），下一轮位移补偿×${fmt(comp, 2)}重试（${retryCount}/${retryMax}）`);
            } else if (effect > 0.8) {
                comp = Math.max(1.0, comp * 0.85);
            }
        }
        if (icon && icon.dist > tolPx) {
            log.warn(`[传送] 精修后图标距中心仍有 ${fmt(icon.dist, 1)}px（容差 ${tolPx}px），按最近图标位置点击`);
        }
        if (!icon) throw new Error("[传送] 精修后未匹配到锚点/神像图标，中止");
        log.info(`[传送] 点击${teleportTypeLabel(info.type)}图标中心(${Math.round(icon.x)}, ${Math.round(icon.y)})（距中心 ${fmt(icon.dist, 1)}px）`);
        await moveMouseTo(Math.round(icon.x), Math.round(icon.y));
        await sleep(120);
        await click(Math.round(icon.x), Math.round(icon.y));
        await sleep(T.iconClickWaitMs || 650);

        // 6) 按 F 确认传送 → 等回到主界面
        log.info(`[传送] 按 ${T.confirmKey || "F"} 确认传送`);
        keyPress(T.confirmKey || "F");
        await waitForMainUiAfterTeleport();
        log.info(`[传送] 前置流程完成，继续正常建标/追踪流程`);
        return info;
    }

    // =====================================================================
    // 10. 调用入口
    // =====================================================================
    async function runPathing(pathingFile, options) {
        const route = loadRoute(pathingFile, options);
        return await walkRoute(route, options);
    }

    // =====================================================================
    try {
        minimapPinTemplate = file.ReadImageMatSync(CONFIG.templates.minimapPin);
        minimapPinRecognition = RecognitionObject.TemplateMatch(minimapPinTemplate);
        minimapPinRecognition.threshold = CONFIG.track.matchThreshold;

        mapPinTemplate = file.ReadImageMatSync(CONFIG.templates.mapPin);
        mapPinRecognition = RecognitionObject.TemplateMatch(mapPinTemplate);
        mapPinRecognition.threshold = CONFIG.bigMap.mapPinThreshold;

        try {
            keySpaceTemplate = file.ReadImageMatSync(CONFIG.templates.keySpace);
            keySpaceRecognition = RecognitionObject.TemplateMatch(keySpaceTemplate);
            keySpaceRecognition.threshold = CONFIG.motion.threshold;
            keyXTemplate = file.ReadImageMatSync(CONFIG.templates.keyX);
            keyXRecognition = RecognitionObject.TemplateMatch(keyXTemplate);
            keyXRecognition.threshold = CONFIG.motion.threshold;
        } catch (e) {
            log.error(`[小地图追踪] 加载移动状态图标模板失败（fly/climb 检测将不可用）：${e && e.message ? e.message : e}`);
        }

        // v6.7.0：前置传送用的锚点/神像图标与主界面图标模板（可选前置流程，加载失败仅影响该功能）
        try {
            teleportWaypointTemplate = file.ReadImageMatSync(CONFIG.teleport.templates.waypoint);
            teleportWaypointRecognition = RecognitionObject.TemplateMatch(teleportWaypointTemplate);
            teleportWaypointRecognition.threshold = CONFIG.teleport.templateThreshold;
            teleportStatueTemplate = file.ReadImageMatSync(CONFIG.teleport.templates.statue);
            teleportStatueRecognition = RecognitionObject.TemplateMatch(teleportStatueTemplate);
            teleportStatueRecognition.threshold = CONFIG.teleport.templateThreshold;
            teleportDomainTemplate = file.ReadImageMatSync(CONFIG.teleport.templates.domain);
            teleportDomainRecognition = RecognitionObject.TemplateMatch(teleportDomainTemplate);
            teleportDomainRecognition.threshold = CONFIG.teleport.templateThreshold;
            teleportDomain2Template = file.ReadImageMatSync(CONFIG.teleport.templates.domain2);
            teleportDomain2Recognition = RecognitionObject.TemplateMatch(teleportDomain2Template);
            teleportDomain2Recognition.threshold = CONFIG.teleport.templateThreshold;
        } catch (e) {
            log.error(`[小地图追踪] 加载传送锚点图标模板失败（preSteps.teleportToAnchor 将不可用）：${e && e.message ? e.message : e}`);
        }
        try {
            mainUiPaimonTemplate = file.ReadImageMatSync(CONFIG.teleport.templates.mainUi);
            mainUiPaimonRecognition = RecognitionObject.TemplateMatch(mainUiPaimonTemplate);
            mainUiPaimonRecognition.threshold = CONFIG.teleport.mainUiThreshold;
        } catch (e) {
            log.warn(`[小地图追踪] 加载主界面图标模板失败（将用 getPositionFromMap 探测传送完成）：${e && e.message ? e.message : e}`);
        }

        // ===== 调用入口 =====
        // BGI 路径追踪 JSON 放到本脚本 assets/ 目录下（如 assets/你的路线.json），按需取消下面示例的注释并改文件名。
        //   await runPathing(pathingFile, options)
        //     pathingFile          相对脚本目录路径，如 "assets/你的路线.json"
        //     options.stopMode     "ocr"（默认）：末点=目标位置（七天神像），走到接近点后直行 + OCR stopKeyword 停止；
        //                          "arrive"：末点当普通目的地（按 JSON 的 type 决定 MoveTo / MoveCloseTo），到达即结束
        //     options.stopKeyword  OCR 结束文字（默认 CONFIG.statue.keyword「七天神像」）
        //     options.pressFOnStop OCR 命中后是否按 F 确认（默认取 CONFIG.statue.pressFOnStop=false；传 true 开启）
        //     options.preSteps     可选前置流程（默认全部关闭）：
        //       { teleportToAnchor: true } 开局按路线首点自动找最近传送锚点/七天神像/秘境并传送（纯 UI，纯黑地图可用）
        //       { deleteAllPins: true }    开局先批量删除地图上全部自定义标记（风险：会删掉手动标的其它标记）
        //       { forceFixedFacing: true } 跳过朝向自动判定，强制按固定地图方向（风险：游戏内小地图方向需已是固定方向）
        //   路径点支持 type(path/target/orientation)、move_mode(walk/run/dash/fly/jump/climb)、
        //   action(log_output/stop_flying/fight/combat_script/up_down_grab_leaf)
        //
        // 示例：
         //await runPathing("assets/你的路线.json", { stopMode: "arrive", stopKeyword: "", pressFOnStop: true, preSteps: { teleportToAnchor: true } });
    } catch (err) {
        log.error(`[小地图追踪] 运行失败：${err && err.message ? err.message : err}`);
        throw err;
    } finally {
        try { if (minimapPinTemplate) minimapPinTemplate.dispose(); } catch (e) { /* ignore */ }
        try { if (mapPinTemplate) mapPinTemplate.dispose(); } catch (e) { /* ignore */ }
        try { if (keySpaceTemplate) keySpaceTemplate.dispose(); } catch (e) { /* ignore */ }
        try { if (keyXTemplate) keyXTemplate.dispose(); } catch (e) { /* ignore */ }
        try { if (teleportWaypointTemplate) teleportWaypointTemplate.dispose(); } catch (e) { /* ignore */ }
        try { if (teleportStatueTemplate) teleportStatueTemplate.dispose(); } catch (e) { /* ignore */ }
        try { if (teleportDomainTemplate) teleportDomainTemplate.dispose(); } catch (e) { /* ignore */ }
        try { if (teleportDomain2Template) teleportDomain2Template.dispose(); } catch (e) { /* ignore */ }
        try { if (mainUiPaimonTemplate) mainUiPaimonTemplate.dispose(); } catch (e) { /* ignore */ }
    }
})();
