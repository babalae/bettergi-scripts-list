// 尘歌壶加速
// 进入指定好友的尘歌壶，找阿圆加速做家具，完成后返回自己的世界。
// Paimon Menu
const FriendsButtonRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("Assets/RecognitionObject/Friends Button.png"), 0, 300, 700, 780);
// Co-Op Mode Page
const CoOpModeRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("Assets/RecognitionObject/Co-Op Mode Page.png"), 0, 0, 200, 100);
const LeaveButtonRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("Assets/RecognitionObject/Leave Button.png"), 1400, 900, 300, 180);
// Slider
const RightSliderBottomRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("Assets/RecognitionObject/Slider Bottom.png"), 1750, 100, 100, 900);
// 主界面图标（跟阿圆对话时不会出现）
const mainUiRo = RecognitionObject.TemplateMatch(file.ReadImageMatSync("Assets/RecognitionObject/MainUI.png"), 0, 0, 150, 150);

(async function () {
	log.info("尘歌壶加速：开始");

	// 1. 可选：先传送到七天神像
	if (!settings.disableGoStatue) {
		log.info("正在传送回七天神像");
		await genshin.TpToStatueOfTheSeven();
		await sleep(2000);
	}
	await genshin.returnMainUi();
	await sleep(1000);

	// 2. 进入指定好友的尘歌壶
	const entered = await AppointFriendVisitSereniteaPot();
	if (!entered) {
		log.warn("进入好友尘歌壶失败，脚本结束");
		return;
	}
	log.info("已进入好友尘歌壶");

	// 3. 等加载完，按配置的路径走向阿圆
	await sleep(2000);
	await moveToTarget(settings.route);

	// 4. 跟阿圆交互：按 F 直到回到主界面（MainUI 出现）为止
	let inDialogue = false;
	for (let i = 0; i < 20; i++) {
		if (isMainUiVisible()) {
			if (inDialogue) break;
		} else {
			inDialogue = true;
		}
		keyPress("F");
		await sleep(2000);
	}
	await sleep(2000);

	// 5. 返回自己的世界
	await ReturnToBigWorld();
	log.info(`交互或拾取："---协助好友尘歌壶加速完成---"`);
	log.info("尘歌壶加速：结束");
})();

// 打开好友列表，按名字找好友并申请造访尘歌壶
async function AppointFriendVisitSereniteaPot() {
	const rawNames = (settings.appointFriendName || "").split(",");
	const friendNames = rawNames.map(name => name.trim()).filter(name => name !== "");
	if (friendNames.length === 0) {
		log.warn("未设置指定好友名称");
		return false;
	}

	await sleep(1000);
	keyPress("VK_ESCAPE");
	await sleep(2000);

	let captureRegion = captureGameRegion();
	let FriendsButton = captureRegion.find(FriendsButtonRo);
	captureRegion.dispose();
	if (FriendsButton.isExist()) {
		log.info("识别到好友按钮");
		FriendsButton.click();
		await sleep(2000);
	} else {
		log.warn("未识别到好友按钮，使用坐标点击");
		click(680, 550);
		await sleep(2000);
	}

	// 翻页次数：当前页找不到就往下翻，最多翻 pageCount 次
	const pageCount = Math.max(0, parseInt(settings.pageCount, 10) || 0);

	for (let page = 0; page <= pageCount; page++) {
		// 当前页扫描好友名字
		let region = captureGameRegion();
		let resList = region.findMulti(RecognitionObject.ocr(250, 120, 500, 840));
		region.dispose();

		for (let i = 0; i < resList.count; i++) {
			let res = resList[i];
			let matched = friendNames.find(name => res.text.includes(name));
			if (!matched) continue;

			log.info(`找到好友：${res.text}`);
			click(res.x - 100, res.y + 50);
			await sleep(1500);

			// 点「申请造访」
			let region2 = captureGameRegion();
			let resList2 = region2.findMulti(RecognitionObject.ocr(250, 220, 425, 380));
			region2.dispose();
			for (let j = 0; j < resList2.count; j++) {
				let res2 = resList2[j];
				if (res2.text.includes("申请造访") || res2.text.includes("申請造訪") || res2.text.includes("visit Serenitea Pot")) {
					if (settings.enableDebug) {
						log.info("申请造访位置:({x},{y},{w},{h}), 识别内容：{text}", res2.x, res2.y, res2.Width, res2.Height, res2.text);
					}
					res2.click();
					await sleep(200);
					break;
				}
			}

			// 等进入好友尘歌壶（看左上角派蒙图标）
			for (let wait = 0; wait < 30; wait++) {
				let checkRegion = captureGameRegion();
				let menu = checkRegion.find(mainUiRo);
				checkRegion.dispose();
				if (menu.isExist()) {
					log.info("已进入好友尘歌壶");
					return true;
				}
				await sleep(500);
			}

			log.warn(`进入好友 [${res.text}] 的尘歌壶失败，继续查找`);
			keyPress("VK_ESCAPE");
			await sleep(300);
		}

		// 没找到就翻下一页
		if (page >= pageCount) break;

		let region3 = captureGameRegion();
		let SliderBottom = region3.find(RightSliderBottomRo);
		region3.dispose();
		if (!SliderBottom.isExist()) {
			log.info("好友列表已到底");
			break;
		}
		click(Math.ceil(SliderBottom.x + SliderBottom.Width / 2), Math.ceil(SliderBottom.y + SliderBottom.Height * 3.5));
		await moveMouseTo(0, 0);
		await sleep(1000);
	}

	log.warn("没有找到可进入的指定好友尘歌壶");
	return false;
}

// 进入尘歌壶后，按「方向键 毫秒」的配置走向阿圆
async function moveToTarget(routeConfig) {
	if (!routeConfig) {
		log.info("未设置进入尘歌壶后的路径，直接交互");
		return;
	}
	const routes = routeConfig.split(/[,\n]/).map(r => r.trim()).filter(r => r);
	for (const route of routes) {
		const parts = route.split(/\s+/);
		const direction = parts[0];
		const time = parseInt(parts[1], 10);
		if (!direction || isNaN(time)) continue;
		keyDown(direction);
		await sleep(time);
		keyUp(direction);
		await sleep(500);
	}
}

// 主界面图标是否可见
function isMainUiVisible() {
	const region = captureGameRegion();
	try {
		return region.find(mainUiRo).isExist();
	} finally {
		region.dispose();
	}
}

// 退出尘歌壶回到自己世界
async function ReturnToBigWorld() {
	log.info("正在返回大世界");
	keyPress("VK_F2");
	await sleep(2000);
	let captureRegion = captureGameRegion();
	let CoOpModeButton = captureRegion.find(CoOpModeRo);
	captureRegion.dispose();
	if (CoOpModeButton.isExist()) {
		log.info("识别到多人游戏页面");
		let captureRegion2 = captureGameRegion();
		let LeaveButton = captureRegion2.find(LeaveButtonRo);
		captureRegion2.dispose();
		if (LeaveButton.isExist()) {
			log.info("识别到离开尘歌壶按钮");
			LeaveButton.click();
			await sleep(2000);
		}
		log.info("等待界面响应");
		for (let i = 0; i < 10; i++) {
			let captureRegion3 = captureGameRegion();
			let res = captureRegion3.find(mainUiRo);
			captureRegion3.dispose();
			if (res.isExist()) {
				log.info("已离开尘歌壶");
				break;
			}
			await click(960, 540);
			await sleep(3000);
		}
	} else {
		log.warn("未识别到多人游戏页面");
	}
}
