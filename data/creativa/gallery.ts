export const CREATIVA_GALLERY = "/creativa/gallery";

const source = CREATIVA_GALLERY;

export type CreativaGalleryPhoto = {
	id: string;
	name: string;
	slug: string;
	image: string;
	width: number;
	height: number;
	alt: string;
};

// Interleaved across settings, patterns, and aspect ratios for a varied masonry grid.
export const GALLERY_PHOTOS: CreativaGalleryPhoto[] = [
	{ id: "43", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/43-cham-bi-do-do.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Chấm bi đỏ đô trên giá đỡ tại bàn làm việc trắng cùng sách và cà phê đá" },
	{ id: "41", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/41-soc-vang.avif`, width: 751, height: 1280, alt: "Phối cảnh MacBook Sọc vàng đặt trên bàn gỗ ấm cùng ghế mây và tách trà" },
	{ id: "42", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/42-soc-hong.avif`, width: 721, height: 1280, alt: "Phối cảnh MacBook Sọc hồng và Sọc xanh bơ trên bàn cà phê ngoài trời cùng kính mát" },
	{ id: "25", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/25-caro-do.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Caro đỏ cạnh sách mở và kính trên chăn sáng màu" },
	{ id: "39", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/39-soc-xanh-bo.avif`, width: 721, height: 1280, alt: "Phối cảnh MacBook Sọc xanh bơ đặt trên ghế xe màu đen cùng sổ tay và hộp tai nghe" },
	{ id: "34", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/34-soc-vang.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc vàng nhìn từ trên, cạnh sổ lò xo và bút trên bàn sáng màu" },
	{ id: "06", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/06-caro-do.avif`, width: 1024, height: 1280, alt: "Phối cảnh cận MacBook Caro đỏ đặt cạnh ly cà phê" },
	{ id: "36", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/36-soc-xanh-bo.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc xanh bơ cùng sổ da nâu, kính gọng đồi mồi và tai nghe dây" },
	{ id: "38", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/38-soc-vang.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc vàng đặt trên đùi người mặc quần denim xanh nhìn từ trên" },
	{ id: "08", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/08-soc-hong.avif`, width: 1024, height: 1280, alt: "Phối cảnh cận mặt lưng MacBook Sọc hồng bên ly cà phê" },
	{ id: "31", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/31-soc-xanh-bo.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc xanh bơ đang mở máy cạnh ly matcha đá" },
	{ id: "40", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/40-cham-bi-do-do.avif`, width: 720, height: 1280, alt: "Phối cảnh cận MacBook Chấm bi đỏ đô bên cuốn sổ đen và hộp tai nghe trắng" },
	{ id: "28", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/28-caro-do.avif`, width: 960, height: 1280, alt: "Phối cảnh góc bàn với MacBook Caro đỏ, ly matcha và phụ kiện" },
	{ id: "35", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/35-soc-vang.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc vàng trên chăn trắng cạnh tách espresso" },
	{ id: "10", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/10-soc-hong.avif`, width: 721, height: 1280, alt: "Phối cảnh MacBook Sọc hồng đang mở bên tách cà phê kẻ sọc và sổ nâu" },
	{ id: "15", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/15-cham-bi-do-do.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Chấm bi đỏ đô cạnh sách mở và kính gọng tròn" },
	{ id: "37", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/37-soc-vang.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc vàng đặt ngang trên đùi với quần denim xanh" },
	{ id: "33", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/33-soc-xanh-bo.avif`, width: 960, height: 1280, alt: "Phối cảnh góc bàn MacBook Sọc xanh bơ nhìn từ trên bên ly matcha" },
	{ id: "24", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/24-caro-do.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Caro đỏ bên tách cà phê kẻ sọc và sổ da nâu" },
	{ id: "07", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/07-soc-vang.avif`, width: 1024, height: 1280, alt: "Phối cảnh cận mặt lưng MacBook Sọc vàng bên ly cà phê" },
	{ id: "11", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/11-soc-hong.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc hồng đang mở máy cạnh ly matcha đá trên chăn trắng" },
	{ id: "17", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/17-cham-bi-do-do.avif`, width: 934, height: 1280, alt: "Phối cảnh MacBook Chấm bi đỏ đô từ trên cao cạnh sổ đen và ly matcha" },
	{ id: "30", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/30-soc-xanh-bo.avif`, width: 721, height: 1280, alt: "Phối cảnh MacBook Sọc xanh bơ bên tách cà phê kẻ sọc trên bàn xám" },
	{ id: "21", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/21-soc-vang.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Sọc vàng từ trên cao bên sổ đen và ly matcha" },
	{ id: "26", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/26-caro-do.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Caro đỏ đang mở máy cạnh ly matcha đá" },
	{ id: "13", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/13-soc-hong.avif`, width: 960, height: 1280, alt: "Phối cảnh góc bàn MacBook Sọc hồng cạnh ly matcha và phụ kiện" },
	{ id: "14", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/14-cham-bi-do-do.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Chấm bi đỏ đô bên tách cà phê kẻ sọc và sổ tay" },
	{ id: "29", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/29-soc-xanh-bo.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Sọc xanh bơ cạnh cuốn sách mở và kính" },
	{ id: "20", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/20-soc-vang.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Sọc vàng đang mở máy cạnh ly matcha đá" },
	{ id: "27", name: "Caro đỏ", slug: "elegant-caro-do-macbook-skin", image: `${source}/27-caro-do.avif`, width: 935, height: 1280, alt: "Phối cảnh MacBook Caro đỏ trên chăn trắng cùng sổ đen và ly matcha" },
	{ id: "09", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/09-soc-hong.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Sọc hồng đặt cạnh sách mở và kính gọng mảnh" },
	{ id: "16", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/16-cham-bi-do-do.avif`, width: 720, height: 1280, alt: "Phối cảnh MacBook Chấm bi đỏ đô đang mở máy bên ly matcha đá" },
	{ id: "32", name: "Sọc xanh bơ", slug: "elegant-soc-xanh-bo-macbook-skin", image: `${source}/32-soc-xanh-bo.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Sọc xanh bơ cạnh sổ đen và ly matcha trên ga trắng" },
	{ id: "19", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/19-soc-vang.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Sọc vàng cạnh sách mở và kính trên chăn sáng màu" },
	{ id: "22", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/22-soc-vang.avif`, width: 721, height: 1280, alt: "Phối cảnh MacBook Sọc vàng bên tách cà phê kẻ sọc và sổ nâu" },
	{ id: "12", name: "Sọc hồng", slug: "elegant-soc-hong-macbook-skin", image: `${source}/12-soc-hong.avif`, width: 960, height: 1280, alt: "Phối cảnh MacBook Sọc hồng từ trên cao bên sổ đen và ly matcha" },
	{ id: "18", name: "Chấm bi đỏ đô", slug: "elegant-cham-bi-do-do-macbook-skin", image: `${source}/18-cham-bi-do-do.avif`, width: 960, height: 1280, alt: "Phối cảnh góc bàn MacBook Chấm bi đỏ đô bên ly matcha và phụ kiện" },
	{ id: "23", name: "Sọc vàng", slug: "elegant-soc-vang-macbook-skin", image: `${source}/23-soc-vang.avif`, width: 960, height: 1280, alt: "Phối cảnh góc bàn MacBook Sọc vàng từ trên cao bên ly matcha" },
];

const teaserIds = ["41", "42", "43", "25", "39", "34", "36", "28", "38", "08"];
export const GALLERY_TEASER = teaserIds.flatMap((id) => {
	const photo = GALLERY_PHOTOS.find((item) => item.id === id);
	return photo ? [photo] : [];
});
