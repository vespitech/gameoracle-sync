/**
 * Creates a deterministic Chrome Web Store ZIP archive from `dist/` without
 * requiring an external `zip` binary (uses Node's built-in `zlib`).
 */

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { EXTENSION_VERSION } from '../src/manifest';

const DIST_DIR = resolve('dist');
const OUT_DIR = resolve('dist-zip');
const ZIP_PATH = resolve(OUT_DIR, `gameoracle-sync-v${EXTENSION_VERSION}.zip`);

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

function listFiles(dir: string): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(dir).sort()) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) {
			files.push(...listFiles(full));
		} else {
			files.push(full);
		}
	}
	return files;
}

function buildZip(rootDir: string): Buffer {
	const files = listFiles(rootDir);
	const localParts: Buffer[] = [];
	const centralParts: Buffer[] = [];
	let offset = 0;

	for (const fullPath of files) {
		const relName = relative(rootDir, fullPath).replaceAll('\\', '/');
		const nameBytes = Buffer.from(relName, 'utf8');
		const content = readFileSync(fullPath);
		const compressed = deflateRawSync(content, { level: 9 });
		const crc = crc32(content);

		// Local file header (30 bytes + name)
		const local = Buffer.alloc(30 + nameBytes.length);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4); // version needed
		local.writeUInt16LE(0, 6); // flags
		local.writeUInt16LE(8, 8); // deflate
		local.writeUInt16LE(0, 10); // mod time (fixed for reproducibility)
		local.writeUInt16LE(0x5421, 12); // mod date (fixed 2022-01-01)
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(compressed.length, 18);
		local.writeUInt32LE(content.length, 22);
		local.writeUInt16LE(nameBytes.length, 26);
		local.writeUInt16LE(0, 28);
		nameBytes.copy(local, 30);

		localParts.push(local, compressed);

		// Central directory header (46 bytes + name)
		const central = Buffer.alloc(46 + nameBytes.length);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(20, 4);
		central.writeUInt16LE(20, 6);
		central.writeUInt16LE(0, 8);
		central.writeUInt16LE(8, 10);
		central.writeUInt16LE(0, 12);
		central.writeUInt16LE(0x5421, 14);
		central.writeUInt32LE(crc, 16);
		central.writeUInt32LE(compressed.length, 20);
		central.writeUInt32LE(content.length, 24);
		central.writeUInt16LE(nameBytes.length, 28);
		central.writeUInt16LE(0, 30);
		central.writeUInt16LE(0, 32);
		central.writeUInt16LE(0, 34);
		central.writeUInt16LE(0, 36);
		central.writeUInt32LE(0, 38);
		central.writeUInt32LE(offset, 42);
		nameBytes.copy(central, 46);

		centralParts.push(central);
		offset += local.length + compressed.length;
	}

	const centralDir = Buffer.concat(centralParts);
	const eocd = Buffer.alloc(22);
	eocd.writeUInt32LE(0x06054b50, 0);
	eocd.writeUInt16LE(0, 4);
	eocd.writeUInt16LE(0, 6);
	eocd.writeUInt16LE(files.length, 8);
	eocd.writeUInt16LE(files.length, 10);
	eocd.writeUInt32LE(centralDir.length, 12);
	eocd.writeUInt32LE(offset, 16);
	eocd.writeUInt16LE(0, 20);

	return Buffer.concat([...localParts, centralDir, eocd]);
}

// Verify production manifest has zero localhost entries before packaging.
const manifestText = readFileSync(resolve(DIST_DIR, 'manifest.json'), 'utf8');
if (/localhost|127\.0\.0\.1/i.test(manifestText)) {
	throw new Error('Production manifest must not reference localhost.');
}

mkdirSync(OUT_DIR, { recursive: true });
const archive = buildZip(DIST_DIR);
writeFileSync(ZIP_PATH, archive);
console.log(`Packaged ${ZIP_PATH} (${archive.length} bytes)`);
