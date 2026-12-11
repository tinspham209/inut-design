# Tasks

## 1. Đối chiếu bằng chứng và phạm vi

- [x] 1.1 Kiểm tra policy duyệt in, dữ liệu hai trang skin, bật lửa, banner và bì thư; lập bảng gọn claim, vị trí nguồn và bề mặt render, nguồn đã xác nhận và mục chưa xác nhận để đối chiếu từng thay đổi, giữ cam kết báo giá 15 phút theo proposal.
- [x] 1.2 Kiểm tra URL, redirect, canonical, sitemap và CTA hiện tại của dịch vụ bật lửa cùng các landing/hướng dẫn trong phạm vi; ghi trạng thái, ngày và giới hạn truy cập, dừng phần phụ thuộc nếu kết quả mâu thuẫn với proposal.
- [x] 1.3 Ghi nhận xác nhận nhận dán mọi thiết bị tại 574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng; đặt lịch qua `/contact/form`. Không suy ra có mẫu cắt cho mọi model hoặc thêm phí/điều kiện chưa xác nhận. Xưởng chưa xác nhận banner/bì thư; ghi rõ từng điều kiện chưa xác nhận và dùng phương án không cam kết trong các tác vụ tiếp theo.

## 2. Skin và bật lửa

- [x] 2.1 Sửa hai trang skin laptop và nút phím theo policy, bỏ cam kết mọi model/99% chưa được chứng minh, hướng dẫn xác nhận model, duyệt in và điều kiện mẫu thực tế; rà soát thêm claim cụ thể về tiến độ, đánh giá, vật liệu và hiệu quả; bỏ hoặc diễn đạt thận trọng nếu không có bằng chứng. Kiểm tra text, metadata, FAQ và JSON-LD thực sự được render; FAQ dùng chung nên đánh giá tác động trước khi sửa.
- [x] 2.2 Sửa nội dung danh mục và dịch vụ bật lửa về số lượng và tiến độ theo đơn, giữ báo giá 15 phút; kiểm tra nội dung hiển thị, metadata và structured data không còn claim chưa xác minh.
- [x] 2.3 Đồng bộ canonical dịch vụ bật lửa với URL cuối không `/`, rà soát breadcrumb, liên kết nội bộ và sitemap; kiểm tra HTML được build, canonical override, OG/Twitter URL, hai biến thể URL, redirect và CTA, ghi riêng kiểm tra production còn chờ nếu không truy cập được.
- [x] 2.4 Đánh giá đường từ trang chủ đến danh mục skin và dịch vụ custom, bổ sung link có ngữ cảnh nếu cần; nêu dịch vụ dán mọi thiết bị tại địa chỉ đã xác nhận, kèm liên kết đặt lịch `/contact/form`; kiểm tra đích và không suy đoán phí/điều kiện khác hay tính sẵn có của mẫu cắt cho mọi model.

## 3. Lựa chọn dịch vụ và hướng dẫn

- [x] 3.1 Dùng `data.guides` hiện có khi phù hợp để kết nối theo ngữ cảnh hai landing sticker/acrylic magnet và bài so sánh hiện có; giữ link sticker đã có và bổ sung link acrylic trong bài khi phù hợp; kiểm tra cả chiều link, nội dung phân biệt vật liệu và CTA đến đúng dịch vụ.
- [x] 3.2 Kiểm tra claim banner/standee và bì thư theo bảng bằng chứng, loại hoặc diễn đạt phù hợp các claim chưa xác minh; thêm link thiếu giữa từng landing và hướng dẫn tương ứng, kiểm tra link hai chiều, canonical và CTA.
- [x] 3.3 Rà soát câu tiếng Việt lẫn tiếng Anh, heading và điều hướng trong các trang được sửa; xác nhận bằng HTML và browser, chỉ sửa template chung khi có lỗi cụ thể và kiểm tra đại diện từng layout thực sự chịu ảnh hưởng; V1 là mặc định của các landing hiện tại.
- [x] 3.4 Nếu sửa Markdown blog, chạy validator theo phạm vi bài đã sửa với spec JSON theo blog-contract (kiểm tra phù hợp với bài hiện hữu và ghi giới hạn nếu có), `pnpm migration:blog-data` và `pnpm migration:search-index`; kiểm tra diff artifacts được sinh và bảo toàn phạm vi change metadata blog riêng.

## 4. Kiểm tra tích hợp

- [x] 4.1 Chạy `pnpm lint`, `pnpm exec tsc --noEmit` và `pnpm build:vinext` cho thay đổi code/render; ghi kết quả và mọi giới hạn môi trường.
- [x] 4.2 Kiểm tra browser desktop và mobile 320×700/390×844 các trang và hướng dẫn bị ảnh hưởng, nội dung HTML ban đầu với JavaScript tắt, heading, liên kết, CTA và canonical; kiểm tra CTA và hành trình liên quan không tạo đơn thật; nếu có đổi CTA/tracking, chạy thêm regression phù hợp và đối chiếu GA4 + Umami; không khẳng định tracking hoạt động chỉ từ việc đọc source.
- [x] 4.3 Ghi kết quả đã chạy, kiểm tra chưa chạy, nguồn claim và xác nhận còn thiếu; phân biệt local với production và không kết luận deployment hay indexation khi chưa có bằng chứng.

## 5. Runtime dùng chung — phạm vi bổ sung đã duyệt

- [x] 5.1 Tái hiện và xác định nguyên nhân hydration mismatch và cảnh báo React script, xác định các layout và bề mặt bị ảnh hưởng.
- [x] 5.2 Sửa nguyên nhân với thay đổi tối thiểu, bảo toàn SSR, metadata, JSON-LD, consent, tracking và hành trình giao dịch.
- [x] 5.3 Chạy lại lint, TypeScript, build, regression phù hợp và browser trên các trang/layout đại diện; kiểm tra HTML ban đầu, console, điều hướng, cart/checkout an toàn và verify lại toàn bộ change.
