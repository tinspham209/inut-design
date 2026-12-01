import FilterNone from "@mui/icons-material/FilterNone";
import { Icon, Link as MuiLink, Tooltip } from "@mui/material";
import Image from "next/image";
import Link from "next/link";
import styles from "../product/product-item.module.css";

type Props = {
	imageUrl: string;
	href: string;
	alt: string;
	onSelect?: () => void;
	priority?: boolean;
};

export function ProductCard({ imageUrl, href, alt, onSelect, priority = false }: Props) {
	return (
		<MuiLink sx={{ position: "relative", display: "block" }} onClick={onSelect} component={Link} href={href}>
				<Image
					src={imageUrl}
					width={600}
					height={600}
					alt={alt}
					priority={priority}
					className={styles.productImage}
					style={{ width: "100%", height: "auto" }}
				/>
				<Tooltip title="Xem chi tiết" placement="right-end" arrow>
					<Icon
						sx={{
							position: "absolute",
							top: "8px",
							right: "8px",
						}}
					>
						<FilterNone sx={{ color: "#fff" }} />
					</Icon>
				</Tooltip>
			</MuiLink>
	);
}
