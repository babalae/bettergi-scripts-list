// @ts-nocheck
// 旧曲谱文件名哈希算法：SHA-256 后取模并编码为 8 位 Base62，保持已有文件名兼容。
export function sha256To8(data) {
    // --- 辅助函数部分 ---

    // 将字符串转换为 UTF-8 编码的字节数组
    function stringToBytes(str) {
        var bytes = [];
        for (var i = 0; i < str.length; i++) {
            var code = str.charCodeAt(i);
            if (code < 0x80) {
                bytes.push(code);
            } else if (code < 0x800) {
                bytes.push(0xc0 | (code >> 6));
                bytes.push(0x80 | (code & 0x3f));
            } else {
                bytes.push(0xe0 | (code >> 12));
                bytes.push(0x80 | ((code >> 6) & 0x3f));
                bytes.push(0x80 | (code & 0x3f));
            }
        }
        return bytes;
    }

    // 右旋操作（32位无符号数）
    function rotr(x, n) {
        return ((x >>> n) | (x << (32 - n))) >>> 0;
    }

    // --- 数据预处理 ---

    // 如果数据为字符串，则转换为字节数组；否则假设 data 已是数组形式
    var bytes;
    if (typeof data === "string") {
        bytes = stringToBytes(data);
    } else {
        // 此处要求 data 为一个数组形式，复制一份
        bytes = data.slice();
    }

    // 保存原始数据长度（单位：比特数）
    var bitLen = bytes.length * 8;

    // 按照 SHA-256 规范先附加一个 0x80 字节
    bytes.push(0x80);

    // 然后填充 0，直到消息长度（字节数）模 64 等于 56
    while ((bytes.length % 64) !== 56) {
        bytes.push(0);
    }

    // 最后附加原始数据长度的 8 字节大端表示
    for (var i = 7; i >= 0; i--) {
        bytes.push((bitLen >>> (i * 8)) & 0xff);
    }

    // --- 初始化常量 ---
    var k = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
        0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
        0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
        0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
        0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
        0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
        0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
        0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var h0 = 0x6a09e667;
    var h1 = 0xbb67ae85;
    var h2 = 0x3c6ef372;
    var h3 = 0xa54ff53a;
    var h4 = 0x510e527f;
    var h5 = 0x9b05688c;
    var h6 = 0x1f83d9ab;
    var h7 = 0x5be0cd19;

    // --- 主循环：分块处理 ---
    for (var chunk = 0; chunk < bytes.length; chunk += 64) {
        var w = new Array(64);
        // 将 64 字节拆分成 16 个 32 位大端字
        for (var i = 0; i < 16; i++) {
            var j = chunk + i * 4;
            w[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
        }
        // 扩展消息
        for (var i = 16; i < 64; i++) {
            var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }

        // 初始化工作变量为当前哈希值
        var a = h0;
        var b = h1;
        var c = h2;
        var d = h3;
        var e = h4;
        var f = h5;
        var g = h6;
        var hh = h7;

        // 主压缩循环
        for (var i = 0; i < 64; i++) {
            var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            var ch = (e & f) ^ ((~e) & g);
            var temp1 = (hh + S1 + ch + k[i] + w[i]) >>> 0;
            var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            var maj = (a & b) ^ (a & c) ^ (b & c);
            var temp2 = (S0 + maj) >>> 0;

            hh = g;
            g = f;
            f = e;
            e = (d + temp1) >>> 0;
            d = c;
            c = b;
            b = a;
            a = (temp1 + temp2) >>> 0;
        }

        // 更新哈希值
        h0 = (h0 + a) >>> 0;
        h1 = (h1 + b) >>> 0;
        h2 = (h2 + c) >>> 0;
        h3 = (h3 + d) >>> 0;
        h4 = (h4 + e) >>> 0;
        h5 = (h5 + f) >>> 0;
        h6 = (h6 + g) >>> 0;
        h7 = (h7 + hh) >>> 0;
    }

    // 组合 h0~h7 为一个 BigInt（256位）
    var hashBig = BigInt(h0) << 224n |
        BigInt(h1) << 192n |
        BigInt(h2) << 160n |
        BigInt(h3) << 128n |
        BigInt(h4) << 96n |
        BigInt(h5) << 64n |
        BigInt(h6) << 32n |
        BigInt(h7);

    // 计算 62^8，作为模数
    var mod = 62n ** 8n;  // 即 62 的 8 次方

    // 取模，得到 0 ~ mod-1 范围内的数字
    var num = hashBig % mod;

    // Base62 编码字符集
    var chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    var result = "";
    for (var i = 0; i < 8; i++) {
        result = chars[Number(num % 62n)] + result;
        num = num / 62n;
    }
    return result;
}

