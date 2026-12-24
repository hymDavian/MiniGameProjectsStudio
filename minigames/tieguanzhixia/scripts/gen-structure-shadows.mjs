// 离线生成纯黑轮廓阴影底片：每张图读入 alpha 通道，RGB 填全黑、alpha 保留，
// 输出同尺寸 PNG（xxx.shadow.png）。游戏内直接复用，不运行时再从贴图算剪影。
// 用法：node scripts/gen-structure-shadows.mjs
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const structDir = join(root, 'public', 'images', 'structures');

// 无 sharp/pngjs 时，用 ffmpeg 先把 webp 解成 PNG，再用 zlib 解 RGBA；这里只做最小可读 PNG 解码。
// 为稳妥起见，优先尝试 Node 内置：不装额外依赖，直接调 ffmpeg 解码到临时 PNG 后再读。
import { execFileSync } from 'node:child_process';

function decodePng(buffer) {
    // 最小 PNG 解析：只支持 8-bit RGBA/RGB/灰度（ffmpeg 解出来的标准输出）。
    const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    if (view.getUint32(0) !== 0x89504e47) throw new Error('not png');
    let offset = 8, width = 0, height = 0, bitDepth = 0, colorType = 0, idat = [];
    while (offset < buffer.length) {
        const len = view.getUint32(offset);
        const type = buffer.toString('ascii', offset + 4, offset + 8);
        const data = buffer.slice(offset + 8, offset + 8 + len);
        if (type === 'IHDR') {
            width = view.getUint32(offset + 8);
            height = view.getUint32(offset + 12);
            bitDepth = buffer[offset + 16];
            colorType = buffer[offset + 17];
        } else if (type === 'IDAT') idat.push(data);
        else if (type === 'IEND') break;
        offset += 12 + len;
    }
    const zlib = require('node:zlib');
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : colorType === 4 ? 2 : 4;
    const bpp = channels;
    const stride = width * bpp;
    const out = Buffer.alloc(width * height * 4);
    let prev = Buffer.alloc(stride);
    let pos = 0;
    for (let y = 0; y < height; y++) {
        const filter = raw[pos++];
        const line = Buffer.alloc(stride);
        for (let x = 0; x < stride; x++) line[x] = raw[pos++];
        const recon = Buffer.alloc(stride);
        for (let x = 0; x < stride; x++) {
            const a = x >= bpp ? recon[x - bpp] : 0;
            const b = prev[x];
            const c = x >= bpp ? prev[x - bpp] : 0;
            let val = line[x];
            if (filter === 1) val = (val + a) & 255;
            else if (filter === 2) val = (val + b) & 255;
            else if (filter === 3) val = (val + ((a + b) >> 1)) & 255;
            else if (filter === 4) {
                const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
                const pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
                val = (val + pred) & 255;
            }
            recon[x] = val;
        }
        for (let x = 0; x < width; x++) {
            const si = x * bpp, di = (y * width + x) * 4;
            if (channels === 4) { out[di] = recon[si]; out[di + 1] = recon[si + 1]; out[di + 2] = recon[si + 2]; out[di + 3] = recon[si + 3]; }
            else if (channels === 3) { out[di] = recon[si]; out[di + 1] = recon[si + 1]; out[di + 2] = recon[si + 2]; out[di + 3] = 255; }
            else if (channels === 1) { out[di] = recon[si]; out[di + 1] = recon[si]; out[di + 2] = recon[si]; out[di + 3] = 255; }
            else { out[di] = recon[si]; out[di + 1] = recon[si]; out[di + 2] = recon[si]; out[di + 3] = recon[si + 1]; }
        }
        prev = recon;
    }
    return { width, height, pixels: out };
}

function makeBlackShadow({ width, height, pixels }) {
    const out = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i++) {
        const a = pixels[i * 4 + 3];
        out[i * 4] = 0; out[i * 4 + 1] = 0; out[i * 4 + 2] = 0; out[i * 4 + 3] = a;
    }
    return { width, height, pixels: out };
}

// 最小 PNG 编码（8-bit RGBA），用 zlib 存原始扫描行（filter=0）。
function encodePng({ width, height, pixels }) {
    const zlib = require('node:zlib');
    const stride = width * 4;
    const raw = Buffer.alloc((stride + 1) * height);
    for (let y = 0; y < height; y++) {
        raw[y * (stride + 1)] = 0;
        pixels.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
    }
    const idat = zlib.deflateSync(raw);
    const crcTable = [];
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
    }
    const crc = buf => {
        let c = 0xffffffff;
        for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (type, data) => {
        const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
        const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
        const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(body));
        return Buffer.concat([len, body, cr]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const dirs = [
    { label: 'structures', dir: join(root, 'public', 'images', 'structures') },
    { label: 'props', dir: join(root, 'public', 'images', 'props') },
];
let count = 0;
for (const { label, dir: structDir } of dirs) {
    const files = readdirSync(structDir).filter(f => f.endsWith('.webp'));
    for (const file of files) {
        const src = join(structDir, file);
        const tmpPng = join(structDir, basename(file, '.webp') + '.tmp.png');
        const outName = basename(file, '.webp') + '.shadow.png';
        const outPath = join(structDir, outName);
        execFileSync('ffmpeg', ['-y', '-i', src, '-frames:v', '1', tmpPng], { stdio: 'ignore' });
        const decoded = decodePng(readFileSync(tmpPng));
        const shadow = makeBlackShadow(decoded);
        writeFileSync(outPath, encodePng(shadow));
        if (existsSync(tmpPng)) require('node:fs').unlinkSync(tmpPng);
        count++;
        console.log(label + ' shadow:', outName, decoded.width + 'x' + decoded.height);
    }
}
console.log('done, ' + count + ' shadows');
