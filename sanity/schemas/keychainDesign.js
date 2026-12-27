import BuilderQuickOpenInput from "../components/BuilderQuickOpenInput";

const RING_IDS = Array.from({ length: 10 }, (_, index) => {
	const value = `ring-${String(index + 1).padStart(2, "0")}`;
	return { title: `Móc ${String(index + 1).padStart(2, "0")}`, value };
});

const SIZE_OPTIONS = [3, 4, 5, 6, 7, 8, 9, 10].map((value) => ({
	title: `${value} cm`,
	value,
}));

const FRAME_OPTIONS = [
	["bear", "Gấu"], ["cat", "Mèo"], ["circle", "Tròn"], ["cloud", "Mây"],
	["diamond", "Kim cương"], ["drop", "Giọt nước"], ["flower", "Hoa"], ["heart", "Trái tim"],
	["hexagon", "Lục giác"], ["landscape", "Phong cảnh"], ["oval", "Oval"],
	["polaroid", "Polaroid"], ["portrait", "Chân dung"], ["rounded-square", "Vuông bo góc"],
	["rounded-star", "Sao bo góc"], ["shield", "Khiên"], ["speech-bubble", "Bong bóng thoại"], ["ticket", "Vé"],
].map(([value, title]) => ({ title, value }));

const ACRYLIC_OPTIONS = [
	["clear", "Trong suốt"], ["red", "Đỏ"], ["yellow", "Vàng"], ["orange", "Cam"],
	["green", "Xanh lá"], ["blue", "Xanh dương"], ["white", "Trắng"], ["black", "Đen"],
].map(([value, title]) => ({ title, value }));

const THICKNESS_OPTIONS = [2, 3, 5].map((value) => ({ title: `${value} mm`, value }));

const PRINT_SIDE_OPTIONS = [
	{ title: "1 mặt", value: 1 },
	{ title: "2 mặt", value: 2 },
];

const BACK_MODE_OPTIONS = [
	{ title: "Nhìn xuyên mica", value: "through-acrylic" },
	{ title: "Lót trắng", value: "white" },
	{ title: "Lật ảnh mặt trước", value: "mirror-front" },
	{ title: "Ảnh riêng", value: "custom" },
	{ title: "Màu vật liệu", value: "material" },
];

const SHAPE_TYPE_OPTIONS = [
	{ title: "Khung có sẵn", value: "frame" },
	{ title: "Cắt theo ảnh", value: "die-cut" },
];

const TRANSFORM_FIELDS = [
	{ name: "xMm", title: "Dịch ngang (mm)", type: "number" },
	{ name: "yMm", title: "Dịch dọc (mm)", type: "number" },
	{ name: "scale", title: "Tỷ lệ ảnh", type: "number" },
	{ name: "rotation", title: "Góc xoay (độ)", type: "number" },
	{ name: "flipX", title: "Lật ngang", type: "boolean" },
];

const IMAGE_FACE_FIELDS = [
	{
		name: "useProcessed",
		title: "Đang dùng ảnh đã xử lý",
		type: "boolean",
		description: "Ảnh gốc được giữ lại để có thể chuyển về bản ban đầu.",
	},
	{ name: "image", title: "Ảnh gốc", type: "image", options: { hotspot: false } },
	{
		name: "processedImage",
		title: "Ảnh đã xử lý nền",
		type: "image",
		options: { hotspot: false },
		hidden: ({ parent }) => !parent?.processedImage,
	},
	{
		name: "transform",
		title: "Vị trí & Tọa độ ảnh",
		type: "object",
		options: { collapsible: true, collapsed: true, columns: 2 },
		fields: TRANSFORM_FIELDS,
	},
];

export default {
	name: "keychainDesign",
	title: "Keychain Design Snapshot",
	type: "document",
	readOnly: true,
	description: "Snapshot thiết kế móc khóa được tạo từ builder.",
	fields: [
		{
			name: "exported",
			title: "Đã xuất ảnh",
			type: "boolean",
			initialValue: false,
			readOnly: true,
			description: "true nếu người dùng đã xuất PNG hoặc tải bản duyệt 2 mặt; false nếu chỉ mới tải ảnh lên.",
		},
		{
			name: "exportDetails",
			title: "Tùy chọn xuất ảnh",
			type: "object",
			readOnly: true,
			hidden: ({ document }) => !document?.exported && !document?.exportDetails,
			options: { collapsible: true, collapsed: false, columns: 2 },
			fields: [
				{
					name: "format",
					title: "Loại xuất",
					type: "string",
					options: {
						list: [
							{ title: "Xuất ảnh PNG", value: "png" },
							{ title: "Bản duyệt 2 mặt", value: "customer-proof" },
						],
					},
				},
				{
					name: "faceMode",
					title: "Mặt xuất",
					type: "string",
					options: {
						list: [
							{ title: "Mặt trước", value: "front" },
							{ title: "Mặt sau", value: "back" },
							{ title: "Cả 2 mặt", value: "both" },
							{ title: "Đường viền cắt", value: "cutline" },
						],
					},
				},
				{
					name: "scope",
					title: "Phạm vi",
					type: "string",
					options: {
						list: [
							{ title: "Kèm khoen", value: "full-keychain" },
							{ title: "Chỉ miếng mica", value: "charm-only" },
						],
					},
				},
				{
					name: "scale",
					title: "Hệ số phân giải",
					type: "number",
				},
				{
					name: "pxPerCm",
					title: "Độ phân giải (px/cm)",
					type: "number",
				},
				{
					name: "proofTheme",
					title: "Nền bản duyệt",
					type: "string",
					options: {
						list: [
							{ title: "Sáng", value: "light" },
							{ title: "Trung tính", value: "neutral" },
							{ title: "Tối", value: "dark" },
						],
					},
				},
				{
					name: "exportedAt",
					title: "Thời điểm xuất",
					type: "datetime",
				},
			],
		},
		{
			name: "builderQuickOpen",
			title: "Link mở nhanh thiết kế",
			type: "string",
			readOnly: true,
			inputComponent: BuilderQuickOpenInput,
		},
		{
			name: "config",
			title: "Cấu hình thiết kế",
			type: "object",
			readOnly: true,
			options: { collapsible: false },
			fieldsets: [
				{
					name: "specs",
					title: "Thông số Vật tư & Gia công",
					options: { collapsible: false, columns: 2 },
				},
				{
					name: "cutting",
					title: "Hình dạng & Đường cắt Laser",
					options: { collapsible: true, collapsed: false },
				},
			],
			fields: [
				{
					name: "sizeCm",
					title: "Kích thước thành phẩm (cm)",
					type: "number",
					fieldset: "specs",
					options: { list: SIZE_OPTIONS },
				},
				{
					name: "ringId",
					title: "Kiểu móc",
					type: "string",
					fieldset: "specs",
					options: { list: RING_IDS },
				},
				{
					name: "acrylicId",
					title: "Màu mica",
					type: "string",
					fieldset: "specs",
					options: { list: ACRYLIC_OPTIONS },
				},
				{
					name: "material",
					title: "Độ dày vật liệu",
					type: "object",
					fieldset: "specs",
					options: { collapsible: false },
					fields: [
						{
							name: "thicknessMm",
							title: "Độ dày mica (mm)",
							type: "number",
							options: { list: THICKNESS_OPTIONS },
						},
					],
				},
				{
					name: "printSides",
					title: "Số mặt in",
					type: "number",
					fieldset: "specs",
					options: { list: PRINT_SIDE_OPTIONS },
				},
				{
					name: "backMode",
					title: "Cách hiển thị mặt sau",
					type: "string",
					fieldset: "specs",
					options: { list: BACK_MODE_OPTIONS },
				},
				{
					name: "shape",
					title: "Hình dạng",
					type: "object",
					fieldset: "cutting",
					options: { collapsible: false },
					fields: [
						{
							name: "type",
							title: "Kiểu tạo hình",
							type: "string",
							options: { list: SHAPE_TYPE_OPTIONS, layout: "radio" },
						},
						{
							name: "frameId",
							title: "Khung",
							type: "string",
							options: { list: FRAME_OPTIONS },
							hidden: ({ parent }) => parent?.type !== "frame",
						},
						{
							name: "paddingMm",
							title: "Khoảng viền cắt (mm)",
							type: "number",
							hidden: true,
						},
						{
							name: "smoothness",
							title: "Độ mượt đường cắt",
							type: "number",
							hidden: true,
						},
					],
				},
				{
					name: "cutBorderPx",
					title: "Viền cắt ảnh (px)",
					type: "number",
					fieldset: "cutting",
				},
				{
					name: "front",
					title: "File in Mặt trước",
					type: "object",
					options: { collapsible: true, collapsed: false },
					fields: IMAGE_FACE_FIELDS,
				},
				{
					name: "backCustom",
					title: "File in Mặt sau riêng",
					type: "object",
					hidden: ({ parent }) => parent?.backMode !== "custom",
					options: { collapsible: true, collapsed: false },
					fields: IMAGE_FACE_FIELDS,
				},
				{
					name: "version",
					title: "Phiên bản cấu hình",
					type: "number",
					hidden: true,
				},
			],
		},
	],
	preview: {
		select: {
			exported: "exported",
			shapeType: "config.shape.type",
			frameId: "config.shape.frameId",
			sizeCm: "config.sizeCm",
			acrylicId: "config.acrylicId",
			thicknessMm: "config.material.thicknessMm",
			printSides: "config.printSides",
			frontImage: "config.front.image",
			frontProcessedImage: "config.front.processedImage",
			useProcessed: "config.front.useProcessed",
			createdAt: "_createdAt",
		},
		prepare: ({
			exported,
			shapeType,
			frameId,
			sizeCm,
			acrylicId,
			thicknessMm,
			printSides,
			frontImage,
			frontProcessedImage,
			useProcessed,
			createdAt,
		}) => {
			const frameTitle = FRAME_OPTIONS.find((item) => item.value === frameId)?.title || "Thiết kế";
			const acrylicTitle = ACRYLIC_OPTIONS.find((item) => item.value === acrylicId)?.title || acrylicId;
			const exportStatusLabel = exported === false ? "Chưa xuất" : "Đã xuất";
			const subtitleParts = [
				exportStatusLabel,
				sizeCm ? `${sizeCm}cm` : null,
				acrylicTitle || null,
				thicknessMm ? `${thicknessMm}mm` : null,
				printSides ? `${printSides} mặt` : null,
				createdAt ? new Date(createdAt).toLocaleString("vi-VN") : null,
			].filter(Boolean);
			return {
				title: shapeType === "die-cut" ? "Móc khóa · Cắt theo ảnh" : `Móc khóa · ${frameTitle}`,
				subtitle: subtitleParts.length ? subtitleParts.join(" · ") : "Snapshot thiết kế",
				media: useProcessed && frontProcessedImage ? frontProcessedImage : frontImage,
			};
		},
	},
	orderings: [{ name: "createdAtDesc", title: "Mới nhất", by: [{ field: "_createdAt", direction: "desc" }] }],
};
