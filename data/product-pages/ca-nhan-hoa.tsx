import { ProductPageData } from "@/models/product-page";
import { CA_NHAN_HOA_FAQ } from "@/utils/seo-constants";
import BoltIcon from "@mui/icons-material/Bolt";
import CampaignIcon from "@mui/icons-material/Campaign";
import DesignServicesIcon from "@mui/icons-material/DesignServices";
import EventAvailableIcon from "@mui/icons-material/EventAvailable";
import FavoriteIcon from "@mui/icons-material/Favorite";
import LocalPrintshopIcon from "@mui/icons-material/LocalPrintshop";
import StorefrontIcon from "@mui/icons-material/Storefront";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";

const SKIN_LAPTOP_IMAGES = [
	"https://cdn.sanity.io/images/soud11bs/production/c171e8de1fdcc948befd5df4e8b8f03fdac3b2de-2564x2564.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/b0c628ad9fe9f729db4c64dbb2a10ead7b674b08-1920x2560.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/f7f30a0a30b75a36b138e10f036b68a8d2f7f1e2-1920x2560.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/25d291658ee10b0d070b8a31843c97ccddcf7082-1140x1140.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/20fd480c04dc60767ad255cf24030c8ae8c3af65-1140x1140.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/6ec01312d7c948f94bbf6be1b31eecc8441f3a3f-900x900.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/eaaab9152738ce52ad773e5a3221b6be38e2bef8-600x600.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/4b17ec81b64f2a898dcd779059b3f312421e1574-2048x1536.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/6779d18953a2f2309365206faba8c39c5ee12c23-1440x1080.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/51753a3ffc22355a982a66b4dbc3a80b83edc9a7-2048x2048.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/ecd680650d571afaeeb64b62752775cb927bae24-2048x2048.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/5cd44b2ea3b83d526bb54551ec333db9daae3a8f-2048x1536.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/6832e02b843b52cd5d455f87adca1f5248470e96-1440x1440.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/b2026994a2cda4323bbbe49163dda6d010e6d994-2048x2048.webp?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/dc7baac68c7c28ff4bbfd8635e91f0f4b4feec18-1135x1135.jpg?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/b521f1100fd4380956381ab9c3c00d4ea24e5884-1135x1135.webp?w=1400&q=85&fit=max&auto=format",
];

const HERO_IMAGE = SKIN_LAPTOP_IMAGES[0];

export const SKIN_LAPTOP_DATA: ProductPageData = {
	id: "skin-laptop-customize",
	name: "Skin Laptop",
	category: "Cá nhân hóa",
	seo: {
		title: "Skin Laptop Custom theo yêu cầu - INUT Design",
		description:
			"In skin laptop theo thiết kế riêng tại Đà Nẵng. Gửi model máy để được tư vấn mẫu phù hợp và duyệt thiết kế trước khi in.",
		url: "https://inutdesign.com/services/ca-nhan-hoa/skin-laptop-customize",
		thumbnailUrl:
			"https://cdn.sanity.io/images/soud11bs/production/4846e038f2fe54ea6e3de137c0fe47f06c2d08db-1200x630.jpg",
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Cá nhân hóa", item: "/services/ca-nhan-hoa" },
			{ name: "Skin Laptop", item: "/services/ca-nhan-hoa/skin-laptop-customize" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Skin Laptop Custom",
			serviceType: "Cá nhân hóa laptop",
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
	hero: {
		title: "Skin Laptop Custom",
		description:
			"In skin laptop theo thiết kế riêng. Gửi model máy để được tư vấn mẫu phù hợp trước khi in.",
		image:
			"https://cdn.sanity.io/images/soud11bs/production/4846e038f2fe54ea6e3de137c0fe47f06c2d08db-1200x630.jpg",
		chips: ["Thiết kế theo yêu cầu", "Xác nhận model", "Duyệt trước khi in"],
	},
	introduction: {
		eyebrow: "Bảo vệ & Phong cách",
		title: "Nâng tầm diện mạo cho Laptop của bạn",
		description:
			"Skin laptop không chỉ giúp bảo vệ máy khỏi trầy xước mà còn là cách để bạn thể hiện cá tính riêng biệt qua từng thiết kế độc bản.",
		bullets: [
			"Gửi model máy để INUT kiểm tra và tư vấn mẫu phù hợp.",
			"Khi dùng ảnh riêng, gửi ảnh gốc rõ nét. Nếu ảnh dọc dùng cho mặt lưng ngang, đánh dấu chi tiết cần giữ và trao đổi cách cắt cúp hoặc chừa nền; không kéo giãn ảnh.",
			"Với hình hoặc chữ có chiều đọc, đánh dấu cạnh bản lề trên bản thiết kế và kiểm tra hướng hiển thị mong muốn khi mở hoặc đóng máy trước khi duyệt in.",
			"Trao đổi chất liệu và bề mặt phù hợp với nhu cầu sử dụng.",
			"Kiểm tra thiết kế, màu sắc và quy cách trước khi duyệt in.",
			"Màu thực tế có thể chênh lệch so với màn hình; độ tương đồng khoảng 90–95%.",
			"Nếu yêu cầu màu cao, khách nên duyệt mẫu in thực tế trước khi sản xuất hàng loạt.",
			"INUT nhận dán mọi thiết bị tại 574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng; đặt lịch qua biểu mẫu liên hệ bên dưới.",
		],
		highlights: [
			{
				title: "Chất lượng màng dán",
				description: "Trao đổi với INUT về chất liệu phù hợp trước khi đặt.",
				icon: <WorkspacePremiumIcon color="primary" />,
			},
			{
				title: "In ấn sắc nét",
				description: "Duyệt thiết kế và màu sắc trước khi sản xuất.",
				icon: <LocalPrintshopIcon color="primary" />,
			},
			{
				title: "Thiết kế độc bản",
				description: "Tự tạo thiết kế theo ý thích cá nhân, bộc lộ cá tính riêng biệt.",
				icon: <DesignServicesIcon color="primary" />,
			},
			{
				title: "Trang trí bề mặt",
				description: "Trang trí và góp phần hạn chế vết xước trên bề mặt được dán.",
				icon: <BoltIcon color="primary" />,
			},
		],
	},
	types: {
		eyebrow: "Phân loại",
		title: "Các loại Skin Laptop phổ biến",
		description: "Đa dạng chất liệu và bề mặt hoàn thiện để bạn lựa chọn theo sở thích.",
		items: [
			{
				name: "Skin Laptop Nhám (Matte)",
				description:
					"Bề mặt mờ là một lựa chọn theo sở thích; xác nhận chất liệu khi đặt.",
				image: SKIN_LAPTOP_IMAGES[1],
			},
			{
				name: "Skin Laptop Bóng (Glossy)",
				description:
					"Bề mặt bóng tạo điểm nhấn cho thiết kế; xác nhận chất liệu khi đặt.",
				image: SKIN_LAPTOP_IMAGES[2],
			},
			{
				name: "Skin Laptop Texture",
				description: "Trao đổi các lựa chọn hiệu ứng bề mặt theo thiết kế.",
				image: SKIN_LAPTOP_IMAGES[7],
			},
			{
				name: "Skin Cắt Tỉa Theo Yêu Cầu",
				description:
					"Trao đổi kiểu cắt theo logo hoặc hình dáng thiết kế.",
				image: SKIN_LAPTOP_IMAGES[6],
			},
		],
		specOptions: [
			"Xác nhận chất liệu và cách sử dụng theo từng mẫu.",
			"Trao đổi lựa chọn bề mặt hoàn thiện khi đặt.",
			"Kiểm tra khả năng làm mẫu cắt theo model máy trước khi đặt.",
		],
	},
	whyInut: {
		eyebrow: "Tại sao chọn INUT",
		title: "Lợi ích khi dán Skin Laptop",
		description:
			"Trao đổi nhu cầu và mẫu máy để được tư vấn phù hợp.",
		applications: {
			title: "Ứng dụng thực tế",
			description: "Skin laptop phù hợp cho nhiều mục đích sử dụng khác nhau.",
			items: [
				{
					title: "Thể hiện cá tính",
					description: "Giúp chiếc laptop trở nên ấn tượng, không đụng hàng.",
					icon: <DesignServicesIcon color="primary" />,
				},
				{
					title: "Quà tặng doanh nghiệp",
					description: "Phát triển thương hiệu công ty đồng bộ cho máy tính nhân sự.",
					icon: <StorefrontIcon color="primary" />,
				},
				{
					title: "Sự kiện quảng bá",
					description: "Tạo dấu ấn tại các sự kiện công nghệ hoặc ra mắt dự án.",
					icon: <EventAvailableIcon color="primary" />,
				},
				{
					title: "Bảo vệ tài sản",
					description: "Trang trí bề mặt máy theo phong cách cá nhân.",
					icon: <WorkspacePremiumIcon color="primary" />,
				},
			],
		},
	},
	contact: {
		eyebrow: "Liên hệ ngay",
		description: "Liên hệ ngay để nhận báo giá nhanh và tư vấn mẫu thiết kế phù hợp nhất.",
		type: "laptop-customize",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Bộ sưu tập",
		title: "Hình ảnh thực tế",
		images: SKIN_LAPTOP_IMAGES.slice(0, 12),
		filters: [],
	},
	faq: CA_NHAN_HOA_FAQ,
};

const SKIN_NUT_PHIM_IMAGES = [
	"https://cdn.sanity.io/images/soud11bs/production/31f5c4023d3acd9e9157853892a760fc6a1a887a-1000x1000.jpg?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/8be7e8316b9023c6e394f93581baec99ad41fc33-900x900.png?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/1c5f7b8ce757e1b858311c8e98a5e1fd271e7890-1000x1000.png?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/7bb66e864193abffde069262d87a95b6cd884560-3750x3751.jpg?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/5a0170a884a2c4afd85f8e93400fd38805bfc507-1000x1000.png?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/988f98a0c8fdb4d871406088d412d06b2803953e-1000x1000.jpg?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/b1ebb455918674a094031afc519c8f41fc3f87aa-900x900.png?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/7cc8d8817401a0746aea9f4cedd55b275c133df6-3751x3750.jpg?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/6afbe3c11926076e396b3b77c7f99756d5cf3a30-1667x1667.jpg?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/f874277ca6546acc77dd347cbf1d7f08d8ceb492-900x900.png?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/6ea81f31b5283d34e28b391df448f31c6b2fa5b5-1000x1000.jpg?w=1400&q=85&fit=max&auto=format",
	"https://cdn.sanity.io/images/soud11bs/production/13a50e64d999de5f88388dbd9039dfb2a913612e-1000x1000.jpg?w=1400&q=85&fit=max&auto=format",
];

export const SKIN_NUT_PHIM_DATA: ProductPageData = {
	id: "macnut-customize",
	name: "Skin Nút Phím",
	category: "Cá nhân hóa",
	seo: {
		title: "Custom Skin Nút Phím theo yêu cầu - INUT Design",
		description:
			"In skin nút phím theo thiết kế riêng tại Đà Nẵng. Gửi model và bố cục bàn phím để được tư vấn trước khi in.",
		url: "https://inutdesign.com/services/ca-nhan-hoa/skin-nut-phim-customize",
		thumbnailUrl:
			"https://cdn.sanity.io/images/soud11bs/production/b2be971a356214d16ddfceafc7b16f17f270a1ea-1200x630.jpg",
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Cá nhân hóa", item: "/services/ca-nhan-hoa" },
			{ name: "Skin Nút Phím", item: "/services/ca-nhan-hoa/skin-nut-phim-customize" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Skin Nút Phím Custom",
			serviceType: "Cá nhân hóa bàn phím",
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
	hero: {
		title: "Skin Nút Phím Custom",
		description:
			"In skin nút phím theo thiết kế riêng. Xác nhận model và bố cục bàn phím trước khi đặt in.",
		image:
			"https://cdn.sanity.io/images/soud11bs/production/b2be971a356214d16ddfceafc7b16f17f270a1ea-1200x630.jpg",
		chips: ["Thiết kế theo yêu cầu", "Xác nhận model", "Duyệt trước khi in"],
	},
	introduction: {
		eyebrow: "Cảm hứng làm việc",
		title: "Tái tạo bàn phím, nâng tầm cảm xúc",
		description:
			"Skin nút phím giúp bảo vệ bàn phím khỏi mồ hôi, tróc sơn và mang lại vẻ đẹp mới mẻ, đầy cảm hứng cho mỗi lần gõ phím.",
		bullets: [
			"Gửi model máy và bố cục bàn phím để kiểm tra mẫu phù hợp.",
			"Trao đổi chất liệu và cách tháo dán phù hợp với thiết bị.",
			"Xác nhận bố cục bàn phím trước khi thiết kế.",
			"Kiểm tra và duyệt thiết kế, nội dung, kích thước và chất liệu trước khi in.",
			"Màu thực tế có thể chênh lệch so với màn hình, tương đồng khoảng 90–95%; nếu yêu cầu màu cao, nên duyệt mẫu in thực tế trước khi sản xuất hàng loạt.",
		],
		highlights: [
			{
				title: "Chất liệu siêu mỏng",
				description:
					"Trao đổi lựa chọn chất liệu phù hợp với bàn phím.",
				icon: <WorkspacePremiumIcon color="primary" />,
			},
			{
				title: "Thiết kế ký tự",
				description:
					"Trao đổi thiết kế ký tự theo model bàn phím.",
				icon: <LocalPrintshopIcon color="primary" />,
			},
			{
				title: "Tính cá nhân hoá",
				description: "Mang nét độc quyền, thể hiện rõ con người, phong cách làm việc của bạn.",
				icon: <DesignServicesIcon color="primary" />,
			},
			{
				title: "Tái tạo phím cũ",
				description:
					"Khôi phục vẻ đẹp cho những bàn phím đã bị bóng, tróc sơn hoặc mờ chữ do quá trình sử dụng.",
				icon: <BoltIcon color="primary" />,
			},
		],
	},
	types: {
		eyebrow: "Tùy chọn",
		title: "Các dòng Skin Nút Phím",
		description: "Lựa chọn phong cách phù hợp với nhu cầu sử dụng của bạn.",
		items: [
			{
				name: "Decal Phím Cán Mờ (Matte)",
				description:
					"Trao đổi lựa chọn bề mặt mờ theo mẫu bàn phím.",
				image: SKIN_NUT_PHIM_IMAGES[1],
			},
			{
				name: "Decal Phím Xuyên Led",
				description:
					"Trao đổi khả năng cắt hở ký tự theo mẫu bàn phím.",
				image: SKIN_NUT_PHIM_IMAGES[2],
			},
			{
				name: "Decal phím lẻ",
				description:
					"Chọn một số phím theo nhu cầu làm việc hoặc giải trí.",
				image: SKIN_NUT_PHIM_IMAGES[3],
			},
			{
				name: "Decal chuyển màu",
				description: "Mẫu bộ sưu tập chuyển màu theo phong cách ombre mượt mà, rực rỡ",
				image: SKIN_NUT_PHIM_IMAGES[4],
			},
		],
		specOptions: [
			"Xác nhận chất liệu phù hợp với thiết bị.",
			"Trao đổi lựa chọn bề mặt hoàn thiện.",
			"Xác nhận cách gia công theo thiết kế và mẫu máy.",
		],
	},
	whyInut: {
		eyebrow: "Lợi ích",
		title: "Tại sao nên dùng Skin Nút Phím",
		description: "Sản phẩm được nghiên cứu kỹ lưỡng để đảm bảo trải nghiệm người dùng tốt nhất.",
		applications: {
			title: "Ứng dụng",
			description: "Nhiều lợi ích thiết thực cho người dùng laptop thường xuyên.",
			items: [
				{
					title: "Tạo niềm vui gõ phím",
					description: "Đem đến nguồn cảm hứng làm việc dồi dào trên bộ phím màu sắc tươi mới.",
					icon: <DesignServicesIcon color="primary" />,
				},
				{
					title: "Bảo vệ nguyên bản",
					description: "Trang trí và góp phần hạn chế tiếp xúc trực tiếp với bề mặt phím.",
					icon: <WorkspacePremiumIcon color="primary" />,
				},
				{
					title: "Giáo dục / Văn phòng",
					description: "Cách nhớ các phím tắt công cụ nhanh qua hệ thống màu sắc phân bổ.",
					icon: <StorefrontIcon color="primary" />,
				},
				{
					title: "Quà tặng công nghệ",
					description: "Không thể phù hợp hơn làm quà cho các tín đồ sưu tầm, công nghệ.",
					icon: <EventAvailableIcon color="primary" />,
				},
			],
		},
	},
	contact: {
		eyebrow: "Liên hệ ngay",
		description: "Liên hệ ngay để nhận báo giá nhanh và tư vấn mẫu thiết kế phù hợp nhất.",
		type: "macnut-customize",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Dự án",
		title: "Hình ảnh thực tế",
		images: SKIN_NUT_PHIM_IMAGES,
		filters: [],
	},
	faq: CA_NHAN_HOA_FAQ,
};

export const SKIN_DIEN_THOAI_DATA: ProductPageData = {
	id: "skin-dien-thoai-customize",
	name: "Skin Điện Thoại",
	category: "Cá nhân hóa",
	seo: {
		title: "In Skin Điện Thoại Customize tại Đà Nẵng - INUT Design",
		description:
			"Dịch vụ in skin điện thoại customize theo yêu cầu tại Đà Nẵng. Cá nhân hóa thiết bị, bảo vệ bề mặt và tạo dấu ấn riêng với chất lượng in sắc nét, cắt chuẩn form máy.",
		url: "https://inutdesign.com/services/ca-nhan-hoa/skin-dien-thoai-customize",
		thumbnailUrl: HERO_IMAGE,
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Cá nhân hóa", item: "/services/ca-nhan-hoa" },
			{ name: "Skin Điện Thoại", item: "/services/ca-nhan-hoa/skin-dien-thoai-customize" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Skin Điện Thoại Customize",
			serviceType: "Cá nhân hóa điện thoại",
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
	hero: {
		title: "Skin Điện Thoại Customize",
		description:
			"Cá nhân hóa điện thoại của bạn với lớp skin ôm sát, in hình theo yêu cầu và bảo vệ bề mặt máy tối ưu.",
		image: HERO_IMAGE,
		chips: ["In hình theo yêu cầu", "Cắt chuẩn form máy", "Bảo vệ bề mặt"],
		ticker: [
			"Skin Điện Thoại Custom",
			"Cắt CNC Chính Xác",
			"In Hình Cá Nhân",
			"Màu Sắc Rực Rỡ",
			"Dễ Dàng Thay Thế",
		],
		stats: [
			{ value: "10", unit: "+", label: "Số lượng tối thiểu" },
			{ value: "300", unit: "DPI", label: "Độ phân giải in" },
			{ value: "100", unit: "%", label: "Chuẩn model máy" },
			{ value: "3-4", unit: "ngày", label: "Sản xuất nhanh" },
		],
	},
	introduction: {
		eyebrow: "Cá nhân hóa thiết bị",
		title: "Khẳng định phong cách riêng trên từng đường nét",
		description:
			"Skin điện thoại không chỉ là lớp bảo vệ mà còn là tấm gương phản chiếu cá tính của bạn. Tại INUT, chúng tôi giúp bạn hiện thực hóa mọi ý tưởng thiết kế lên thiết bị cầm tay hằng ngày.",
		bullets: [
			"Tùy chỉnh hoàn toàn thiết kế: Ảnh cá nhân, logo, artwork, fanart...",
			"Cắt chuẩn xác theo từng model máy: iPhone, Samsung, Oppo, Xiaomi...",
			"Chất liệu decal nhựa/vinyl dẻo dai, bám dính tốt và không để lại keo",
			"Hỗ trợ hạn chế trầy xước mà vẫn giữ được độ mỏng nhẹ nguyên bản của máy",
			"Dễ dàng thay đổi mẫu mã theo sở thích hoặc xu hướng",
		],
		highlights: [
			{
				title: "Đúng model máy",
				description: "Cắt chuẩn xác theo từng dòng máy, chừa đúng vị trí camera, cảm biến.",
				icon: <WorkspacePremiumIcon color="primary" />,
			},
			{
				title: "In ấn sắc nét",
				description: "Độ phân giải 300 DPI, hệ màu CMYK cho bản in trung thực nhất.",
				icon: <LocalPrintshopIcon color="primary" />,
			},
			{
				title: "Cá nhân hóa cao",
				description: "Tự do sáng tạo với ảnh cá nhân, tên riêng hoặc thiết kế độc bản.",
				icon: <DesignServicesIcon color="primary" />,
			},
			{
				title: "Gọn nhẹ & Tinh tế",
				description: "Bảo vệ máy khỏi xước dăm mà không làm cộm máy như dùng ốp lưng.",
				icon: <BoltIcon color="primary" />,
			},
		],
	},
	types: {
		eyebrow: "Tùy chọn bề mặt",
		title: "Chất liệu & Hoàn thiện",
		description: "Lựa chọn loại bề mặt phù hợp với phong cách và cảm giác cầm nắm của bạn.",
		items: [
			{
				name: "Skin Cán Mờ (Matte)",
				description: "Nhìn hiện đại, tinh tế, ít phản sáng và hạn chế bám vân tay",
				image: HERO_IMAGE,
			},
			{
				name: "Skin Cán Bóng (Glossy)",
				description: "Màu sắc nổi bật, rực rỡ, bề mặt sáng bóng bắt mắt",
				image: HERO_IMAGE,
			},
			{
				name: "Skin Texture Đặc Biệt",
				description: "Các hiệu ứng bề mặt như giả carbon, giả da hoặc nhám sần",
				image: HERO_IMAGE,
			},
			{
				name: "Skin Design Độc Bản",
				description: "Thiết kế riêng biệt theo yêu cầu cá nhân hoặc thương hiệu",
				image: HERO_IMAGE,
			},
		],
		specOptions: [
			"Decal nhựa/vinyl chuyên dụng - Dẻo dai, ôm sát các đường cong của máy",
			"Lớp cán bảo vệ bề mặt - Chống trầy xước và giữ màu in bền lâu",
			"Cắt chuẩn kỹ thuật - Chừa đúng các cổng kết nối và phím bấm",
		],
	},
	whyInut: {
		eyebrow: "Tại sao chọn INUT",
		title: "Giải pháp Skin chuyên nghiệp",
		description: "Chúng tôi chú trọng vào độ chính xác và chất lượng hoàn thiện cao nhất.",
		applications: {
			title: "Ứng dụng đa dạng",
			description: "Sản phẩm phù hợp cho nhiều nhu cầu khác nhau.",
			items: [
				{
					title: "Cá nhân hóa",
					description: "In ảnh cá nhân, tên riêng, thể hiện phong cách.",
					icon: <DesignServicesIcon color="primary" />,
				},
				{
					title: "Fan Merch",
					description: "Sản phẩm cho fandom, in hình idol, nhân vật.",
					icon: <FavoriteIcon color="primary" />,
				},
				{
					title: "Branding",
					description: "Quà tặng doanh nghiệp, quảng bá logo thương hiệu.",
					icon: <StorefrontIcon color="primary" />,
				},
				{
					title: "Đồng bộ nhóm",
					description: "Skin cho team, cặp đôi hoặc cộng đồng.",
					icon: <EventAvailableIcon color="primary" />,
				},
			],
		},
	},
	contact: {
		eyebrow: "Đặt in ngay",
		description: "Liên hệ để được tư vấn model máy và báo giá theo số lượng.",
		type: "skin-phone-customize",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Dự án đã làm",
		title: "Hình ảnh thực tế",
		images: Array.from({ length: 12 }).map(() => HERO_IMAGE),
		filters: [],
	},
	faq: CA_NHAN_HOA_FAQ,
};

export const LIGHTERS_CUSTOMIZE_DATA: ProductPageData = {
	id: "lighters-customize",
	name: "Bật lửa custom",
	category: "Cá nhân hoá",
	seo: {
		title: "In Bật Lửa Cricket Custom Theo Yêu Cầu Tại Đà Nẵng | INUT Design",
		description:
			"In bật lửa Cricket theo yêu cầu tại Đà Nẵng. Xác nhận số lượng và tiến độ theo đơn; báo giá trong 15 phút.",
		url: "https://inutdesign.com/services/ca-nhan-hoa/skin-bat-lua-customize",
		thumbnailUrl: HERO_IMAGE,
		breadcrumbs: [
			{ name: "Trang chủ", item: "/" },
			{ name: "Dịch vụ", item: "/services" },
			{ name: "Cá nhân hóa", item: "/services/ca-nhan-hoa" },
			{ name: "Bật lửa custom", item: "/services/ca-nhan-hoa/skin-bat-lua-customize" },
		],
		productStructuredData: {
			"@context": "https://schema.org",
			"@type": "Service",
			name: "In Bật lửa custom",
			serviceType: "Cá nhân hóa bật lửa",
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
	hero: {
		title: "Bật lửa custom",
		builderCta: { label: "Tự thiết kế bật lửa", href: "/builder/lighters", description: "Tải hình lên và xem trước thiết kế trên bật lửa. Hoặc liên hệ INUT để được tư vấn và báo giá." },
		description:
			"Bật lửa Cricket in theo thiết kế riêng. Liên hệ để xác nhận số lượng và tiến độ theo đơn.",
		image: `/services/ca-nhan-hoa/skin-bat-lua-customize/1.avif`,
		chips: ["Bật lửa Cricket", "In theo yêu cầu", "Báo giá trong 15 phút"],
	},
	introduction: {
		eyebrow: "Bật lửa Cricket Custom",
		title: "Món vật dụng nhỏ — *ấn tượng* không nhỏ chút nào",
		description:
			"Bật lửa Cricket từ Pháp — nền phôi tốt để in lên một thiết kế tốt. INUT in trực tiếp lên thân bật lửa: màu bền, cạnh sắc, không bong tróc theo thời gian.",
		bullets: [
			"Phôi bật lửa Cricket chính hãng từ Pháp — chất lượng đốt ổn định, thân máy bền.",
			"In màu trực tiếp lên thân — sắc nét đến từng chi tiết nhỏ, không cần dán decal.",
			"Trao đổi lựa chọn lớp phủ phù hợp với thiết kế.",
			"Số lượng được xác nhận theo từng đơn.",
			"Trao đổi tiến độ sản xuất và giao hàng theo từng đơn.",
		],
		highlights: [
			{
				title: "Phôi Cricket chính hãng",
				description:
					"Bật lửa Cricket nhập từ Pháp — nền in phẳng đều, màu bám tốt hơn phôi thường.",
				icon: <WorkspacePremiumIcon color="primary" />,
			},
			{
				title: "Tiến độ theo đơn",
				description: "Xác nhận lịch thực hiện sau khi trao đổi yêu cầu và duyệt file.",
				icon: <BoltIcon color="primary" />,
			},
			{
				title: "Tư vấn layout miễn phí",
				description:
					"Gửi logo hoặc ý tưởng thô — INUT căn chỉnh layout chuẩn tỉ lệ in trước khi chạy máy.",
				icon: <DesignServicesIcon color="primary" />,
			},
			{
				title: "Số lượng theo yêu cầu",
				description:
					"Gửi số lượng dự kiến để được tư vấn và báo giá.",
				icon: <LocalPrintshopIcon color="primary" />,
			},
		],
	},
	types: {
		eyebrow: "Phân loại",
		title: "Các dòng bật lửa Cricket",
		description: "Lựa chọn mẫu bật lửa phù hợp với nhu cầu của bạn.",
		items: [
			{
				name: "Cricket - in màu thường",
				description: "Bật lửa size tiêu chuẩn, in màu sắc rõ nét, phù hợp mọi thiết kế",
				image: `/services/ca-nhan-hoa/skin-bat-lua-customize/3.avif`,
			},
			{
				name: "Cricket - in màu chrome bóng",
				description: "Lớp phủ chrome bóng sang trọng, tạo hiệu ứng kim loại cao cấp",
				image: `/services/ca-nhan-hoa/skin-bat-lua-customize/2.avif`,
			},
			{
				name: "Cricket mini - in màu thường",
				description: "Kích thước nhỏ gọn, tiện lợi mang theo, in màu sắc nét",
				image: `/services/ca-nhan-hoa/skin-bat-lua-customize/9.avif`,
			},
			{
				name: "Cricket mini - in màu chrome bóng",
				description: "Mini size kết hợp chrome bóng, sang trọng và độc đáo",
				image: `/services/ca-nhan-hoa/skin-bat-lua-customize/11.avif`,
			},
		],
		specOptions: [
			"Lớp phủ mờ (Matte) - Sang trọng, hạn chế vân tay",
			"Lớp phủ kim tuyến (Glitter) - Lấp lánh, thu hút ánh nhìn",
			"Lớp phủ bóng (Glossy) - Màu sắc rực rỡ, nổi bật",
		],
	},
	whyInut: {
		eyebrow: "Ứng dụng thực tế",
		title: "Bật lửa custom — *đắt giá* hơn bạn nghĩ",
		description: "Thứ người ta cầm trên tay mỗi ngày — là thứ họ nhớ thương hiệu của bạn lâu nhất.",
		applications: {
			title: "Dùng được ở đâu?",
			description:
				"Từ bàn trưng bày sự kiện đến quầy thu ngân — bật lửa custom làm việc thầm lặng nhưng hiệu quả.",
			items: [
				{
					title: "Sự kiện & Triển lãm",
					description: "Quà tặng nhỏ — nhận diện thương hiệu lớn.",
					icon: <EventAvailableIcon color="primary" />,
				},
				{
					title: "Quà tặng quảng cáo",
					description: "Người ta giữ bật lửa lâu hơn giữ tờ rơi.",
					icon: <CampaignIcon color="primary" />,
				},
				{
					title: "Bán lẻ tại shop",
					description: "Bổ sung một lựa chọn mang dấu ấn riêng cho cửa hàng.",
					icon: <StorefrontIcon color="primary" />,
				},
				{
					title: "Phụ kiện cá nhân",
					description: "Mang theo thiết kế mang dấu ấn riêng.",
					icon: <WorkspacePremiumIcon color="primary" />,
				},
			],
		},
	},
	contact: {
		eyebrow: "Đặt hàng ngay",
		description:
			"Gửi ý tưởng hoặc logo — INUT báo giá trong 15 phút, tư vấn layout miễn phí, không cần đặt cọc để nhận tư vấn.",
		type: "lighters-customize",
		address: "K574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng",
		persons: [
			{ name: "MR. TOM", role: "Design Manager", phone: "0792 359 996", initial: "TOM" },
			{ name: "MS. BOO", role: "Sales Manager", phone: "0777 208 215", initial: "BOO" },
		],
	},
	gallery: {
		eyebrow: "Sản phẩm thực tế",
		title: "Mẫu bật lửa đã in",
		images: Array.from({ length: 13 }).map(
			(_, index) => `/services/ca-nhan-hoa/skin-bat-lua-customize/${index + 1}.avif`
		),
		filters: [],
	},
	faq: CA_NHAN_HOA_FAQ,
};
