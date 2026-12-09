export const MERCHANT_LISTING_CONFIG = {
	shippingDetails: {
		"@type": "OfferShippingDetails",
		"shippingMethod": "Giao hàng tận nơi",
		"shippingCost": 0,
		"shippingRate": {
			"@type": "MonetaryAmount",
			"value": 0,
			"currency": "VND"
		},
		"shippingDestination": {
			"@type": "DefinedRegion",
			"addressCountry": "VN",
			"addressRegion": ["DN"]
		},
		"deliveryTime": {
			"@type": "ShippingDeliveryTime",
			"handlingTime": {
				"@type": "QuantitativeValue",
				"minValue": 0,
				"maxValue": 1,
				"unitCode": "DAY"
			},
			"transitTime": {
				"@type": "QuantitativeValue",
				"minValue": 1,
				"maxValue": 5,
				"unitCode": "DAY"
			}
		}
	},
	hasMerchantReturnPolicy: {
		"@type": "MerchantReturnPolicy",
		"refundsAllowed": true,
		"returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnWindow",
		"returnFees": "https://schema.org/FreeReturn",
		"returnMethod": "https://schema.org/ReturnByMail",
		"applicableCountry": "VN",
		"merchantReturnDays": 1
	}
};

export interface FAQItem {
	question: string;
	answer: string;
}

export const LIGHTERS_FAQ: FAQItem[] = [
	{
		question: "Bật lửa custom tại INUT Design có tối thiểu bao nhiêu cái?",
		answer: "INUT Design nhận in từ 1 cái. Giá sẽ tốt hơn khi đặt số lượng từ 10 cái trở lên. Liên hệ Zalo 0327 124 321 để được báo giá chi tiết.",
	},
	{
		question: "Thời gian làm bật lửa theo yêu cầu là bao lâu?",
		answer: "Thông thường 2–3 ngày làm việc sau khi xác nhận thiết kế. Với đơn cần gấp, vui lòng liên hệ sớm qua Zalo 0327 124 321 để xưởng kiểm tra lịch sản xuất thực tế.",
	},
	{
		question: "Chất liệu bật lửa được làm bằng gì?",
		answer: "Vỏ bật lửa bằng kim loại (thép hoặc đồng). Hình in được ủi nhiệt trực tiếp lên bề mặt, bền đẹp, không bong tróc khi sử dụng bình thường.",
	},
	{
		question: "Tôi có thể upload hình ảnh của mình để in lên bật lửa không?",
		answer: "Có. Bạn gửi hình qua Zalo (0327 124 321), INUT Design sẽ chỉnh sửa và gửi lại file thiết kế để bạn duyệt trước khi in. Dịch vụ thiết kế hoàn toàn miễn phí.",
	},
	{
		question: "Bật lửa custom tại INUT Design giao hàng được không?",
		answer: "Có. Giao toàn quốc qua đơn vị vận chuyển; tại Đà Nẵng hỗ trợ nhận trực tiếp tại xưởng hoặc giao nội thành theo lịch hẹn.",
	},
];

export const SKIN_LAPTOP_FAQ: FAQItem[] = [
	{
		question: "Skin laptop tại INUT có tương thích với laptop của tôi không?",
		answer: "INUT Design có skin cho hầu hết các dòng laptop phổ biến: Dell, HP, Asus, Acer, Lenovo, MacBook. Nhắn model máy qua Zalo 0327 124 321 để kiểm tra tương thích ngay.",
	},
	{
		question: "Dán skin laptop có để lại keo hoặc làm hỏng máy không?",
		answer: "Không. Skin sử dụng keo chuyên dụng, dễ dán – dễ tháo, không để lại keo dư, không ảnh hưởng bề mặt máy khi tháo đúng cách.",
	},
	{
		question: "Skin laptop bền trong bao lâu?",
		answer: "Chất liệu vinyl cao cấp bền 2–3 năm trong điều kiện sử dụng bình thường, không bị bong hay phai màu khi tránh ánh nắng trực tiếp liên tục.",
	},
	{
		question: "Tôi có thể đặt skin laptop theo hình tự chọn không?",
		answer: "Có. Gửi hình hoặc ý tưởng cùng mã model máy qua Zalo (0327 124 321), INUT Design hỗ trợ lên bản xem trước để bạn duyệt trước khi in.",
	},
	{
		question: "Giá skin laptop tại INUT Design được tính như thế nào?",
		answer: "Chi phí phụ thuộc vào dòng máy, phạm vi dán (mặt nắp hoặc full bộ) và loại bề mặt decal bạn chọn. Nhắn mã model máy và nhu cầu qua Zalo 0327 124 321 để nhận báo giá theo đơn.",
	},
];

export const MACNUT_FAQ: FAQItem[] = [
	{
		question: "MACNUT là gì?",
		answer: "MACNUT là skin dán phím chuyên dụng cho MacBook, dày chỉ 0.1mm. Giúp bảo vệ phím, cá nhân hóa bàn phím và tăng độ thẩm mỹ cho MacBook của bạn.",
	},
	{
		question: "MACNUT có tương thích với tất cả MacBook không?",
		answer: "MACNUT có mẫu riêng cho từng đời MacBook (Air M1/M2, Pro 13/14/16 inch...). Vui lòng cho biết đời máy và năm sản xuất qua Zalo 0327 124 321 để chọn đúng size.",
	},
	{
		question: "Dán MACNUT có ảnh hưởng đến cảm giác gõ phím không?",
		answer: "Hầu như không. Skin mỏng 0.1mm, giữ nguyên cảm giác gõ phím tự nhiên. Một số người còn thích hơn vì bề mặt nhám nhẹ, ít bị trượt tay.",
	},
	{
		question: "Thời gian giao MACNUT là bao lâu?",
		answer: "Hàng có sẵn tại kho giao trong ngày tại Đà Nẵng hoặc 2–5 ngày toàn quốc. Đặt theo yêu cầu (hình riêng) thêm 1–2 ngày in.",
	},
	{
		question: "MACNUT có bền không? Có bị bong không?",
		answer: "Chất liệu vinyl cao cấp với keo chuyên dụng, không để lại vết khi tháo ra. Bền 1–2 năm khi sử dụng bình thường và không tiếp xúc với hóa chất mạnh.",
	},
];

// ─── Product-page category FAQ constants ─────────────────────────────────────
// Each constant is shared by all pages in the same category.
// To update FAQs for an entire category, edit the constant here — no page files needed.

export const STICKER_FAQ: FAQItem[] = [
	{
		question: "INUT Design in sticker tối thiểu bao nhiêu cái?",
		answer: "INUT Design nhận in linh hoạt từ số lượng ít; mức tối thiểu cụ thể tùy dòng sản phẩm (ví dụ Sticker Pack từ 10 pack, còn Diecut/Sheet/Magnet được tư vấn theo kích thước và file). Liên hệ Zalo 0327 124 321 để nhận báo giá theo đơn.",
	},
	{
		question: "In sticker mất bao lâu để hoàn thành?",
		answer: "Tiến độ sản xuất phụ thuộc dòng sticker, chất liệu, số lượng và tình trạng file (các dòng như Sticker Pack và Sticker Magnet tiêu chuẩn 3–4 ngày làm việc sau khi duyệt file). Liên hệ Zalo 0327 124 321 để xác nhận lịch giao tại Đà Nẵng hoặc gửi tỉnh.",
	},
	{
		question: "Sticker tại INUT Design có bền và chống nước không?",
		answer: "Sticker decal nhựa tại INUT được in UV kết hợp cán màng bảo vệ, hạn chế thấm nước và trầy xước trong điều kiện sử dụng thông thường trên laptop, bình nước hoặc bao bì; với bề mặt đặc thù, đội ngũ sẽ tư vấn chất liệu phù hợp trước khi in.",
	},
	{
		question: "Tôi cần chuẩn bị file thiết kế gì để đặt in sticker?",
		answer: "File vector (AI, EPS, PDF) hoặc PNG nền trong độ phân giải ≥300dpi là tốt nhất. Nếu chưa có file, INUT Design hỗ trợ tư vấn thiết kế và chuẩn hóa cutline trước khi in.",
	},
	{
		question: "INUT Design có in sticker theo mẫu tự thiết kế không?",
		answer: "Có. Gửi file hoặc ý tưởng qua Zalo (0327 124 321). Đội ngũ sẽ tư vấn chất liệu, form cắt và gửi bản xem trước để bạn duyệt trước khi in.",
	},
];

export const CA_NHAN_HOA_FAQ: FAQItem[] = [
	{
		question: "INUT Design cá nhân hóa những sản phẩm nào?",
		answer: "Hiện INUT Design cá nhân hóa: skin laptop, skin điện thoại, skin bàn phím MacBook (MACNUT), và bật lửa custom. Tất cả đều in theo hình tự chọn.",
	},
	{
		question: "Thời gian thực hiện sản phẩm cá nhân hóa là bao lâu?",
		answer: "Tiến độ phụ thuộc dòng sản phẩm, mẫu máy và lịch xưởng sau khi duyệt file. Hỗ trợ nhận tại xưởng Đà Nẵng hoặc gửi hàng toàn quốc qua đơn vị vận chuyển.",
	},
	{
		question: "Tôi có thể tự thiết kế hay cần file có sẵn?",
		answer: "Cả hai đều được. Bạn có thể gửi hình ảnh yêu thích và INUT Design sẽ hỗ trợ lên bản xem trước để bạn duyệt trước khi in.",
	},
	{
		question: "Sản phẩm cá nhân hóa có bảo hành không?",
		answer: "Có. Nếu sản phẩm gặp lỗi kỹ thuật in/cắt hoặc không đúng quy cách đã duyệt, INUT Design hỗ trợ đổi mới theo chính sách bảo hành – đổi trả trong vòng 07 ngày kể từ khi nhận hàng. Liên hệ qua Zalo 0327 124 321.",
	},
];

export const LUU_NIEM_FAQ: FAQItem[] = [
	{
		question: "INUT Design có in quà lưu niệm theo số lượng ít không?",
		answer: "Có. INUT nhận đơn từ số lượng ít theo từng sản phẩm: in ảnh kỹ thuật số từ 1 tấm; postcard, thank card, móc khóa mica, pin cài áo mica và acrylic magnet tối thiểu từ 10 cái. Liên hệ Zalo 0327 124 321 để nhận báo giá theo đơn.",
	},
	{
		question: "Sản phẩm lưu niệm tại INUT Design phù hợp dịp nào?",
		answer: "Phù hợp tặng bạn bè, kỷ niệm sinh nhật, sự kiện công ty, fan-meeting, hoặc làm quà tốt nghiệp. INUT Design tư vấn miễn phí theo nhu cầu của bạn.",
	},
	{
		question: "Tôi có thể in hình riêng lên sản phẩm lưu niệm không?",
		answer: "Có. Gửi hình ảnh, logo hoặc ý tưởng qua Zalo (0327 124 321). Đội thiết kế sẽ xem trước mẫu trước khi in — hoàn toàn miễn phí.",
	},
	{
		question: "Chất liệu quà lưu niệm tại INUT Design như thế nào?",
		answer: "Mica trong, mica màu, acrylic, giấy cứng cao cấp — tùy sản phẩm. Mỗi chất liệu đều được lựa chọn kỹ lưỡng để đảm bảo độ bền và thẩm mỹ.",
	},
	{
		question: "Giao hàng quà lưu niệm mất bao lâu?",
		answer: "Thời gian sản xuất tiêu chuẩn từ 3–5 ngày làm việc đối với sản phẩm mica/acrylic và 3–4 ngày làm việc đối với postcard/thank card sau khi duyệt file (in ảnh kỹ thuật số có thể xử lý nhanh hơn theo lịch xưởng). Hỗ trợ nhận tại Đà Nẵng hoặc gửi toàn quốc qua đơn vị vận chuyển.",
	},
];

export const SU_KIEN_FAQ: FAQItem[] = [
	{
		question: "INUT Design in ấn phẩm cho sự kiện với số lượng bao nhiêu?",
		answer: "Nhận mọi quy mô từ sự kiện nhỏ 50 người đến hội nghị 1000+ người. Không có số lượng tối thiểu — liên hệ Zalo 0327 124 321 để được báo giá trọn gói.",
	},
	{
		question: "Có thể đặt gấp ấn phẩm sự kiện trong 1–2 ngày không?",
		answer: "Có thể tùy loại sản phẩm. Liên hệ sớm nhất có thể qua Zalo 0327 124 321 để đội ngũ kiểm tra lịch và ưu tiên xử lý đơn gấp.",
	},
	{
		question: "INUT Design có làm gói in ấn sự kiện trọn gói không?",
		answer: "Có. Gói sự kiện trọn gói bao gồm: backdrop, banner, standee, hashtag cầm tay, postcard, sticker... INUT Design phối hợp từ thiết kế đến giao hàng.",
	},
	{
		question: "Tôi cần cung cấp gì để đặt in ấn phẩm sự kiện?",
		answer: "Cần thông tin sự kiện (tên, ngày, địa điểm), logo/màu thương hiệu và nhu cầu cụ thể. Nếu chưa có file thiết kế, INUT Design hỗ trợ thiết kế miễn phí.",
	},
];

export const TIEP_THI_FAQ: FAQItem[] = [
	{
		question: "INUT Design in ấn phẩm tiếp thị những loại nào?",
		answer: "Chuyên in card visit, catalogue, brochure, voucher, tờ rơi, và nhiều ấn phẩm thương mại khác. Liên hệ Zalo 0327 124 321 để tư vấn loại phù hợp nhất.",
	},
	{
		question: "Card visit in xong sau bao lâu có hàng?",
		answer: "Sản xuất tiêu chuẩn 3–4 ngày làm việc sau khi duyệt file in. Với đơn gấp, vui lòng gửi file sớm qua Zalo 0327 124 321 để xưởng kiểm tra lịch sản xuất thực tế.",
	},
	{
		question: "Chất liệu card visit và catalogue có những loại nào?",
		answer: "Card visit: giấy Couche, Bristol, Ivory, Kraft, giấy mỹ thuật và nhựa PVC. Catalogue: giấy Couche, Bristol hoặc giấy mỹ thuật tùy số trang và quy cách gia công.",
	},
	{
		question: "In số lượng nhỏ ấn phẩm tiếp thị được không?",
		answer: "Được. Card visit hỗ trợ in số lượng ít từ 10 cái; catalogue, brochure và voucher được tư vấn mức số lượng tối ưu theo quy cách thực tế. Nhắn Zalo 0327 124 321 để nhận báo giá theo đơn.",
	},
];

export const VAN_PHONG_FAQ: FAQItem[] = [
	{
		question: "INUT Design in ấn phẩm văn phòng những loại nào?",
		answer: "Chuyên in: bằng khen, kỷ niệm chương, bì thư, sổ tay, bảng thông tin công ty... Tất cả đều có thể in logo và nội dung theo yêu cầu doanh nghiệp.",
	},
	{
		question: "Giấy khen/bằng khen in tại INUT Design có chất lượng như thế nào?",
		answer: "In trên giấy couché dày, cán màng hoặc ép kim tùy chọn. Màu sắc sắc nét, chữ rõ ràng. Thường hoàn thành trong 1–2 ngày làm việc.",
	},
	{
		question: "Sổ tay đặt hàng tại INUT có tùy chỉnh bìa và nội dung không?",
		answer: "Có. In bìa theo thiết kế riêng (logo, màu thương hiệu), chọn số trang và chất liệu giấy bên trong. Phù hợp làm quà tặng doanh nghiệp và kỷ niệm.",
	},
	{
		question: "Thời gian giao ấn phẩm văn phòng là bao lâu?",
		answer: "Phần lớn hoàn thành 1–2 ngày. Đơn số lượng lớn hoặc cần ép kim, cán mờ có thể 3–5 ngày. Giao tận nơi tại Đà Nẵng, giao toàn quốc theo yêu cầu.",
	},
];

export const FB_FAQ: FAQItem[] = [
	{
		question: "INUT Design in sản phẩm F&B những loại nào?",
		answer: "Chuyên in: menu nhà hàng/quán cà phê, phiếu gọi món, hóa đơn, tấm lót bàn ăn, decor quán (sticker, poster, bảng hiệu nội thất...). Theo yêu cầu từng quán.",
	},
	{
		question: "In menu quán cà phê tại INUT có lâu không?",
		answer: "Thông thường 2–3 ngày cho menu đơn giản (1–2 trang). Menu nhiều trang có bìa cứng hoặc ép kim có thể 4–5 ngày. Liên hệ Zalo để đặt lịch cụ thể.",
	},
	{
		question: "Menu in tại INUT Design có thể cập nhật nội dung lại sau này không?",
		answer: "Có. Chỉ cần cung cấp lại file cập nhật là in lại được. Mẫu thiết kế cũ được lưu để lần sau chỉ cần chỉnh giá/món mà không tốn phí thiết kế.",
	},
	{
		question: "Tấm lót bàn ăn có in được logo và thông tin quán không?",
		answer: "Có. Tấm lót bàn ăn (placemat) in 4 màu, kích thước A3/A4, giấy kraft hoặc couché. Phù hợp branding quán và để menu nhỏ phía sau.",
	},
];

export const BAO_BI_FAQ: FAQItem[] = [
	{
		question: "INUT Design in bao bì, nhãn mác cho những sản phẩm nào?",
		answer: "Nhận in: nhãn mác sản phẩm, decal chai lọ, hộp đựng sản phẩm, tem bảo hành. Phù hợp các thương hiệu nhỏ, shop online, cơ sở sản xuất thủ công mỹ nghệ.",
	},
	{
		question: "In nhãn mác có số lượng tối thiểu không?",
		answer: "Không có số lượng tối thiểu bắt buộc. Tuy nhiên, từ 100 cái trở lên giá đơn vị sẽ rẻ hơn đáng kể. Báo giá chính xác qua Zalo 0327 124 321.",
	},
	{
		question: "Tem/nhãn tại INUT có chống nước và bền không?",
		answer: "Có. Sử dụng vật liệu vinyl hoặc PP không thấm nước, keo chuyên dụng. Bền với môi trường ẩm, phù hợp nhãn chai mỹ phẩm, thực phẩm, nước uống.",
	},
	{
		question: "Hộp sản phẩm in tại INUT có những loại chất liệu nào?",
		answer: "Carton trắng, carton nâu kraft, duplex (bìa cứng 2 mặt). Có thể in màu toàn bộ, in nhãn dán lên hộp hoặc dập chìm nổi tùy thiết kế.",
	},
];

// ─── Shared across global service pages ──────────────────────────────────────

export const SERVICES_FAQ: FAQItem[] = [
	{
		question: "Quy trình đặt hàng tại INUT Design như thế nào?",
		answer: "Nhắn Zalo (0327 124 321) mô tả nhu cầu và gửi file → INUT tư vấn quy cách và báo giá theo đơn → Duyệt bản mẫu trước khi in → Sản xuất và bàn giao minh bạch.",
	},
	{
		question: "INUT Design chấp nhận phương thức thanh toán nào?",
		answer: "Chuyển khoản ngân hàng, QR Code (VietQR), và tiền mặt khi nhận hàng tại Đà Nẵng. Chính sách đặt cọc/thanh toán được xác nhận rõ trên từng đơn hàng.",
	},
	{
		question: "INUT Design có giao hàng toàn quốc không?",
		answer: "Có. INUT hỗ trợ nhận trực tiếp tại xưởng Đà Nẵng, giao nội thành theo lịch hẹn và gửi hàng toàn quốc qua các đơn vị vận chuyển.",
	},
];
