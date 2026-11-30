import type {
	CreateOrderItemLighterInput,
	CreateOrderLighterInput,
	OrderItemLighter,
	OrderLighter,
	PriceTier,
} from "@/models/cart";
import type { ShippingFee } from "@/models/shippingFee";
import { resolveShippingFee, shippingCodeForAddress } from "./shippingDetection";

const TOP_LEVEL_FIELDS = new Set([
	"orderItems",
	"customerName",
	"customerPhone",
	"customerEmail",
	"deliveryAddress",
	"shippingCode",
	"notes",
	"paymentMethod",
]);
const ITEM_FIELDS = new Set([
	"_key",
	"product",
	"lighterType",
	"quantity",
	"designImage",
	"designPreview",
	"builderPreviewUrl",
	"designSourceUrl",
]);
const REFERENCE_FIELDS = new Set(["_ref", "_type"]);
const DESIGN_PREVIEW_FIELDS = new Set(["previewUrl", "rot", "scale", "x", "y"]);

export class LighterOrderError extends Error {
	constructor(
		public code: string,
		message: string,
		public status = 422,
	) {
		super(message);
		this.name = "LighterOrderError";
	}
}

function record(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function rejectUnknown(value: Record<string, unknown>, allowed: Set<string>, label: string) {
	const unknown = Object.keys(value).find((key) => !allowed.has(key));
	if (unknown) throw new LighterOrderError("INVALID_INPUT", `${label} chứa trường không được phép: ${unknown}.`);
}

function text(value: unknown, label: string, max: number): string;
function text(value: unknown, label: string, max: number, optional: true): string | undefined;
function text(value: unknown, label: string, max: number, optional = false): string | undefined {
	if (optional && (value === undefined || value === null || value === "")) return undefined;
	if (typeof value !== "string" || !value.trim() || value.length > max) {
		throw new LighterOrderError("INVALID_INPUT", `${label} không hợp lệ.`);
	}
	return value.trim();
}

function reference(value: unknown, label: string): { _ref: string; _type: "reference" } {
	if (!record(value)) throw new LighterOrderError("INVALID_INPUT", `${label} không hợp lệ.`);
	rejectUnknown(value, REFERENCE_FIELDS, label);
	const id = text(value._ref, label, 128);
	if (value._type !== "reference" || !id || id.startsWith("drafts.")) {
		throw new LighterOrderError("INVALID_INPUT", `${label} không hợp lệ.`);
	}
	return { _ref: id, _type: "reference" };
}

function safeUrl(value: unknown, label: string): string | undefined {
	if (value === undefined || value === null || value === "") return undefined;
	const parsed = text(value, label, 2000);
	try {
		const url = new URL(parsed);
		if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
		return parsed;
	} catch {
		throw new LighterOrderError("INVALID_INPUT", `${label} không hợp lệ.`);
	}
}

function finiteNumber(value: unknown, label: string): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new LighterOrderError("INVALID_INPUT", `${label} không hợp lệ.`);
	}
	return value;
}

function parseDesignImage(value: unknown): CreateOrderItemLighterInput["designImage"] {
	if (value === undefined || value === null) return undefined;
	if (!record(value) || !record(value.asset)) {
		throw new LighterOrderError("INVALID_INPUT", "Ảnh thiết kế không hợp lệ.");
	}
	rejectUnknown(value, new Set(["_type", "asset"]), "Ảnh thiết kế");
	rejectUnknown(value.asset, REFERENCE_FIELDS, "Asset ảnh thiết kế");
	const asset = text(value.asset._ref, "Asset ảnh thiết kế", 256);
	if (value._type !== "image" || value.asset._type !== "reference" || !asset) {
		throw new LighterOrderError("INVALID_INPUT", "Ảnh thiết kế không hợp lệ.");
	}
	return { _type: "image", asset: { _type: "reference", _ref: asset } };
}

function parseItem(value: unknown): CreateOrderItemLighterInput {
	if (!record(value)) throw new LighterOrderError("INVALID_INPUT", "Sản phẩm không hợp lệ.");
	rejectUnknown(value, ITEM_FIELDS, "Sản phẩm");
	const key = text(value._key, "Khóa sản phẩm", 160);
	const quantity = value.quantity;
	if (!Number.isSafeInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 9999) {
		throw new LighterOrderError("INVALID_INPUT", "Số lượng sản phẩm phải từ 1 đến 9999.");
	}
	const product = reference(value.product, "Sản phẩm");
	const lighterType = reference(value.lighterType, "Loại bật lửa");
	let designPreview: CreateOrderItemLighterInput["designPreview"];
	if (value.designPreview !== undefined && value.designPreview !== null) {
		if (!record(value.designPreview)) {
			throw new LighterOrderError("INVALID_INPUT", "Thông tin xem trước thiết kế không hợp lệ.");
		}
		rejectUnknown(value.designPreview, DESIGN_PREVIEW_FIELDS, "Thông tin xem trước thiết kế");
		const previewUrl = safeUrl(value.designPreview.previewUrl, "URL xem trước");
		if (!previewUrl) {
			throw new LighterOrderError("INVALID_INPUT", "Thiếu URL xem trước thiết kế.");
		}
		designPreview = {
			previewUrl,
			rot: finiteNumber(value.designPreview.rot, "Góc xoay"),
			scale: finiteNumber(value.designPreview.scale, "Tỷ lệ"),
			x: finiteNumber(value.designPreview.x, "Tọa độ X"),
			y: finiteNumber(value.designPreview.y, "Tọa độ Y"),
		};
	}
	const builderPreviewUrl = safeUrl(value.builderPreviewUrl, "URL builder");
	const designSourceUrl = safeUrl(value.designSourceUrl, "URL ảnh thiết kế");
	return {
		_key: key,
		product,
		lighterType,
		quantity: quantity as number,
		...(value.designImage !== undefined && { designImage: parseDesignImage(value.designImage) }),
		...(designPreview && { designPreview }),
		...(builderPreviewUrl && { builderPreviewUrl }),
		...(designSourceUrl && { designSourceUrl }),
	};
}

export function parseLighterOrderInput(value: unknown): CreateOrderLighterInput {
	if (!record(value)) throw new LighterOrderError("INVALID_INPUT", "Thông tin đơn hàng không hợp lệ.");
	rejectUnknown(value, TOP_LEVEL_FIELDS, "Đơn hàng");
	const items = value.orderItems;
	if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
		throw new LighterOrderError("EMPTY_CART", "Đơn hàng phải có ít nhất một sản phẩm.");
	}
	const orderItems = items.map(parseItem);
	const keys = new Set(orderItems.map((item) => item._key));
	const pairs = new Set(orderItems.map((item) => `${item.product._ref}:${item.lighterType._ref}`));
	if (keys.size !== orderItems.length || pairs.size !== orderItems.length) {
		throw new LighterOrderError("DUPLICATE_ITEM", "Đơn hàng có sản phẩm hoặc khóa trùng.");
	}
	const customerName = text(value.customerName, "Họ tên", 200);
	const customerPhone = text(value.customerPhone, "Số điện thoại", 32);
	if (!/^[0-9]{10}$/.test(customerPhone)) {
		throw new LighterOrderError("INVALID_PHONE", "Số điện thoại phải gồm đúng 10 chữ số.");
	}
	const customerEmail = text(value.customerEmail, "Email", 254, true);
	if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
		throw new LighterOrderError("INVALID_EMAIL", "Email không hợp lệ.");
	}
	const deliveryAddress = text(value.deliveryAddress, "Địa chỉ giao hàng", 2000);
	if (deliveryAddress.length < 3) {
		throw new LighterOrderError("INVALID_ADDRESS", "Địa chỉ giao hàng chưa đủ chi tiết.");
	}
	if (value.shippingCode !== "da-nang" && value.shippingCode !== "toan-quoc") {
		throw new LighterOrderError("INVALID_SHIPPING", "Phí vận chuyển không hợp lệ.");
	}
	if (value.paymentMethod !== "cod" && value.paymentMethod !== "bank_transfer") {
		throw new LighterOrderError("INVALID_PAYMENT", "Phương thức thanh toán không hợp lệ.");
	}
	return {
		orderItems,
		customerName,
		customerPhone,
		...(customerEmail && { customerEmail }),
		deliveryAddress,
		shippingCode: value.shippingCode,
		...(value.notes !== undefined && { notes: text(value.notes, "Ghi chú", 2000, true) }),
		paymentMethod: value.paymentMethod,
	};
}

export type LighterPricingRecords = {
	products: Array<{ _id: string; name: string; lighterTypeId: string }>;
	types: Array<{ _id: string; name: string; priceTiers: PriceTier[] }>;
	shipping: ShippingFee[];
};

export function authoritativeLighterOrder(
	input: CreateOrderLighterInput,
	records: LighterPricingRecords,
): Omit<OrderLighter, "_type" | "orderNumber" | "orderDate" | "_id"> {
	if (
		!Array.isArray(records?.products) ||
		!Array.isArray(records?.types) ||
		!Array.isArray(records?.shipping)
	) {
		throw new LighterOrderError(
			"CONFIGURATION_ERROR",
			"Không thể tải cấu hình đơn hàng.",
			503,
		);
	}
	const products = new Map(records.products.map((product) => [product._id, product]));
	const types = new Map(records.types.map((type) => [type._id, type]));
	const shipping = resolveShippingFee(input.deliveryAddress, records.shipping);
	if (shipping.status !== "resolved" || shipping.fee.slug !== input.shippingCode) {
		throw new LighterOrderError(
			"SHIPPING_UNAVAILABLE",
			"Phí vận chuyển đã thay đổi. Vui lòng kiểm tra lại địa chỉ.",
			409,
		);
	}
	const orderItems: OrderItemLighter[] = input.orderItems.map((item) => {
		const product = products.get(item.product._ref);
		const lighterType = types.get(item.lighterType._ref);
		if (!product || !lighterType || product.lighterTypeId !== lighterType._id) {
			throw new LighterOrderError(
				"ITEM_UNAVAILABLE",
				"Sản phẩm hoặc loại bật lửa không còn khả dụng.",
				409,
			);
		}
		const tiers = lighterType.priceTiers;
		if (
			!Array.isArray(tiers) ||
			tiers.length === 0 ||
			tiers.some(
				(tier) =>
					!Number.isSafeInteger(tier.quantity) ||
					tier.quantity < 1 ||
					!Number.isSafeInteger(tier.price) ||
					tier.price <= 0,
			) ||
			new Set(tiers.map((tier) => tier.quantity)).size !== tiers.length
		) {
			throw new LighterOrderError(
				"CONFIGURATION_ERROR",
				"Cấu hình giá bật lửa chưa hợp lệ.",
				503,
			);
		}
		const sorted = [...tiers].sort((a, b) => b.quantity - a.quantity);
		const applicable = sorted.find((tier) => item.quantity >= tier.quantity) ||
			[...tiers].sort((a, b) => a.quantity - b.quantity)[0];
		const subtotal = applicable.price * item.quantity;
		if (!Number.isSafeInteger(subtotal) || subtotal < 0) {
			throw new LighterOrderError("INVALID_PRICE", "Thành tiền sản phẩm không hợp lệ.", 503);
		}
		return {
			...item,
			productName: product.name,
			lighterTypeName: lighterType.name,
			unitPrice: applicable.price,
			subtotal,
		};
	});
	const totalAmount = orderItems.reduce((sum, item) => sum + item.subtotal, 0);
	const finalAmount = totalAmount + shipping.fee.fee;
	if (!Number.isSafeInteger(totalAmount) || !Number.isSafeInteger(finalAmount)) {
		throw new LighterOrderError("INVALID_PRICE", "Tổng tiền đơn hàng không hợp lệ.", 503);
	}
	return {
		status: "pending",
		orderItems,
		customerName: input.customerName,
		customerPhone: input.customerPhone,
		...(input.customerEmail && { customerEmail: input.customerEmail }),
		deliveryAddress: input.deliveryAddress,
		totalAmount,
		shippingFee: shipping.fee.fee,
		discount: 0,
		finalAmount,
		...(input.notes && { notes: input.notes }),
		paymentMethod: input.paymentMethod,
		paymentStatus: "pending",
	};
}

export function semanticLighterOrderInput(input: CreateOrderLighterInput | OrderLighter): string {
	const items =
		"shippingCode" in input
			? input.orderItems.map((item) => ({
					_key: item._key,
					product: item.product._ref,
					lighterType: item.lighterType._ref,
					quantity: item.quantity,
					designImage: item.designImage?.asset._ref,
					designPreview: item.designPreview,
					builderPreviewUrl: item.builderPreviewUrl,
					designSourceUrl: item.designSourceUrl,
			  }))
			: input.orderItems.map((item) => ({
					_key: item._key,
					product: item.product._ref,
					lighterType: item.lighterType._ref,
					quantity: item.quantity,
					designImage: item.designImage?.asset._ref,
					designPreview: item.designPreview,
					builderPreviewUrl: item.builderPreviewUrl,
					designSourceUrl: item.designSourceUrl,
			  }));
	return JSON.stringify({
		customerName: input.customerName,
		customerPhone: input.customerPhone,
		customerEmail: input.customerEmail,
		deliveryAddress: input.deliveryAddress,
		notes: input.notes,
		paymentMethod: input.paymentMethod,
		shippingCode:
			"shippingCode" in input
				? input.shippingCode
				: shippingCodeForAddress(input.deliveryAddress),
		items: items.sort((a, b) =>
			`${a.product}:${a.lighterType}`.localeCompare(`${b.product}:${b.lighterType}`),
		),
	});
}
