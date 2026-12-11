# Design

## Context

Xem `proposal.md` và hai delta spec. `generate-blog-data.mjs` dùng `gray-matter` để tách excerpt và hiện ghi `data.description || excerpt || ""` vào `data/blog-posts.json`. `utils/posts.ts` dùng excerpt cho danh sách, còn chi tiết dùng description đã sinh; `pages/blog/[slug].tsx` đưa giá trị đó vào `Seo` và BlogPosting. `Seo` phát meta description, OG và Twitter. Nội dung HTML có pipeline sanitize riêng ở build time.

## Goals / Non-Goals

**Goals:** Một phép chuyển đổi xác định tại build time, chung cho cả description riêng và fallback; bảo toàn hợp đồng list/detail và không tăng phụ thuộc runtime Worker.

**Non-Goals:** Không viết lại bài, đổi excerpt hiển thị, URL, canonical, index search hoặc áp ngưỡng độ dài cứng. Không thay sanitizer nội dung bài hay metadata của trang không phải blog.

## Decisions

1. Chuyển Markdown/HTML sang text trong generator bằng parser phù hợp với stack unified/remark/rehype hiện có; lấy text node, nội dung link và alt ảnh, bỏ markup, đích link không hiển thị và nội dung HTML không an toàn; giải mã entity và chuẩn hóa whitespace. Không dùng regex đơn giản để xóa mọi ký tự `*`, `_` hoặc dấu câu vì có thể phá nội dung hợp lệ. Kiểm thử các node và markup thực tế, bao gồm khoảng cách giữa block và nội dung HTML lồng nhau.
2. Chuyển đổi description frontmatter trước; nếu kết quả chỉ có khoảng trắng hoặc rỗng thì chuyển đổi excerpt. Nếu cả hai rỗng, giữ chuỗi rỗng như hiện tại, không tự bịa nội dung. Trường `excerpt` và `htmlContent` giữ nguyên. So với làm sạch trong component SEO, xử lý tại nguồn giúp JSON-LD và tất cả thẻ chia sẻ nhất quán mà không tác động trang khác hoặc thêm parser vào runtime.
3. Giữ shape dữ liệu và consumer hiện hữu. Xác minh `data/blog-posts.json` chỉ thay đổi description dự kiến; search index đọc nguồn riêng thì không sửa hành vi, nhưng vẫn tái sinh và kiểm tra theo quy trình blog. Không sửa thủ công generated files hay bài viết hàng loạt.
4. Kiểm thử table-driven với ưu tiên/fallback, chuỗi trống, Markdown lồng, link, ảnh, HTML, entity, Unicode và văn bản dài; thêm kiểm tra HTML render và JSON-LD trên bài thật, so với canonical, nội dung và list. Test output theo hành vi, không theo chi tiết nội bộ của parser.

## Risks / Trade-offs

- [Parser loại bỏ hoặc ghép chữ sai, nhất là raw HTML và liên kết lồng] → dùng parser thay regex, fixture có expected text và xem diff toàn bộ description thực tế.
- [Description có chủ đích chứa ký hiệu đặc biệt] → bảo toàn dấu câu và Unicode có nghĩa; kiểm tra kết quả đại diện, không cắt độ dài.
- [Generated artifacts chứa thay đổi không liên quan hoặc phụ thuộc dữ liệu Sanity] → so sánh diff, kiểm tra tính lặp lại và báo rõ nếu không tái sinh được search index; không coi check thất bại là pass.
- [Kiểm thử local không xác nhận production hoặc Google chọn snippet] → tách bằng chứng local khỏi xác minh sau release, không khẳng định indexation hay tăng CTR.

## Migration Plan

Sau khi được yêu cầu apply: thực hiện thay đổi, chạy test và tái sinh hai artifact bằng script hiện có, kiểm tra diff và local build/browser. Không cần chuyển dữ liệu runtime hay đổi URL. Rollback bằng cách hoàn nguyên code và generated artifacts cùng nhau; phát hành và kiểm tra production chỉ khi được ủy quyền riêng.
