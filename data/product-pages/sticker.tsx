import { ProductPageData } from "@/models/product-page";
import { STICKER_FAQ } from "@/utils/seo-constants";
import BoltIcon from "@mui/icons-material/Bolt";
import CampaignIcon from "@mui/icons-material/Campaign";
import DesignServicesIcon from "@mui/icons-material/DesignServices";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import EventAvailableIcon from "@mui/icons-material/EventAvailable";
import LocalPrintshopIcon from "@mui/icons-material/LocalPrintshop";
import StorefrontIcon from "@mui/icons-material/Storefront";
import TimerIcon from "@mui/icons-material/Timer";
import VerifiedIcon from "@mui/icons-material/Verified";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";

const HERO_IMAGE = "/cover-web.webp";

export const STICKER_DIECUT_DATA: ProductPageData = {
	id: "sticker-diecut",
	name: "Sticker Diecut",
	category: "Sticker",
	seo: {
		title: "In Sticker Diecut tại Đà Nẵng - Cắt Rời Theo Yêu Cầu | INUT Design",
		description:
			"Sticker Diecut cắt rời theo đường viền thiết kế, phù hợp artwork và logo cần phát từng miếng. Xem cách chuẩn bị file, cutline và tư vấn chất liệu tại Đà Nẵng.",
		url: "https://inutdesign.com/services/sticker/sticker-diecut",
		thumbnailUrl: `/services/sticker/thumbnail/sticker-diecut.avif`,
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Sticker", item: "/services/sticker" },
			{ name: "Sticker Diecut", item: "/services/sticker/sticker-diecut" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Sticker Diecut theo yêu cầu",
			serviceType: "In ấn sticker",
			provider: {
				"@type": "Organization",
				name: "INUT Design",
			},
			areaServed: {
				"@type": "Country",
				name: "VN",
			},
		},
	},
	guides: [
		{
			label: "Sticker dán bình nước có rửa máy được không?",
			href: "/blog/sticker-dan-binh-nuoc-co-rua-may-duoc-khong",
		},
		{
			label: "Sticker có chữ nhỏ: chọn decal nhựa sữa hay hologram?",
			href: "/blog/so-sanh-4-chat-lieu-sticker-theo-be-mat-dan",
		},
		{
			label: "Sticker Diecut và Kisscut khác nhau như thế nào?",
			href: "/blog/sticker-diecut-la-gi-phan-biet-diecut-kisscut",
		},
	],
	hero: {
		title: "Sticker Diecut",
		description:
			"Sticker Diecut không chỉ là miếng dán — đó là cách thương hiệu và cá tính của bạn xuất hiện trên mọi thứ bạn chạm vào. Sticker Diecut cắt rời hoàn toàn theo đường viền thiết kế — sắc nét từng chi tiết, bóc ra là dán được ngay. Chọn chất liệu theo bề mặt dán và cách sử dụng.",
		image: `/services/sticker/thumbnail/sticker-diecut.avif`,
		chips: ["Cắt rời theo thiết kế", "Tư vấn cutline", "Nhiều lựa chọn decal"],
		ctaLabel: "Nhận báo giá nhanh",
		secondaryCtaLabel: "Xem portfolio",
		ticker: ["Cắt Rời Theo Thiết Kế", "Rà Soát Cutline", "Lựa Chọn Chất Liệu", "Dùng Theo Nhu Cầu"],
	},
	introduction: {
		eyebrow: "Sticker cắt rời",
		title: "Nhỏ mà chất — Dán đâu cũng đẹp",
		description:
			"Sticker Diecut không chỉ là miếng dán — đó là cách thương hiệu và cá tính của bạn xuất hiện trên mọi thứ bạn chạm vào.",
		bullets: [
			"Cắt rời hoàn toàn theo đường viền thiết kế — logo, nhân vật, icon hay artwork phức tạp đều xử lý được.",
			"In UV kết hợp cán màng bảo vệ giúp hạn chế thấm nước và trầy xước trong điều kiện sử dụng thông thường. Không mặc định dùng được máy rửa chén. Nếu cần ngâm nước, rửa máy hoặc dán ngoài trời, hãy trao đổi với INUT trước khi đặt.",
			"Cutline chính xác đến từng milimet nhờ máy cắt kỹ thuật số — không răng cưa, không lệch đường viền.",
			"Gửi kích thước, mục đích sử dụng và số lượng dự kiến để INUT tư vấn phương án in phù hợp.",
			"Hỗ trợ vẽ cutline miễn phí và tư vấn chất liệu phù hợp nhất với mục đích sử dụng của bạn.",
		],
		highlights: [
			{
				title: "Cắt rời theo thiết kế",
				description:
					"Đường cắt bám sát 100% theo hình dạng artwork — từ hình đơn giản đến nhân vật chi tiết.",
				icon: <DesignServicesIcon fontSize="small" />,
			},
			{
				title: "In UV + cán màng",
				description:
					"Lớp mực UV kết hợp màng bảo vệ mờ hoặc bóng. Khả năng chịu nước, ma sát và nắng phụ thuộc vào chất liệu và điều kiện sử dụng.",
				icon: <LocalPrintshopIcon fontSize="small" />,
			},
			{
				title: "Cắt kỹ thuật số",
				description:
					"Máy cắt CNC chính xác đến 0.1mm — thành phẩm gọn sắc, bóc ra là dán được ngay.",
				icon: <WorkspacePremiumIcon fontSize="small" />,
			},
			{
				title: "Đặt ít, nhận nhiều",
				description:
					"Phương án cho đơn thử hoặc số lượng lớn được xác nhận khi báo giá theo file và chất liệu.",
				icon: <BoltIcon fontSize="small" />,
			},
		],
	},
	types: {
		eyebrow: "Chủng loại phổ biến",
		title: "Dòng sticker Diecut",
		description: "Đa dạng chất liệu và hoàn thiện để tư vấn theo mục đích sử dụng.",
		items: [
			{
				name: "Decal nhựa sữa",
				description: "Màu đục mịn, in sắc nét, dán phẳng đẹp.",
				image: `/services/sticker/sticker-diecut/category/IMG_6692.avif`,
			},
			{
				name: "Decal nhựa trong",
				description: "Nền trong suốt, lý tưởng dán kính và chai lọ.",
				image: `/services/sticker/sticker-diecut/category/image 290.avif`,
			},
			{
				name: "Decal Chrome",
				description: "Bề mặt bóng gương, sang trọng, nổi bật.",
				image: `/services/sticker/sticker-diecut/category/image 328.avif`,
			},
			{
				name: "Decal Hologram",
				description: "Hiệu ứng cầu vồng bắt sáng, nổi bật độc đáo.",
				image: `/services/sticker/sticker-diecut/category/image_329.avif`,
			},
		],
	},
	whyInut: {
		eyebrow: "Chất lượng từ xưởng",
		title: "Vì sao chọn dịch vụ tại INUT Design?",
		description:
			"Rà soát artwork, cutline, chất liệu và cách sử dụng trước khi chốt phương án sản xuất.",
		productionProcess: {
			title: "Quy trình chuyên nghiệp",
			items: [
				{
					title: "Xác nhận tiến độ theo đơn",
					description: "Tiến độ phụ thuộc số lượng, vật liệu và độ phức tạp; xác nhận trước khi sản xuất.",
					icon: <TimerIcon fontSize="small" />,
				},
				{
					title: "Rà soát số lượng",
					description: "Kiểm tra số lượng và cách sử dụng để chọn quy cách phù hợp.",
					icon: <DoneAllIcon fontSize="small" />,
				},
				{
					title: "Hỗ trợ cutline miễn phí",
					description: "INUT vẽ đường cắt chuẩn kỹ thuật cho mọi file thiết kế.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
			],
		},
		applications: {
			title: "Dán ở đâu cũng hợp",
			description: "Từ tay khách hàng đến mặt bàn văn phòng — sticker INUT xuất hiện ở khắp nơi.",
			items: [
				{
					title: "Branding & sự kiện",
					description: "Quà tặng đi kèm đơn hàng, booth hội chợ, chiến dịch ra mắt.",
					icon: <CampaignIcon fontSize="small" />,
				},
				{
					title: "Trang trí cá nhân",
					description: "Laptop, điện thoại, bình nước, mũ bảo hiểm.",
					icon: <StorefrontIcon fontSize="small" />,
				},
				{
					title: "Không gian & nội thất",
					description: "Dán tường, tủ, cửa kính — tạo điểm nhấn mà không cần khoan đục.",
					icon: <EventAvailableIcon fontSize="small" />,
				},
				{
					title: "Packaging & nhãn hàng",
					description: "Tem dán hộp quà, nhãn sản phẩm handmade, seal phong bì.",
					icon: <WorkspacePremiumIcon fontSize="small" />,
				},
			],
		},
		commitment: {
			title: "Cam kết chất lượng",
			description:
				"INUT xác nhận chất liệu, màu in và quy cách cắt trước khi sản xuất. Sản phẩm lỗi được hỗ trợ theo chính sách bảo hành và đổi trả của INUT.",
			icon: <VerifiedIcon />,
		},
	},
	testimonials: {
		eyebrow: "Khách hàng hài lòng",
		title: "Họ đã dán — và <em>không hối hận</em>",
		items: [
			{
				name: "Anh Khoa",
				role: "Tech Reviewer · Đà Nẵng",
				text: "Dán laptop đi khắp nơi, va đập đủ kiểu mà màu vẫn tươi, không bong tróc. Sticker INUT thuộc hàng bền nhất mình từng dùng.",
				initials: "AK",
				color: "#1976d2",
			},
			{
				name: "Chị Mai",
				role: "Chủ shop handmade · Hội An",
				text: "Mấy bé diecut này tặng kèm đơn hàng, khách thích lắm — đường cắt mượt, bóc dễ, nhìn rất chuyên nghiệp. Tháng nào mình cũng đặt lại.",
				initials: "CM",
				color: "#d81b60",
			},
		],
		score: "5.0★",
		countText: "Dựa trên 500+ shop tin dùng",
	},
	contact: {
		eyebrow: "Báo giá trong 15 phút",
		description: "Gửi file thiết kế + số lượng — INUT báo giá ngay, không cần đặt cọc.",
		type: "sticker-diecut",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Sản phẩm thực tế",
		title: "Rời khỏi xưởng INUT — đi khắp nơi",
		images: Array.from({ length: 13 }).map(
			(_, index) => `/services/sticker/sticker-diecut/${index + 1}.avif`
		),
		filters: [],
	},
	faq: STICKER_FAQ,
};

export const STICKER_KISSCUT_DATA: ProductPageData = {
	id: "sticker-kisscut",
	name: "Sticker Kisscut",
	category: "Sticker",
	seo: {
		title: "In Sticker Kisscut theo yêu cầu tại Đà Nẵng - Cắt Chuẩn, Bóc Dễ, Bền Màu | INUT Design",
		description:
			"Sticker Kisscut chỉ cắt lớp decal và giữ nguyên lớp đế, phù hợp bộ nhiều hình cần bóc từng mẫu. Xem cách chuẩn bị file và phân biệt với Diecut.",
		url: "https://inutdesign.com/services/sticker/sticker-kisscut",
		thumbnailUrl: HERO_IMAGE,
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Sticker", item: "/services/sticker" },
			{ name: "Sticker Kisscut", item: "/services/sticker/sticker-kisscut" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Sticker Kisscut theo yêu cầu",
			serviceType: "In ấn sticker",
			provider: {
				"@type": "Organization",
				name: "INUT Design",
			},
			areaServed: {
				"@type": "Country",
				name: "VN",
			},
		},
	},
	guides: [
		{
			label: "Chọn Diecut hay Kisscut theo cách sử dụng?",
			href: "/blog/sticker-diecut-la-gi-phan-biet-diecut-kisscut",
		},
	],
	hero: {
		title: "Sticker Kisscut",
		description:
			"Cắt đúng lớp decal — giữ nguyên lớp đế. Kisscut giúp sticker dễ bóc, dễ bảo quản và trông chuyên nghiệp hơn hẳn — dù là goods artist, dán bao bì hay tặng kèm đơn hàng.",
		image: HERO_IMAGE,
		chips: ["Cắt chuẩn từng milimet", "Bóc không rách", "Chống nước bền màu"],
		ctaLabel: "Nhận báo giá nhanh",
		secondaryCtaLabel: "Xem mẫu",
		ticker: [
			"Kisscut Cắt Chuẩn Kỹ Thuật Số",
			"Bóc Từng Hình Lẻ",
			"Lớp Đế Giữ Nguyên",
			"Chống Nước Bền Màu",
		],
		stats: [],
	},
	introduction: {
		eyebrow: "Kỹ thuật Kisscut",
		title: "Bóc một hình — Còn lại nguyên vẹn",
		description:
			"Kisscut là kỹ thuật cắt chỉ đứt lớp decal bề mặt, giữ nguyên tờ đế phía dưới — mỗi hình dán độc lập nhau, bóc cái nào ra cái đó, không ảnh hưởng gì đến phần còn lại.",
		bullets: [
			"Máy cắt kỹ thuật số cắt chính xác đến lớp decal bề mặt — lớp đế giấy giữ nguyên, sticker không bị cong vênh hay biến dạng khi lưu trữ.",
			"Bóc từng hình lẻ dễ dàng mà không làm rách hay bong các hình xung quanh — đặc biệt tiện lợi cho bộ sưu tập nhiều mẫu.",
			"In UV sắc nét kết hợp cán màng mờ hoặc bóng — màu chuẩn, chống nước, bền bỉ dù dán trong nhà hay ngoài trời.",
			"Phù hợp cả thiết kế đơn giản lẫn artwork phức tạp nhiều chi tiết — kisscut xử lý được mọi đường viền.",
			"Gửi file và mô tả cách sử dụng để INUT kiểm tra đường kisscut trước khi báo giá.",
		],
		highlights: [
			{
				title: "Kisscut là gì?",
				description:
					"Kỹ thuật cắt chỉ xuyên qua lớp decal bề mặt — lớp đế giấy bên dưới vẫn nguyên, giữ từng hình dán đứng yên đúng chỗ.",
				icon: <DesignServicesIcon fontSize="small" />,
			},
			{
				title: "Bóc sạch, không rách",
				description:
					"Đường kisscut sắc bén giúp tách hình ra khỏi đế dễ dàng — không bị rách góc, không dính ngón tay.",
				icon: <BoltIcon fontSize="small" />,
			},
			{
				title: "Lưu trữ phẳng đẹp",
				description:
					"Lớp đế giữ cho sticker phẳng, không cong vênh — đóng gói vào túi OPP là sẵn sàng bán hoặc tặng ngay.",
				icon: <WorkspacePremiumIcon fontSize="small" />,
			},
			{
				title: "In đa chất liệu",
				description:
					"Decal sữa, decal trong, holographic — kisscut áp dụng được trên tất cả, sắc nét như nhau.",
				icon: <LocalPrintshopIcon fontSize="small" />,
			},
		],
	},
	types: {
		eyebrow: "Ứng dụng phổ biến",
		title: "Dòng Sticker Kisscut tại INUT",
		description: "Từ goods artist đến dán bao bì thương hiệu — kisscut phù hợp với tất cả.",
		items: [
			{
				name: "Goods Artist",
				description: "Nhân vật, artwork cắt rời — bán kèm album, sách, triển lãm.",
				image: HERO_IMAGE,
			},
			{
				name: "Logo & Nhãn bao bì",
				description: "Dán hộp ship, ly, chai lọ — đồng nhất nhận diện thương hiệu.",
				image: HERO_IMAGE,
			},
			{
				name: "Planner & Sổ tay",
				description: "Bộ icon trang trí lịch, bullet journal theo concept.",
				image: HERO_IMAGE,
			},
			{
				name: "Quà tặng kèm",
				description: "Tặng kèm đơn hàng — nhỏ mà tạo ấn tượng lớn với khách.",
				image: HERO_IMAGE,
			},
		],
	},
	whyInut: {
		eyebrow: "Cam kết từ INUT",
		title: "Vì sao chọn dịch vụ tại INUT Design?",
		description:
			"Kisscut đòi hỏi máy chuẩn, file chuẩn và người hiểu kỹ thuật. INUT có cả ba — và làm điều đó mỗi ngày.",
		productionProcess: {
			title: "Quy trình chuyên nghiệp",
			items: [
				{
					title: "Xác nhận tiến độ theo đơn",
					description: "Tiến độ được xác nhận sau khi kiểm tra file, chất liệu và số lượng.",
					icon: <TimerIcon fontSize="small" />,
				},
				{
					title: "Rà soát số lượng",
					description: "Chọn phương án theo mục tiêu dùng thử hay sản xuất bộ.",
					icon: <DoneAllIcon fontSize="small" />,
				},
				{
					title: "Kiểm tra file miễn phí",
					description: "INUT check đường kisscut trước khi in — tránh lãng phí ngay từ đầu.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
			],
		},
		applications: {
			title: "Ai cũng cần Kisscut",
			description: "Tiện bóc, dễ bảo quản, trông chuyên nghiệp — một lý do là đủ để chọn kisscut.",
			items: [
				{
					title: "Artist & Illustrator",
					description: "Goods dễ đóng gói, dễ bán, khách cầm lên là thích ngay.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
				{
					title: "Shop & Thương hiệu",
					description: "Dán logo bao bì hoặc tặng kèm đơn — chi phí thấp, hiệu quả cao.",
					icon: <StorefrontIcon fontSize="small" />,
				},
				{
					title: "Sự kiện & Triển lãm",
					description: "Phát sticker cho khách — thương hiệu rời theo họ về nhà.",
					icon: <CampaignIcon fontSize="small" />,
				},
				{
					title: "Cá nhân hóa",
					description: "Planner, sổ tay, đồ dùng cá nhân — dán đâu cũng nổi.",
					icon: <EventAvailableIcon fontSize="small" />,
				},
			],
		},
		commitment: {
			title: "Cam kết chất lượng",
			description: "Kisscut sắc bén, màu chuẩn, bóc không rách — hoặc INUT làm lại.",
			icon: <VerifiedIcon />,
		},
	},
	contact: {
		eyebrow: "Báo giá trong 15 phút",
		description:
			"Gửi file thiết kế + số lượng — INUT check kisscut và báo giá ngay, không cần đặt cọc.",
		type: "sticker-kisscut",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Sản phẩm thực tế",
		title: "Cắt chuẩn — Bóc đẹp — Dán ngay",
		images: Array.from({ length: 12 }).map(() => HERO_IMAGE),
		filters: [],
	},
	faq: STICKER_FAQ,
};

export const STICKER_MAGNET_DATA: ProductPageData = {
	id: "sticker-magnet",
	name: "Sticker Magnet",
	category: "Sticker",
	seo: {
		title:
			"In Sticker Magnet Nam Châm Dẻo theo yêu cầu tại Đà Nẵng - Hít Chắc, Không Keo | INUT Design",
		description:
			"In Sticker Magnet nam châm dẻo theo yêu cầu tại Đà Nẵng. Gắn không cần keo trên bề mặt phẳng giữ được nam châm. Thử đúng vị trí trước khi đặt.",
		url: "https://inutdesign.com/services/sticker/sticker-magnet",
		thumbnailUrl: HERO_IMAGE,
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Sticker", item: "/services/sticker" },
			{ name: "Sticker Magnet", item: "/services/sticker/sticker-magnet" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Sticker Magnet Nam Châm Dẻo",
			serviceType: "In ấn sticker",
			provider: {
				"@type": "Organization",
				name: "INUT Design",
			},
			areaServed: {
				"@type": "Country",
				name: "VN",
			},
		},
	},
	guides: [
		{
			label: "Acrylic Magnet (nam châm mica mặt bóng) — xem lựa chọn quà lưu niệm",
			href: "/services/an-pham-luu-niem/acrylic-magnet",
		},
		{
			label: "So sánh sticker magnet và acrylic magnet theo mục đích sử dụng",
			href: "/blog/sticker-magnet-hay-acrylic-magnet",
		},
		{
			label: "Chuẩn bị file in, cutline và quy trình duyệt in tại INUT Design",
			href: "/blog/chuan-bi-file-in-va-quy-trinh-duyet-in-tai-inut-design",
		},
	],
	hero: {
		title: "Sticker Magnet",
		description:
			"Sticker Magnet nam châm dẻo in theo thiết kế, gắn không cần keo trên bề mặt phẳng giữ được nam châm. Phù hợp trang trí, ghi chú hoặc quà tặng linh hoạt; gửi file để kiểm tra cutline và nhận báo giá theo số lượng.",
		image: `/services/sticker/sticker-magnet/1.avif`,
		chips: ["Hít không cần keo", "Tháo lắp tự do", "Cắt theo yêu cầu"],
		ctaLabel: "Nhận báo giá nhanh",
		secondaryCtaLabel: "Xem mẫu",
		ticker: [
			"Hít Kim Loại Không Cần Keo",
			"Cắt Theo Hình Bất Kỳ",
			"In Sắc Nét Bền Màu",
			"Tháo Lắp Tự Do",
		],
		stats: [
			{ value: "5.000", unit: "+", label: "Magnet đã xuất xưởng" },
			{ value: "100", unit: "+", label: "Doanh nghiệp tin dùng" },
			{ value: "100", unit: "%", label: "Không để lại vết keo" },
			{ value: "3-4", unit: "ngày", label: "Sản xuất tiêu chuẩn" },
		],
	},
	introduction: {
		eyebrow: "Nam châm dẻo in theo yêu cầu",
		title: "Dán — Gỡ — Dán lại. Không vấn đề gì",
		description:
			"Sticker Magnet là lớp decal in sắc nét gắn liền với tấm nam châm dẻo mỏng. Khi sử dụng, sản phẩm bám nhờ lực hút nam châm, không cần keo dán lên bề mặt.",
		bullets: [
			"Mục đích & chất liệu: nam châm dẻo mỏng gắn linh hoạt lên tủ lạnh, bảng từ hoặc thiết bị kim loại giữ từ tính — khác với Acrylic Magnet mặt mica bóng dày 3–5mm dùng cho quà lưu niệm hoặc merchandise cần chiều sâu.",
			"Không phải bề mặt kim loại nào cũng giữ được nam châm. Xem hướng dẫn của hãng nếu gắn lên thiết bị, rồi kiểm tra đúng vị trí và xác nhận độ bám bằng mẫu Sticker Magnet thật trước khi đặt số lượng lớn.",
			"Chuẩn bị file & cutline: dùng file vector (AI, EPS, PDF) hoặc PNG nền trong từ 300 DPI trở lên, tách riêng layer cutline nếu tự vẽ và chừa khoảng an toàn cho chữ sát mép. Chưa có cutline có thể gửi file gốc để INUT hỗ trợ vẽ và gửi bản duyệt trước khi in.",
			"Đặt làm & báo giá: gửi file hoặc ý tưởng kèm kích thước, hình dáng cắt, vị trí sử dụng và số lượng dự kiến qua nút Nhận báo giá nhanh (form yêu cầu hoặc Zalo) để nhận tư vấn quy cách và báo giá trong 15 phút.",
			"Không dùng keo dán: gỡ ra sạch, không để lại vết keo trên bề mặt; in UV cán màng giúp giữ màu ổn định và tái sử dụng nhiều lần.",
		],
		highlights: [
			{
				title: "Hít không cần keo",
				description:
					"Nam châm giữ sản phẩm trên bề mặt phẳng phù hợp mà không cần băng keo hai mặt.",
				icon: <BoltIcon fontSize="small" />,
			},
			{
				title: "Tháo lắp tự do",
				description:
					"Thay thông điệp, đổi vị trí, cập nhật thông tin — gỡ ra và dán lại trong vài giây.",
				icon: <DesignServicesIcon fontSize="small" />,
			},
			{
				title: "In bền, màu chuẩn",
				description:
					"Mực UV bám sâu, cán màng chống trầy — màu sắc giữ tươi lâu dù trong bếp hay ngoài nắng.",
				icon: <LocalPrintshopIcon fontSize="small" />,
			},
			{
				title: "Cắt theo bất kỳ hình nào",
				description:
					"Máy cắt laser xử lý mọi đường viền phức tạp — logo, icon hay nhân vật đều sắc bén như nhau.",
				icon: <WorkspacePremiumIcon fontSize="small" />,
			},
		],
	},
	types: {
		eyebrow: "Ứng dụng phổ biến",
		title: "Dòng Sticker Magnet tại INUT",
		description: "Một sản phẩm — ứng dụng trong không gian sống, văn phòng và doanh nghiệp.",
		items: [
			{
				name: "Magnet tủ lạnh",
				description: "Trang trí bếp, ghi chú, in ảnh gia đình.",
				image: `/services/sticker/sticker-magnet/8.avif`,
			},
			{
				name: "Magnet quảng cáo",
				description: "In logo dán lên phương tiện hoặc thiết bị.",
				image: `/services/sticker/sticker-magnet/13.avif`,
			},
			{
				name: "Magnet vận hành",
				description: "Dán hướng dẫn, quy trình lên máy móc kim loại.",
				image: `/services/sticker/sticker-magnet/5.avif`,
			},
			{
				name: "Magnet quà tặng",
				description: "Lưu niệm độc đáo, in theo sự kiện hoặc thương hiệu.",
				image: `/services/sticker/sticker-magnet/15.avif`,
			},
		],
		specOptions: [
			"Phân biệt vật liệu: chọn Sticker Magnet (nam châm dẻo) khi cần gọn nhẹ, dễ tháo đổi; xem Acrylic Magnet nếu cần mặt mica bóng làm quà lưu niệm hoặc merchandise.",
			"Chuẩn bị file & đường cắt: ưu tiên AI, EPS, PDF hoặc PNG nền trong ≥ 300 DPI; tách layer cutline hoặc gửi file gốc để xưởng hỗ trợ vẽ đường cắt và duyệt trước khi in.",
			"Bước yêu cầu báo giá: bấm Nhận báo giá nhanh, gửi file, kích thước, hình cắt và số lượng dự kiến để trao đổi quy cách.",
		],
	},
	whyInut: {
		eyebrow: "Cam kết từ INUT",
		title: "Vì sao chọn dịch vụ tại INUT Design?",
		description:
			"Magnet dẻo nghe đơn giản — nhưng làm đẹp, hút chắc và cắt gọn thì không phải ai cũng làm được. INUT thì được.",
		productionProcess: {
			title: "Quy trình chuyên nghiệp",
			items: [
				{
					title: "Giao đúng hẹn",
					description: "Sản xuất tiêu chuẩn 3–4 ngày, ưu tiên rút ngắn khi gấp.",
					icon: <TimerIcon fontSize="small" />,
				},
				{
					title: "Số lượng linh hoạt",
					description: "Đặt ít hay nhiều đều được — không ép MOQ lớn.",
					icon: <DoneAllIcon fontSize="small" />,
				},
				{
					title: "Tư vấn hình dáng",
					description: "Hỗ trợ thiết kế đường cắt và tư vấn kích thước phù hợp.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
			],
		},
		applications: {
			title: "Ứng dụng trên bề mặt phù hợp",
			description: "Chọn vị trí phẳng, giữ được nam châm và không vướng khi sử dụng.",
			items: [
				{
					title: "Không gian sống",
					description: "Trang trí bảng từ hoặc vị trí phù hợp trên tủ lạnh và cửa sắt.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
				{
					title: "Marketing & Branding",
					description:
						"Quà tặng khách hàng, dán lên xe hoặc thiết bị — thương hiệu xuất hiện liên tục.",
					icon: <CampaignIcon fontSize="small" />,
				},
				{
					title: "Vận hành & Quản lý",
					description:
						"Gắn hướng dẫn, trạng thái quy trình lên máy móc — thay được bất cứ lúc nào.",
					icon: <EventAvailableIcon fontSize="small" />,
				},
				{
					title: "Quà lưu niệm",
					description: "Nhỏ gọn, in đẹp, ý nghĩa — quà tặng sự kiện không ai vứt đi.",
					icon: <StorefrontIcon fontSize="small" />,
				},
			],
		},
		commitment: {
			title: "Cam kết chất lượng",
			description: "Lực hút ổn định, màu bền, cắt gọn — không keo, không vết, không phàn nàn.",
			icon: <VerifiedIcon />,
		},
	},
	testimonials: {
		eyebrow: "Phản hồi người dùng",
		title: "Hít một cái — <em>ghiền luôn</em>",
		items: [
			{
				name: "Anh Hải",
				role: "Quản lý xưởng sản xuất · Đà Nẵng",
				text: "Dán quy trình vận hành lên máy, khi cần cập nhật chỉ gỡ ra thay tờ mới. Không cần keo, không bẩn máy — tiện hơn mình nghĩ nhiều.",
				initials: "AH",
				color: "#ef6c00",
			},
			{
				name: "Chị Thảo",
				role: "Chủ hộ kinh doanh · Hội An",
				text: "Đặt magnet in logo dán lên tủ mát quầy bán hàng. Khách hay hỏi mua luôn — vừa trang trí vừa quảng cáo, một công đôi việc.",
				initials: "CT",
				color: "#00838f",
			},
		],
		score: "5.0★",
		countText: "Dựa trên 100+ doanh nghiệp tin dùng",
	},
	contact: {
		eyebrow: "Báo giá trong 15 phút",
		description:
			"Gửi file thiết kế (AI, PDF hoặc PNG nền trong ≥ 300 DPI), kích thước, hình dáng cắt và số lượng — INUT tư vấn đường cắt và báo giá trong 15 phút.",
		type: "sticker-magnet",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Sản phẩm thực tế",
		title: "Hít lên — Đẹp ngay",
		images: Array.from({ length: 16 }).map(
			(_, index) => `/services/sticker/sticker-magnet/${index + 1}.avif`
		),
		filters: [],
	},
	faq: STICKER_FAQ,
};

export const STICKER_SHEET_DATA: ProductPageData = {
	id: "sticker-sheet",
	name: "Sticker Sheet",
	category: "Sticker",
	seo: {
		title: "In Sticker Sheet A5 & A6 theo yêu cầu tại Đà Nẵng - Kisscut Sắc Nét | INUT Design",
		description:
			"Sticker Sheet khổ A5 và A6 giúp sắp xếp nhiều hình trên một tờ. Xem cách chọn khổ, chuẩn bị layout và xác định phương án Kisscut phù hợp.",
		url: "https://inutdesign.com/services/sticker/sticker-sheet",
		thumbnailUrl: `/services/sticker/thumbnail/sticker-sheet.avif`,
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Sticker", item: "/services/sticker" },
			{ name: "Sticker Sheet", item: "/services/sticker/sticker-sheet" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Sticker Sheet A5 & A6",
			serviceType: "In ấn sticker",
			provider: {
				"@type": "Organization",
				name: "INUT Design",
			},
			areaServed: {
				"@type": "Country",
				name: "VN",
			},
		},
	},
	guides: [
		{
			label: "Sticker Sheet A5 hay A6: chọn khổ theo bộ hình?",
			href: "/blog/chon-kho-sticker-sheet-a5-a6",
		},
		{
			label: "Cách bố cục sticker sheet nhiều hình để dễ nhìn, dễ bóc",
			href: "/blog/bo-cuc-sticker-sheet-de-de-boc",
		},
		{
			label: "Tính số miếng sticker khen thưởng theo lượt dùng",
			href: "/blog/sticker-sheet-khen-thuong-lop-hoc",
		},
	],
	hero: {
		title: "Sticker Sheet",
		description:
			"Cả một bộ sưu tập trên một tờ giấy. Sticker Sheet kisscut khổ A5 và A6 — in sắc nét, bóc từng hình lẻ dễ dàng, đủ chỗ cho mọi ý tưởng bạn muốn kể.",
		image: `/services/sticker/thumbnail/sticker-sheet.avif`,
		chips: ["Khổ A5 & A6", "Cán bóng & mờ", "Chống nước bền màu"],
		ctaLabel: "Nhận báo giá nhanh",
		secondaryCtaLabel: "Xem mẫu",
		ticker: ["Khổ A5 & A6", "Kisscut Sắc Bén", "Nhiều Hình Một Tờ", "Giải Pháp Merchandise"],
		stats: [],
	},
	introduction: {
		eyebrow: "Bộ sưu tập Sticker",
		title: "Một tờ — Vô vàn câu chuyện",
		description:
			"Sticker Sheet là cách thông minh nhất để in cùng lúc nhiều hình dán khác nhau — tối ưu chi phí, giữ trọn concept, và trông rất chuyên nghiệp khi cầm trên tay.",
		bullets: [
			"Hai khổ phổ biến nhất: A5 (148×210mm) và A6 (105×148mm) — đủ không gian để dàn trải cả một bộ sưu tập sticker theo chủ đề.",
			"Kỹ thuật cắt kisscut chính xác: cắt đến lớp decal, giữ nguyên tờ nền — bóc từng hình lẻ dễ dàng mà không làm hỏng các hình còn lại.",
			"In UV sắc nét kết hợp cán màng mờ hoặc bóng — màu rực rỡ, chống nước, chống trầy và bền lâu.",
			"Hỗ trợ dàn trang (layout) sticker miễn phí — INUT sắp xếp khoa học để tối đa số lượng hình trên một tờ.",
			"Gửi số lượng hình, kích thước từng artwork và số tờ dự kiến để xác nhận bố cục trước khi in.",
			"Nếu cần tem tên cho nhiều người, chuẩn bị danh sách tên đúng dấu, mã mẫu và số miếng cho từng tên để trao đổi phương án in. Với tem tên cho đồ dùng, đo vùng dán trước: bút, thước cần tem gọn theo phần trống; hộp bút hoặc thân bình có thể dùng cỡ lớn hơn nếu đủ chỗ. Ghi kích thước và số miếng theo từng nhóm, rồi kiểm tra tên có đọc rõ ở tỷ lệ thật. Trước khi duyệt, đối chiếu từng tên trên bản thiết kế và tổng số miếng.",
		],
		highlights: [
			{
				title: "Khổ A5 & A6",
				description:
					"A5 lý tưởng cho bộ sưu tập đầy đủ, A6 gọn nhẹ dễ tặng kèm — cả hai đều vừa tay, vừa túi.",
				icon: <DesignServicesIcon fontSize="small" />,
			},
			{
				title: "Kỹ thuật Kisscut",
				description:
					"Cắt đúng lớp decal, giữ nguyên tờ nền — bóc từng hình lẻ không bị rách, không dính tay.",
				icon: <LocalPrintshopIcon fontSize="small" />,
			},
			{
				title: "In nhiều mẫu, một lần",
				description:
					"Dồn toàn bộ bộ sưu tập vào một tờ — tiết kiệm chi phí mà vẫn ra đủ số lượng từng mẫu.",
				icon: <WorkspacePremiumIcon fontSize="small" />,
			},
			{
				title: "Merchandise sẵn sàng bán",
				description:
					"Đóng gói đẹp là bán được ngay — Sticker Sheet là merchandise entry-level hoàn hảo cho mọi artist.",
				icon: <BoltIcon fontSize="small" />,
			},
		],
	},
	types: {
		eyebrow: "Khổ & Chất liệu",
		title: "Dòng Sticker Sheet tại INUT",
		description: "Hai khổ giấy, nhiều lựa chọn chất liệu — linh hoạt cho mọi concept.",
		items: [
			{
				name: "Sheet A5",
				description: "148×210mm — bộ sưu tập đầy đủ, trình bày sang trọng.",
				image: `/services/sticker/sticker-sheet/category/a5.avif`,
			},
			{
				name: "Sheet A6",
				description: "105×148mm — gọn nhẹ, dễ tặng kèm, chi phí tối ưu.",
				image: `/services/sticker/sticker-sheet/category/a6.avif`,
			},
			{
				name: "Cán màng mờ",
				description: "Tone nhẹ tinh tế, chống trầy, cầm tay không bám mờ.",
				image: `/services/sticker/sticker-sheet/category/can-mo.avif`,
			},
			{
				name: "Cán màng bóng",
				description: "Màu sắc rực rỡ, sáng bắt mắt, phù hợp thiết kế pop art.",
				image: `/services/sticker/sticker-sheet/category/can-bong.avif`,
			},
		],
	},
	whyInut: {
		eyebrow: "Chuyên nghiệp & Tận tâm",
		title: "Vì sao chọn dịch vụ tại INUT Design?",
		description:
			"Từ artist bán merch đến shop online cần quà tặng — INUT hiểu bạn cần gì và làm đúng ngay từ đầu.",
		productionProcess: {
			title: "Quy trình chuyên nghiệp",
			items: [
				{
					title: "Xác nhận tiến độ theo đơn",
					description: "Tiến độ được xác nhận sau khi chốt khổ, layout, chất liệu và số lượng.",
					icon: <TimerIcon fontSize="small" />,
				},
				{
					title: "Rà soát số lượng",
					description: "Chốt số tờ và cách sử dụng trước khi dàn trang.",
					icon: <DoneAllIcon fontSize="small" />,
				},
				{
					title: "Hỗ trợ dàn trang",
					description: "INUT layout sticker miễn phí, tối ưu số hình trên mỗi tờ.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
			],
		},
		applications: {
			title: "Ai cũng cần Sticker Sheet",
			description: "Nhỏ gọn, dễ bán, dễ tặng — sticker sheet phù hợp với hầu hết mọi người.",
			items: [
				{
					title: "Artist & Creator",
					description: "Merchandise dễ làm, dễ bán, chi phí thấp để bắt đầu.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
				{
					title: "Shop & Thương hiệu",
					description: "Quà tặng kèm đơn hàng — nhỏ mà tạo ấn tượng lớn.",
					icon: <StorefrontIcon fontSize="small" />,
				},
				{
					title: "Giáo dục",
					description: "Sticker khen thưởng cho lớp học: chọn lời động viên bằng tiếng Việt hoặc tiếng Anh theo độ tuổi và mục đích sử dụng.",
					icon: <WorkspacePremiumIcon fontSize="small" />,
				},
				{
					title: "Planner & Journaling",
					description: "Trang trí sổ tay, bullet journal theo concept riêng.",
					icon: <EventAvailableIcon fontSize="small" />,
				},
			],
		},
		commitment: {
			title: "Cam kết chất lượng",
			description: "Kisscut sắc bén, màu in trung thực, tờ nền phẳng đẹp — hoặc INUT làm lại.",
			icon: <VerifiedIcon />,
		},
	},
	testimonials: {
		eyebrow: "Ý kiến Artist & Khách hàng",
		title: "Một tờ sticker — <em>ngàn lời khen</em>",
		items: [
			{
				name: "Bạn Linh",
				role: "Bullet Journal Enthusiast · Đà Nẵng",
				text: "Sheet A6 của INUT nhỏ gọn mà in sắc đẹp lắm. Mình dùng trang trí sổ, khách đặt hàng cứ hỏi mua sticker thêm hoài.",
				initials: "BL",
				color: "#6a1b9a",
			},
			{
				name: "Anh Hoàng",
				role: "Graphic Designer · Hội An",
				text: "In sheet A5 cho bộ merch mới — layout INUT dàn rất khéo, cán màng mờ nhìn sang. Chi phí hợp lý hơn mình tưởng nhiều.",
				initials: "AH",
				color: "#283593",
			},
		],
		score: "5.0★",
		countText: "Dựa trên 150+ Artist & Brand đối tác",
	},
	contact: {
		eyebrow: "Báo giá trong 15 phút",
		description: "Gửi file + chọn khổ A5 hoặc A6 — INUT báo giá ngay, hỗ trợ dàn trang miễn phí.",
		type: "sticker-sheet",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Mẫu Sticker Sheet thực tế",
		title: "Từ xưởng INUT — ra tay bạn",
		images: Array.from({ length: 15 }).map(
			(_, index) => `/services/sticker/sticker-sheet/${index + 1}.avif`
		),
		filters: [],
	},
	faq: STICKER_FAQ,
};

export const STICKER_PACK_DATA: ProductPageData = {
	id: "sticker-pack",
	name: "Sticker Pack",
	category: "Sticker",
	seo: {
		title:
			"In Sticker Pack theo yêu cầu tại Đà Nẵng - Bộ Sưu Tập Diecut Đóng Gói Sẵn | INUT Design",
		description:
			"Sticker Pack — bộ nhiều sticker diecut đóng gói sẵn theo chủ đề, chống nước bền màu, đặt từ 10 pack, giao trong 3–4 ngày. Giải pháp merchandise hoàn chỉnh cho artist và thương hiệu tại INUT Design Đà Nẵng.",
		url: "https://inutdesign.com/services/sticker/sticker-pack",
		thumbnailUrl: `/services/sticker/thumbnail/sticker-pack.avif`,
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Sticker", item: "/services/sticker" },
			{ name: "Sticker Pack", item: "/services/sticker/sticker-pack" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Sticker Pack theo yêu cầu",
			serviceType: "In ấn sticker",
			provider: {
				"@type": "Organization",
				name: "INUT Design",
			},
			areaServed: {
				"@type": "Country",
				name: "VN",
			},
		},
	},
	guides: [
		{ label: "Checklist duyệt sticker pack trước khi mở bán hoặc tặng khách", href: "/blog/checklist-duyet-sticker-pack-truoc-mo-ban" },
	],
	hero: {
		title: "Sticker Pack",
		description:
			"Không chỉ là sticker — là cả một bộ sưu tập đóng gói sẵn để bán, để tặng, để kể câu chuyện thương hiệu. Nhiều mẫu diecut trong một pack, đồng nhất về concept, sẵn sàng ra tay khách.",
		image: `/services/sticker/thumbnail/sticker-pack.avif`,
		chips: ["Nhiều mẫu một pack", "Diecut sắc bén", "Đóng gói sẵn"],
		ctaLabel: "Nhận báo giá nhanh",
		secondaryCtaLabel: "Xem mẫu",
		ticker: [
			"Nhiều Mẫu Một Pack",
			"Diecut Từng Hình",
			"Merchandise Hoàn Chỉnh",
			"Đóng Gói Sẵn Bán",
		],
		stats: [
			{ value: "20.000", unit: "+", label: "Pack sticker đã xuất xưởng" },
			{ value: "200", unit: "+", label: "Artist & Brand tin dùng" },
			{ value: "100", unit: "%", label: "Chống nước" },
			{ value: "3-4", unit: "ngày", label: "Sản xuất tiêu chuẩn" },
		],
	},
	introduction: {
		eyebrow: "Bộ Sticker Đóng Gói",
		title: "Nhiều mẫu — Một pack — Bán được ngay",
		description:
			"Sticker Pack là cách đơn giản nhất để biến bộ sưu tập sticker thành sản phẩm hoàn chỉnh — đóng gói theo chủ đề, đồng nhất về phong cách, và trông chuyên nghiệp ngay từ lần đầu cầm tay.",
		bullets: [
			"Mỗi pack bao gồm nhiều sticker diecut riêng lẻ, đồng nhất theo một chủ đề hoặc concept do bạn chọn — từ 4 đến 12+ mẫu mỗi pack.",
			"Kỹ thuật diecut chính xác theo viền hình — từng sticker được cắt sắc nét, không còn viền trắng thừa, dán đâu cũng đẹp.",
			"In UV sắc nét, cán màng mờ hoặc bóng — màu giữ lâu, chống nước, chống trầy, bền qua thời gian dùng thực tế.",
			"Hỗ trợ tư vấn cơ cấu pack — số lượng mẫu, kích thước từng hình, cách phối để pack trông cân đối và hấp dẫn nhất.",
			"Đặt từ 10 pack, linh hoạt số lượng — thích hợp cả artist thử nghiệm lẫn thương hiệu cần merchandise số lượng lớn.",
		],
		highlights: [
			{
				title: "Nhiều mẫu, một bộ",
				description:
					"Gộp toàn bộ bộ sưu tập vào một pack đồng nhất — khách mua một lần, có đủ hết.",
				icon: <DesignServicesIcon fontSize="small" />,
			},
			{
				title: "Diecut từng hình",
				description:
					"Cắt sát viền, không còn nền trắng thừa — từng sticker hoàn chỉnh và sắc bén như thiết kế gốc.",
				icon: <LocalPrintshopIcon fontSize="small" />,
			},
			{
				title: "Merchandise sẵn bán",
				description:
					"Đóng gói chỉnh chu, đủ số lượng mẫu — nhận hàng là bày bán hoặc giao kèm đơn ngay.",
				icon: <WorkspacePremiumIcon fontSize="small" />,
			},
			{
				title: "Tư vấn cơ cấu pack",
				description:
					"Ví dụ: 6 mẫu khác nhau, mỗi mẫu 1 miếng là 6 miếng/pack. Nếu muốn lặp một mẫu, ghi rõ số miếng của từng mẫu để INUT xác nhận trước khi chốt.",
				icon: <BoltIcon fontSize="small" />,
			},
		],
	},
	types: {
		eyebrow: "Loại & Chất liệu",
		title: "Dòng Sticker Pack tại INUT",
		description: "Nhiều cách đóng gói, nhiều chất liệu — linh hoạt cho mọi concept và ngân sách.",
		items: [
			{
				name: "Mini Pack (4–6 mẫu)",
				description: "Gọn nhẹ, dễ tặng kèm đơn hàng — chi phí tối ưu cho bộ nhỏ.",
				image: `/services/sticker/sticker-pack/3.avif`,
			},
			{
				name: "Standard Pack (7–12 mẫu)",
				description: "Cân đối về số lượng và giá trị — lựa chọn phổ biến nhất.",
				image: `/services/sticker/sticker-pack/image_333.avif`,
			},

			{
				name: "Pack card kẹp đầu",
				description: "Phù hợp khi bạn đặt pack trên mặt bàn hoặc trong khay, không cần treo móc.",
				image: `/services/sticker/sticker-pack/IMG_4657.avif`,
			},
			{
				name: "Pack card kẹp đầu đục lỗ",
				description: "Có lỗ ở đầu card để treo pack trên móc trưng bày tại shop hoặc hội chợ.",
				image: `/services/sticker/sticker-pack/image_331.avif`,
			},
		],
	},
	whyInut: {
		eyebrow: "Chuyên nghiệp & Tận tâm",
		title: "Vì sao chọn dịch vụ tại INUT Design?",
		description:
			"Từ artist ra merch lần đầu đến thương hiệu cần quà tặng đồng bộ — INUT hiểu pack của bạn cần trông như thế nào và làm đúng ngay từ đầu.",
		productionProcess: {
			title: "Quy trình chuyên nghiệp",
			items: [
				{
					title: "Giao đúng hẹn",
					description: "Sản xuất tiêu chuẩn 3–4 ngày, có thể rút ngắn khi đơn gấp.",
					icon: <TimerIcon fontSize="small" />,
				},
				{
					title: "Đặt ít vẫn được",
					description: "Tối thiểu 10 pack — thử nghiệm trước khi tăng đơn lớn.",
					icon: <DoneAllIcon fontSize="small" />,
				},
				{
					title: "Tư vấn cơ cấu pack",
					description: "INUT tư vấn số lượng mẫu và kích thước từng hình — pack cân đẹp hơn.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
			],
		},
		applications: {
			title: "Pack này dành cho ai?",
			description: "Dễ bán, dễ tặng, dễ nhận ra — sticker pack phù hợp với hầu hết mọi người.",
			items: [
				{
					title: "Artist & Illustrator",
					description: "Ra merchandise hoàn chỉnh ngay lần đầu — không cần tối thiểu số lượng lớn.",
					icon: <DesignServicesIcon fontSize="small" />,
				},
				{
					title: "Shop & Thương hiệu",
					description: "Quà tặng kèm đơn hàng mang logo — nhỏ mà tạo ấn tượng lâu dài.",
					icon: <StorefrontIcon fontSize="small" />,
				},
				{
					title: "Sự kiện & Hội nhóm",
					description: "Pack sticker theo sự kiện, fandom hay cộng đồng — kỷ niệm độc quyền.",
					icon: <EventAvailableIcon fontSize="small" />,
				},
				{
					title: "Quà tặng doanh nghiệp",
					description: "Branding nhỏ gọn, chi phí thấp — phù hợp gifting và onboarding.",
					icon: <WorkspacePremiumIcon fontSize="small" />,
				},
			],
		},
		commitment: {
			title: "Cam kết chất lượng",
			description:
				"Diecut sắc nét, màu in đồng đều từng hình, pack nào ra cũng đủ — hoặc INUT làm lại.",
			icon: <VerifiedIcon />,
		},
	},
	testimonials: {
		eyebrow: "Ý kiến Artist & Khách hàng",
		title: "Một pack sticker — <em>ngàn lần reorder</em>",
		items: [
			{
				name: "Chị Vân",
				role: "Illustrator · Hồ Chí Minh",
				text: "Pack đầu tiên INUT in cho mình bán hội chợ, khách cầm lên là mua liền. Diecut đẹp, màu chuẩn y hệt file — lần sau chắc chắn quay lại.",
				initials: "CV",
				color: "#c62828",
			},
			{
				name: "Anh Minh",
				role: "Brand Owner · Đà Nẵng",
				text: "Đặt sticker pack làm quà tặng khách hàng — INUT tư vấn cơ cấu pack rất kỹ, xong nhận hàng ai cũng khen đẹp hơn mong đợi.",
				initials: "AM",
				color: "#1565c0",
			},
		],
		score: "5.0★",
		countText: "Dựa trên 200+ Artist & Brand đối tác",
	},
	contact: {
		eyebrow: "Báo giá trong 15 phút",
		description:
			"Gửi file, số mẫu khác nhau, số miếng từng mẫu và số pack cần đặt để INUT tư vấn quy cách, báo giá.",
		type: "sticker-pack",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Mẫu Sticker Pack thực tế",
		title: "Từ xưởng INUT — ra tay bạn",
		images: Array.from({ length: 9 }).map(
			(_, index) => `/services/sticker/sticker-pack/${index + 1}.avif`
		),
		filters: [],
	},
	faq: STICKER_FAQ,
};
