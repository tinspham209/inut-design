export const CREATIVA_GALLERY = "/creativa/gallery";

const source = CREATIVA_GALLERY;

export const GALLERY_SCENES = [
	{
		id: "goc-lam-viec",
		label: "Góc làm việc",
		title: "Một góc bàn mang gu riêng",
		description: "Nhìn skin giữa những món thường để cạnh máy: sổ, bút, ly nước và phụ kiện.",
		photos: [
			{ id: "34", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/34-soc-vang.avif`, caption: "Góc bàn có sổ và bút", alt: "Phối cảnh MacBook Sọc vàng nhìn từ trên, cạnh sổ và bút trên bàn sáng màu" },
			{ id: "33", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/33-soc-xanh-bo.avif`, caption: "Góc bàn bên ly matcha", alt: "Phối cảnh MacBook Sọc xanh bơ nhìn chéo từ trên, cạnh ly matcha và đồ trên bàn" },
			{ id: "40", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/40-cham-bi-do-do.avif`, caption: "Phối cùng sổ tối màu", alt: "Phối cảnh cận MacBook Chấm bi đỏ đô bên cuốn sổ đen và hộp tai nghe trắng" },
		],
	},
	{
		id: "nghi-giua-ngay",
		label: "Nghỉ giữa ngày",
		title: "Thả lỏng cùng chiếc MacBook",
		description: "Từ lúc đọc dở một cuốn sách đến lúc đặt máy cạnh ly cà phê.",
		photos: [
			{ id: "25", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/25-caro-do.avif`, caption: "Một buổi đọc sách", alt: "Phối cảnh MacBook Caro đỏ cạnh sách mở và kính trên chăn sáng màu" },
			{ id: "31", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/31-soc-xanh-bo.avif`, caption: "Góc nhìn khi máy đang mở", alt: "Phối cảnh MacBook Sọc xanh bơ đang mở máy, nhìn chéo từ phía sau trên chăn trắng" },
			{ id: "08", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/08-soc-hong.avif`, caption: "Cận mặt lưng bên ly cà phê", alt: "Phối cảnh cận đường sọc hồng trên mặt lưng MacBook bên ly cà phê" },
		],
	},
	{
		id: "mang-may-theo",
		label: "Mang máy theo",
		title: "Rời bàn làm việc, vẫn đúng gu",
		description: "Nhìn họa tiết khi chiếc máy đi cùng bạn, không chỉ khi đặt trên bàn.",
		photos: [
			{ id: "37", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/37-soc-vang.avif`, caption: "Phối cùng denim xanh", alt: "Phối cảnh MacBook Sọc vàng đặt ngang trên đùi người mặc quần denim xanh" },
			{ id: "39", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/39-soc-xanh-bo.avif`, caption: "Mang theo trên xe", alt: "Phối cảnh MacBook Sọc xanh bơ đặt trên ghế xe màu đen, nhìn từ trên" },
		],
	},
];

const teaserIds = ["34", "08", "39"];
export const GALLERY_TEASER = GALLERY_SCENES.flatMap(({ photos }) =>
	photos.filter(({ id }) => teaserIds.includes(id))
);
