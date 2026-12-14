export const HOME_CATALOG = "/creativa/skin-laptop";
export const HOME_GUIDES = `${HOME_CATALOG}/huong-dan-su-dung`;
export const MACBOOK_MODEL_GUIDE =
	"/blog/huong-dan-xem-doi-may-ten-model-may-tinh-laptop#4-c%C3%A1ch-xem-%C4%91%C3%BAng-model-macbook-tr%C6%B0%E1%BB%9Bc-khi-%C4%91%E1%BA%B7t-skin";

export const CREATIVA_LIFESTYLE: Record<string, { image: string; alt: string }> = {
	"elegant-caro-do-macbook-skin": {
		image: "/creativa/homepage/lifestyle-caro-do.webp",
		alt: "Phối cảnh MacBook skin Caro đỏ đặt cạnh ly cà phê",
	},
	"elegant-soc-xanh-bo-macbook-skin": {
		image: "/creativa/homepage/lifestyle-soc-xanh-bo.webp",
		alt: "Phối cảnh MacBook skin Sọc xanh bơ trên sofa sáng màu",
	},
	"elegant-cham-bi-do-do-macbook-skin": {
		image: "/creativa/homepage/compare-cham-bi-do-do.webp",
		alt: "Phối cảnh MacBook skin Chấm bi đỏ đô trên sofa sáng màu",
	},
};

export const HOME_FEATURED_SLUGS = [
	"daisy-quilt-macbook-skin",
	"elegant-soc-xanh-bo-macbook-skin",
	"elegant-caro-do-macbook-skin",
	"elegant-cham-bi-do-do-macbook-skin",
];

export const HOME_STYLES = [
	{
		slug: "elegant-soc-vang-macbook-skin",
		title: "Sọc vàng",
		image: "/creativa/homepage/compare-soc-vang.webp",
	},
	{
		slug: "elegant-caro-do-macbook-skin",
		title: "Caro đỏ",
		image: "/creativa/homepage/compare-caro-do.webp",
	},
	{
		slug: "elegant-cham-bi-do-do-macbook-skin",
		title: "Chấm bi đỏ đô",
		image: "/creativa/homepage/compare-cham-bi-do-do.webp",
	},
];

export const HOME_DETAILS = [
	{
		id: "print",
		title: "01. Họa tiết lên skin có rõ không?",
		content:
			"Tụi mình chăm chút cho từng đường nét và màu sắc. Hãy xem ảnh sản phẩm để chọn mẫu đúng gu.",
	},
	{
		id: "application",
		title: "02. Mình chưa từng dán skin thì sao?",
		content: "Cứ xem hướng dẫn và căn mép từng chút một. Bạn có thể hỏi INUT nếu cần hỗ trợ.",
	},
	{
		id: "removal",
		title: "03. Muốn đổi mẫu khác thì gỡ sao?",
		content:
			"Gỡ nhẹ tay, từ từ theo hướng dẫn sử dụng. Nếu chưa rõ cách tháo, nhắn INUT trước khi thực hiện.",
	},
	{
		id: "style",
		title: "04. Làm sao tìm mẫu hợp mình?",
		content: "Chọn họa tiết bạn muốn nhìn mỗi ngày, rồi kiểm tra đúng dòng MacBook trước khi đặt.",
	},
];

export const HOME_SOCIALS: Array<{ id: string; label: string; href?: string }> = [
	{ id: "instagram", label: "Instagram" },
	{ id: "facebook", label: "Facebook" },
	{ id: "tiktok", label: "TikTok" },
];
