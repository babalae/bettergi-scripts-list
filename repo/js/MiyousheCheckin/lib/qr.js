// 本地登录码：QR Model 2，字节模式，M 级纠错；仅需覆盖 1–1024 字节 ASCII。
// ISO/IEC 18004:2015, Table 9, level M. Indexed by version:
// [data codewords, number of RS blocks, parity codewords per block].
const blockLayoutM = [
    null,
    [16, 1, 10], [28, 1, 16], [44, 1, 26], [64, 2, 18], [86, 2, 24],
    [108, 4, 16], [124, 4, 18], [154, 4, 22], [182, 5, 22], [216, 5, 26],
    [254, 5, 30], [290, 8, 22], [334, 9, 22], [365, 9, 24], [415, 10, 24],
    [453, 10, 28], [507, 11, 28], [563, 13, 26], [627, 14, 26], [669, 16, 26],
    [714, 17, 26], [782, 17, 28], [860, 18, 28], [914, 20, 28], [1000, 21, 28],
    [1062, 23, 28]
];

function gfProduct(a, b) {
    let product = 0;
    while (b) {
        if (b & 1) product ^= a;
        a = (a << 1) ^ ((a & 0x80) ? 0x11d : 0);
        b >>>= 1;
    }
    return product;
}

function rsGenerator(degree) {
    // Descending coefficients. Multiply by (x + root) once for each root.
    const g = new Uint8Array(degree + 1);
    g[0] = 1;
    let root = 1;
    for (let d = 0; d < degree; d++) {
        for (let k = d + 1; k > 0; k--) g[k] ^= gfProduct(g[k - 1], root);
        root = gfProduct(root, 2);
    }
    return g;
}

function rsParity(block, g) {
    const dividend = new Uint8Array(block.length + g.length - 1);
    dividend.set(block);
    for (let i = 0; i < block.length; i++) {
        const lead = dividend[i];
        // The leading term cancels; only the coefficients to its right are needed.
        if (lead) {
            for (let j = 1; j < g.length; j++) dividend[i + j] ^= gfProduct(lead, g[j]);
        }
    }
    return dividend.subarray(block.length);
}

function encodeWords(ascii) {
    const n = ascii.length;
    if (/[^\x20-\x7e]/.test(ascii)) throw new RangeError('Payload contains non-printable ASCII or non-ASCII text');

    // Byte mode (0100), 8- or 16-bit count, n bytes, then 4 zero terminator bits.
    // The terminator always fits: before it, the stream ends on a half-byte.
    let version = 1;
    while (n + (version < 10 ? 2 : 3) > blockLayoutM[version][0]) version++;
    const [capacity, blocks, degree] = blockLayoutM[version];
    const data = new Uint8Array(capacity);
    let used = 0;
    if (version < 10) {
        data[used++] = 0x40 | (n >>> 4);
    } else {
        data[used++] = 0x40 | (n >>> 12);
        data[used++] = (n >>> 4) & 0xff;
    }
    let nibble = n & 15;
    for (let i = 0; i < n; i++) {
        const c = ascii.charCodeAt(i);
        data[used++] = (nibble << 4) | (c >>> 4);
        nibble = c & 15;
    }
    data[used++] = nibble << 4;
    for (let i = used; i < capacity; i++) data[i] = ((i - used) & 1) ? 0x11 : 0xec;

    const words = new Uint8Array(capacity + blocks * degree);
    const width = Math.floor(capacity / blocks);
    const shortCount = blocks - capacity % blocks;
    const g = rsGenerator(degree);
    let start = 0;
    for (let b = 0; b < blocks; b++) {
        const length = width + (b >= shortCount ? 1 : 0);
        const block = data.subarray(start, start + length);
        for (let col = 0; col < width; col++) words[col * blocks + b] = block[col];
        // Only long blocks contribute to the last data column, without gaps.
        if (length > width) words[width * blocks + b - shortCount] = block[width];
        const ecc = rsParity(block, g);
        for (let col = 0; col < degree; col++) words[capacity + col * blocks + b] = ecc[col];
        start += length;
    }
    return { version, words };
}

function bchField(value, degree, generator) {
    const shifted = value << degree;
    let remainder = shifted;
    for (let bit = 17; bit >= degree; bit--) {
        if ((remainder >>> bit) & 1) remainder ^= generator << (bit - degree);
    }
    return shifted | remainder;
}

function writeFormat(grid, mask) {
    const n = grid.length;
    // ECC M is 00, so the three mask bits are the entire format payload.
    const format = bchField(mask, 10, 0x537) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
        const bit = (format >>> i) & 1;
        if (i < 8) {
            grid[i < 6 ? i : i + 1][8] = bit; // Skip the timing row.
            grid[8][n - 1 - i] = bit;
        } else {
            grid[8][i === 8 ? 7 : 14 - i] = bit; // Skip the timing column.
            grid[n - 15 + i][8] = bit;
        }
    }
}

function functionGrid(version) {
    const n = 17 + 4 * version;
    // -1 is a data module, distinct from both light and dark function modules.
    const grid = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
    function finder(cx, cy) {
        for (let y = Math.max(0, cy - 4); y <= Math.min(n - 1, cy + 4); y++) {
            for (let x = Math.max(0, cx - 4); x <= Math.min(n - 1, cx + 4); x++) {
                const ring = Math.max(Math.abs(x - cx), Math.abs(y - cy));
                grid[y][x] = ring === 3 || ring <= 1 ? 1 : 0;
            }
        }
    }
    finder(3, 3);
    finder(n - 4, 3);
    finder(3, n - 4);
    for (let i = 8; i < n - 8; i++) grid[6][i] = grid[i][6] = 1 - (i % 2);

    if (version > 1) {
        // Annex E spacing for versions 2..26: even steps back from the far
        // anchor; only the interval nearest coordinate 6 can be shorter.
        const intervals = 1 + Math.floor(version / 7);
        const step = 2 * Math.ceil((n - 13) / (2 * intervals));
        const last = n - 7;
        const centers = [6];
        for (let i = intervals - 1; i >= 0; i--) centers.push(last - i * step);
        for (const y of centers) {
            for (const x of centers) {
                if ((y === 6 && (x === 6 || x === last)) || (y === last && x === 6)) continue;
                for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                        grid[y + dy][x + dx] = Math.max(Math.abs(dx), Math.abs(dy)) === 1 ? 0 : 1;
                    }
                }
            }
        }
    }
    grid[n - 8][8] = 1;
    writeFormat(grid, 0); // Reserve both copies before placing any data.
    if (version >= 7) {
        const field = bchField(version, 12, 0x1f25);
        for (let i = 0; i < 18; i++) {
            const x = n - 11 + i % 3;
            const y = Math.floor(i / 3);
            grid[y][x] = grid[x][y] = (field >>> i) & 1;
        }
    }
    return grid;
}

function placeWords(grid, words) {
    const n = grid.length;
    let pos = 0;
    let upwards = true;
    for (let right = n - 1; right > 0; right -= 2) {
        if (right === 6) right--; // No stripe crosses the vertical timing pattern.
        for (let row = 0; row < n; row++) {
            const y = upwards ? n - 1 - row : row;
            for (let x = right; x >= right - 1; x--) {
                if (grid[y][x] !== -1) continue;
                const bit = pos < words.length * 8 ? (words[pos >>> 3] >>> (7 - pos % 8)) & 1 : 0;
                grid[y][x] = 2 + bit; // Mark maskable modules, including remainder bits.
                pos++;
            }
        }
        upwards = !upwards;
    }
    if (Math.floor(pos / 8) !== words.length) throw new Error('Incorrect QR codeword count');
}

const dataMasks = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x, y) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
    (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
    (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
    (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

function linePenalty(line) {
    // Runs alternate light/dark, starting with a (possibly empty) light run.
    const runs = [0];
    let score = 0;
    for (const color of line) {
        if (color === (runs.length - 1) % 2) runs[runs.length - 1]++;
        else runs.push(1);
    }
    for (const length of runs) if (length >= 5) score += length - 2;

    // Include the surrounding light area only in finder-like pattern checks.
    if (runs.length % 2 === 0) runs.push(0);
    runs[0] += 4;
    runs[runs.length - 1] += 4;
    for (let i = 1; i + 5 < runs.length; i += 2) {
        const unit = runs[i];
        if (runs[i + 1] !== unit || runs[i + 2] !== 3 * unit ||
            runs[i + 3] !== unit || runs[i + 4] !== unit) continue;
        const left = runs[i - 1], right = runs[i + 5];
        if (left >= 4 * unit && right >= unit) score += 40;
        if (right >= 4 * unit && left >= unit) score += 40;
    }
    return score;
}

function symbolPenalty(grid) {
    const n = grid.length;
    const column = new Uint8Array(n);
    let score = 0, dark = 0;
    for (let y = 0; y < n; y++) {
        score += linePenalty(grid[y]);
        for (let x = 0; x < n; x++) {
            const color = grid[y][x];
            dark += color;
            if (x && y && grid[y][x - 1] === color && grid[y - 1][x] === color &&
                grid[y - 1][x - 1] === color) score += 3;
        }
    }
    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) column[y] = grid[y][x];
        score += linePenalty(column);
    }
    return score + 10 * Math.floor(Math.abs(20 * dark - 10 * n * n) / (n * n));
}

function renderSymbol(grid) {
    const size = grid.length + 8;
    const path = [];
    for (let y = 0; y < grid.length; y++) {
        const row = grid[y];
        let x = 0;
        while (x < row.length) {
            if (!row[x]) { x++; continue; }
            const start = x++;
            while (x < row.length && row[x]) x++;
            const width = x - start;
            path.push(`M${start + 4} ${y + 4}h${width}v1h-${width}z`);
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 4}" height="${size * 4}" viewBox="0 0 ${size} ${size}">` +
        `<rect width="${size}" height="${size}" fill="#ffffff"/>` +
        `<path fill="#000000" d="${path.join('')}"/></svg>`;
}

export function qrSvg(ascii) {
    if (typeof ascii !== 'string' || !ascii.length || ascii.length > 1024 || /[^\x20-\x7e]/.test(ascii)) {
        throw new RangeError('Expected 1 to 1024 printable ASCII bytes');
    }
    const { version, words } = encodeWords(ascii);
    const base = functionGrid(version);
    placeWords(base, words);
    let best, lowest = Infinity;
    for (let mask = 0; mask < dataMasks.length; mask++) {
        const flip = dataMasks[mask];
        const grid = base.map((row, y) => row.map((v, x) => v < 2 ? v : ((v - 2) ^ flip(x, y))));
        writeFormat(grid, mask);
        const score = symbolPenalty(grid);
        if (score < lowest) { best = grid; lowest = score; }
    }
    return renderSymbol(best);
}
