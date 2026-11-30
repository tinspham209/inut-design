import { Post } from "@/models/post";
import { Box, Stack, Typography } from "@mui/material";
import { format } from "date-fns";

export interface PostItemProps {
	post: Post;
	headingComponent?: "h1" | "h3";
	showByline?: boolean;
}

export function PostItem({ post, headingComponent = "h3", showByline = false }: PostItemProps) {
	if (!post) return null;
	return (
		<Box>
			<Typography variant="h5" component={headingComponent} fontWeight="bold">
				{post.title}
			</Typography>
			<Stack my={2} direction="row">
				<Typography component="time" dateTime={post.publishedDate} variant="body1">
					{format(new Date(post.publishedDate), "dd MMM yyyy")}
				</Typography>
				{showByline && post.author && (
					<Typography component="span" variant="body1" sx={{ ml: 1 }}>
						· {post.author.name}
						{post.author.title ? `, ${post.author.title}` : ""}
					</Typography>
				)}
				{/* <Divider orientation="vertical" sx={{ mx: 2 }} flexItem />
				<Typography>{post.tagList.join(", ")}</Typography> */}
			</Stack>

			{post.description !== "" && <Typography variant="body2">{post.description}</Typography>}
		</Box>
	);
}
