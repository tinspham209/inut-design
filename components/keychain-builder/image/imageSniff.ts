export type CanonicalImageMime = "image/png" | "image/jpeg" | "image/webp";
export type CanonicalImageFormat = "png" | "jpeg" | "webp";

export type SniffedImageMetadata = {
	mime: CanonicalImageMime;
	format: CanonicalImageFormat;
	width: number;
	height: number;
	exifOrientation?: number;
	orientedWidth: number;
	orientedHeight: number;
	hasAlphaChannelHint: boolean;
};

export const MAX_LOCAL_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_LOCAL_IMAGE_PIXELS = 40_000_000;
export const MAX_EXPORT_IMAGE_DIMENSION = 2048;

const EXTENSION_TO_MIME: Record<string, CanonicalImageMime> = {
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	webp: "image/webp",
};

const MISLEADING_KNOWN_EXTENSIONS = new Set([
	"gif",
	"svg",
	"bmp",
	"ico",
	"tif",
	"tiff",
	"heic",
	"heif",
	"avif",
	"pdf",
	"html",
	"htm",
	"txt",
	"json",
	"xml",
	"js",
	"mjs",
	"ts",
	"exe",
	"zip",
]);

const MIME_TO_DEFAULT_EXT: Record<CanonicalImageMime, string> = {
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/webp": "webp",
};

function uint32be(bytes: Uint8Array, offset: number): number {
	return (
		(((bytes[offset] ?? 0) << 24) |
			((bytes[offset + 1] ?? 0) << 16) |
			((bytes[offset + 2] ?? 0) << 8) |
			(bytes[offset + 3] ?? 0)) >>>
		0
	);
}

function uint32le(bytes: Uint8Array, offset: number): number {
	return (
		((bytes[offset] ?? 0) |
			((bytes[offset + 1] ?? 0) << 8) |
			((bytes[offset + 2] ?? 0) << 16) |
			((bytes[offset + 3] ?? 0) << 24)) >>>
		0
	);
}

function uint16be(bytes: Uint8Array, offset: number): number {
	return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function uint16le(bytes: Uint8Array, offset: number): number {
	return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function uint24le(bytes: Uint8Array, offset: number): number {
	return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16);
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
	let out = "";
	for (let i = 0; i < length; i += 1) {
		out += String.fromCharCode(bytes[start + i] ?? 0);
	}
	return out;
}

function parsePngMetadata(bytes: Uint8Array): SniffedImageMetadata {
	const sig = [137, 80, 78, 71, 13, 10, 26, 10];
	if (bytes.length < 24 || sig.some((value, idx) => bytes[idx] !== value)) {
		throw new Error("Tệp PNG bị lỗi hoặc không hợp lệ.");
	}
	let width = 0;
	let height = 0;
	let hasAlphaChannelHint = false;
	let foundIend = false;

	for (let offset = 8; offset + 12 <= bytes.length; ) {
		const chunkLength = uint32be(bytes, offset);
		const chunkEnd = offset + 12 + chunkLength;
		if (chunkEnd > bytes.length) {
			throw new Error("Tệp PNG bị cắt ngắn hoặc hỏng dữ liệu.");
		}
		const chunkType = ascii(bytes, offset + 4, 4);
		if (offset === 8 && (chunkLength !== 13 || chunkType !== "IHDR")) {
			throw new Error("Tệp PNG không có phần đầu IHDR hợp lệ.");
		}
		if (chunkType === "IHDR") {
			width = uint32be(bytes, offset + 8);
			height = uint32be(bytes, offset + 12);
			const colorType = bytes[offset + 17] ?? 0;
			if (colorType === 4 || colorType === 6) {
				hasAlphaChannelHint = true;
			}
		} else if (chunkType === "tRNS") {
			hasAlphaChannelHint = true;
		} else if (chunkType === "IEND") {
			if (chunkLength !== 0 || chunkEnd !== bytes.length) {
				throw new Error("Tệp PNG bị hỏng phần kết thúc.");
			}
			foundIend = true;
			break;
		}
		offset = chunkEnd;
	}

	if (!foundIend || width <= 0 || height <= 0) {
		throw new Error("Không đọc được kích thước tệp PNG.");
	}

	return {
		mime: "image/png",
		format: "png",
		width,
		height,
		orientedWidth: width,
		orientedHeight: height,
		hasAlphaChannelHint,
	};
}

function parseExifOrientation(bytes: Uint8Array, start: number, length: number): number | undefined {
	if (length < 14 || start + length > bytes.length) return undefined;
	if (ascii(bytes, start, 6) !== "Exif\0\0") return undefined;
	const tiffStart = start + 6;
	const endian = ascii(bytes, tiffStart, 2);
	const little = endian === "II";
	const big = endian === "MM";
	if (!little && !big) return undefined;
	const readU16 = (off: number) => (little ? uint16le(bytes, off) : uint16be(bytes, off));
	const readU32 = (off: number) => (little ? uint32le(bytes, off) : uint32be(bytes, off));
	if (readU16(tiffStart + 2) !== 42) return undefined;
	const ifdOffset = readU32(tiffStart + 4);
	const ifdStart = tiffStart + ifdOffset;
	if (ifdStart + 2 > start + length) return undefined;
	const entryCount = readU16(ifdStart);
	for (let i = 0; i < entryCount; i += 1) {
		const entryOffset = ifdStart + 2 + i * 12;
		if (entryOffset + 12 > start + length) break;
		const tag = readU16(entryOffset);
		if (tag === 0x0112) {
			const value = readU16(entryOffset + 8);
			if (value >= 1 && value <= 8) return value;
			return undefined;
		}
	}
	return undefined;
}

function parseJpegMetadata(bytes: Uint8Array): SniffedImageMetadata {
	if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
		throw new Error("Tệp JPEG bị lỗi hoặc không hợp lệ.");
	}
	let offset = 2;
	const sofMarkers = new Set([
		0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
	]);
	let width = 0;
	let height = 0;
	let exifOrientation: number | undefined;

	while (offset + 3 < bytes.length) {
		if (bytes[offset] !== 0xff) {
			throw new Error("Tệp JPEG bị hỏng cấu trúc.");
		}
		while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
		if (offset >= bytes.length) break;
		const marker = bytes[offset];
		offset += 1;
		if (marker === 0xd9 || marker === 0xda) break;
		if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
		if (offset + 2 > bytes.length) throw new Error("Tệp JPEG bị cắt ngắn.");
		const segmentLength = uint16be(bytes, offset);
		if (segmentLength < 2 || offset + segmentLength > bytes.length) {
			throw new Error("Tệp JPEG bị cắt ngắn hoặc hỏng dữ liệu.");
		}
		if (marker === 0xe1 && exifOrientation === undefined) {
			exifOrientation = parseExifOrientation(bytes, offset + 2, segmentLength - 2);
		}
		if (sofMarkers.has(marker)) {
			if (segmentLength < 7) throw new Error("Tệp JPEG không có thông tin kích thước hợp lệ.");
			height = uint16be(bytes, offset + 3);
			width = uint16be(bytes, offset + 5);
			break;
		}
		offset += segmentLength;
	}

	if (width <= 0 || height <= 0) {
		throw new Error("Không đọc được kích thước tệp JPEG.");
	}
	// Check EOI marker at tail (allow trailing padding zeros only if standard EOI present at end)
	if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) {
		throw new Error("Tệp JPEG bị cắt ngắn hoặc hỏng phần kết thúc.");
	}

	const swapsAxes =
		exifOrientation === 5 ||
		exifOrientation === 6 ||
		exifOrientation === 7 ||
		exifOrientation === 8;

	return {
		mime: "image/jpeg",
		format: "jpeg",
		width,
		height,
		exifOrientation,
		orientedWidth: swapsAxes ? height : width,
		orientedHeight: swapsAxes ? width : height,
		hasAlphaChannelHint: false,
	};
}

function parseWebpMetadata(bytes: Uint8Array): SniffedImageMetadata {
	if (bytes.length < 16 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") {
		throw new Error("Tệp WebP bị lỗi hoặc không hợp lệ.");
	}
	if (uint32le(bytes, 4) + 8 !== bytes.length) {
		throw new Error("Tệp WebP bị cắt ngắn hoặc hỏng dữ liệu.");
	}
	for (let offset = 12; offset + 8 <= bytes.length; ) {
		const chunk = ascii(bytes, offset, 4);
		const chunkLength = uint32le(bytes, offset + 4);
		const dataStart = offset + 8;
		if (dataStart + chunkLength > bytes.length) {
			throw new Error("Tệp WebP bị hỏng dữ liệu.");
		}
		const payload = bytes.subarray(dataStart, dataStart + chunkLength);
		if (chunk === "VP8X" && payload.length >= 10) {
			const width = uint24le(payload, 4) + 1;
			const height = uint24le(payload, 7) + 1;
			const hasAlpha = Boolean((payload[0] ?? 0) & 0x10);
			return {
				mime: "image/webp",
				format: "webp",
				width,
				height,
				orientedWidth: width,
				orientedHeight: height,
				hasAlphaChannelHint: hasAlpha,
			};
		}
		if (chunk === "VP8L" && payload.length >= 5 && payload[0] === 0x2f) {
			const bits = uint32le(payload, 1);
			const width = (bits & 0x3fff) + 1;
			const height = ((bits >>> 14) & 0x3fff) + 1;
			return {
				mime: "image/webp",
				format: "webp",
				width,
				height,
				orientedWidth: width,
				orientedHeight: height,
				hasAlphaChannelHint: true,
			};
		}
		if (
			chunk === "VP8 " &&
			payload.length >= 10 &&
			payload[3] === 0x9d &&
			payload[4] === 0x01 &&
			payload[5] === 0x2a
		) {
			const width = (uint16le(bytes, dataStart + 6) & 0x3fff) >>> 0;
			const height = (uint16le(bytes, dataStart + 8) & 0x3fff) >>> 0;
			if (width <= 0 || height <= 0) throw new Error("Không đọc được kích thước tệp WebP.");
			return {
				mime: "image/webp",
				format: "webp",
				width,
				height,
				orientedWidth: width,
				orientedHeight: height,
				hasAlphaChannelHint: false,
			};
		}
		offset = dataStart + chunkLength + (chunkLength % 2);
	}
	throw new Error("Không đọc được kích thước tệp WebP.");
}

/** Sniff magic bytes and parse header dimensions/EXIF for PNG, JPEG, or WebP without Node Buffer. */
export function sniffImageBytes(bytes: Uint8Array): SniffedImageMetadata {
	if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
		throw new Error("Tệp ảnh trống hoặc không hợp lệ.");
	}
	if (bytes.length > MAX_LOCAL_IMAGE_BYTES) {
		throw new Error("Ảnh không được vượt quá 10 MB.");
	}
	// PNG
	if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
		return parsePngMetadata(bytes);
	}
	// JPEG
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return parseJpegMetadata(bytes);
	}
	// WebP
	if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
		return parseWebpMetadata(bytes);
	}
	throw new Error("Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.");
}

function normalizeDeclaredMime(rawMime: string): CanonicalImageMime | "" | "unsupported" {
	const cleaned = (rawMime || "").trim().toLowerCase();
	if (!cleaned) return "";
	if (cleaned === "image/png") return "image/png";
	if (cleaned === "image/jpeg" || cleaned === "image/jpg") return "image/jpeg";
	if (cleaned === "image/webp") return "image/webp";
	return "unsupported";
}

function normalizeFilenameForMime(rawName: string | undefined, mime: CanonicalImageMime): string {
	const trimmed = (rawName || "").trim();
	const defaultExt = MIME_TO_DEFAULT_EXT[mime];
	if (!trimmed) return `keychain-image.${defaultExt}`;
	const base = trimmed.split(/[\\/]/).pop() || "";
	const dotIdx = base.lastIndexOf(".");
	if (dotIdx <= 0) {
		return `${base || "keychain-image"}.${defaultExt}`;
	}
	const stem = base.slice(0, dotIdx);
	const rawExt = base.slice(dotIdx + 1).toLowerCase();
	if (EXTENSION_TO_MIME[rawExt] === mime) {
		return `${stem}.${rawExt}`;
	}
	return `${stem}.${defaultExt}`;
}

/** Validate magic bytes, MIME compatibility, filename extension, and 40 MP header ceiling. */
export function inspectLocalImageBytes(
	bytes: Uint8Array,
	declaredMime: string,
	filename?: string
): { metadata: SniffedImageMetadata; normalizedMime: CanonicalImageMime; normalizedName: string } {
	const metadata = sniffImageBytes(bytes);

	const normalizedDeclared = normalizeDeclaredMime(declaredMime);
	if (normalizedDeclared === "unsupported") {
		throw new Error("Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.");
	}
	if (normalizedDeclared && normalizedDeclared !== metadata.mime) {
		throw new Error("Định dạng tệp không khớp với nội dung ảnh thực tế.");
	}

	const baseName = (filename || "").trim().split(/[\\/]/).pop() || "";
	const dotIdx = baseName.lastIndexOf(".");
	if (dotIdx > 0 && dotIdx < baseName.length - 1) {
		const ext = baseName.slice(dotIdx + 1).toLowerCase();
		const extMime = EXTENSION_TO_MIME[ext];
		if (extMime && extMime !== metadata.mime) {
			throw new Error("Đuôi tệp không khớp với nội dung ảnh thực tế.");
		}
		if (!extMime && MISLEADING_KNOWN_EXTENSIONS.has(ext)) {
			throw new Error("Đuôi tệp không hợp lệ. Vui lòng chọn tệp PNG, JPEG hoặc WebP.");
		}
	}

	if (metadata.width * metadata.height > MAX_LOCAL_IMAGE_PIXELS) {
		throw new Error("Ảnh thiết kế có độ phân giải quá lớn (tối đa 40 MP).");
	}

	return {
		metadata,
		normalizedMime: metadata.mime,
		normalizedName: normalizeFilenameForMime(filename, metadata.mime),
	};
}
