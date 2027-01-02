/** 游戏内按键与乐器切换适配器；只在应用层调用宿主接口。 */
import type { Storage } from '../core/host.ts';
import { instrumentImage, recognitionImage } from '../core/assets.ts';

export class HostGame {
    constructor(private readonly storage: Storage, private readonly sleep: (ms: number) => Promise<void>) { }

    keyDown(key: string): void { keyDown(key); }
    keyUp(key: string): void { keyUp(key); }
    keyPress(key: string): void { keyPress(key); }
    click(x: number, y: number): void { click(x, y); }

    async ocr(x: number, y: number, w: number, h: number): Promise<any> {
        const roi = RecognitionObject.Ocr(x, y, w, h);
        const region = captureGameRegion();
        try {
            const result = region.Find(roi);
            return result && result.isExist() ? result : false;
        } finally { region.dispose(); }
    }

    async scrollPage(x: number, y: number, w: number, h: number, max: number, min: number, mX: number, direction: string): Promise<boolean> {
        const up = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage('slide_bar_main_up.png')), x, y, w, h);
        const down = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage('slide_bar_main_down.png')), x, y, w, h);
        up.threshold = 0.7;
        down.threshold = 0.7;
        const region = captureGameRegion();
        try {
            const bar = region.Find(direction.toLowerCase() === 'up' ? up : down);
            if (!bar.isExist()) { log.error(`未找到滑块: ${direction}`); return false; }
            if (direction.toLowerCase() === 'up') {
                if (bar.y < max) return false;
                click(mX, bar.y - 15);
            } else {
                if (bar.y > min) return false;
                click(mX, bar.y + 15);
            }
            await this.sleep(200);
            return true;
        } finally { region.dispose(); }
    }

    private async findInstrument(instrument: string): Promise<any> {
        try {
            const image = this.storage.readImageMatSync(instrumentImage(instrument));
            if (!image) {
                log.error(`无法读取乐器模板图片：${instrument}`);
                return { isExist: () => false };
            }
            const roi = RecognitionObject.TemplateMatch(image, 97, 75, 1191, 891);
            roi.threshold = 0.8;
            const region = captureGameRegion();
            try { return region.Find(roi); } finally { region.dispose(); }
        } catch (error) {
            log.error(`读取乐器模板图片失败（${instrument}）：${error instanceof Error ? error.message : String(error)}`);
            return { isExist: () => false };
        }
    }

    async autoSwitchInstrument(instrument: string): Promise<boolean> {
        if (instrument.includes(',')) instrument = instrument.split(',')[0].trim();
        let switchFlag = true;
        const settingRo = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage('setting.png')), 1578, 10, 80, 80);
        let region = captureGameRegion();
        let result = region.Find(settingRo);
        region.dispose();
        if (result.isExist()) {
            click(1618, 48);
            for (let i = 0; i < 30; i += 1) {
                region = captureGameRegion();
                result = region.Find(settingRo);
                region.dispose();
                if (!result.isExist()) {
                    const name = await this.ocr(1035, 166, 254, 109);
                    if (name && String(name.text).includes(instrument)) {
                        log.info(`当前乐器：${name.text} （期望：${instrument}）`);
                        keyPress('Escape');
                        switchFlag = false;
                        break;
                    }
                    if (name && !String(name.text).includes(instrument)) {
                        log.info(`当前乐器：${name.text} （期望：${instrument}）`);
                        await genshin.returnMainUi();
                        break;
                    }
                    await this.sleep(300);
                }
            }
        } else {
            await genshin.returnMainUi();
        }
        if (!switchFlag) {
            log.info('将在3s后开始演奏...');
            await this.sleep(3000);
            return true;
        }
        await genshin.returnMainUi();
        await this.sleep(500);
        keyPress('Escape');
        await this.sleep(1000);
        const mode = await this.ocr(1663, 997, 168, 47);
        await genshin.returnMainUi();
        if (mode && String(mode.text).includes('提瓦特')) {
            keyDown('Z');
            await this.sleep(1500);
            keyUp('Z');
            await this.sleep(1000);
            const found = await this.findInstrument(instrument);
            const label = await this.ocr(1333, 122, 441, 48);
            if (found.isExist()) {
                await this.sleep(500);
                found.click();
                await this.sleep(500);
                const equip = await this.ocr(1633, 985, 142, 67);
                if (equip && String(equip.text).includes('装备')) {
                    click(1692, 1016);
                    await this.sleep(300);
                }
                keyPress('Escape');
                log.info(`乐器更换完成(${instrument})，将在7s后开始演奏...`);
                await this.sleep(5000);
                keyPress('Z');
                await this.sleep(2000);
                return true;
            }
            if (label && String(label.text).includes(instrument)) {
                keyPress('Escape');
                log.info(`已经装备乐器(${instrument})，将在7s后开始演奏...`);
                await this.sleep(5000);
                keyPress('Z');
                await this.sleep(2000);
                return true;
            }
            log.error(`未找到乐器，请确保千星奇域支持该乐器：(${instrument})...`);
            await this.sleep(10000);
            return false;
        }
        keyPress('B');
        await this.sleep(1000);
        click(1054, 48);
        await this.sleep(1000);
        for (let i = 0; i < 5; i += 1) {
            const found = await this.findInstrument(instrument);
            if (found.isExist()) {
                await this.sleep(500);
                found.click();
                await this.sleep(500);
                const replace = await this.ocr(1656, 993, 92, 47);
                if (replace && String(replace.text).includes('替换')) {
                    click(1686, 1016);
                    await this.sleep(300);
                }
                keyPress('Escape');
                log.info(`乐器更换完成(${instrument})，将在7s后开始演奏...`);
                await this.sleep(5000);
                keyPress('Z');
                await this.sleep(2000);
                const online = await this.ocr(867, 272, 185, 57);
                if (online && String(online.text).includes('联机合奏')) {
                    click(758, 761);
                    await this.sleep(2000);
                }
                return true;
            }
            await this.scrollPage(1283, 113, 11, 837, 133, 931, 1288, 'Down');
            await this.sleep(200);
        }
        log.error(`未找到乐器，请确保已经购买了乐器: ${instrument}`);
        await this.sleep(10000);
        return false;
    }

    isInstrumentScreen(): boolean {
        const roi = RecognitionObject.TemplateMatch(this.storage.readImageMatSync(recognitionImage('setting.png')), 1578, 10, 80, 80);
        const region = captureGameRegion();
        try { return region.Find(roi).isExist(); } finally { region.dispose(); }
    }
}
