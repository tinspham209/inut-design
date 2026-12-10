import { QuoteRequestForm, StoredQuoteRequest } from "@/models/quoteRequest";

const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

const escapeHtml = (value?: string): string =>
	(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").trim();

export function formatQuoteRequestMessage(quoteData: QuoteRequestForm | StoredQuoteRequest): string {
	const {
		_id,
		createdAt,
		customerName,
		companyBrand,
		phone,
		email,
		usagePurpose,
		usagePurposeOtherDetail,
		quantity,
		deviceModel,
		receiveQuoteChannel,
		receiveQuoteChannelOtherDetail,
		designStatus,
		priorityLevel,
		urgentDate,
		notes,
	} = quoteData;

	// Map values to Vietnamese labels
	const usagePurposeLabels: Record<string, string> = {
		"kinh-doanh": "Kinh doanh",
		"ca-nhan": "Cá nhân",
		"decal-nhan-mac": "Decal Nhãn Mác",
		"hop-san-pham": "Hộp Sản Phẩm",
		"tem-bao-hanh": "Tem Bảo Hành",
		"nhan-dan-bao-bi": "Nhãn dán bao bì",
		"san-pham-decor": "Sản Phẩm Decor",
		"design-in-menu": "Thiết Kế & In Menu",
		"phieu-ve-hoa-don-gtgt": "Phiếu, Vé & Hóa Đơn GTGT",
		"tam-lot-ban-an": "Tấm Lót Bàn Ăn",
		"hashtag-cam-tay": "Hashtag Cầm Tay",
		"poster-decal": "Poster & Decal",
		"banner-standee": "Banner & Standee",
		"huy-chuong": "Huy chương",
		"su-kien-tron-goi": "Sự Kiện Trọn Gói",
		"in-card-visit": "In Card Visit",
		"catalogue-brochure": "In Catalogue, Brochure",
		"in-voucher-ve-moi-su-kien-the-tich-diem": "In Voucher, Vé Mời, Thẻ Tích Điểm, Tờ Rơi",
		"giay-khen-giay-chung-nhan": "Giấy Khen & Giấy Chứng Nhận",
		"in-bi-thu": "In Bì Thư",
		"so-tay-ky-yeu-so-bam-ghim": "Sổ Tay, Kỷ Yếu & Sổ Bấm Ghim",
		"bang-cung-in-thong-tin": "Bảng cứng in thông tin",
		"skin-laptop-customize": "Skin laptop custom",
		"skin-phone-customize": "Skin phone custom",
		"lighters-customize": "Bật lửa custom",
		"macnut-customize": "Nút phím custom",
		"thank-card-gift-card": "Thank Card & Gift Card",
		"in-postcard": "In Postcard",
		"in-anh": "In ảnh",
		"moc-khoa-mica": "Móc khóa mica",
		"pin-cai-ao-mica": "Pin cài áo mica",
		"acrylic-magnet": "Acrylic magnet",
		"sticker-sheet": "Sticker sheet",
		"sticker-magnet": "Sticker magnet",
		"sticker-diecut": "Sticker diecut",
		"sticker-kisscut": "Sticker kisscut",
		sticker: "Sticker",
		other: "Khác",
	};

	const receiveQuoteChannelLabels: Record<string, string> = {
		email: "Email",
		zalo: "Zalo",
		phone: "Số điện thoại",
		other: "Khác",
	};

	const designStatusLabels: Record<string, string> = {
		"have-design": "Đã có, chỉ cần tư vấn in ấn",
		"need-design-and-print": "Chưa có, cần tư vấn thiết kế và in ấn",
	};

	const priorityLabels: Record<string, string> = {
		"binh-thuong": "Bình thường",
		gap: "Gấp",
	};

	let message = `🔔 <b>YÊU CẦU BÁO GIÁ MỚI</b>\n\n`;
	message += `👤 <b>Khách hàng:</b> ${escapeHtml(customerName)}\n`;

	if (companyBrand) {
		message += `🏢 <b>Công ty/Brand:</b> ${escapeHtml(companyBrand)}\n`;
	}

	message += `📱 <b>Số điện thoại:</b> ${escapeHtml(phone)}\n`;

	if (email) {
		message += `📧 <b>Email:</b> ${escapeHtml(email)}\n`;
	}

	message += `📥 <b>Nhận báo giá qua:</b> ${escapeHtml(
		receiveQuoteChannelLabels[receiveQuoteChannel] || receiveQuoteChannel || "Chưa chọn"
	)}\n`;
	if (receiveQuoteChannel === "other" && receiveQuoteChannelOtherDetail) {
		message += `   └ <i>${escapeHtml(receiveQuoteChannelOtherDetail)}</i>\n`;
	}

	message += `\n🎯 <b>Mục đích:</b> ${escapeHtml(usagePurposeLabels[usagePurpose] || usagePurpose)}\n`;

	if (usagePurpose === "other" && usagePurposeOtherDetail) {
		message += `   └ <i>${escapeHtml(usagePurposeOtherDetail)}</i>\n`;
	}

	if (quantity) {
		message += `🔢 <b>Số lượng:</b> ${quantity}\n`;
	}

	if (deviceModel) {
		message += `💻 <b>Model thiết bị:</b> ${escapeHtml(deviceModel)}\n`;
	}

	if (designStatus) {
		message += `🎨 <b>Thiết kế:</b> ${escapeHtml(designStatusLabels[designStatus] || designStatus)}\n`;
	}

	if (priorityLevel) {
		message += `⚡ <b>Ưu tiên:</b> ${escapeHtml(priorityLabels[priorityLevel] || priorityLevel)}\n`;
		if (priorityLevel === "gap" && urgentDate) {
			const dateObj = new Date(urgentDate);
			const formattedDate = Number.isNaN(dateObj.getTime())
				? escapeHtml(urgentDate)
				: dateObj.toLocaleDateString("vi-VN", {
						timeZone: VIETNAM_TIMEZONE,
				  });
			message += `   └ <b>Ngày cần:</b> ${formattedDate}\n`;
		}
	}

	if (notes) {
		message += `\n💬 <b>Ghi chú:</b>\n${escapeHtml(notes)}\n`;
	}

	const timestamp = createdAt ? new Date(createdAt) : new Date();
	const formattedTimestamp = (
		Number.isNaN(timestamp.getTime()) ? new Date() : timestamp
	).toLocaleString("vi-VN", {
		timeZone: VIETNAM_TIMEZONE,
	});
	message += `\n⏰ <b>Thời gian:</b> ${formattedTimestamp}`;

	if (_id) {
		const sanityStudioUrl = `https://inut-design.sanity.studio/desk/form-nhan-bao-gia;${encodeURIComponent(_id)}`;
		message += `\n\n🔗 Xem trong Sanity Studio: ${escapeHtml(sanityStudioUrl)}`;
	}

	return message;
}
