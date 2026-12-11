# Proposal

## Why

Các trang dịch vụ có cam kết cần đồng bộ với chính sách được duyệt, đồng thời một số lựa chọn sản phẩm và hướng dẫn liên quan chưa được kết nối theo ngữ cảnh. Trang dịch vụ bật lửa còn khai báo canonical khác URL cuối sau chuyển hướng, tạo tín hiệu không nhất quán cho crawler.

## What Changes

- Rà soát nội dung hiển thị, metadata và structured data liên quan trên hai trang skin custom: không hứa hỗ trợ mọi model hoặc độ chính xác cắt 99% khi chưa có căn cứ; hướng dẫn xác nhận model và duyệt in với khách. Đồng bộ thông tin màu với [chính sách duyệt in và sản xuất](https://inutdesign.com/policies-terms/chinh-sach-duyet-in-va-san-xuat), kể cả điều kiện duyệt mẫu thực tế khi yêu cầu màu cao.
- Rà soát thêm các claim thương mại và chất lượng cụ thể ngay trên hai trang skin (ví dụ tiến độ 24 giờ, đánh giá, chất liệu và khả năng bóc keo); đối chiếu bằng chứng và bỏ hoặc diễn đạt thận trọng khi chưa xác minh. Không mở rộng thành audit toàn site.
- Trên danh mục và dịch vụ bật lửa, thay các cam kết chưa xác minh về nhận từ một cái, giao trong 2–3 ngày và giao trong 24 giờ bằng thông tin số lượng, tiến độ được xác nhận theo từng đơn. Chủ dự án xác nhận giữ cam kết báo giá trong 15 phút; không suy diễn điều kiện bổ sung.
- Thống nhất canonical trang dịch vụ bật lửa với URL cuối không có dấu gạch chéo và kiểm tra liên kết, breadcrumb, sitemap, CTA liên quan. Giữ các URL hiện hữu và kiểm tra lại hành vi thực tế trước khi thay đổi.
- **Magnet:** Đánh giá và bổ sung liên kết theo ngữ cảnh giữa dịch vụ sticker magnet, acrylic magnet và bài so sánh hiện có, giúp khách phân biệt vật liệu và chọn đúng dịch vụ.
- **Banner và bì thư:** Đánh giá liên kết từ từng trang dịch vụ đến hướng dẫn hiện có về chọn banner theo không gian và bì thư theo tài liệu; kiểm tra đường dẫn ngược, CTA và canonical. Đối chiếu với xưởng các claim về số lượng, tiến độ, lắp đặt và quy cách trước khi giữ hoặc diễn đạt lại.
- **Skin laptop tại Đà Nẵng:** Đánh giá hành trình từ trang chủ tới trang skin và dịch vụ custom. Chủ dự án xác nhận nhận dán trực tiếp mọi thiết bị tại cửa hàng 574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng; khách cần đặt lịch qua `/contact/form`. Khả năng dán không đồng nghĩa đã có mẫu sản xuất cho mọi model; không tự thêm phí hay điều kiện chưa xác nhận.
- Rà soát và chỉnh câu tiếng Việt lẫn từ tiếng Anh sai ngữ cảnh trên các trang thuộc phạm vi; giữ nguyên thuật ngữ sản phẩm. Kiểm tra heading và điều hướng của mẫu trang, kể cả phần dùng chung; chỉ đề xuất sửa khi xác nhận có vấn đề cụ thể, không sửa hàng loạt theo cảnh báo công cụ.
- Không tạo trang mới, thay title theo gợi ý từ khóa, hoặc mở rộng sang audit claim toàn website khi chưa có phạm vi riêng được duyệt.

## Capabilities

### New Capabilities

Không có.

### Modified Capabilities

- `search-content-metadata`: Bổ sung yêu cầu nội dung, metadata và liên kết hướng dẫn theo ngữ cảnh trên các trang trong phạm vi phản ánh lựa chọn sản phẩm, điều kiện sản xuất, hỗ trợ và chính sách đã xác nhận.
- `public-search-indexability`: Làm rõ canonical của trang dịch vụ trong phạm vi phải nhất quán với URL đích cuối và các tín hiệu discovery liên quan.

## Impact

- Phạm vi dự kiến: dữ liệu dịch vụ trong `data/product-pages/`, `components/lighters/LightersPageContainer.tsx`, các bài hướng dẫn magnet, banner và bì thư trong `blog/`, cùng nguồn hiển thị và canonical liên quan nếu cần. Không thay đổi luồng đặt hàng hoặc analytics ngoài phạm vi được duyệt.
- Intent: khách tìm skin phù hợp model, đặt in bật lửa, lựa chọn magnet, banner/standee hoặc bì thư theo nhu cầu. Danh mục, dịch vụ, builder và bài hướng dẫn đã tồn tại; giữ vai trò từng trang và kiểm tra CTA thay vì tạo trang chồng intent.
- Bằng chứng ngày 11/12/2026: production và source có các claim nêu trên; policy cho phép sai lệch màu và yêu cầu duyệt in trước sản xuất. Chủ dự án xác nhận báo giá 15 phút; các mốc số lượng và giao hàng nêu trên chưa xác minh. Canonical có `/` cuối trong khi URL đó chuyển về bản không `/`; chưa xác định ảnh hưởng thực tế đến index hoặc traffic. Các phép đọc HTTP trực tiếp bỏ qua xác minh chứng chỉ do môi trường thiếu chuỗi CA, không đánh giá TLS.
- Hai báo cáo OpenSEO ngày 11/12/2026 và dữ liệu GSC lịch sử hoàn chỉnh 11/11–08/12/2026 được dùng làm đầu vào, không dùng lượt hiển thị làm search volume hoặc dự báo hiệu quả. Crawl audit chỉ có 50 trang, không đại diện toàn site.
- Khảo sát bổ sung ngày 11/12: bài so sánh magnet có link trong nội dung đến sticker magnet; các bài hướng dẫn banner và bì thư đã link tới trang dịch vụ, trong khi landing mẫu chưa có link ngược theo ngữ cảnh. Các trang và source mẫu có câu tiếng Việt lẫn từ tiếng Anh; một số claim banner/bì thư cần xưởng xác nhận. GSC kỳ 08/09–08/12 là lịch sử, mẫu nhỏ; GA4 không chứng minh không có đơn thực tế. Một số lần đọc production trả 403, không suy rộng kết quả và không kết luận về TLS.
- Ngân sách OpenSEO: 0 credit; trạng thái **đã xác minh** trước/sau, chỉ dùng công cụ được mô tả miễn phí. Quyết định ghi proposal không cho phép implementation, commit, publish hoặc deploy; cần review và hoàn tất các artifact tiếp theo trước khi triển khai.

## Câu hỏi cần xác nhận

- Phí dán và các điều kiện bổ sung chưa được cung cấp; không tự suy diễn hoặc đưa ra cam kết về chúng.
- Xưởng chưa xác nhận các quy cách, số lượng, tiến độ và hỗ trợ lắp đặt cho banner/standee và bì thư. Đối chiếu từng claim và xử lý thận trọng; không chặn phần an toàn trong lúc chờ.

Phạm vi dịch vụ đã gộp từ `improve-report-discovered-service-journeys`; change `clean-blog-description-metadata` tiếp tục xử lý pipeline metadata blog riêng, tránh chỉnh trùng.

## Phạm vi bổ sung đã duyệt

Điều tra và sửa cảnh báo hydration mismatch và script runtime dùng chung phát hiện khi verify. Giữ nguyên SSR, structured data, giao diện, tracking và các luồng hiện hữu; xác minh nguyên nhân, kiểm tra các layout và đường dẫn đại diện, sau đó verify lại toàn bộ change.
