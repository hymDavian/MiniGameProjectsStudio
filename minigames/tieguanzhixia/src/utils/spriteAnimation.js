/**
 * Published sprite-animation runtime.
 *
 * The PNG sheet and animation JSON are registered from asset_manifest.json.
 * Game code loads by stable asset id; it never constructs public/ URLs itself.
 */
import { getAsset } from "./assetRegistry.js";
import { assetsReady } from "./renderAsset.js";
const MANIFEST_DURATION_TOLERANCE_MS = 1;
const NOMINAL_FRAME_DURATION_TOLERANCE_MS = 0.01;
function fail(path, message) {
    throw new Error(`Invalid sprite animation manifest at ${path}: ${message}`);
}
function asObject(value, path) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        return fail(path, 'expected an object');
    }
    return value;
}
function asString(value, path) {
    if (typeof value !== 'string' || value.trim() === '') {
        return fail(path, 'expected a non-empty string');
    }
    return value;
}
function asNumber(value, path) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return fail(path, 'expected a finite number');
    }
    return value;
}
function asPositiveNumber(value, path) {
    const number = asNumber(value, path);
    if (number <= 0)
        return fail(path, 'must be greater than zero');
    return number;
}
function asInteger(value, path, minimum = 0) {
    const number = asNumber(value, path);
    if (!Number.isSafeInteger(number) || number < minimum) {
        return fail(path, `expected an integer greater than or equal to ${minimum}`);
    }
    return number;
}
function asBoolean(value, path) {
    if (typeof value !== 'boolean')
        return fail(path, 'expected a boolean');
    return value;
}
function parseSize(value, path) {
    const object = asObject(value, path);
    return {
        width: asInteger(object.width, `${path}.width`, 1),
        height: asInteger(object.height, `${path}.height`, 1),
    };
}
function parseOptionalFileName(value, path) {
    if (value === undefined)
        return undefined;
    return parseFileName(value, path);
}
function parseFileName(value, path) {
    const name = asString(value, path);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || name === '.' || name === '..') {
        return fail(path, 'must be a safe file name, not a path');
    }
    return name;
}
function parseFrameSource(value, path) {
    const source = asString(value, path);
    if (source.includes('\\') ||
        source.includes('\0') ||
        source.startsWith('/') ||
        source.includes('//')) {
        return fail(path, 'must be a safe relative path under frames/');
    }
    const parts = source.split('/');
    if (parts.length !== 2 || parts[0] !== 'frames') {
        return fail(path, 'must have the form frames/<file-name>');
    }
    const fileName = parseFileName(parts[1], path);
    if (!/\.png$/i.test(fileName))
        return fail(path, 'must reference a PNG frame');
    return `frames/${fileName}`;
}
function parseFrame(value, position, frameSize, sheetSize, columns) {
    const path = `frames[${position}]`;
    const object = asObject(value, path);
    const index = asInteger(object.index, `${path}.index`);
    const x = asInteger(object.x, `${path}.x`);
    const y = asInteger(object.y, `${path}.y`);
    const width = asInteger(object.width, `${path}.width`, 1);
    const height = asInteger(object.height, `${path}.height`, 1);
    const durationMs = asPositiveNumber(object.duration_ms, `${path}.duration_ms`);
    if (index !== position)
        return fail(`${path}.index`, `expected chronological index ${position}`);
    if (width !== frameSize.width || height !== frameSize.height) {
        return fail(path, 'frame dimensions must match frame_size');
    }
    if (x !== (position % columns) * frameSize.width) {
        return fail(`${path}.x`, 'does not match the declared sprite-sheet grid');
    }
    if (y !== Math.floor(position / columns) * frameSize.height) {
        return fail(`${path}.y`, 'does not match the declared sprite-sheet grid');
    }
    if (x + width > sheetSize.width || y + height > sheetSize.height) {
        return fail(path, 'frame rectangle exceeds sheet_size');
    }
    return {
        index,
        source: parseFrameSource(object.source, `${path}.source`),
        x,
        y,
        width,
        height,
        durationMs,
    };
}
/**
 * Strictly parse the v1 publisher contract and verify all cross-field invariants.
 * Unknown metadata is ignored so provenance/timing additions remain forwards compatible.
 */
export function parseSpriteAnimationManifest(value) {
    const root = asObject(value, '$');
    const schemaVersion = asInteger(root.schema_version, 'schema_version', 1);
    if (schemaVersion !== 1)
        return fail('schema_version', 'only schema version 1 is supported');
    const name = asString(root.name, 'name');
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) {
        return fail('name', 'must contain only letters, digits, underscores, and hyphens');
    }
    const image = parseFileName(root.image, 'image');
    if (!/\.png$/i.test(image))
        return fail('image', 'must reference a PNG sprite sheet');
    const frameSize = parseSize(root.frame_size, 'frame_size');
    const sheetSize = parseSize(root.sheet_size, 'sheet_size');
    const frameCount = asInteger(root.frame_count, 'frame_count', 1);
    const columns = asInteger(root.columns, 'columns', 1);
    const rows = asInteger(root.rows, 'rows', 1);
    if (frameCount > columns * rows) {
        return fail('frame_count', 'exceeds the declared grid capacity');
    }
    if (sheetSize.width !== columns * frameSize.width) {
        return fail('sheet_size.width', 'must equal columns * frame_size.width');
    }
    if (sheetSize.height !== rows * frameSize.height) {
        return fail('sheet_size.height', 'must equal rows * frame_size.height');
    }
    if (rows !== Math.ceil(frameCount / columns)) {
        return fail('rows', 'must be the minimum row count needed for frame_count');
    }
    const fps = asPositiveNumber(root.fps, 'fps');
    const frameDurationMs = asPositiveNumber(root.frame_duration_ms, 'frame_duration_ms');
    if (Math.abs(frameDurationMs - 1000 / fps) > NOMINAL_FRAME_DURATION_TOLERANCE_MS) {
        return fail('frame_duration_ms', 'does not agree with fps');
    }
    const playbackDurationSeconds = asPositiveNumber(root.playback_duration_seconds, 'playback_duration_seconds');
    const loop = asBoolean(root.loop, 'loop');
    const pivotObject = asObject(root.pivot, 'pivot');
    const pivotX = asNumber(pivotObject.x, 'pivot.x');
    const pivotY = asNumber(pivotObject.y, 'pivot.y');
    if (pivotX < 0 || pivotX > 1)
        return fail('pivot.x', 'must be between 0 and 1');
    if (pivotY < 0 || pivotY > 1)
        return fail('pivot.y', 'must be between 0 and 1');
    if (pivotObject.space !== 'normalized') {
        return fail('pivot.space', 'must equal "normalized"');
    }
    if (!Array.isArray(root.frames))
        return fail('frames', 'expected an array');
    if (root.frames.length !== frameCount) {
        return fail('frames', 'length must equal frame_count');
    }
    const frames = root.frames.map((frame, index) => parseFrame(frame, index, frameSize, sheetSize, columns));
    const totalDurationMs = frames.reduce((total, frame) => total + frame.durationMs, 0);
    if (Math.abs(totalDurationMs - playbackDurationSeconds * 1000) >
        MANIFEST_DURATION_TOLERANCE_MS) {
        return fail('playback_duration_seconds', 'must equal the sum of per-frame duration_ms values');
    }
    return {
        schemaVersion: 1,
        name,
        image,
        frameSize,
        sheetSize,
        frameCount,
        columns,
        rows,
        fps,
        frameDurationMs,
        playbackDurationSeconds,
        loop,
        pivot: { x: pivotX, y: pivotY, space: 'normalized' },
        frames,
        preview: parseOptionalFileName(root.preview, 'preview'),
        timingPlan: parseOptionalFileName(root.timing_plan, 'timing_plan'),
    };
}
function sourceFileName(src) {
    const withoutQuery = src.split(/[?#]/, 1)[0] || '';
    const segments = withoutQuery.replace(/\\/g, '/').split('/');
    return decodeURIComponent(segments[segments.length - 1] || '');
}
function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Unable to load sprite sheet: ${src}`));
        image.src = src;
    });
}
/**
 * Load and validate a sprite animation by stable asset_manifest id.
 */
export async function loadSpriteAnimation(assetId) {
    await assetsReady;
    const source = getAsset(assetId);
    if (!source)
        throw new Error(`Unknown sprite animation asset: ${assetId}`);
    if (source.kind !== 'animation') {
        throw new Error(`Asset "${assetId}" is ${source.kind}, not an animation`);
    }
    const response = await fetch(source.manifestSrc, { cache: 'no-store' });
    if (!response.ok) {
        throw new Error(`Unable to load sprite animation manifest: ${response.status}`);
    }
    const manifest = parseSpriteAnimationManifest(await response.json());
    if (sourceFileName(source.src) !== manifest.image) {
        throw new Error(`Sprite animation "${assetId}" sheet does not match manifest image "${manifest.image}"`);
    }
    const image = await loadImage(source.src);
    if (image.naturalWidth !== manifest.sheetSize.width ||
        image.naturalHeight !== manifest.sheetSize.height) {
        throw new Error(`Sprite animation "${assetId}" sheet dimensions do not match animation manifest`);
    }
    let durationMs = 0;
    const frameEndTimesMs = manifest.frames.map((frame) => {
        durationMs += frame.durationMs;
        return durationMs;
    });
    return {
        assetId,
        sheetSrc: source.src,
        manifestSrc: source.manifestSrc,
        previewSrc: source.previewSrc,
        manifest,
        image,
        durationMs,
        frameEndTimesMs,
    };
}
/**
 * Map elapsed playback time to a chronological frame.
 * Looping animations wrap; one-shot animations hold their final frame.
 */
export function getSpriteAnimationFrameIndex(animation, elapsedMs) {
    if (!Number.isFinite(elapsedMs)) {
        throw new Error('Sprite animation elapsedMs must be finite');
    }
    const nonNegativeElapsed = Math.max(0, elapsedMs);
    const playbackMs = animation.manifest.loop
        ? nonNegativeElapsed % animation.durationMs
        : Math.min(nonNegativeElapsed, animation.durationMs);
    if (!animation.manifest.loop && playbackMs >= animation.durationMs) {
        return animation.manifest.frameCount - 1;
    }
    let low = 0;
    let high = animation.frameEndTimesMs.length - 1;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (playbackMs < animation.frameEndTimesMs[middle]) {
            high = middle;
        }
        else {
            low = middle + 1;
        }
    }
    return low;
}
export function getSpriteAnimationFrame(animation, elapsedMs) {
    return animation.manifest.frames[getSpriteAnimationFrameIndex(animation, elapsedMs)];
}
/** Draw the elapsed frame from the loaded sheet onto a Canvas 2D context. */
export function drawSpriteAnimationFrame(ctx, animation, elapsedMs, options = {}) {
    const frame = getSpriteAnimationFrame(animation, elapsedMs);
    const x = options.x ?? 0;
    const y = options.y ?? 0;
    const width = options.width ?? frame.width;
    const height = options.height ?? frame.height;
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
        throw new Error('Sprite animation draw rectangle must be finite and have positive size');
    }
    ctx.drawImage(animation.image, frame.x, frame.y, frame.width, frame.height, x, y, width, height);
    return frame;
}
/**
 * Return a DOM background-image style for the elapsed frame.
 * backgroundSize is derived from the validated sheet_size, never a fixed atlas size.
 */
export function spriteAnimationFrameStyle(animation, elapsedMs) {
    const frame = getSpriteAnimationFrame(animation, elapsedMs);
    const { width, height } = animation.manifest.sheetSize;
    return {
        backgroundImage: `url(${animation.sheetSrc})`,
        backgroundPosition: `-${frame.x}px -${frame.y}px`,
        backgroundSize: `${width}px ${height}px`,
        backgroundRepeat: 'no-repeat',
        width: `${frame.width}px`,
        height: `${frame.height}px`,
    };
}
