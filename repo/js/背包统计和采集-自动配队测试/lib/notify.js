/**
 * 通知：包一层 notification，带「1 分钟最多 5 条」的频率保护（BetterGI 的硬限制）。
 */
var Notify = (function () {
    var sent = [];
    var enabled = true;

    function setEnabled(v) { enabled = !!v; }

    function canSend() {
        var now = Date.now();
        sent = sent.filter(function (t) { return now - t < 60000; });
        return sent.length < 4;
    }

    function clip(msg) {
        var s = String(msg);
        if (s.length > 460) s = s.substring(0, 456) + "…";
        return s.replace(/<\/?[a-zA-Z][^>]*>/g, ""); // 通知不允许带 HTML/URL
    }

    function clean(msg) {
        return String(msg).replace(/<\/?[a-zA-Z][^>]*>/g, "");
    }

    function rawSend(text, isError) {
        if (!canSend()) {
            log.info("[通知跳过节流] " + text);
            return;
        }
        sent.push(Date.now());
        try {
            if (isError) notification.error(text);
            else notification.send(text);
        } catch (e) {
            log.warn("发送通知失败：{0}", String(e));
        }
    }

    /** 按行拆成 <=460 字的段，避免 BGI 单条 500 字上限把后半截截掉 */
    function splitText(text, max) {
        var lines = String(text).split("\n");
        var chunks = [];
        var cur = "";
        function flush() { if (cur) { chunks.push(cur); cur = ""; } }
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            if (line.length > max) {
                flush();
                for (var p = 0; p < line.length; p += max) chunks.push(line.substring(p, p + max));
                continue;
            }
            if ((cur ? cur.length + 1 : 0) + line.length > max) flush();
            cur = cur ? (cur + "\n" + line) : line;
        }
        flush();
        return chunks;
    }

    function send(msg) {
        var text = clip(msg);
        if (!enabled) { log.info(text); return; }
        rawSend(text, false);
    }

    function sendLong(msg) {
        var text = clean(msg);
        if (!enabled) { log.info(text); return; }
        if (text.length <= 460) { rawSend(text, false); return; }
        var chunks = splitText(text, 460);
        for (var i = 0; i < chunks.length; i++) rawSend(chunks[i], false);
    }

    function error(msg) {
        var text = clip(msg);
        if (!enabled) { log.error(text); return; }
        rawSend(text, true);
    }

    return { send: send, sendLong: sendLong, error: error, setEnabled: setEnabled };
})();
