import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
const {
	detectShippingFee,
	formatShippingFee,
	normalizeShippingAddress,
	resolveShippingFee,
	shippingCodeForAddress,
} = await import("../../utils/shippingDetection.ts");

const nationwide = {
	_id: "shipping-nationwide",
	name: "Toàn quốc",
	slug: "toan-quoc",
	fee: 18000,
};
const daNang = {
	_id: "shipping-da-nang",
	name: "Đà Nẵng",
	slug: "da-nang",
	fee: 0,
};
const express = { _id: "shipping-express", name: "Giao nhanh", slug: "express", fee: 30000 };
const fees = [express, daNang, nationwide];

test("shipping resolution is explicit for loading and failure states", () => {
	assert.deepEqual(resolveShippingFee("Quảng Trị", fees, { loading: true }), {
		status: "loading",
	});
	const error = new Error("CORS");
	assert.deepEqual(resolveShippingFee("Quảng Trị", fees, { error }), {
		status: "error",
		error,
	});
});

test("shipping resolution requires a usable address and never selects by array order", () => {
	assert.equal(resolveShippingFee("", [express]).status, "unresolved");
	assert.equal(resolveShippingFee("x", [express]).status, "unresolved");
	assert.equal(resolveShippingFee("Quảng Trị", [express]).status, "unresolved");
	assert.equal(resolveShippingFee("Quảng Trị", fees).fee.fee, 18000);
});

test("shipping resolution recognizes Da Nang positively and rejects configuration defects", () => {
	assert.equal(resolveShippingFee("Đội 3, thành phố Đà Nẵng", fees).fee.fee, 0);
	assert.equal(resolveShippingFee("Danang city", fees).fee.fee, 0);
	assert.equal(resolveShippingFee("Đà Nẵng", [nationwide]).status, "unresolved");
	assert.equal(
		resolveShippingFee("Quảng Trị", [nationwide, { ...nationwide, _id: "duplicate" }]).reason,
		"configuration_invalid",
	);
	assert.equal(
		resolveShippingFee("Quảng Trị", [{ ...nationwide, fee: Number.NaN }]).status,
		"unresolved",
	);
});

test("normalizeShippingAddress strips diacritics, normalizes đ/Đ, lowercases, and trims", () => {
	assert.equal(normalizeShippingAddress("  Thành Phố ĐÀ NẴNG  "), "thanh pho da nang");
	assert.equal(normalizeShippingAddress("Đường đê la thành"), "duong de la thanh");
});

test("shippingCodeForAddress distinguishes Da Nang variants from nationwide addresses", () => {
	assert.equal(shippingCodeForAddress("Quận Hải Châu, Đà Nẵng"), "da-nang");
	assert.equal(shippingCodeForAddress("123 Le Duan, Da   Nang"), "da-nang");
	assert.equal(shippingCodeForAddress("danang"), "da-nang");
	assert.equal(shippingCodeForAddress("Hồ Chí Minh"), "toan-quoc");
	assert.equal(shippingCodeForAddress(undefined), "toan-quoc");
});

test("resolveShippingFee enforces address length boundary and fee record validation", () => {
	assert.deepEqual(resolveShippingFee("  ab  ", fees), {
		status: "unresolved",
		reason: "address_required",
	});
	assert.equal(resolveShippingFee("abc", fees).status, "resolved");
	assert.deepEqual(resolveShippingFee("Quảng Trị", [{ ...nationwide, fee: -1 }]), {
		status: "unresolved",
		reason: "configuration_invalid",
	});
	assert.deepEqual(resolveShippingFee("Quảng Trị", [{ ...nationwide, fee: 18000.5 }]), {
		status: "unresolved",
		reason: "configuration_invalid",
	});
	assert.deepEqual(resolveShippingFee("Quảng Trị", [{ ...nationwide, _id: "   " }]), {
		status: "unresolved",
		reason: "configuration_invalid",
	});
	assert.deepEqual(resolveShippingFee("Quảng Trị", [{ ...nationwide, name: 123 }]), {
		status: "unresolved",
		reason: "configuration_invalid",
	});
});

test("detectShippingFee and formatShippingFee handle resolved, unresolved, and nullish values", () => {
	assert.deepEqual(detectShippingFee("Đà Nẵng", fees), daNang);
	assert.equal(detectShippingFee("ab", fees), undefined);
	assert.equal(formatShippingFee(undefined), "—");
	assert.equal(formatShippingFee(null), "—");
	assert.equal(formatShippingFee(0), "0₫");
	assert.equal(formatShippingFee(18000), "18.000₫");
});
