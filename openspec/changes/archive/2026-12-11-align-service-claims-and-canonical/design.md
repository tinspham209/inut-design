# Design

## Context

Xem `proposal.md` về động cơ và phạm vi. Các landing dùng `ProductPageTemplate`, chuyển `data.seo.url` và `data.seo.canonical` tới SEO component; dữ liệu trang nằm trong `data/product-pages/`. Danh mục bật lửa có metadata riêng trong `components/lighters/LightersPageContainer.tsx`. Hai trang skin cần xét là laptop và nút phím. Bảy landing trong phạm vi hiện đều render V1 (mặc định hoặc chỉ định rõ), không phải hai layout khác nhau: V1 không render hero stats/ticker, nhưng cần rà soát nguồn và HTML thực tế để tránh claim tồn tại ở bề mặt khác. FAQ cá nhân hóa dùng chung nhiều entry; xác minh FAQ thực sự được render trước khi sửa, tránh tác động ngoài phạm vi. URL dữ liệu dịch vụ bật lửa hiện có `/` cuối, breadcrumb không có. Các bài hướng dẫn Markdown được tạo thành dữ liệu blog và search index. ProductPageTemplate đã có `data.guides` render anchor HTML cho cả layout; ưu tiên dùng cơ chế này cho link hướng dẫn phù hợp, không thêm framework hay trường dữ liệu mới. Bài so sánh magnet đã link sticker magnet nhưng chưa link acrylic; hai bài banner/bì thư đã link landing. Proposal ghi nhận kiểm tra production ngày 11/12/2026, không chứng minh TLS hay indexation; cần kiểm tra lại khi triển khai.

## Goals / Non-Goals

**Goals:**
- Thay đổi tại nguồn dữ liệu gần nội dung, đảm bảo HTML, metadata, JSON-LD và link cùng thể hiện điều kiện đã xác nhận.
- Bảo toàn URL và hành trình giao dịch; dùng các liên kết HTML phù hợp ngữ cảnh giữa nội dung hiện có.
- Cho phép hoàn tất phần an toàn khi thông tin từ chủ dự án hoặc xưởng còn thiếu bằng cách bỏ cam kết chưa xác minh.

**Non-Goals:**
- Không thay đổi cơ chế checkout, analytics, định tuyến toàn site, hay pipeline description blog thuộc change `clean-blog-description-metadata`.
- Không tạo trang mới, áp dụng blanket fix cho template, hoặc tuyên bố tác động đến thứ hạng/indexation.

## Decisions

1. **Dùng nguồn nội dung hiện hữu và đối chiếu các bề mặt phát sinh.** Cập nhật các entry tương ứng trong `ca-nhan-hoa.tsx`, `sticker.tsx`, `san-pham-luu-niem.tsx`, `an-pham-su-kien.tsx`, `an-pham-van-phong.tsx`, danh mục bật lửa và bài hướng dẫn liên quan khi thực sự cần. Kiểm tra SEO, FAQ và structured data được tạo từ cùng dữ liệu. Phương án chỉ sửa văn bản hiển thị bị loại vì metadata hoặc schema có thể tiếp tục mâu thuẫn.
2. **Nguồn sự thật là policy và xác nhận cụ thể.** Kiểm chứng policy duyệt in và nội dung thực tế; giữ báo giá 15 phút theo xác nhận ghi trong proposal. Với claim skin và điều kiện xưởng chưa xác nhận, bỏ hoặc diễn đạt theo tư vấn từng đơn, không tự suy ra giá, MOQ, thời gian hay điều kiện. Chủ dự án xác nhận nhận dán mọi thiết bị tại 574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng, cần đặt lịch qua `/contact/form`; không suy ra có sẵn mẫu sản xuất cho mọi model hoặc thêm phí/điều kiện chưa xác nhận. Phương án chờ xác nhận để giữ claim được phép, nhưng không để claim chưa chứng minh trở thành điều kiện hoàn tất phần an toàn.
3. **Giữ đường dẫn, điều chỉnh tín hiệu canonical tại nguồn.** Kiểm tra redirect thực tế và cấu hình sitemap trước; thống nhất `seo.url`/canonical của dịch vụ bật lửa với URL cuối không `/`, cùng breadcrumb và link liên quan; `Seo` dùng `seo.url` cho OG/Twitter và làm canonical mặc định khi không có override, vì vậy kiểm tra cả override lẫn các URL chia sẻ. Không đổi route hoặc tạo redirect mới nếu hành vi hiện tại đã đúng. Nếu production hoặc build khác nhận định, ghi bằng chứng và dừng thay đổi phụ thuộc để đánh giá lại; không suy diễn. Phương án ép thay đổi redirect toàn cục có blast radius không cần thiết.
4. **Liên kết theo lựa chọn và ý định.** Tận dụng landing, bài so sánh magnet, bài chọn banner và bì thư hiện có; bổ sung link còn thiếu tại nơi có ngữ cảnh, kiểm tra chiều ngược và CTA thực tế. Xem luồng từ trang chủ tới danh mục skin và dịch vụ custom; làm rõ dịch vụ dán trực tiếp theo thông tin chủ dự án xác nhận và liên kết đặt lịch hiện có; chỉ bổ sung đường dẫn khác khi cần. Phương án tạo landing/guide mới bị loại vì trùng intent.
5. **Sửa shared template có điều kiện.** Kiểm tra heading, navigation, bao gồm mẫu V1, và chỉ sửa phần dùng chung khi có lỗi cụ thể được tái hiện, đánh giá các trang dùng chung. Không xử lý cảnh báo hàng loạt theo công cụ.

## Risks / Trade-offs

- [Xác nhận xưởng chưa có] → Loại claim không kiểm chứng và ghi từng mục còn chờ; không phát minh con số hoặc lời hứa.
- [Production 403 hoặc khác môi trường] → Ghi URL, thời điểm, trạng thái và giới hạn; dùng build/local làm bằng chứng riêng, không báo đã xác minh production/indexation.
- [Shared template ảnh hưởng ngoài phạm vi] → Ưu tiên dữ liệu trang, xác định chính xác layout bị ảnh hưởng và kiểm tra trang đại diện cho từng layout thực sự bị thay đổi; V1 và mặc định hiện là cùng một layout.
- [Hai change chạm blog] → Phối hợp với change metadata riêng, bảo toàn chỉnh sửa và tránh đổi pipeline; nếu sửa Markdown, chạy đúng quy trình sinh lại artifacts.

## Migration Plan

Sau khi được yêu cầu apply, kiểm tra hiện trạng và sửa theo từng nhóm, chạy kiểm tra nguồn, build và browser theo checklist. Chỉ triển khai khi được cho phép riêng. Nếu phát hiện hồi quy sau triển khai, hoàn nguyên thay đổi liên quan bằng quy trình release đã được chủ dự án duyệt; xác minh lại canonical, liên kết và CTA. Không suy ra đã triển khai hoặc rollback từ kiểm tra local.

## Open Questions

- Phí dán và điều kiện bổ sung chưa được chủ dự án cung cấp; không suy đoán.
- Xưởng chưa xác nhận điều kiện banner/standee và bì thư; các claim chưa xác nhận không được giữ như cam kết.

## Bổ sung sau verify: runtime dùng chung

Điều tra riêng nguyên nhân sai khác hydration và cảnh báo script trong React, phân biệt dev và build production. Sửa tại nguồn nhỏ nhất có thể, giữ metadata/JSON-LD trong HTML ban đầu, không làm thay đổi tracking hay điều kiện consent. Kiểm tra nhiều layout, navigation và cart/checkout an toàn sau sửa; ghi rõ giới hạn nếu còn cảnh báo.
