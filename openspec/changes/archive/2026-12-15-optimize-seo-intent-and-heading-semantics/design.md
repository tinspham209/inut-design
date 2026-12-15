# Design

## Context

Xem [proposal](proposal.md) cho phạm vi và bằng chứng. Ở `ffa4e03`, `Footer` và hai route danh mục dùng cùng hệ kiểu chữ MUI. `ServiceCard` render `h3` ở cả lưới có heading nhóm và lưới đứng trực tiếp dưới tiêu đề trang. Blog precompile Markdown thành HTML, sinh ID heading từ chữ hiển thị qua `rehypeSlug` và phân phối một giá trị description chung cho trang chi tiết và phần dữ liệu được sinh.

## Goals / Non-Goals

- Tách cấp heading HTML theo ngữ cảnh khỏi kiểu chữ và xác minh kết quả trên HTML ban đầu.
- Dùng các điểm mở rộng hiện có cho nội dung dịch vụ, liên kết và metadata.
- Giới hạn thay đổi ở các route và Markdown trong proposal. Pipeline sanitizer, quy tắc fallback description, theme MUI và luồng dữ liệu thương mại nằm ngoài phạm vi.

## Decisions

1. **Đặt tag ngay tại nơi dùng kiểu chữ.** Đặt `component="p"` cho đoạn mô tả dưới `h1` ở hai route và dùng `p` hoặc `div` cho nhãn footer theo nội dung. Giữ `variant`, spacing, phần tử con và toàn bộ thuộc tính liên kết. Thêm lựa chọn cấp heading có kiểu giới hạn vào `ServiceCard`, mặc định `h3` cho caller hiện tại. Hai route dịch vụ truyền `h2` khi lưới không có heading nhóm, còn sticker hub giữ `h3` dưới `h2`. Việc sửa mapping chung trong theme sẽ tác động mọi nơi dùng cùng variant.
2. **Dùng nội dung và liên kết có sẵn theo từng intent.** Với magnet, bổ sung hướng dẫn trong `STICKER_MAGNET_DATA` bằng các trường nội dung hiện hữu. Dùng `guides` cho liên kết trực tiếp sang Acrylic Magnet bên cạnh bài so sánh, đồng thời giữ đường báo giá hiện tại. Xác minh hướng dẫn file và cutline trước khi mô tả yêu cầu của xưởng. Với Sticker Sheet, viết lại lời dẫn trong mục hiện có và rà CTA hiện tại. Giữ chữ của H2 vì đổi chữ cũng đổi ID fragment do trình sinh heading tạo. Với bật lửa, giữ nguyên `LightersPageHeader` (không thêm đoạn dẫn dưới `h1`) vì hai card đầu tiên trong lưới (`LighterCardBuilder` trỏ `/builder/lighters` và `LighterCardCustomize` trỏ `/services/ca-nhan-hoa/skin-bat-lua-customize`) cùng lưới mẫu sẵn và hành vi tracking hiện tại đã thể hiện rõ ba lựa chọn. Các thay đổi dùng lại các trang hiện hữu, vì tạo landing mới sẽ trùng phạm vi nội dung.
3. **Giữ nguyên hậu tố tại route chi tiết blog.** Theo quyết định cập nhật của chủ dự án, giữ nguyên `post.title + " - Blog - INUT Design"` trong `Seo` tại `pages/blog/[slug].tsx`. H1, breadcrumb, `BlogPosting.headline`, canonical và `BlogPosting.mainEntityOfPage` tiếp tục giữ nguyên.
4. **Biên tập theo bằng chứng cấp URL.** Đối chiếu URL canonical và cụm intent, ưu tiên các bài có lượt hiển thị GSC trong cửa sổ hoàn chỉnh gần nhất có thể truy cập và có mô tả dài hoặc chưa tóm tắt đúng nội dung. Dùng kỳ 11/11–08/12 và 08/09–08/12/2026 trong báo cáo để đối chiếu lịch sử khi cần. Mục tiêu 10–15 bài, trần 15, chọn ít hơn nếu chỉ có bằng chứng cho ít URL hơn. Báo cáo hiện xác định bài Sticker Sheet (GSC trong `inut-keyword-research.pdf`) và bài Acrylic Magnet (`inut-SEO-audit.pdf`, crawl 10/12/2026); chúng chưa đủ để xác nhận toàn bộ 25 bài trong năm cụm. Khi gắn `description` frontmatter cho `acrylic-magnet-la-gi-nam-cham-mica-luu-niem`, chuyển fixture fallback `> 160` ký tự trong `scripts/tests/blog-description.test.mjs` sang một bài fallback chưa chỉnh (giữ nguyên kiểm tra cả fallback `> 160` ký tự có Markdown lẫn `description` riêng sạch). Chỉnh `description` ở frontmatter, rồi chạy `pnpm migration:blog-data` và `pnpm migration:search-index` theo thứ tự. Việc cắt chuỗi trong runtime có thể ngắt ý và trái quy tắc mô tả hiện tại.

## Risks / Trade-offs

- Sửa tag có thể làm đổi khoảng cách hoặc kiểu chữ dù cùng variant → so CSS đã tính và bố cục ở desktop/mobile, đồng thời kiểm tra cấu trúc HTML riêng.
- Lưới sticker có heading nhóm, lưới danh mục khác có thể không có → kiểm tra riêng cả hai cấu trúc và đối chứng caller `/san-pham`.
- Trình sinh blog thay đổi ID nếu sửa chữ heading → giữ H2 của mục mở đầu và so fragment từ bản precompile trước và sau.
- Số ký tự có thể khác phần Google hiển thị → dùng khoảng 130–155 để biên tập, đánh giá theo độ rõ nghĩa và kiểm tra metadata tại HTML nguồn.
- Chạy sinh dữ liệu có thể kéo theo thay đổi ngoài nhóm bài → so sánh nội dung theo slug và các URL tìm kiếm trước khi bàn giao. Ghi nhận các thay đổi provenance dự kiến của search index.

## Migration Plan

Không cần migration dữ liệu hay redirect. Khi được phép triển khai, đưa Markdown, code render và các file sinh tự động vào cùng một bản thay đổi. Khi cần hoàn tác, khôi phục nguồn và các file sinh từ cùng một phiên bản, rồi kiểm tra lại canonical, metadata và các route đối chứng. Phát hành và kiểm tra sau phát hành theo quy trình Cloudflare hiện có khi được chủ dự án yêu cầu.
