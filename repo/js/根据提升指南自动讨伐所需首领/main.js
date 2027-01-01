// 按 OCR 查找并点击指定文字
async function clickTextByOcr(targetText, region = { x: 0, y: 0, width: 1920, height: 1080 }, retry = 5) {
  for (let i = 0; i < retry; i++) {
    try {
      const ra = captureGameRegion();
      const results = ra.findMulti(
        RecognitionObject.ocr(region.x, region.y, region.width, region.height)
      );
      for (let j = 0; j < results.count; j++) {
        const res = results[j];
        const text = String(res.text || "").trim();
        if (text.includes(targetText)) {
          log.info("找到提升指南");
          await sleep(150);
          res.click();
          return true;
        }
      }
    } catch (e) {
    }
    await sleep(500);
  }
  return false;
}

(async function () {
  setGameMetrics(1920, 1080, 1);
  await genshin.returnMainUi();
  await sleep(500);

  keyPress("VK_ESCAPE");
  await sleep(1000);

  const found = await clickTextByOcr("提升指南");
  if (!found) {
    log.error("未找到提升指南");
    return;
  }

  await sleep(1200);

  // 进入提升指南后，识别指定区域文字
  const ra = captureGameRegion();
  // 区域坐标 (650,120) 到 (940,160)：x=650, y=120, 宽=290, 高=40
  const textResults = ra.findMulti(RecognitionObject.ocr(650, 120, 290, 40));

  // 取倒数第四个字符作为循环轮数
  let roundCount = 0;
  for (let i = 0; i < textResults.count; i++) {
    const text = String(textResults[i].text || "")
      .replace(/\s/g, "")
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    if (text.length >= 4) {
      const ch = text[text.length - 4];
      if (/[0-9]/.test(ch)) {
        roundCount = Number(ch);
        log.info(`找到: ${roundCount}个培养方案`);
        break;
      }
    }
  }

  // 从上到下点击“提升”，最多执行 roundCount 轮
  const region = captureGameRegion();
  const results = region.findMulti(RecognitionObject.ocr(1655, 194, 191, 580));
  const targets = [];
  for (let i = 0; i < results.count; i++) {
    const res = results[i];
    if (String(res.text || "").includes("提升")) {
      targets.push(res);
    }
  }
  targets.sort((a, b) => a.y - b.y || a.x - b.x);

  const clickCount = Math.min(roundCount, targets.length);
  const savedResults = [];
  for (let idx = 0; idx < clickCount; idx++) {
    const target = targets[idx];
    await sleep(200);
    target.click();
    await sleep(800);

    // 鼠标从 (1300,900) 拖动到 (1300,200)
    moveMouseTo(1300, 900);
    await sleep(200);
    leftButtonDown();
    await sleep(100);
    for (let y = 900; y >= 200; y -= 20) {
      moveMouseTo(1300, y);
      await sleep(20);
    }
    moveMouseTo(1300, 200);
    await sleep(100);
    leftButtonUp();
    await sleep(2000);

    // OCR 区域：左上角 (688,405)，宽 750，高 633
    const detailRegion = captureGameRegion();
    const detailResults = detailRegion.findMulti(RecognitionObject.ocr(688, 405, 750, 633));
    let titleY = null;
    let titleText = "";
    for (let i = 0; i < detailResults.count; i++) {
      const text = String(detailResults[i].text || "").replace(/\s/g, "");
      if (text.startsWith("30级以上")) {
        titleY = detailResults[i].y + detailResults[i].height / 2;
        titleText = text;
        break;
      }
    }

    // 在“30级以上”文字下方 40~65 像素、横坐标 688~800 范围内 OCR 并输出
    if (titleY !== null) {
      const belowRegion = captureGameRegion();
      const belowResults = belowRegion.findMulti(
        RecognitionObject.ocr(688, titleY + 40, 112, 25)
      );
      if (belowResults.count > 0) {
        const lastText = String(belowResults[belowResults.count - 1].text || "");
        const middleText = titleText.replace(/^30级以上/, "").replace(/掉落$/, "");
        log.info(`${middleText}：${lastText}`);

        const normalized = lastText
          .replace(/\s/g, "")
          .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
          .replace(/／/g, "/");
        const match = normalized.match(/(\d+)\/(\d+)/);
        const owned = match ? Number(match[1]) : 0;
        const total = match ? Number(match[2]) : 0;
        savedResults.push({
          "材料名称": middleText,
          "已有数量": owned,
          "需要总数": total
        });
      }
    }

    // 按 Esc 返回，继续点击下一个“提升”
    keyPress("VK_ESCAPE");
    await sleep(1000);
  }

  // 本次脚本执行的所有结果一次性覆盖保存
  file.writeTextSync("data.json", JSON.stringify(savedResults, null, 2), false);

  // 循环结束后：按一下 Esc 返回菜单界面，再按一下 Esc 返回游戏界面
  keyPress("VK_ESCAPE");
  await sleep(1000);
  keyPress("VK_ESCAPE");
  await sleep(1000);

  // 识别原粹树脂数量，按每次首领消耗 40 树脂计算可讨伐次数
  const resin = await recognizeOriginalResin();
  if (typeof resin !== "number") {
    return;
  }
  let remainingRuns = Math.floor(resin / 40);

  // 按每次首领掉落 3 个材料计算需要刷取次数，并按当前体力依次调用自动首领讨伐
  for (const item of savedResults) {
    if (remainingRuns <= 0) break;
    const shortage = Math.max(
      0,
      Number(item["需要总数"]) - Number(item["已有数量"])
    );
    if (shortage <= 0) continue;

    const neededRuns = Math.ceil(shortage / 3);
    const runCount = Math.min(neededRuns, remainingRuns);
    if (runCount <= 0) continue;

    const param = new AutoBossParam();
    param.BossName = item["材料名称"];
    param.SpecifyRunCount = true;
    param.RunCount = runCount;
    await dispatcher.runAutoBossTask(param);

    remainingRuns -= runCount;
  }
})();

// 识别原粹树脂数量：返回当前原粹树脂数量
async function recognizeOriginalResin() {
  keyPress("M");
  await sleep(1500);

  click(1390, 50);
  await sleep(800);

  const region = captureGameRegion();
  const results = region.findMulti(RecognitionObject.ocr(1630, 29, 140, 40));

  let resin = null;
  let allText = "";
  for (let i = 0; i < results.count; i++) {
    const text = String(results[i].text || "")
      .replace(/\s/g, "")
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/／/g, "/");
    allText += text;

    const match = text.match(/(\d+)\//);
    if (match) {
      resin = Number(match[1]);
      break;
    }
  }

  if (resin === null) {
    const match = allText.match(/(\d+)\//);
    if (match) {
      resin = Number(match[1]);
    }
  }

  if (resin !== null) {
    log.info(`识别到体力：${resin}`);
  }

  keyPress("VK_ESCAPE");
  await sleep(800);
  keyPress("VK_ESCAPE");
  await sleep(800);

  return resin;
}
