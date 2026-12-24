import {
	PILOT_DETERMINISTIC_DOS_DATE,
	PILOT_DETERMINISTIC_DOS_TIME,
} from "./types";

const LOCAL_FILE_HEADER_SIG = 0x04034b50;
const CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const ZIP_VERSION_MADE_BY = 20;
const ZIP_VERSION_EXTRACT = 20;
const ZIP_FLAG_UTF8 = 0x0800;
const ZIP_METHOD_STORE = 0;

const CRC32_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let i = 0; i < 256; i += 1) {
		let c = i;
		for (let j = 0; j < 8; j += 1) {
			c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		}
		table[i] = c >>> 0;
	}
	return table;
})();

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

export function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i += 1) {
		crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

export type ZipInputEntry = {
	path: string;
	bytes: Uint8Array;
};

export type ZipReadEntry = {
	path: string;
	bytes: Uint8Array;
	crc32: number;
	method: number;
	flags: number;
	dosTime: number;
	dosDate: number;
	localHeaderOffset: number;
};

/** Reject traversal, absolute paths, backslashes, control chars, or empty segments. */
export function isSafeZipEntryPath(entryPath: string): boolean {
	if (!entryPath || entryPath.length > 240) return false;
	if (entryPath.startsWith("/") || entryPath.endsWith("/")) return false;
	if (entryPath.includes("\\")) return false;
	for (let i = 0; i < entryPath.length; i += 1) {
		const code = entryPath.charCodeAt(i);
		if (code <= 0x1f || code === 0x7f) return false;
	}
	if (/^[a-zA-Z]:/.test(entryPath)) return false;
	const parts = entryPath.split("/");
	for (const part of parts) {
		if (!part || part === "." || part === "..") return false;
	}
	return true;
}

function compareAscii(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Pure-TS deterministic PKWARE STORE (method 0) ZIP writer.
 * - Sorts entries lexicographically.
 * - Sets UTF-8 flag (bit 11).
 * - Uses fixed DOS timestamp (2026-01-01 00:00:00) for reproducible output.
 * - Rejects unsafe, duplicate, or empty entries.
 */
export function createStoreZip(entries: readonly ZipInputEntry[]): Uint8Array {
	const sorted = [...entries].sort((a, b) => compareAscii(a.path, b.path));
	const seen = new Set<string>();

	const prepared = sorted.map((entry) => {
		if (!isSafeZipEntryPath(entry.path)) {
			throw new Error(`Đường dẫn ZIP không an toàn: ${entry.path}`);
		}
		if (seen.has(entry.path)) {
			throw new Error(`Trùng lặp file trong gói ZIP: ${entry.path}`);
		}
		if (entry.bytes.length === 0) {
			throw new Error(`File rỗng không được phép trong gói ZIP: ${entry.path}`);
		}
		seen.add(entry.path);
		const nameBytes = utf8Encoder.encode(entry.path);
		const checksum = crc32(entry.bytes);
		return {
			path: entry.path,
			nameBytes,
			bytes: entry.bytes,
			crc: checksum,
			localOffset: 0,
		};
	});

	let localTotal = 0;
	let cdTotal = 0;
	for (const item of prepared) {
		item.localOffset = localTotal;
		localTotal += 30 + item.nameBytes.length + item.bytes.length;
		cdTotal += 46 + item.nameBytes.length;
	}

	const totalSize = localTotal + cdTotal + 22;
	const output = new Uint8Array(totalSize);
	const view = new DataView(output.buffer);

	let pos = 0;
	for (const item of prepared) {
		view.setUint32(pos, LOCAL_FILE_HEADER_SIG, true);
		view.setUint16(pos + 4, ZIP_VERSION_EXTRACT, true);
		view.setUint16(pos + 6, ZIP_FLAG_UTF8, true);
		view.setUint16(pos + 8, ZIP_METHOD_STORE, true);
		view.setUint16(pos + 10, PILOT_DETERMINISTIC_DOS_TIME, true);
		view.setUint16(pos + 12, PILOT_DETERMINISTIC_DOS_DATE, true);
		view.setUint32(pos + 14, item.crc, true);
		view.setUint32(pos + 18, item.bytes.length, true);
		view.setUint32(pos + 22, item.bytes.length, true);
		view.setUint16(pos + 26, item.nameBytes.length, true);
		view.setUint16(pos + 28, 0, true); // extra length
		pos += 30;
		output.set(item.nameBytes, pos);
		pos += item.nameBytes.length;
		output.set(item.bytes, pos);
		pos += item.bytes.length;
	}

	const cdStart = pos;
	for (const item of prepared) {
		view.setUint32(pos, CENTRAL_DIR_HEADER_SIG, true);
		view.setUint16(pos + 4, ZIP_VERSION_MADE_BY, true);
		view.setUint16(pos + 6, ZIP_VERSION_EXTRACT, true);
		view.setUint16(pos + 8, ZIP_FLAG_UTF8, true);
		view.setUint16(pos + 10, ZIP_METHOD_STORE, true);
		view.setUint16(pos + 12, PILOT_DETERMINISTIC_DOS_TIME, true);
		view.setUint16(pos + 14, PILOT_DETERMINISTIC_DOS_DATE, true);
		view.setUint32(pos + 16, item.crc, true);
		view.setUint32(pos + 20, item.bytes.length, true);
		view.setUint32(pos + 24, item.bytes.length, true);
		view.setUint16(pos + 28, item.nameBytes.length, true);
		view.setUint16(pos + 30, 0, true); // extra length
		view.setUint16(pos + 32, 0, true); // comment length
		view.setUint16(pos + 34, 0, true); // disk number start
		view.setUint16(pos + 36, 0, true); // internal attrs
		view.setUint32(pos + 38, 0, true); // external attrs
		view.setUint32(pos + 42, item.localOffset, true);
		pos += 46;
		output.set(item.nameBytes, pos);
		pos += item.nameBytes.length;
	}

	view.setUint32(pos, EOCD_SIG, true);
	view.setUint16(pos + 4, 0, true); // disk number
	view.setUint16(pos + 6, 0, true); // cd start disk
	view.setUint16(pos + 8, prepared.length, true);
	view.setUint16(pos + 10, prepared.length, true);
	view.setUint32(pos + 12, cdTotal, true);
	view.setUint32(pos + 16, cdStart, true);
	view.setUint16(pos + 20, 0, true); // comment length

	return output;
}

/**
 * Strict PKWARE STORE ZIP reader/validator.
 * Validates EOCD, Central Directory, Local File Headers, entry safety, uniqueness,
 * non-empty payloads, exact size consistency, and IEEE CRC-32 checksums.
 */
export function readStoreZip(archive: Uint8Array): ZipReadEntry[] {
	if (archive.length < 22) {
		throw new Error("File ZIP quá ngắn, thiếu End of Central Directory.");
	}
	const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);

	// Locate EOCD record from the tail (max comment length = 65535).
	const minEocdOffset = Math.max(0, archive.length - 22 - 65535);
	let eocdOffset = -1;
	for (let i = archive.length - 22; i >= minEocdOffset; i -= 1) {
		if (view.getUint32(i, true) === EOCD_SIG) {
			eocdOffset = i;
			break;
		}
	}
	if (eocdOffset < 0) {
		throw new Error("Không tìm thấy chữ ký EOCD hợp lệ trong ZIP.");
	}

	const diskNumber = view.getUint16(eocdOffset + 4, true);
	const cdStartDisk = view.getUint16(eocdOffset + 6, true);
	const entriesOnDisk = view.getUint16(eocdOffset + 8, true);
	const totalEntries = view.getUint16(eocdOffset + 10, true);
	const cdSize = view.getUint32(eocdOffset + 12, true);
	const cdOffset = view.getUint32(eocdOffset + 16, true);
	const commentLen = view.getUint16(eocdOffset + 20, true);

	if (diskNumber !== 0 || cdStartDisk !== 0 || entriesOnDisk !== totalEntries) {
		throw new Error("Không hỗ trợ ZIP đa đĩa.");
	}
	if (eocdOffset + 22 + commentLen !== archive.length) {
		throw new Error("Độ dài dữ liệu đuôi ZIP không khớp EOCD.");
	}
	if (cdOffset + cdSize !== eocdOffset) {
		throw new Error("Vị trí/kích thước Central Directory không khớp EOCD.");
	}

	const entries: ZipReadEntry[] = [];
	const seen = new Set<string>();
	let cdPos = cdOffset;
	let expectedLocalOffset = 0;

	for (let i = 0; i < totalEntries; i += 1) {
		if (cdPos + 46 > eocdOffset) {
			throw new Error("Central Directory bị cắt cụt.");
		}
		if (view.getUint32(cdPos, true) !== CENTRAL_DIR_HEADER_SIG) {
			throw new Error("Chữ ký Central Directory Header không hợp lệ.");
		}

		const flags = view.getUint16(cdPos + 8, true);
		const method = view.getUint16(cdPos + 10, true);
		const dosTime = view.getUint16(cdPos + 12, true);
		const dosDate = view.getUint16(cdPos + 14, true);
		const cdCrc = view.getUint32(cdPos + 16, true);
		const cdCompSize = view.getUint32(cdPos + 20, true);
		const cdUncompSize = view.getUint32(cdPos + 24, true);
		const nameLen = view.getUint16(cdPos + 28, true);
		const extraLen = view.getUint16(cdPos + 30, true);
		const fileCommentLen = view.getUint16(cdPos + 32, true);
		const localOffset = view.getUint32(cdPos + 42, true);

		if (cdPos + 46 + nameLen + extraLen + fileCommentLen > eocdOffset) {
			throw new Error("Mục Central Directory vượt ranh giới file.");
		}

		const cdNameBytes = archive.subarray(cdPos + 46, cdPos + 46 + nameLen);
		const entryPath = utf8Decoder.decode(cdNameBytes);
		cdPos += 46 + nameLen + extraLen + fileCommentLen;

		if (!isSafeZipEntryPath(entryPath)) {
			throw new Error(`Phát hiện đường dẫn không an toàn trong ZIP: ${entryPath}`);
		}
		if (seen.has(entryPath)) {
			throw new Error(`Phát hiện file trùng lặp trong ZIP: ${entryPath}`);
		}
		seen.add(entryPath);

		if (method !== ZIP_METHOD_STORE) {
			throw new Error(`Phương thức nén không được hỗ trợ (${method}) cho ${entryPath}`);
		}
		if (cdCompSize !== cdUncompSize || cdUncompSize === 0) {
			throw new Error(`Kích thước không hợp lệ hoặc rỗng cho ${entryPath}`);
		}
		if (localOffset !== expectedLocalOffset) {
			throw new Error(`Local Header offset không liền mạch cho ${entryPath}`);
		}
		if (localOffset + 30 > cdOffset) {
			throw new Error(`Local Header bị cắt cụt cho ${entryPath}`);
		}
		if (view.getUint32(localOffset, true) !== LOCAL_FILE_HEADER_SIG) {
			throw new Error(`Chữ ký Local File Header không hợp lệ cho ${entryPath}`);
		}

		const lFlags = view.getUint16(localOffset + 6, true);
		const lMethod = view.getUint16(localOffset + 8, true);
		const lTime = view.getUint16(localOffset + 10, true);
		const lDate = view.getUint16(localOffset + 12, true);
		const lCrc = view.getUint32(localOffset + 14, true);
		const lCompSize = view.getUint32(localOffset + 18, true);
		const lUncompSize = view.getUint32(localOffset + 22, true);
		const lNameLen = view.getUint16(localOffset + 26, true);
		const lExtraLen = view.getUint16(localOffset + 28, true);

		if (
			lFlags !== flags ||
			lMethod !== method ||
			lTime !== dosTime ||
			lDate !== dosDate ||
			lCrc !== cdCrc ||
			lCompSize !== cdCompSize ||
			lUncompSize !== cdUncompSize ||
			lNameLen !== nameLen
		) {
			throw new Error(`Local Header không khớp Central Directory cho ${entryPath}`);
		}

		const dataStart = localOffset + 30 + lNameLen + lExtraLen;
		const dataEnd = dataStart + lCompSize;
		if (dataEnd > cdOffset) {
			throw new Error(`Dữ liệu file vượt ranh giới ZIP cho ${entryPath}`);
		}

		const lNameBytes = archive.subarray(localOffset + 30, localOffset + 30 + lNameLen);
		if (utf8Decoder.decode(lNameBytes) !== entryPath) {
			throw new Error(`Tên file Local Header không khớp Central Directory cho ${entryPath}`);
		}

		const payload = archive.slice(dataStart, dataEnd);
		const actualCrc = crc32(payload);
		if (actualCrc !== cdCrc) {
			throw new Error(
				`Sai mã kiểm tra CRC-32 cho ${entryPath} (kỳ vọng ${cdCrc.toString(16)}, thực tế ${actualCrc.toString(16)})`,
			);
		}

		expectedLocalOffset = dataEnd;
		entries.push({
			path: entryPath,
			bytes: payload,
			crc32: actualCrc,
			method,
			flags,
			dosTime,
			dosDate,
			localHeaderOffset: localOffset,
		});
	}

	if (cdPos !== eocdOffset) {
		throw new Error("Central Directory có byte thừa không hợp lệ.");
	}
	if (expectedLocalOffset !== cdOffset) {
		throw new Error("Vùng dữ liệu file Local không khớp đầu Central Directory.");
	}

	return entries;
}
