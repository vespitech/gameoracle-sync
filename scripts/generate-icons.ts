/**
 * Generates crisp PNG extension icons (16, 32, 48, 128px) using only Node's
 * built-in `zlib`, plus the canonical SVG source in `assets/icons/icon.svg`.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128] as const;
const ICONS_DIR = resolve('assets/icons');
const STORE_DIR = resolve('assets/store');

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i += 1) {
		crc ^= bytes[i];
		for (let bit = 0; bit < 8; bit += 1) {
			crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
		}
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
	const out = new Uint8Array(12 + data.length);
	const view = new DataView(out.buffer);
	view.setUint32(0, data.length, false);
	for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
	out.set(data, 8);
	const crcInput = out.subarray(4, 8 + data.length);
	view.setUint32(8 + data.length, crc32(crcInput), false);
	return out;
}

function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
	const raw = new Uint8Array(height * (1 + width * 4));
	for (let y = 0; y < height; y += 1) {
		const rowOffset = y * (1 + width * 4);
		raw[rowOffset] = 0; // filter: None
		raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowOffset + 1);
	}
	const ihdr = new Uint8Array(13);
	const view = new DataView(ihdr.buffer);
	view.setUint32(0, width, false);
	view.setUint32(4, height, false);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 6; // RGBA
	ihdr[10] = 0;
	ihdr[11] = 0;
	ihdr[12] = 0;

	const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
	const compressed = deflateSync(raw, { level: 9 });
	const chunks = [
		signature,
		pngChunk('IHDR', ihdr),
		pngChunk('IDAT', new Uint8Array(compressed)),
		pngChunk('IEND', new Uint8Array(0))
	];
	const total = chunks.reduce((sum, c) => sum + c.length, 0);
	const png = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		png.set(chunk, offset);
		offset += chunk.length;
	}
	return png;
}

/** Render a dark crimson rounded-square emblem with a crisp white oracle ring. */
function renderIcon(size: number): Uint8Array {
	const rgba = new Uint8Array(size * size * 4);
	const radius = size * 0.22;
	const cx = (size - 1) / 2;
	const cy = (size - 1) / 2;
	const outerR = size * 0.31;
	const innerR = size * 0.19;
	const dotR = size * 0.085;

	for (let y = 0; y < size; y += 1) {
		for (let x = 0; x < size; x += 1) {
			const idx = (y * size + x) * 4;
			// Rounded square SDF
			const qx = Math.abs(x - cx) - (size / 2 - radius - 0.5);
			const qy = Math.abs(y - cy) - (size / 2 - radius - 0.5);
			const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
			const alphaBg = Math.max(0, Math.min(1, 0.5 - outside));
			if (alphaBg <= 0) continue;

			// Crimson dark gradient background
			const t = (x + y) / (2 * size);
			let r = 200 * (1 - t * 0.35) + 18 * (t * 0.35);
			let g = 29 * (1 - t * 0.45) + 12 * (t * 0.45);
			let b = 37 * (1 - t * 0.35) + 22 * (t * 0.35);

			// Subtle inner border
			if (outside > -Math.max(1.2, size * 0.04)) {
				r = Math.min(255, r + 40);
				g = Math.min(255, g + 22);
				b = Math.min(255, b + 28);
			}

			// White concentric ring + center dot
			const dist = Math.hypot(x - cx, y - cy);
			const onRing = dist <= outerR && dist >= innerR;
			const inDot = dist <= dotR;
			if (onRing || inDot) {
				r = 250;
				g = 247;
				b = 252;
			}

			rgba[idx] = Math.round(r);
			rgba[idx + 1] = Math.round(g);
			rgba[idx + 2] = Math.round(b);
			rgba[idx + 3] = Math.round(alphaBg * 255);
		}
	}
	return encodePng(size, size, rgba);
}

const SVG_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#c81d25"/>
      <stop offset="100%" stop-color="#7f101b"/>
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#bg)" stroke="#ffffff" stroke-opacity="0.22" stroke-width="3"/>
  <circle cx="64" cy="64" r="32" fill="none" stroke="#faf7fc" stroke-width="14"/>
  <circle cx="64" cy="64" r="11" fill="#faf7fc"/>
</svg>
`;

mkdirSync(ICONS_DIR, { recursive: true });
mkdirSync(STORE_DIR, { recursive: true });
writeFileSync(resolve(ICONS_DIR, 'icon.svg'), SVG_SOURCE);

for (const size of SIZES) {
	const png = renderIcon(size);
	writeFileSync(resolve(ICONS_DIR, `icon-${size}.png`), png);
	if (size === 128) {
		writeFileSync(resolve(STORE_DIR, 'icon-128.png'), png);
	}
}
console.log(`Generated icons in ${ICONS_DIR} and ${STORE_DIR}`);
