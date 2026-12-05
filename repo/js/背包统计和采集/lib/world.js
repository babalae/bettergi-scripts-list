/**
 * 世界识别（自己世界 / 别人世界）与房主 UID 读取
 *
 * 判断方式参考本机「带CD管理和目标设定的自动采集」（CD-Aware-AutoGather v2.9.0）：
 *  1. 先用 BGI 自己的联机判断看画面：
 *     - 右侧其他玩家头像旁的 P 图标（AutoFight/P）：有 = 当前世界里还有别的玩家
 *     - 左上角的 1P 标记（AutoFight/OneP）：有 = 自己是房主
 *  2. 只要画面里有别的玩家，就按 F2 打开「多人游戏」菜单确认：
 *     - 右下角按钮是「离开队伍」= 在别人世界
 *     - 否则 = 自己的世界（有人进来 / 自己解散）
 *  3. 在别人世界时，点房主头像 →「查看资料」→ OCR 资料页 UID，
 *     这样每个朋友的世界会自动用各自的房主 UID 记 CD，不需要手动填。
 *
 * CD 按世界分开存：
 *  - 自己世界：self:<自己的UID>
 *  - 别人世界：guest:<房主UID>；读不到房主UID时用设置里填的备注，再没有就 guest:shared
 */
var World = (function () {
    var loaded = false;
    var pRo = null;
    var onePRo = null;
    var cached = null;

    // 1920x1080 逻辑坐标，与 BGI AutoFight/Recognition.json 的 P / OneP 完全一致
    // P:   rect(cw - cw/12.5, ch/5, cw/12.5, ch/2 - cw/7) = (1766, 216, 154, 266)
    // OneP: rect(0, 0, cw/4, ch/7) = (0, 0, 480, 154)
    var P_ROI = { x: 1766, y: 216, w: 154, h: 266 };
    var ONE_P_ROI = { x: 0, y: 0, w: 480, h: 154 };

    // 「多人游戏」菜单坐标，照 CD-Aware-AutoGather v2.9.0 的 getCoOpModeAndHostUid
    var COOP_TITLE = { x: 130, y: 20, w: 129, h: 57 };
    var COOP_BUTTON = { x: 1560, y: 992, w: 191, h: 55 };
    var HOST_AVATAR = { x: 332, y: 218 };
    var VIEW_PROFILE = { x: 555, y: 182, w: 118, h: 49 };
    var PROFILE_TITLE = { x: 1082, y: 204, w: 107, h: 49 };
    var PROFILE_UID = { x: 623, y: 192, w: 118, h: 37 };

    function load() {
        if (loaded) return;
        loaded = true;
        try {
            pRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/ui/P.png"),
                P_ROI.x, P_ROI.y, P_ROI.w, P_ROI.h);
            pRo.Threshold = 0.785;
            if (typeof pRo.InitTemplate === "function") pRo.InitTemplate();
        } catch (e) {
            log.warn("世界识别：P 图标模板加载失败，联机判断会退化为「自己世界」：{0}", String(e));
            pRo = null;
        }
        try {
            onePRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("assets/ui/1P.png"),
                ONE_P_ROI.x, ONE_P_ROI.y, ONE_P_ROI.w, ONE_P_ROI.h);
            onePRo.Threshold = 0.8;
            if (typeof onePRo.InitTemplate === "function") onePRo.InitTemplate();
        } catch (e2) {
            log.warn("世界识别：1P 图标模板加载失败，房主判断会退化为「不是房主」：{0}", String(e2));
            onePRo = null;
        }
    }

    function maskUid(u) {
        var s = String(u || "");
        if (s.length >= 9) return s.substring(0, 2) + "xxx" + s.substring(s.length - 4);
        return s;
    }

    /** findMulti 返回的可能是 JS 数组，也可能是 Jint 包装的 .NET List，长度字段三种都兼容 */
    function listCount(list) {
        if (!list) return 0;
        if (list.length !== undefined) return list.length;
        if (list.count !== undefined) return list.count;
        if (list.Count !== undefined) return list.Count;
        return 0;
    }

    /** 兼容不同 BGI 版本的 OCR 构造名（Ocr / ocr） */
    function makeOcr(x, y, w, h) {
        try { return RecognitionObject.Ocr(x, y, w, h); } catch (e) {
            try { return RecognitionObject.ocr(x, y, w, h); } catch (e2) { return null; }
        }
    }

    /** 单次 OCR，返回去掉空白后的文字，失败返回 "" */
    function ocrRead(x, y, w, h) {
        var region = null;
        try {
            region = captureGameRegion();
            var ro = makeOcr(x, y, w, h);
            if (!ro) return "";
            var r = region.find(ro);
            if (r && r.isExist()) return String(r.text || "").replace(/[\s\u00a0]/g, "");
        } catch (e) {
        } finally {
            try { region && region.dispose && region.dispose(); } catch (e2) { }
        }
        return "";
    }

    /** 等某段文字出现（用于菜单标题、资料页标题） */
    async function waitText(target, x, y, w, h, timeout) {
        var end = Date.now() + (timeout || 2000);
        do {
            var t = ocrRead(x, y, w, h);
            if (t && t.indexOf(target) >= 0) return true;
            await sleep(120);
        } while (Date.now() < end);
        return false;
    }

    /** 反复 OCR 直到读到任意文字 */
    async function getText(x, y, w, h, timeout) {
        var end = Date.now() + (timeout || 2000);
        do {
            var t = ocrRead(x, y, w, h);
            if (t) return t;
            await sleep(120);
        } while (Date.now() < end);
        return "";
    }

    /** 在区域里找目标文字并点击它的中心 */
    async function clickText(target, x, y, w, h, timeout) {
        var end = Date.now() + (timeout || 2000);
        do {
            var region = null;
            var hit = null;
            try {
                region = captureGameRegion();
                var ro = makeOcr(x, y, w, h);
                if (!ro) return false;
                var list = region.findMulti(ro);
                var n = listCount(list);
                for (var i = 0; i < n; i++) {
                    var res = list[i];
                    var t = String(res && res.text || "").replace(/[\s\u00a0]/g, "");
                    if (t.indexOf(target) >= 0) {
                        hit = {
                            x: Math.round(res.x + res.width / 2),
                            y: Math.round(res.y + res.height / 2)
                        };
                        break;
                    }
                }
            } catch (e) {
            } finally {
                try { region && region.dispose && region.dispose(); } catch (e2) { }
            }
            if (hit) {
                click(hit.x, hit.y);
                return true;
            }
            await sleep(120);
        } while (Date.now() < end);
        return false;
    }

    /**
     * 打开 F2「多人游戏」菜单，判断是否联机、是不是房主；在别人世界读房主 UID。
     * @param {boolean} needHostUid 设置里已经填了备注/UID 时传 false，省得再点头像开资料页
     * @returns {Promise<object>} {ok, isCoop, isGuest, hostUid}
     */
    async function readCoopHostUid(needHostUid) {
        var out = { ok: false, isCoop: false, isGuest: false, hostUid: 0 };
        try { await genshin.returnMainUi(); } catch (e0) { }
        try {
            keyPress("F2");
            if (!await waitText("多人游戏", COOP_TITLE.x, COOP_TITLE.y, COOP_TITLE.w, COOP_TITLE.h, 3000)) {
                return out;
            }
            await sleep(200);   // 等玩家列表和右下角按钮渲染完
            var btn = await getText(COOP_BUTTON.x, COOP_BUTTON.y, COOP_BUTTON.w, COOP_BUTTON.h, 2000);
            if (btn.indexOf("离开队伍") >= 0) {
                out.ok = true;
                out.isCoop = true;
                out.isGuest = true;
                if (needHostUid !== false) {
                    log.info("世界识别：联机菜单确认在别人世界，读取房主 UID");
                    click(HOST_AVATAR.x, HOST_AVATAR.y);
                    await sleep(350);
                    if (await clickText("查看资料", VIEW_PROFILE.x, VIEW_PROFILE.y, VIEW_PROFILE.w, VIEW_PROFILE.h, 2500)) {
                        await waitText("角色展柜", PROFILE_TITLE.x, PROFILE_TITLE.y, PROFILE_TITLE.w, PROFILE_TITLE.h, 2500);
                        var uidText = await getText(PROFILE_UID.x, PROFILE_UID.y, PROFILE_UID.w, PROFILE_UID.h, 2500);
                        var m = String(uidText).match(/\d{8,12}/);
                        if (m) out.hostUid = parseInt(m[0], 10);
                    }
                    if (!out.hostUid) log.warn("世界识别：房主 UID 没读出来，先用设置里的备注/共用 CD");
                }
            } else if (btn.indexOf("搜索") >= 0) {
                // 单人打开 F2 时右下角是「搜索」；说明画面上的 P 是误匹配
                out.ok = true;
                out.isCoop = false;
                out.isGuest = false;
            } else if (btn) {
                // 自己的世界有人进来：右下角一般是「解散队伍」/「邀请」之类
                out.ok = true;
                out.isCoop = true;
                out.isGuest = false;
            }
        } catch (e) {
            log.warn("世界识别：联机菜单读取失败：{0}", String(e));
        } finally {
            try { await genshin.returnMainUi(); } catch (e2) { }
        }
        return out;
    }

    /** 兜底：直接 OCR 右下角 UID（BGI 的 BvStatus.Uid 同款区域） */
    function ocrOwnUid() {
        var region = null;
        try {
            region = captureGameRegion();
            var ro = makeOcr(1683, 1051, 234, 28);
            if (!ro) return 0;
            var r = region.find(ro);
            if (r && r.isExist()) {
                var m = String(r.text || "").match(/\d+/g);
                if (m) {
                    var n = parseInt(m.join(""), 10);
                    if (n > 0) return n;
                }
            }
        } catch (e) {
        } finally {
            try { region && region.dispose && region.dispose(); } catch (e2) { }
        }
        return 0;
    }

    async function ownUid() {
        try {
            var u = await genshin.uid();
            if (u && u > 0) return u;
        } catch (e) { }
        return ocrOwnUid();
    }

    function buildKey(mode, ownUidValue, guestTag, hostUid) {
        if (mode === "guest") {
            // 设置里手填了备注/UID 就优先用手的，方便用户强行区分或覆盖自动读取结果
            var tag = String(guestTag || "").trim();
            if (tag) return "guest:" + tag;
            if (hostUid) return "guest:" + hostUid;
            return "guest:shared";
        }
        return "self:" + (ownUidValue || 0);
    }

    function buildLabel(mode, ownUidValue, guestTag, hostUid) {
        if (mode === "guest") {
            var tag = String(guestTag || "").trim();
            if (tag) {
                if (/^\d+$/.test(tag)) return "别人世界（房主UID " + maskUid(tag) + "）";
                return "别人世界（" + tag + "）";
            }
            if (hostUid) return "别人世界（房主UID " + maskUid(hostUid) + "）";
            return "别人世界（没读到房主UID，所有联机世界共用一份CD）";
        }
        if (ownUidValue) return "自己世界（UID " + maskUid(ownUidValue) + "）";
        return "自己世界（UID没读出）";
    }

    /**
     * 识别当前世界
     * @param {object} opt {mode:"自动识别（推荐）"|"强制当作自己世界"|"强制当作别人世界", guestUid:"房主UID或备注"}
     * @returns {Promise<object>} {mode, isCoop, isHost, players, ownUid, hostUid, key, label, source}
     */
    async function detect(opt) {
        if (cached) return cached;
        load();
        var o = opt || {};
        var force = String(o.mode || "");
        var guestTag = String(o.guestUid || "").trim();
        var forceSelf = force.indexOf("自己世界") >= 0;
        var forceGuest = force.indexOf("别人世界") >= 0;

        var info = {
            mode: "self", isCoop: false, isHost: true, players: 1,
            ownUid: 0, hostUid: 0, key: "self:0", label: "自己世界", source: "auto"
        };
        info.ownUid = await ownUid();

        var pCount = 0;
        var oneP = false;
        var region = null;
        try {
            region = captureGameRegion();
            if (pRo) {
                try {
                    var list = region.findMulti(pRo) || [];
                    var pn = listCount(list);
                    pCount = pn;
                    for (var i = 0; i < pn; i++) {
                        try { list[i] && list[i].dispose && list[i].dispose(); } catch (e1) { }
                    }
                } catch (e2) { pCount = 0; }
            }
            if (onePRo) {
                try {
                    var r1 = region.find(onePRo);
                    oneP = !!(r1 && r1.isExist());
                } catch (e3) { oneP = false; }
            }
        } catch (e4) {
        } finally {
            try { region && region.dispose && region.dispose(); } catch (e5) { }
        }

        // 只有画面里确实有别的玩家（或用户强制别人世界）才打开 F2 菜单；
        // 单人/自己世界一个人时不开菜单，避免每次启动都闪一下。
        var coop = null;
        if (!forceSelf && (pCount > 0 || forceGuest)) {
            coop = await readCoopHostUid(!guestTag);
        }

        if (forceSelf) {
            info.mode = "self";
            info.isCoop = pCount > 0;   // 强制自己世界：只有真有别的玩家时才按联机处理
            info.isHost = true;
            info.players = pCount + 1;
            info.source = "force-self";
        } else if (forceGuest) {
            info.mode = "guest";
            info.isCoop = true;
            info.isHost = false;
            info.players = pCount + 1;
            info.source = "force-guest";
            if (coop && coop.hostUid) info.hostUid = coop.hostUid;
        } else if (coop && coop.ok) {
            info.isCoop = !!coop.isCoop;
            info.mode = coop.isGuest ? "guest" : "self";
            info.isHost = !coop.isGuest;
            info.players = pCount > 0 ? pCount + 1 : 1;
            info.source = "coop-menu";
            if (coop.isGuest && coop.hostUid) info.hostUid = coop.hostUid;
        } else {
            // F2 菜单失败：退回 P / 1P 判断。
            // 只有「画面上确实有别的玩家」才算联机；单人时也可能匹配到 1P 图标，
            // 不能因此把切队伍/调时间全禁掉。
            info.isCoop = pCount > 0;
            info.players = pCount + 1;
            info.mode = (pCount > 0 && !oneP) ? "guest" : "self";
            info.isHost = pCount > 0 ? oneP : true;
            info.source = "auto";
        }

        // 手填纯数字 UID 时，让它覆盖自动读取的 hostUid（key/label 也都优先用手填的）
        if (info.mode === "guest" && guestTag && /^\d+$/.test(guestTag)) {
            info.hostUid = parseInt(guestTag, 10);
        }
        info.key = buildKey(info.mode, info.ownUid, guestTag, info.hostUid);
        info.label = buildLabel(info.mode, info.ownUid, guestTag, info.hostUid);
        cached = info;
        return info;
    }

    function maskKey(key) {
        return String(key || "").replace(/\d{9,}/g, function (u) { return maskUid(u); });
    }

    function reset() {
        cached = null;
    }

    return { detect: detect, reset: reset, ownUid: ownUid, maskUid: maskUid, maskKey: maskKey };
})();
