import { UsagePurposeValue } from "@/models/quoteRequest";

const bulkProducts: UsagePurposeValue[] = [
	UsagePurposeValue.STICKER,
	UsagePurposeValue.STICKER_SHEET,
	UsagePurposeValue.STICKER_MAGNET,
	UsagePurposeValue.STICKER_DIECUT,
	UsagePurposeValue.STICKER_KISSCUT,
	UsagePurposeValue.MOC_KHOA_MICA,
	UsagePurposeValue.PIN_CAI_AO_MICA,
	UsagePurposeValue.ACRYLIC_MAGNET,
];

const personalProducts: UsagePurposeValue[] = [
	UsagePurposeValue.LIGHTER_CUSTOMIZE,
	UsagePurposeValue.LAPTOP_CUSTOMIZE,
	UsagePurposeValue.PHONE_CUSTOMIZE,
	UsagePurposeValue.MACNUT_CUSTOMIZE,
];

export function quoteQuantityChoices(purpose: UsagePurposeValue): readonly number[] {
	return bulkProducts.includes(purpose) ? [10, 50, 100, 500] : [];
}

// Only replace the inferred quantity. An explicit customer quantity remains theirs.
export function initialQuoteQuantity(purpose: UsagePurposeValue): number | null {
	return personalProducts.includes(purpose) ? 1 : null;
}
