# Proposal

## Why

Trong báo cáo SEO audit ngày 11/12/2026, trình thu thập chỉ crawl được 50 trên tổng số 704 URL trong sitemap, để lại **658 URL chưa được kiểm tra** — bao gồm phần lớn trong số 492 trang sản phẩm (`/san-pham/...`) và 26 trang `/creativa`. Thay vì tiêu tốn quota hay mở rộng audit tính phí bên ngoài, ta có thể kiểm tra toàn bộ đầu ra HTML build sẵn ngay tại local với chi phí 0 đồng để xác định có lỗi kỹ thuật SEO thực sự nào trên nhóm URL chưa từng được crawl hay không.

## What Changes

- Xây dựng công cụ/script kiểm tra tĩnh cục bộ đọc toàn bộ các file HTML được prerender từ `pnpm build:vinext` (khoảng 703 HTML hiện tại) và `public/sitemap.xml`.
- Tự động tổng hợp báo cáo đối chiếu theo nhóm route (`/san-pham/lighters/[slug]`, `/san-pham/skin-laptop/[slug]`, `/san-pham/skin-nut-phim/[slug]`, `/creativa`, `/services/...`, `/blog/...`) về các tín hiệu kỹ thuật cốt lõi:
  - Sự hiện diện và tính duy nhất của `<h1>`, phát hiện trang thiếu `<h1>` hoặc nhảy cấp heading.
  - Tính duy nhất và độ dài của `<title>`, `<meta name="description">`, `og:image`, phát hiện trùng lặp hàng loạt giữa các trang sản phẩm/Creativa.
  - Tính nhất quán của `canonical`, thẻ `robots` (`index,follow` vs `noindex`) và trạng thái có/không nằm trong `sitemap.xml`.
  - Kiểm tra nội dung chính có đọc được trong HTML ban đầu khi không có JS (phát hiện thin content hoặc trang rỗng trước hydration).
- Xuất báo cáo phân loại rõ **lỗi thuộc template Next.js/component** vs **lỗi từ dữ liệu CMS (Sanity)** để làm đầu vào quyết định các change sửa lỗi tiếp theo.
- **Ngoài phạm vi:** Không tự động sửa nội dung sản phẩm trên Sanity hay sửa hàng loạt template render trong change này; không thay đổi hành vi runtime public, sitemap, robots hay checkout.

## Capabilities

### New Capabilities

Không có.

### Modified Capabilities

Không có. *(Change này chỉ bổ sung công cụ/báo cáo kiểm tra tĩnh cục bộ trên HTML build sẵn nhằm phục vụ phát hiện vấn đề, không thay đổi hành vi runtime hay yêu cầu kỹ thuật của website public; cần đặt `skip_specs: true` trong `.openspec.yaml` nếu giữ nguyên phạm vi thuần audit).*

## Impact

- **Intent, trùng lặp và thẩm quyền triển khai:**
  - Mục tiêu SEO: ngăn chặn nguy cơ duplicate `title`/`description`, thiếu `<h1>`, `canonical` lệch hoặc thin content trên 658 URL chưa từng được crawler audit chạm tới (`/san-pham/...` và `/creativa/...`), giúp đánh giá sức khỏe toàn site trước khi đầu tư thêm nội dung.
  - Không tạo trang mới và không sửa trang đang chạy; không gây chồng chéo intent.
  - Trạng thái phê duyệt: **Mới ở bước proposal (chờ review & duyệt)**; chưa cho phép viết script hay tạo/sửa file ngoài proposal.
- **Bằng chứng & giới hạn:**
  - Nguồn đầu vào: `inut-SEO-audit.pdf` (11/12/2026) ghi nhận sitemap có 704 URL (`492` sản phẩm, `131` blog, `43` dịch vụ, `26` Creativa và các trang khác), trong đó crawler mới lấy mẫu 50 trang và còn `658` URL chưa thu thập.
  - Kết quả build gần nhất được ghi nhận trong `evidence.md` của `align-service-claims-and-canonical` đạt 703 HTML/data prerender và 714 đường dẫn manifest.
  - Giới hạn: kiểm tra HTML build local phản ánh trạng thái build hiện tại và dữ liệu Sanity tại thời điểm build, không thay thế kiểm chứng trạng thái lập chỉ mục thực tế của Google (GSC Index Coverage) hay HTTP redirect ở tầng edge Cloudflare.
- **Ngân sách OpenSEO:**
  - Ngân sách OpenSEO: **0 credit**; trạng thái xác minh trong phiên đề xuất này là **not used** (toàn bộ việc kiểm tra dựa trên HTML build local của repository, không gọi công cụ OpenSEO có phí hay miễn phí).

## Câu hỏi cần xác nhận trước khi chốt Design/Apply

1. Có muốn đưa script audit HTML local này thành lệnh kiểm tra định kỳ trong `package.json` (ví dụ `pnpm audit:seo-html`) hay chỉ chạy một lần để lấy báo cáo phân loại?
2. Có yêu cầu xuất báo cáo kết quả ra file tạm/artifact review hay chỉ giữ làm đầu vào mở các change sửa lỗi?
