export const CREATIVA_GALLERY = "/creativa/gallery";

const source = CREATIVA_GALLERY;

export const GALLERY_SCENES = [
	{
		id: "sofa",
		title: "Cùng một góc sofa, nhiều sắc thái",
		description: "So họa tiết trên cùng góc máy để dễ chọn giữa sọc nhẹ, caro và chấm bi.",
		photos: [
			{ id: "01", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/01-caro-do.avif` },
			{ id: "02", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/02-soc-vang.avif` },
			{ id: "03", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/03-cham-bi-do-do.avif` },
			{ id: "04", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/04-soc-hong.avif` },
			{ id: "05", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/05-soc-xanh-bo.avif` },
		],
	},
	{
		id: "ca-phe",
		title: "Cận họa tiết bên ly cà phê",
		description: "Nhìn gần để so nhịp đường sọc và ô caro trước khi mở mẫu.",
		photos: [
			{ id: "06", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/06-caro-do.avif` },
			{ id: "07", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/07-soc-vang.avif` },
			{ id: "08", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/08-soc-hong.avif` },
		],
	},
];

export const GALLERY_TEASER = GALLERY_SCENES[1].photos;
