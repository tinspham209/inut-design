# Ý tưởng: rà soát cơ hội SEO từ OpenSEO

## Mục đích

Dùng hai báo cáo dưới đây làm đầu vào cho phase OpenSpec explore. Đối chiếu từng nhận định với website đang chạy, source trong repository và dữ liệu hiện có; xác định vấn đề nào có đủ bằng chứng để tiếp tục thành đề xuất thay đổi.

## Báo cáo tham khảo

- [Keyword research](https://app.openseo.so/p/5daf8c31-b672-41ec-9913-2c2ce95d366d/reports/cfb56d11-c4af-405d-ab91-78f803eeb516): cơ hội liên quan đến sticker magnet, sticker sheet và bật lửa custom.
- [SEO audit](https://app.openseo.so/p/5daf8c31-b672-41ec-9913-2c2ce95d366d/reports/776271ce-806c-4bc8-ad49-dfdf7d9a7c10): rà soát cam kết trên trang skin nút phím và skin laptop, cùng metadata blog và giới hạn của mẫu crawl.


Hai báo cáo nằm trong dự án OpenSEO và cần quyền truy cập phù hợp. Các đề xuất trong báo cáo là giả thuyết cần kiểm chứng, chưa phải yêu cầu triển khai đã được duyệt.

## Các câu hỏi cho phase explore

1. Những nhận định nào vẫn đúng trên production và trong source hiện tại? Nội dung, metadata và liên kết liên quan được quản lý ở đâu?
2. Trang sticker magnet và acrylic magnet đã phân biệt đủ rõ chưa? Có cơ hội cải thiện hành trình tìm hiểu và đặt hàng mà không tạo nội dung trùng lặp không?
3. Bài sticker sheet và các trang bật lửa đã đáp ứng intent tương ứng đến đâu? Chỉ đề xuất thay đổi khi tìm được khoảng trống cụ thể.
4. Các cam kết về hỗ trợ thiết bị, độ chính xác và màu sắc trên trang skin có cơ sở nào? Những điểm nào cần chủ dự án hoặc xưởng xác nhận trước khi sửa?
5. Vấn đề metadata blog có nguyên nhân chung hay cần xử lý theo từng bài? Phân biệt cảnh báo công cụ với lỗi đã xác minh và tác động thực tế.
6. Nên gom hay tách phạm vi thành các change OpenSpec nào, theo nguyên nhân, rủi ro và cách kiểm chứng?

## Giới hạn và quy trình

- Tuân thủ `openspec/config.yaml` và quy định OpenSEO **STRICT FREE ONLY**: ngân sách 0 credit, không gọi công cụ có phí hoặc chưa xác minh miễn phí.
- Dữ liệu Search Console trong báo cáo là dữ liệu lịch sử và lượt hiển thị không phải search volume. Không suy diễn mức tăng traffic, đơn hàng hoặc thứ hạng hiện tại.
- Crawl được dùng trong báo cáo audit có giới hạn; không suy rộng kết quả cho toàn bộ website. Xác minh lại các nhận định quan trọng trước khi đưa vào proposal.
- Không tự bịa giá, số lượng tối thiểu, thời gian sản xuất, thông số hay khả năng sản phẩm. Kiểm tra canonical, CTA và liên kết khi đánh giá thay đổi nội dung.
- Đi theo thứ tự explore → propose → human review → update → apply → verify; hoàn thiện tài liệu từng phase trước khi triển khai. File này chỉ là đầu vào cho explore.
