import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";

register("./scripts/typescript-loader.mjs", pathToFileURL("./"));
const { resolveShippingFee } = await import("../../utils/shippingDetection.ts");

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
