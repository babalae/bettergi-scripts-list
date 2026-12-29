// “派蒙”头像图标裁剪范围：39, 35, 39, 39，完整头像范围：26, 13, 68, 76
const mainUIRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/派蒙.png'), 26, 13, 68, 76);

// “快速编队”图标裁剪范围：1209, 999, 210, 42，完整头像范围：1178, 988, 323, 64
//1300,1005,112,28
const quickSutepRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/快速编队.png'), 1178, 988, 323, 64);

// 第一个角色卡片范围：23, 98, 154, 182，单个宽高：154, 182
// 第一个角色的好感等级范围：66, 247, 70, 21
const characterFriendship = { "x": 66, "y": 247, "width": 70, "height": 21 };
const characterCard = { "width": 154, "height": 182 };

// 角色序号裁剪范围：142, 109, 21, 21; 296, 109, 21, 21; 449, 109, 21, 21; 603, 109, 21, 21;
const characterIndexRos = [
    RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/角色序号1.png'), 133 + characterCard.width * 0, 100, 40, 40),
    RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/角色序号2.png'), 133 + characterCard.width * 1, 100, 40, 40),
    RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/角色序号3.png'), 133 + characterCard.width * 2, 100, 40, 40),
    RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/角色序号4.png'), 133 + characterCard.width * 3, 100, 40, 40),
]
// 当前排序方式、展开后的排序选项（游戏会记住上次用的排序，不一定是“等级顺序”）
const sortTextRo = RecognitionObject.Ocr(111, 25, 300, 46);
const sortOptionsRo = RecognitionObject.Ocr(105, 78, 600, 420);
// 排序图标裁剪范围：746, 33, 30, 30
const sortIconRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/排序图标.png'), 736, 23, 50, 50);

// 好感不存在裁剪范围：76, 247, 50, 20
// 77, 255, 50, 6
// 105, 256, 21, 4
const friendshipNullMat = file.ReadImageMatSync('assets/recognitionObject/好感不存在.png');
// 好感1级裁剪范围：83, 247, 35, 20
// 111, 248, 12, 16
const friendshipOneMat = file.ReadImageMatSync('assets/recognitionObject/好感1级.png');
// 好感满级（数字10）裁剪范围：715, 248, 26, 20
const friendshipMaxMat = file.ReadImageMatSync('assets/recognitionObject/好感满级.png');
//好感图标裁剪范围：83, 247, 26, 20
const friendshipIconMat = file.ReadImageMatSync('assets/recognitionObject/好感图标.png');
// 保存配置裁剪范围：368, 1005, 112, 28
const saveSettingsRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync('assets/recognitionObject/保存配置.png'), 37, 987, 742, 66);

// 角色列表：第一列卡片左边缘 34，列距 153.7；好感图标在卡片上边缘往下 138，卡片高 161
const characterList = { "x": 24, "y": 86, "width": 766, "height": 899 };
const cardColumn = { "x": 34, "step": 153.7 };
const cardHeight = 161;
const friendshipIconTop = 138;
// 判断品质的取样点（相对卡片左上角）：卡片两侧露出底色最多，上面避开元素图标
const rarityPoints = [4, 12, 120, 128].flatMap(x => [34, 44, 54, 64, 74, 84, 94, 104, 114, 124].map(y => [x, y]));
// 更换角色页面右下角的角色名
const characterNameRo = RecognitionObject.Ocr(1400, 870, 490, 80);

const partySize = 4;
const fiveStarFirst = settings.fiveStarFirst === true;
const newFirst = settings.newFirst === true;

//切换队伍
/**
 * @param {string} partyName
 */
async function switchPartyIfNeeded(partyName) {
    if (!partyName) {
        log.error("未填写好感队的队伍名称");
        await genshin.returnMainUi();
        return false;
    }
    try {
        log.info("正在尝试切换至" + partyName);
        if (!await genshin.switchParty(partyName)) {
            log.info("切换队伍失败，前往七天神像重试");
            await genshin.returnMainUi();
            await genshin.tpToStatueOfTheSeven();
            if (!await genshin.switchParty(partyName)) { throw new Error("切换失败"); }
        }
    } catch {
        log.error("队伍切换失败，可能处于联机模式或其他不可切换状态");
        await genshin.returnMainUi();
        return false;
    }
    return true;
}

async function isMainUI() {
    let gameRegion;
    let result;
    let exists;

    await sleep(1000);
    gameRegion = captureGameRegion();
    result = gameRegion.find(mainUIRo);
    gameRegion.dispose();
    exists = result.isExist();
    result.dispose();
    return exists;
}

// 打开队伍配置页面，并判断是否成功打开
async function openPartySetup() {
    let gameRegion;
    let result;
    let exists;

    try {
        for (let index = 0; index < 3; index++) {
            keyPress("L");
            log.info("正在尝试打开队伍配置页面");
            if (!(await isMainUI())) {
                log.info("正在进入队伍配置页面");
                await sleep(2000);
                for (let index = 0; index < 10; index++) {
                    gameRegion = captureGameRegion();
                    result = gameRegion.find(quickSutepRo);
                    gameRegion.dispose();
                    exists = result.isExist();
                    result.dispose();
                    if (!exists) { await sleep(200); }
                    else { return true; }
                }
            }
            log.info("打开队伍配置页面失败，前往七天神像重试");
            await genshin.returnMainUi();
            await genshin.tpToStatueOfTheSeven();
        }
        log.info("多次尝试打开队伍配置页面，均失败");
        return false;
    } catch {
        log.error("打开队伍配置页面失败，可能处于联机模式或其他不可切换状态");
        await genshin.returnMainUi();
        return false;
    }
}

// 找到按钮就点击，返回是否找到
function clickButton(ro) {
    const gameRegion = captureGameRegion();
    const result = gameRegion.find(ro);
    const found = result.isExist();
    if (found) { result.click(); }
    result.dispose();
    gameRegion.dispose();
    return found;
}

// 打开快速配置，并取消所有出战角色
async function clickQuickSetup() {
    let gameRegion;
    let result;
    let exists;

    if (!clickButton(quickSutepRo)) { return false; }

    for (let index = 0; index < 10; index++) {
        gameRegion = captureGameRegion();
        result = gameRegion.find(sortIconRo);
        gameRegion.dispose();
        exists = result.isExist();
        result.dispose();
        if (exists) { break; }
        await sleep(200);
    }

    await sleep(1000);
    gameRegion = captureGameRegion();
    for (const indexRo of characterIndexRos) {
        result = gameRegion.find(indexRo);
        if (result.isExist()) { result.click(); }
        result.dispose()
        await sleep(500);
    }
    gameRegion.dispose();

    return true;
}

// 识别文字，返回 { text, x, y } 列表，x、y 为文字中心
function readTexts(ro) {
    const gameRegion = captureGameRegion();
    try {
        const results = gameRegion.findMulti(ro);
        const texts = [];
        for (let i = 0; i < results.count; i++) {
            const { text, x, y, width, height } = results[i];
            texts.push({ text: (text || "").trim(), x: Math.round(x + width / 2), y: Math.round(y + height / 2) });
        }
        return texts;
    } finally {
        gameRegion.dispose();
    }
}

// 好感高低的粗略等级：无好感、1 级 < 2～9 级 < 满级
function friendshipRank(card) {
    return card.isMax ? 2 : (card.isLevelOne || !card.hasFriendship ? 0 : 1);
}

// 按好感度从低到高排序角色。firstFree：从第几张起一定不是固定在最前的当前队员（只有更换角色页面会固定）
async function sortByFriendship(firstFree) {
    if (!readTexts(sortTextRo).some(t => t.text.includes("好感"))) {
        click(408, 48);
        await sleep(800);
        const option = readTexts(sortOptionsRo).find(t => t.text.includes("好感"));
        if (!option) {
            log.error("未找到“好感度顺序”选项");
            return false;
        }
        click(option.x, option.y);
        await sleep(800);
    }

    // 至少点一次“排序”图标，让刚取消出战的角色回到自己的位置
    let previous = null;
    for (let i = 0; i < 4; i++) {
        clickButton(sortIconRo);
        moveMouseTo(880, 540);
        await sleep(800);

        const { region, cards } = readPage();
        region.dispose();
        const ranks = cards.map(friendshipRank);
        if (ranks.length > 0 && ranks.length <= firstFree) { return true; } // 只有当前队员，不用排
        // 通常最前面就是好感为1或无好感（主角、奇偶）的角色
        if (ranks[firstFree] === 0) { return true; }
        // 否则和上一次点击后比较：第一处不同的位置，好感更低的就是从低到高。
        // 完全相同时，只要不是满级，哪种顺序都能翻到所有未满级的角色
        if (previous) {
            const diff = ranks.findIndex((rank, index) => rank !== previous[index]);
            if (diff < 0 ? ranks[firstFree] === 1 : ranks[diff] < previous[diff]) { return true; }
        }
        previous = ranks;
    }
    log.error("未能按好感度从低到高排序");
    return false;
}

function hasTemplate(region, mat, x, y, width, height, threshold = 0.8) {
    const ro = RecognitionObject.TemplateMatch(mat, x, y, width, height);
    ro.threshold = threshold;
    const result = region.find(ro);
    const found = result.isExist();
    result.dispose();
    return found;
}

// 紫色底是四星，其余（橙色底、埃洛伊的红色底）是五星
function isFourStar(mat, x, y) {
    const purple = rarityPoints.filter(([dx, dy]) => {
        const color = mat.Get(OpenCvSharp.OpenCvSharp.Vec3b, y + dy, x + dx);
        return color.Item0 > color.Item2 + 15 && color.Item2 > color.Item1 + 10;
    });
    // 头发、衣服会挡住一部分底色：四星至少有三成是紫色，五星不到一成
    return purple.length > rarityPoints.length * 0.18;
}

// 截图并读出当前页完整显示的角色卡片，按从上到下、从左到右排列。用完要 dispose 返回的 region
function readPage() {
    const region = captureGameRegion();
    const icons = region.findMulti(RecognitionObject.TemplateMatch(friendshipIconMat,
        characterList.x, characterList.y, characterList.width, characterList.height));
    const cards = [];
    for (let i = 0; i < icons.count; i++) {
        const icon = icons[i];
        const column = Math.round((icon.x - 80) / cardColumn.step);
        const x = Math.round(cardColumn.x + cardColumn.step * column);
        const top = icon.y - friendshipIconTop;
        if (top < characterList.y + 5 || top + cardHeight > characterList.y + characterList.height) { continue; }
        if (cards.some(c => c.column === column && Math.abs(c.top - top) < 40)) { continue; }
        // 1 级的模板和满级的“10”很像，要先排除满级
        const isMax = hasTemplate(region, friendshipMaxMat, x + 25, icon.y - 4, 100, 30);
        cards.push({
            column, x, top, isMax,
            // “--”很细，列表停在半个像素上时匹配分会低于 0.8
            hasFriendship: !hasTemplate(region, friendshipNullMat, x + 25, icon.y - 4, 100, 30, 0.7),
            isLevelOne: !isMax && hasTemplate(region, friendshipOneMat, x + 25, icon.y - 4, 100, 30),
            isFiveStar: !isFourStar(region.srcMat, x, top)
        });
    }
    cards.sort((a, b) => Math.abs(a.top - b.top) > 40 ? a.top - b.top : a.column - b.column);
    return { region, cards };
}

function clickCard(card) {
    click(card.x + 66, card.top + 80);
}

async function scrollList(ticks) {
    moveMouseTo(412, 560);
    await sleep(100);
    for (let i = 0; i < Math.abs(ticks); i++) {
        verticalScroll(Math.sign(ticks));
        await sleep(40);
    }
    moveMouseTo(880, 540);
    await sleep(500);
}

// 从头翻看角色列表，依次把有好感的角色交给 visit(card, region)，它返回 true 时停止。
// includeMax 为 false 时，看到好感满级的角色就停止（最前面可能是固定显示的当前队员，不算）
async function visitCharacters(includeMax, visit) {
    let scrolled = 0;
    let index = 0;
    let visitedTop = 0;
    let atEnd = false;
    let stop = false;
    while (!stop) {
        const { region, cards } = readPage();
        try {
            for (const card of cards) {
                if (visitedTop && card.top < visitedTop + 90) { continue; }
                index++;
                if (!card.hasFriendship) { continue; }
                if (card.isMax && !includeMax) {
                    if (index > partySize) { stop = true; break; }
                    continue;
                }
                if (await visit(card, region)) { stop = true; break; }
            }
        } finally {
            region.dispose();
        }
        if (stop || atEnd || cards.length === 0) { break; }

        // 往下翻三行，用这一页最后一行的头像确认翻了多少，避免重复或漏掉
        const lastTop = cards[cards.length - 1].top;
        moveMouseTo(880, 540);
        await sleep(300);
        const before = captureGameRegion();
        const row = before.deriveCrop(cardColumn.x, lastTop + 45, 750, 60).srcMat.clone();
        before.dispose();
        await scrollList(-30);
        scrolled += 30;
        const after = captureGameRegion();
        const found = after.find(RecognitionObject.TemplateMatch(row,
            characterList.x, characterList.y, characterList.width, characterList.height));
        const newTop = found.isExist() ? found.y - 45 : null;
        found.dispose();
        after.dispose();
        row.dispose();
        if (newTop === null) { throw new Error("角色列表翻页后位置不对"); }
        // 几乎没动就是到底了。最后这一点可能刚好让最后一排露全，再看一遍这一页才结束
        atEnd = lastTop - newTop < 20;
        visitedTop = newTop;
    }
    if (scrolled) { await scrollList(scrolled + 5); }
}

// ---------- 优先新角色 ----------

// 角色上线日期表：{ 识别用的名字: { name, date } }
function loadReleaseDates() {
    const dates = {};
    for (const [date, names] of Object.entries(JSON.parse(file.readTextSync("assets/releaseDates.json")))) {
        for (const name of names) { dates[normalizeName(name)] = { name, date }; }
    }
    return dates;
}

// 只留汉字；“菈”常被识别成“拉”
function normalizeName(name) {
    return name.replace(/[^\u4e00-\u9fa5]/g, "").replace(/菈/g, "拉");
}

// 两个名字是否只差一个字（认错、漏认或多认一个字）
function isSimilarName(a, b) {
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    if (!short || long.length < 2 || long.length - short.length > 1) { return false; }
    let i = 0;
    while (i < short.length && short[i] === long[i]) { i++; }
    return short.slice(short.length === long.length ? i + 1 : i) === long.slice(i + 1);
}

// 按识别到的名字查表，返回 { name, date }。表里没有的按最新的角色处理，这样新版本的角色不用等脚本更新
function findCharacter(dates, name) {
    // 识别模型的字库里没有“魈”，读到的是空的
    if (dates[name || "魈"]) { return dates[name || "魈"]; }
    const similar = Object.keys(dates).filter(known => isSimilarName(known, name));
    if (similar.length === 1) { return dates[similar[0]]; }
    log.warn(`角色“${name}”不在上线日期表里，按最新的角色处理`);
    return { name, date: "9999-12-31" };
}

// 点击角色卡片，读右下角的名字
async function readCharacterName(card, lastName) {
    clickCard(card);
    await sleep(400);
    let previous = "";
    for (let i = 0; i < 8; i++) {
        const name = normalizeName(readTexts(characterNameRo).map(t => t.text).join(""));
        if (name && name === previous && name !== lastName) { return name; }
        previous = name;
        await sleep(150);
    }
    return previous;
}

// 在更换角色页面逐个读出好感未满角色的名字，按优先级选出 4 名，返回 [{ name, avatar }]，avatar 为头像截图
async function pickByReleaseDate() {
    const dates = loadReleaseDates();
    click(470, 550); // 1 号位角色
    await sleep(2000);
    if (!(await sortByFriendship(partySize))) { return null; }

    let lastName = normalizeName(readTexts(characterNameRo).map(t => t.text).join(""));
    let picked = [];
    // 五星优先时先看五星，够 4 名就不用再看四星
    const groups = fiveStarFirst
        ? [{ label: "五星", match: card => card.isFiveStar }, { label: "四星", match: card => !card.isFiveStar }]
        : [{ label: "", match: () => true }];
    for (const group of groups) {
        const candidates = [];
        await visitCharacters(false, async (card, region) => {
            if (!group.match(card)) { return false; }
            const avatar = region.deriveCrop(card.x + 25, card.top + 42, 83, 62).srcMat.clone();
            const name = await readCharacterName(card, lastName);
            lastName = name;
            candidates.push({ avatar, ...findCharacter(dates, name) });
            return false;
        });
        // 同一天上线的保持原来的先后：当前队员在前（先练满再换人），其次好感低的在前
        candidates.sort((a, b) => a.date === b.date ? 0 : (a.date < b.date ? 1 : -1));
        log.info(`好感未满的${group.label}角色，从新到旧：${candidates.map(c => c.name).join("、") || "无"}`);
        picked = picked.concat(candidates);
        if (picked.length >= partySize) { break; }
    }
    picked.slice(partySize).forEach(c => c.avatar.dispose());
    picked = picked.slice(0, partySize);

    // 不更换，直接退回队伍配置页面
    keyPress("VK_ESCAPE");
    await sleep(1500);
    return picked;
}

// ---------- 选择角色 ----------

// 按 rules 的先后选满 4 名：先选符合第一条的，不够再选符合第二条的……
async function chooseCharacters(rules) {
    let number = 0;
    for (let i = 0; i < rules.length && number < partySize; i++) {
        await visitCharacters(rules[i].includeMax, async (card, region) => {
            if (rules.findIndex(rule => rule.match(card, region)) !== i) { return false; }
            clickCard(card);
            number++;
            await sleep(500);
            return number >= partySize;
        });
    }
    return number;
}

async function selectCharacter(picked) {
    // 选不满时，最后都会按好感从低到高补上，好感已满的也算
    const rules = [{ includeMax: true, match: () => true }];
    if (fiveStarFirst || newFirst) { rules.unshift({ includeMax: false, match: card => !card.isMax }); }
    if (picked) {
        rules.unshift({
            includeMax: false,
            match: (card, region) => picked.some(c => hasTemplate(region, c.avatar, card.x + 15, card.top + 32, 103, 82))
        });
    } else if (fiveStarFirst) {
        rules.unshift({ includeMax: false, match: card => !card.isMax && card.isFiveStar });
    }
    const number = await chooseCharacters(rules);
    if (number < partySize) {
        log.warn(`仅选中 ${number} 名角色，少于预期的 4 人；可能候选角色不足或图标识别失败`);
    }

    await sleep(1000);
    if (!clickButton(saveSettingsRo)) {
        log.error("未找到“保存配置”按钮，可能没有任何角色被选中");
        return false;
    }

    await genshin.returnMainUi();
    return true;
}

async function main() {
    await genshin.returnMainUi();
    // 等待切换到目标队伍
    if (!(await switchPartyIfNeeded(settings.partyName))) { return false; }

    // 打开队伍配置页面
    if (!(await openPartySetup())) { return false; }

    // 优先新角色：快速编队里不显示角色名，先在更换角色页面读名字、定下人选
    let picked = null;
    if (newFirst) {
        picked = await pickByReleaseDate();
        if (!picked) { return false; }
        log.info(`准备入队：${picked.map(c => c.name).join("、")}`);
    }

    // 点击“快速编队”，并取消所有出战角色
    if (!(await clickQuickSetup())) { return false; }

    // 选择“好感度顺序”，点击“排序”图标，让排序按好感度从低到高排序，检查首位角色是否为好感等级为1或者无好感等级（主角或奇偶）的角色
    if (!(await sortByFriendship(0))) { return false; }

    // 从左往右，从上往下，依次选择角色，排除无好感等级的角色，若好感等级未满级角色低于4人，则将不可避免的编入好感满级角色
    // 点击“保存配置”，“保存配置”按钮在未选择角色时不显示，按ESC键退出队伍配置页面
    if (!(await selectCharacter(picked))) { return false; }

}

(async function () {
    try {
        await main();
    } catch (error) { log.error(`出错了！${error.message}`); }
    await genshin.returnMainUi();
})();