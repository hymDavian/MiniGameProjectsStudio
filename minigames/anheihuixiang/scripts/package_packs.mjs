/**
 * Build upload-ready ZIPs for the public resource library.
 * Runs inside the platform build; reads only project files and writes exports/.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const EXPORTS = path.join(ROOT, 'exports');
const LISTS = path.join(EXPORTS, 'file-lists');

const PACKAGES = [
    { id: '01-2d-icons', title: '暗黑回响 · 2D 图标与界面素材包', list: '01-2d-icons.txt', price: 258, tags: ['ui/icon', 'character/generic', 'realistic', 'fantasy'] },
    { id: '02-models', title: '暗黑回响 · 四职业与怪物 3D 模型包', list: '02-models.txt', price: 468, tags: ['character/generic', 'character/enemy', 'realistic', 'fantasy'] },
    { id: '03-sprites', title: '暗黑回响 · 四职业动作序列帧包', list: '03-sprites.txt', price: 168, tags: ['character/generic', 'realistic', 'fantasy'] },
    { id: '04-audio', title: '暗黑回响 · 暗黑奇幻音频包', list: '04-audio.txt', price: 328, tags: ['audio/music', 'audio/sfx', 'audio/voice'] },
    { id: '05-textures', title: '暗黑地牢环境纹理包', list: '05-textures.txt', price: 48, tags: ['scene/map_terrain', 'scene/architecture', 'realistic', 'fantasy'] },
    { id: '06-concept-and-source', title: '暗黑回响 · 设定稿与备用模型包', list: '06-concept-and-source.txt', price: 128, tags: ['character/generic', 'realistic', 'fantasy'] },
];

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buffer) {
    let c = 0xffffffff;
    for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
    const year = Math.max(1980, date.getFullYear());
    return {
        time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
        date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    };
}

function createZip(entries) {
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const entry of entries) {
        const name = Buffer.from(entry.name, 'utf8');
        const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
        const compressed = zlib.deflateRawSync(data, { level: 6 });
        const useCompressed = compressed.length < data.length;
        const payload = useCompressed ? compressed : data;
        const method = useCompressed ? 8 : 0;
        const crc = crc32(data);
        const stamp = dosDateTime(new Date());
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0x0800, 6);
        local.writeUInt16LE(method, 8);
        local.writeUInt16LE(stamp.time, 10);
        local.writeUInt16LE(stamp.date, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(payload.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(name.length, 26);
        local.writeUInt16LE(0, 28);
        chunks.push(local, name, payload);

        const header = Buffer.alloc(46);
        header.writeUInt32LE(0x02014b50, 0);
        header.writeUInt16LE(20, 4);
        header.writeUInt16LE(20, 6);
        header.writeUInt16LE(0x0800, 8);
        header.writeUInt16LE(method, 10);
        header.writeUInt16LE(stamp.time, 12);
        header.writeUInt16LE(stamp.date, 14);
        header.writeUInt32LE(crc, 16);
        header.writeUInt32LE(payload.length, 20);
        header.writeUInt32LE(data.length, 24);
        header.writeUInt16LE(name.length, 28);
        header.writeUInt16LE(0, 30);
        header.writeUInt16LE(0, 32);
        header.writeUInt16LE(0, 34);
        header.writeUInt16LE(0, 36);
        header.writeUInt32LE(0, 38);
        header.writeUInt32LE(offset, 42);
        central.push(header, name);
        offset += local.length + name.length + payload.length;
    }
    const centralSize = central.reduce((sum, part) => sum + part.length, 0);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralSize, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...chunks, ...central, end]);
}

function sha256(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function expand(entry) {
    const absolute = path.join(ROOT, entry);
    const stat = await fs.stat(absolute);
    if (stat.isFile()) return [absolute];
    if (!stat.isDirectory()) return [];
    const files = [];
    const walk = async (dir) => {
        for (const child of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
            const full = path.join(dir, child.name);
            if (child.isDirectory()) await walk(full);
            else if (child.isFile()) files.push(full);
        }
    };
    await walk(absolute);
    return files;
}

async function readList(name) {
    const text = await fs.readFile(path.join(LISTS, name), 'utf8');
    return text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
}

function csvEscape(value) {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function buildPackages() {
    await fs.mkdir(EXPORTS, { recursive: true });
    const report = { game: '暗黑回响', packages: [], totalPrice: 0 };
    for (const pack of PACKAGES) {
        const files = [];
        const seen = new Set();
        for (const entry of await readList(pack.list)) {
            for (const file of await expand(entry)) {
                if (seen.has(file)) continue;
                seen.add(file);
                files.push(file);
            }
        }
        const manifestRows = [];
        let totalBytes = 0;
        const entries = [];
        const prefix = `dark-echo-${pack.id}/`;
        for (const file of files) {
            const data = await fs.readFile(file);
            const relative = path.relative(ROOT, file).split(path.sep).join('/');
            totalBytes += data.length;
            manifestRows.push(`${csvEscape(relative)},${data.length},${sha256(data)}`);
            entries.push({ name: prefix + relative, data });
        }
        const readme = [
            `# ${pack.title}`,
            '',
            '来源：《暗黑回响》项目内的本地 AI 生成素材。',
            '',
            `- 文件数：${files.length}`,
            `- 原始大小：${(totalBytes / 1024 / 1024).toFixed(2)} MB`,
            `- 建议积分价：${pack.price}`,
            `- 标签：${pack.tags.join(', ')}`,
            '',
            'manifest.csv 记录每个文件的相对路径、大小和 SHA-256。',
            '',
            '本包不包含《魔兽争霸3》第三方地形贴图、引擎/SDK 文件、项目图标封面或开发文档。',
            '',
        ].join('\n');
        entries.unshift({ name: prefix + 'README.md', data: Buffer.from(readme, 'utf8') });
        entries.unshift({ name: prefix + 'manifest.csv', data: Buffer.from('relative_path,size_bytes,sha256\n' + manifestRows.join('\n') + '\n', 'utf8') });
        const zip = createZip(entries);
        const zipPath = path.join(EXPORTS, `${pack.id}.zip`);
        await fs.writeFile(zipPath, zip);
        report.packages.push({
            id: pack.id,
            title: pack.title,
            price: pack.price,
            tags: pack.tags,
            fileCount: files.length,
            sourceBytes: totalBytes,
            zip: `exports/${pack.id}.zip`,
            zipBytes: zip.length,
            zipSha256: sha256(zip),
        });
        report.totalPrice += pack.price;
        console.log(`[pack] ${pack.id}: ${files.length} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MB -> ${(zip.length / 1024 / 1024).toFixed(2)} MB`);
    }
    await fs.writeFile(path.join(EXPORTS, 'publish-report.json'), JSON.stringify(report, null, 2) + '\n');
}

buildPackages().catch((error) => {
    console.error('[pack] failed', error);
    process.exitCode = 1;
});
