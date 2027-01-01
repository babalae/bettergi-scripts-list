// ===== 常量与数据 =====

const RECORD_DIR = "record";
const DAY_MS = 86400000;
const BEIJING_OFFSET_MS = 8 * 3600 * 1000;
const CD_RESET_HOUR = 4;
const DEFAULT_ACCOUNT_NAME = "默认账号";

const templateImages = new Map();

function templateRo(imageFile, x, y, width, height) {
	const path = "Assets/RecognitionObject/" + imageFile;
	if (!templateImages.has(path)) {
		templateImages.set(path, file.ReadImageMatSync(path));
	}
	return RecognitionObject.TemplateMatch(templateImages.get(path), x, y, width, height);
}

// 识图模板（ROI 均为 1080p 坐标）
const RO = {
	party: {
		quickSetupButton: templateRo("Quick Setup Button.png", 1100, 900, 400, 180),
		configureButton: templateRo("Configure Team Button.png", 0, 900, 200, 180),
		confirmDeploy: templateRo("Confirm Deploy Button.png", 0, 900, 1920, 180),
		confirmDeployLeft: templateRo("Confirm Deploy Button.png", 0, 900, 960, 180),
		slider: {
			top: templateRo("Slider Top.png", 650, 50, 100, 100),
			bottom: templateRo("Slider Bottom.png", 650, 100, 100, 900),
		},
	},
	book: {
		domain: {
			inactive: templateRo("秘境.png", 255, 425, 78, 135),
			active: templateRo("秘境1.png", 255, 425, 78, 135),
		},
		trounceDomain: {
			inactive: templateRo("征讨领域.png", 430, 620, 150, 60),
			active: templateRo("征讨领域1.png", 430, 620, 150, 60),
		},
	},
	boss: {
		listItem: templateRo("赝月的研究所.png", 760, 315, 200, 555),
		mapTitle: templateRo("赝月的研究所1.png", 1480, 0, 190, 60),
	},
	loading: templateRo("panduan.png", 0, 0, 1920, 1080),
};

const BOOK_TABS = {
	domain: {
		activeRo: RO.book.domain.active,
		inactiveRo: RO.book.domain.inactive,
		clickX: 300,
		clickY: 450,
		name: "秘境",
	},
	trounceDomain: {
		activeRo: RO.book.trounceDomain.active,
		inactiveRo: RO.book.trounceDomain.inactive,
		clickX: 500,
		clickY: 650,
		name: "征讨领域",
	},
};

const TELEPORT_SPOTS = {
	"副本门口": { x: 9530.678, y: 6394.4453 },
	"枫丹利亚姆/拳王": { x: 3035.62, y: 3727.40 },
	"沉玉谷双龙蜥": { x: 1863.63, y: 1591 },
	"纳塔莎孚": { x: 7853.67, y: -1751.94 },
	"纳塔莉莱": { x: 9783.04, y: -1766.64 },
	"纳塔铜锁": { x: 9185.05, y: -31.10 },
	"最后的特诺奇兹托克人": { x: 14649.20, y: 547.62 },
	"诺德卡莱西格德": { x: 9222.55, y: 1894.39 },
	"诺德卡莱曼陀草": { x: 9724.21, y: 5444.53 },
	"旧日之海龙蜥": { x: 3542.16, y: 1377.17, map: "SeaOfBygoneEras", force: false },
};

// ===== 配置与每日记录 =====

function readSetting(key, fallback) {
	if (typeof settings === "undefined" || settings === null) {
		return fallback;
	}
	const value = settings[key];
	if (value === undefined || value === null || value === "") {
		return fallback;
	}
	return value;
}

function loadConfig() {
	const rawName = String(readSetting("userName", DEFAULT_ACCOUNT_NAME)).trim() || DEFAULT_ACCOUNT_NAME;
	return {
		accountName: rawName.replace(/[\\/:*?"<>|]/g, "_"),
		dailyLimitEnabled: readSetting("enableDailyLimit", false),
		partyName: readSetting("partyName", ""),
		openSecretParty: readSetting("opensecretParty", false),
		disableGoStatue: readSetting("disableGoStatue", false),
		monsterName: readSetting("monsterName", ""),
		chargeDelay: Number(readSetting("ChargeDelay", 0)) || 0,
	};
}

function getRecordPath(accountName) {
	return RECORD_DIR + "/" + accountName + ".txt";
}

// 北京时间 04:00 刷新的 CD 窗口起点
function getCycleStartTime(nowMs) {
	const beijing = nowMs + BEIJING_OFFSET_MS;
	const dayStart = Math.floor(beijing / DAY_MS) * DAY_MS - BEIJING_OFFSET_MS;
	let windowStart = dayStart + CD_RESET_HOUR * 3600000;
	if (nowMs < windowStart) {
		windowStart -= DAY_MS;
	}
	return windowStart;
}

function hasCompletedCurrentCycle(config) {
	const path = getRecordPath(config.accountName);
	const content = String(file.ReadTextSync(path)).trim();
	if (content === "") {
		log.info(`未找到 ${path}，视为当前 CD 未运行`);
		return false;
	}
	const recorded = Number(content);
	if (!isFinite(recorded) || recorded <= 0) {
		log.warn(`${path} 内容无法解析，视为当前 CD 未运行`);
		return false;
	}
	const windowStart = getCycleStartTime(Date.now());
	if (recorded >= windowStart) {
		log.info(`账号「${config.accountName}」上次运行时间: ${new Date(recorded).toLocaleString()}，当前 CD 窗口起点: ${new Date(windowStart).toLocaleString()}`);
		return true;
	}
	return false;
}

function markCompleted(config, nowMs) {
	const path = getRecordPath(config.accountName);
	try {
		if (!file.IsFolder(RECORD_DIR)) {
			file.CreateDirectory(RECORD_DIR);
		}
		if (!file.WriteTextSync(path, String(nowMs))) {
			log.warn(`${path} 写入返回 false，CD 去重可能失效`);
		}
	} catch (e) {
		log.warn(`${path} 写入失败: ${e}`);
	}
}

// ===== 识图与交互基础 =====

async function waitForText(options) {
	const {
		x,
		y,
		width,
		height,
		targetText,
		maxSteps = 100,
		waitTime = 10,
		clickOnFound = false,
	} = options;

	let steps = 0;
	while (steps <= maxSteps) {
		const captureRegion = captureGameRegion();
		const textArea = captureRegion.DeriveCrop(x, y, width, height);
		const ocrResult = textArea.find(RecognitionObject.ocrThis);
		captureRegion.dispose();
		textArea.dispose();

		if (ocrResult.text.includes(targetText)) {
			log.info(`检测到目标文字: ${ocrResult.text}`);
			await sleep(1000);
			if (clickOnFound) {
				click(Math.round(x + width / 2), Math.round(y + height / 2));
			}
			return true;
		}

		if (steps >= maxSteps) {
			throw new Error(`检查次数超过最大限制: ${maxSteps}，未查询到文字"${targetText}"`);
		}
		await sleep(waitTime);
		steps++;
	}
}

function findTemplate(ro) {
	const captureRegion = captureGameRegion();
	const res = captureRegion.find(ro);
	captureRegion.dispose();
	return res;
}

async function waitForTemplate(ro, name, maxRetry = 10, interval = 200) {
	for (let i = 0; i < maxRetry; i++) {
		const res = findTemplate(ro);
		if (res.isExist()) {
			log.info(`识别到${name}:(${res.x},${res.y},${res.Width},${res.Height})`);
			return res;
		}
		await sleep(interval);
	}
	throw new Error(`等待${name}超时`);
}

async function openBookTab(tab) {
	for (let i = 0; i < 10; i++) {
		if (findTemplate(tab.activeRo).isExist()) {
			log.info(`已在${tab.name}页面`);
			return;
		}
		if (findTemplate(tab.inactiveRo).isExist()) {
			log.info(`识别到${tab.name}入口，点击切换`);
			click(tab.clickX, tab.clickY);
			await sleep(500);
			continue;
		}
		await sleep(200);
	}
	throw new Error(`未识别到${tab.name}入口`);
}

async function scrollPartyListDown() {
	const sliderBottom = findTemplate(RO.party.slider.bottom);
	if (!sliderBottom.isExist()) {
		return;
	}
	log.info("当前页面已识别&点击完毕，向下滑动");
	click(Math.ceil(sliderBottom.x + sliderBottom.Width / 2), Math.ceil(sliderBottom.y + sliderBottom.Height * 2));
	await moveMouseTo(0, 0);
	await sleep(100);
}

async function scrollPartyListToTop() {
	const sliderTop = findTemplate(RO.party.slider.top);
	if (!sliderTop.isExist()) {
		return;
	}
	log.info(`识别到滑条顶端位置:(${sliderTop.x},${sliderTop.y},${sliderTop.Width},${sliderTop.Height})`);
	await moveMouseTo(Math.ceil(sliderTop.x + sliderTop.Width / 2), Math.ceil(sliderTop.y + sliderTop.Height * 1));
	leftButtonDown();
	await sleep(1000);
	leftButtonUp();
	await moveMouseTo(0, 0);
	await sleep(100);
}

// ===== 队伍切换 =====

function ocrRows(ro) {
	const captureRegion = captureGameRegion();
	const resList = captureRegion.findMulti(ro);
	captureRegion.dispose();
	return resList;
}

function findCurrentPartyRow(partyName) {
	const resList = ocrRows(RecognitionObject.ocr(100, 900, 300, 180));
	for (let i = 0; i < resList.count; i++) {
		const res = resList[i];
		log.info(`当前队伍名称位置:(${res.x},${res.y},${res.Width},${res.Height}), 识别结果：${res.text}`);
		if (res.text.includes(partyName)) {
			return res;
		}
	}
	return null;
}

function findPartyListRow(partyName) {
	const resList = ocrRows(RecognitionObject.ocr(0, 100, 400, 900));
	for (let i = 0; i < resList.count; i++) {
		const res = resList[i];
		if (res.text.includes(partyName)) {
			log.info(`目标队伍位置:(${res.x},${res.y},${res.Width},${res.Height}), 识别结果：${res.text}`);
			return res;
		}
	}
	return null;
}

async function openPartyEditor() {
	await sleep(1000);
	const configureButton = findTemplate(RO.party.configureButton);
	if (!configureButton.isExist()) {
		return false;
	}
	log.info("识别到配置队伍按钮");
	configureButton.click();
	await sleep(500);
	await scrollPartyListToTop();
	return true;
}

async function confirmPartyBeforeBook(partyName) {
	const confirmButton = findTemplate(RO.party.confirmDeploy);
	if (confirmButton.isExist()) {
		log.info(`识别到确定按钮:(${confirmButton.x},${confirmButton.y},${confirmButton.Width},${confirmButton.Height})`);
		confirmButton.click();
	}
	await sleep(1500);
	const deployButton = findTemplate(RO.party.confirmDeploy);
	if (deployButton.isExist()) {
		log.info(`识别到部署按钮:(${deployButton.x},${deployButton.y},${deployButton.Width},${deployButton.Height})`);
		deployButton.click();
		await sleep(100);
		notification.send(`寻找到目标队伍：${partyName}`);
		return true;
	}
	return false;
}

async function confirmPartyAtChallenge() {
	const confirmButton = findTemplate(RO.party.confirmDeployLeft);
	if (!confirmButton.isExist()) {
		return false;
	}
	log.info(`识别到确定按钮:(${confirmButton.x},${confirmButton.y},${confirmButton.Width},${confirmButton.Height})`);
	confirmButton.click();
	await sleep(1000);
	return true;
}

async function selectPartyFromList(partyName, confirmParty) {
	for (let p = 0; p < 5; p++) {
		const row = findPartyListRow(partyName);
		if (row) {
			click(Math.ceil(row.x + 360), row.y + Math.ceil(row.Height / 2));
			await sleep(1500);
			if (await confirmParty()) {
				return true;
			}
		}
		await scrollPartyListDown();
	}
	return false;
}

async function handlePartyNotFound(partyName) {
	log.error(`没有找到指定队伍名称：${partyName}`);
	notification.error(`没有找到指定队伍名称：${partyName}`);
	await genshin.returnMainUi();
	throw new Error(`没有找到指定队伍名称：${partyName}`);
}

// 方式一：开书前，通过队伍配置界面换队
async function switchPartyBeforeBook(partyName) {
	let opened = false;
	for (let j = 0; j < 2 && !opened; j++) {
		keyPress("VK_L");
		await sleep(2000);
		for (let i = 0; i < 2; i++) {
			if (findTemplate(RO.party.quickSetupButton).isExist()) {
				log.info("已进入队伍配置页面");
				opened = true;
				break;
			}
			await sleep(1000);
		}
	}
	if (!opened) {
		log.error("两次尝试都未能进入队伍配置页面");
		return false;
	}

	if (findCurrentPartyRow(partyName)) {
		log.info("当前队伍即为目标队伍，无需切换");
		notification.send(`当前队伍即为目标队伍：${partyName}，无需切换`);
		keyPress("VK_ESCAPE");
		await sleep(500);
		return true;
	}

	if (!(await openPartyEditor())) {
		await genshin.returnMainUi();
		return false;
	}
	if (await selectPartyFromList(partyName, () => confirmPartyBeforeBook(partyName))) {
		await genshin.returnMainUi();
		return true;
	}
	await handlePartyNotFound(partyName);
}

// 方式二：已进入周本挑战面板，在挑战界面内换队
async function switchPartyAtChallenge(partyName) {
	await sleep(1500);
	if (findCurrentPartyRow(partyName)) {
		log.info("当前队伍即为目标队伍，无需切换");
		notification.send(`当前队伍即为目标队伍：${partyName}，无需切换`);
		await sleep(500);
		return true;
	}

	if (!(await openPartyEditor())) {
		return false;
	}
	if (await selectPartyFromList(partyName, () => confirmPartyAtChallenge())) {
		return true;
	}
	await handlePartyNotFound(partyName);
}

async function switchPartyBeforeBookIfNeeded(config) {
	if (!config.partyName) {
		log.info("没有设置切换队伍");
		return;
	}
	if (config.openSecretParty) {
		log.info("已开启周本挑战前换队，将在挑战界面切换队伍");
		return;
	}
	log.info("正在尝试切换至" + config.partyName);
	if (!(await switchPartyBeforeBook(config.partyName))) {
		throw new Error(`未能切换至队伍：${config.partyName}`);
	}
	await genshin.returnMainUi();
}

// ===== 周本流程 =====

async function teleportToStatueIfEnabled(config) {
	if (config.disableGoStatue) {
		log.info("已关闭前往传送神像");
		return;
	}
	log.info("传送到七天神像");
	await genshin.TpToStatueOfTheSeven();
}

// 点击列表项后，可能进入地图（需要按 F 传送），也可能直接进入挑战面板
async function waitChallengeEntryState(maxRetry = 20, interval = 300) {
	for (let i = 0; i < maxRetry; i++) {
		const captureRegion = captureGameRegion();
		const challengeArea = captureRegion.DeriveCrop(1650, 1000, 160, 45);
		const ocrResult = challengeArea.find(RecognitionObject.ocrThis);
		const mapTitle = captureRegion.find(RO.boss.mapTitle);
		const text = ocrResult.text;
		const hasMapTitle = mapTitle.isExist();
		const mapTitleInfo = hasMapTitle
			? `(${mapTitle.x},${mapTitle.y},${mapTitle.Width},${mapTitle.Height})`
			: "";
		captureRegion.dispose();
		challengeArea.dispose();

		if (text.includes("单人挑战")) {
			log.info(`检测到目标文字: ${text}`);
			return "challenge";
		}
		if (hasMapTitle) {
			log.info(`识别到地图上的赝月的研究所:${mapTitleInfo}`);
			return "map";
		}
		await sleep(interval);
	}
	throw new Error("等待地图上的赝月的研究所超时");
}

async function dragBossList(fromY, toY) {
	const steps = 12;
	await moveMouseTo(1595, fromY);
	leftButtonDown();
	await sleep(60);
	for (let step = 1; step <= steps; step++) {
		const y = Math.round(fromY + (toY - fromY) * step / steps);
		await moveMouseTo(1595, y);
		await sleep(25);
	}
	// 到终点后按住停顿，等列表停稳再松手，避免松手时的速度触发惯性滑动
	await sleep(250);
	leftButtonUp();
	await sleep(200);
}

async function scrollBossList() {
	log.info("当前页未找到赝月的研究所，向下滑动列表");
	await dragBossList(860, 320);
}

async function findDoctorBossInList() {
	const maxScrolls = 5;
	const scrollInterval = 200;
	for (let scroll = 0; scroll <= maxScrolls; scroll++) {
		for (let i = 0; i < 4; i++) {
			const doctorBoss = findTemplate(RO.boss.listItem);
			if (doctorBoss.isExist()) {
				log.info(`识别到赝月的研究所:(${doctorBoss.x},${doctorBoss.y},${doctorBoss.Width},${doctorBoss.Height})`);
				return doctorBoss;
			}
			await sleep(100);
		}
		if (scroll < maxScrolls) {
			await scrollBossList();
			if (scroll + 1 < maxScrolls) {
				await sleep(scrollInterval);
			}
		}
	}
	throw new Error("等待赝月的研究所超时");
}

async function teleportToDoctorBossByBook() {
	keyPress("F1");
	await openBookTab(BOOK_TABS.domain);
	await openBookTab(BOOK_TABS.trounceDomain);
	const doctorBoss = await findDoctorBossInList();
	click(1550, Math.ceil(doctorBoss.y + doctorBoss.Height / 2));

	const nextState = await waitChallengeEntryState();
	if (nextState === "challenge") {
		log.info("已直接进入挑战面板，跳过地图传送");
		return true;
	}
	keyPress("F");
	return false;
}

async function openChallengePanel() {
	await genshin.returnMainUi();
	await sleep(1000);
	keyPress("F");
	await sleep(1000);
	await waitForText({
		x: 1650,
		y: 1000,
		width: 160,
		height: 45,
		targetText: "单人挑战",
		waitTime: 300,
	});
}

async function clickSingleChallenge() {
	click(1725, 1020);
	await sleep(300);
	click(1180, 760);
}

async function startChallenge() {
	await waitForText({
		x: 1650,
		y: 1000,
		width: 160,
		height: 45,
		targetText: "开始挑战",
		waitTime: 50,
		clickOnFound: true,
	});
	log.info(`已进入周本`);
	await sleep(500);
}

async function waitUntilEnteredDomain() {
	await waitForTemplate(RO.loading, "进入周本", 60, 200);
	await sleep(2000);
}

async function playChargeMacro(chargeDelay) {
	log.info("开始充能");
	await keyMouseScript.runFile("222.json");
	await sleep(chargeDelay);
	log.info("充能完成");
}

async function enterDoctorBossAndCharge(config, inChallengePanel) {
	if (inChallengePanel) {
		await sleep(1000);
	} else {
		await openChallengePanel();
	}
	await clickSingleChallenge();
	if (config.partyName && config.openSecretParty) {
		await switchPartyAtChallenge(config.partyName);
	}
	await startChallenge();
	await waitUntilEnteredDomain();
	await playChargeMacro(config.chargeDelay);
}

async function teleportToSelectedSpot(config) {
	const spot = TELEPORT_SPOTS[config.monsterName];
	if (!spot) {
		return;
	}
	if (spot.map) {
		await genshin.tp(spot.x, spot.y, spot.map, spot.force);
	} else {
		await genshin.tp(spot.x, spot.y);
	}
}

// ===== 入口编排 =====

async function run() {
	const config = loadConfig();
	const recordPath = getRecordPath(config.accountName);

	if (config.dailyLimitEnabled) {
		log.info("当前账号：" + config.accountName + "（记录文件 " + recordPath + "）");
		if (hasCompletedCurrentCycle(config)) {
			log.info("你今天已经充能过了! ");
			return;
		}
	}

	await genshin.returnMainUi();
	await teleportToStatueIfEnabled(config);
	await switchPartyBeforeBookIfNeeded(config);
	const inChallengePanel = await teleportToDoctorBossByBook();
	await enterDoctorBossAndCharge(config, inChallengePanel);
	await teleportToSelectedSpot(config);
	await sleep(1000);
	if (config.partyName) {
		genshin.clearPartyCache();
	}
	await genshin.returnMainUi();

	if (config.dailyLimitEnabled) {
		const now = Date.now();
		markCompleted(config, now);
		log.info("个人 CD 记录时间: " + new Date(now).toLocaleString()
			+ "，下次刷新: " + new Date(getCycleStartTime(now) + DAY_MS).toLocaleString());
	}
}

(async function () {
	try {
		await run();
	} catch (error) {
		log.error("脚本执行失败：" + error.message);
		await genshin.returnMainUi();
	}
})();
