// Editorial groups of published designs. New designs stay visible in “Tất cả”
// until deliberately assigned here. Grouping never changes SKU compatibility.
export const CREATIVA_COLLECTIONS = [
	{
		id: "soc",
		label: "Sọc",
		slugs: [
			"elegant-soc-xanh-bo-macbook-skin",
			"elegant-soc-vang-macbook-skin",
			"elegant-soc-hong-macbook-skin",
			"elegant-soc-do-macbook-skin",
		],
	},
	{
		id: "caro-cham-bi",
		label: "Caro & chấm bi",
		slugs: ["elegant-caro-do-macbook-skin", "elegant-cham-bi-do-do-macbook-skin"],
	},
	{ id: "hoa", label: "Hoa", slugs: ["daisy-quilt-macbook-skin"] },
	{
		id: "retro",
		label: "Retro",
		slugs: ["retro-05-macbook-skin", "retro-08-macbook-skin", "retro-09-macbook-skin"],
	},
	{
		id: "xe-anime",
		label: "Xe & anime",
		slugs: [
			"naruto-01-macbook-skin", "gundam-01-macbook-skin", "car-sense-macbook-skin",
			"car-poscher-sunset-macbook-skin", "car-poscher-macbook-skin", "car-poscher-2-macbook-skin",
			"car-mec-omega-macbook-skin", "car-mec-macbook-skin", "car-lambogini-macbook-skin",
			"car-gtr-macbook-skin", "car-cam-macbook-skin",
		],
	},
] as const;

export type CreativaCollectionId = "" | (typeof CREATIVA_COLLECTIONS)[number]["id"];
