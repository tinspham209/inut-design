import assert from "node:assert/strict";
import test from "node:test";
import { UsagePurposeValue } from "../../models/quoteRequest.ts";
import { initialQuoteQuantity, quoteQuantityChoices } from "../../utils/quoteFormOptions.ts";

test("bulk print options give suggestions but never infer order quantity", () => {
	for (const purpose of [
		UsagePurposeValue.STICKER,
		UsagePurposeValue.STICKER_DIECUT,
		UsagePurposeValue.STICKER_SHEET,
		UsagePurposeValue.STICKER_MAGNET,
		UsagePurposeValue.STICKER_KISSCUT,
		UsagePurposeValue.MOC_KHOA_MICA,
		UsagePurposeValue.PIN_CAI_AO_MICA,
		UsagePurposeValue.ACRYLIC_MAGNET,
	]) {
		assert.deepEqual(quoteQuantityChoices(purpose), [10, 50, 100, 500]);
		assert.equal(initialQuoteQuantity(purpose), null);
	}
});

test("only personal custom products have single-item default", () => {
	const personal = new Set([
		UsagePurposeValue.LIGHTER_CUSTOMIZE,
		UsagePurposeValue.LAPTOP_CUSTOMIZE,
		UsagePurposeValue.PHONE_CUSTOMIZE,
		UsagePurposeValue.MACNUT_CUSTOMIZE,
	]);
	for (const purpose of Object.values(UsagePurposeValue)) {
		assert.equal(initialQuoteQuantity(purpose), personal.has(purpose) ? 1 : null);
		if (personal.has(purpose)) assert.deepEqual(quoteQuantityChoices(purpose), []);
	}
	assert.equal(initialQuoteQuantity(undefined), null);
	assert.deepEqual(quoteQuantityChoices(undefined), []);
});
