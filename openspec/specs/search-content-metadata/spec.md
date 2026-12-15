# search-content-metadata Specification

## Purpose

Giúp người đọc và công cụ tìm kiếm hiểu nội dung public, nguồn tác giả và điều kiện thương mại từ thông tin nhất quán trên cùng một trang.

## Requirements

### Requirement: Public primary content is readable without hydration
Trang dịch vụ, danh mục và chi tiết sản phẩm thuộc phạm vi sửa, cùng trang chi tiết blog, SHALL có một `h1` mô tả trang và nội dung chính đọc được trong HTML ban đầu, không cần JavaScript để hiện ra.

#### Scenario: Service page opens with scripting disabled
- **WHEN** người đọc mở Sticker Sheet hoặc In Menu với JavaScript tắt
- **THEN** tên dịch vụ và mô tả chính hiển thị ngay, không bị wrapper animation giấu
- **AND** trên trang có JavaScript, thứ bậc heading và liên kết điều hướng vẫn đúng vai trò, không cần đổi thiết kế hình ảnh

#### Scenario: A reader opens a product detail or article
- **WHEN** HTML trang danh mục và chi tiết sản phẩm mẫu hoặc chi tiết bài blog được tải
- **THEN** tên sản phẩm/danh mục hoặc tiêu đề bài là `h1` duy nhất; heading con có cấp phù hợp với section
- **AND** title card trong mục tin tức trang chủ không bỏ cấp heading, còn heading và anchor của thân Markdown hiện có được giữ khi thay wrapper

### Requirement: Structured data matches verified public facts
Structured data SHALL gắn với đúng entity và phản ánh dữ liệu hiển thị được kiểm chứng. Dữ liệu đánh giá, giá, tồn kho, phí vận chuyển, điều kiện đổi trả, giờ mở cửa hoặc FAQ chưa xác minh SHALL NOT được suy diễn hay thay bằng giá trị mặc định mang nghĩa khác.

#### Scenario: A product lacks verified reviews or commercial facts
- **WHEN** dữ liệu SKU không có tập đánh giá tương ứng hoặc chưa xác minh được chính sách/giá/tồn kho áp dụng
- **THEN** JSON-LD không có `aggregateRating` gán cứng hay trường thương mại tương ứng chưa có căn cứ
- **AND** nếu xuất `Offer`, giá và đơn vị tiền khớp với lựa chọn/giá hiển thị có thể mua; quote-only không xuất `Offer` giá 0

#### Scenario: FAQ and business data do not contradict page text
- **WHEN** một trang có FAQ hoặc thông tin doanh nghiệp
- **THEN** FAQ không hiện cho người đọc không xuất hiện trong JSON-LD và FAQ hiển thị không bị gỡ chỉ vì bỏ schema
- **AND** giờ hoạt động và thông tin liên hệ đã xác nhận dùng cùng giá trị trên trang liên hệ, metadata và danh mục discovery

### Requirement: Article and sharing metadata use meaningful sources
Trang blog SHALL cung cấp metadata bài viết và ghi nhận tác giả/ngày dựa trên nội dung gốc. Metadata chia sẻ của trang public thuộc phạm vi SHALL dùng ảnh HTTPS tuyệt đối có thể tải, không trả lỗi.

#### Scenario: An existing article has an original author and publication date
- **WHEN** bài viết precompile có tác giả và ngày xuất bản hợp lệ
- **THEN** bài có byline và ngày đọc được, cùng `BlogPosting` khớp tiêu đề, canonical, tác giả và ngày thật
- **AND** có `BreadcrumbList` khớp breadcrumb hiển thị; không phát `dateModified` nếu không có dữ liệu cập nhật thực

#### Scenario: A page has no confirmed article image
- **WHEN** bài viết hoặc trang public thiếu ảnh riêng đã duyệt
- **THEN** ảnh chia sẻ dùng fallback hợp lệ của thương hiệu; không gán ảnh fallback như thể là ảnh minh họa đặc thù của bài nếu không phù hợp
- **AND** URL ảnh được khai báo trả `200` với Content-Type ảnh, không dùng đường dẫn tương đối hoặc fallback `404`

### Requirement: Pilot guides link readers to relevant decisions
Cụm dịch vụ Sticker và In Menu được thí điểm SHALL có nội dung trả lời theo nhu cầu chọn quy cách và liên kết HTML theo ngữ cảnh giữa bài hướng dẫn và landing chính. Nội dung SHALL dựa trên dữ liệu sản phẩm đã duyệt.

#### Scenario: Readers compare print options
- **WHEN** người đọc mở nhóm Sticker Sheet/Diecut/Kisscut hoặc trang In Menu và bài hướng dẫn liên quan
- **THEN** họ tìm được phần tóm tắt hoặc bảng cho lựa chọn phù hợp và các anchor mô tả trỏ hai chiều đến URL hiện có
- **AND** giá, số lượng, vật liệu, thời gian và tuyên bố chất lượng chưa thống nhất được bỏ hoặc nêu đúng điều kiện đã xác nhận, không thêm số liệu hay bằng chứng giả

### Requirement: Scoped service claims reflect confirmed terms
Nội dung, metadata và structured data của các trang skin custom, danh mục và dịch vụ bật lửa, banner/standee và bì thư trong phạm vi SHALL phản ánh điều kiện được xác nhận và chính sách duyệt in; thông tin chưa có căn cứ SHALL NOT được trình bày như cam kết.

#### Scenario: Customer considers a custom laptop skin
- **WHEN** khách đọc một trong hai trang skin custom
- **THEN** trang không hứa hỗ trợ mọi model hoặc độ chính xác cắt 99% khi chưa có căn cứ; hướng dẫn khách xác nhận model và duyệt in
- **AND** thông tin màu phù hợp chính sách duyệt in và sản xuất, bao gồm điều kiện duyệt mẫu thực tế khi yêu cầu màu cao

#### Scenario: Other specific laptop skin claims lack evidence
- **WHEN** trang skin nêu tiến độ, đánh giá, vật liệu hoặc hiệu quả cụ thể
- **THEN** claim được đối chiếu nguồn đã xác nhận; claim chưa có căn cứ được bỏ hoặc diễn đạt thận trọng, không tự thêm thông số

#### Scenario: Customer requests a lighter quote
- **WHEN** khách đọc danh mục hoặc dịch vụ bật lửa
- **THEN** trang không hứa nhận từ một cái, giao trong 2–3 ngày hoặc giao trong 24 giờ khi chưa xác minh; số lượng và tiến độ được xác nhận theo đơn
- **AND** giữ cam kết báo giá trong 15 phút đã được chủ dự án xác nhận

#### Scenario: Production or installation terms remain unconfirmed
- **WHEN** thông tin số lượng, tiến độ, lắp đặt hoặc quy cách banner/standee và bì thư chưa được xưởng xác nhận
- **THEN** trang không đưa thông tin đó thành cam kết; nội dung hướng khách xác nhận theo nhu cầu thực tế

#### Scenario: In-person laptop application is available
- **WHEN** khách tìm dịch vụ skin laptop trực tiếp
- **THEN** nội dung cho biết nhận dán mọi thiết bị tại 574/5 Ông Ích Khiêm, Phường Hải Châu, Thành phố Đà Nẵng và khách cần đặt lịch qua `/contact/form`
- **AND** không suy ra có mẫu sản xuất sẵn cho mọi model hoặc tự thêm phí, điều kiện chưa xác nhận

### Requirement: Scoped guides connect relevant service choices
Các trang dịch vụ và hướng dẫn magnet, banner/standee và bì thư trong phạm vi SHALL có liên kết HTML theo ngữ cảnh đến nội dung hiện có giúp người đọc chọn dịch vụ phù hợp, với CTA phù hợp vai trò từng trang.

#### Scenario: Reader compares magnet materials
- **WHEN** người đọc tìm hiểu sticker magnet, acrylic magnet hoặc bài so sánh hiện có
- **THEN** liên kết mô tả đưa họ tới các lựa chọn và bài so sánh liên quan, không tạo trang trùng intent

#### Scenario: Reader prepares a custom sticker magnet order
- **WHEN** người đọc mở `/services/sticker/sticker-magnet` để chuẩn bị đặt làm
- **THEN** họ tìm thấy hướng dẫn về mục đích sử dụng, file thiết kế, đường cắt và bước yêu cầu báo giá
- **AND** nội dung phân biệt nam châm dẻo với mica và liên kết trực tiếp đến `/services/an-pham-luu-niem/acrylic-magnet`

#### Scenario: Reader chooses event or stationery formats
- **WHEN** người đọc mở dịch vụ banner/standee hoặc bì thư và hướng dẫn lựa chọn tương ứng
- **THEN** họ có thể đi giữa landing và hướng dẫn liên quan bằng liên kết mô tả và CTA dẫn đến dịch vụ phù hợp

### Requirement: Scoped content remains understandable and navigable
Các trang được sửa SHALL dùng tiếng Việt phù hợp ngữ cảnh, giữ thuật ngữ sản phẩm và có heading, điều hướng, CTA phù hợp vai trò trang.

#### Scenario: Reader navigates a changed service page
- **WHEN** người đọc duyệt nội dung và liên kết của trang đã sửa
- **THEN** câu tiếng Việt không còn từ tiếng Anh lẫn sai ngữ cảnh, thứ bậc heading và điều hướng có ý nghĩa, CTA dẫn đến đích phù hợp

### Requirement: Shared runtime hydrates scoped pages consistently
Các trang trong phạm vi và layout dùng chung SHALL hydrate nhất quán giữa HTML server và client, không tạo cảnh báo hydration mismatch hoặc cảnh báo React về script được render từ component; structured data và metadata SHALL tiếp tục xuất hiện trong HTML ban đầu.

#### Scenario: Reader opens a server-rendered page
- **WHEN** khách mở trang landing hoặc trang đối chứng dùng layout chung
- **THEN** hydration không phát sinh các cảnh báo runtime nêu trên và metadata, JSON-LD vẫn có trong HTML ban đầu
- **AND** điều hướng, consent, tracking và luồng cart/checkout không bị thay đổi ngoài phạm vi sửa lỗi

### Requirement: Blog descriptions are readable plain text
Metadata description, Open Graph description, Twitter description nếu được xuất và description của BlogPosting cho mỗi bài blog SHALL dùng cùng văn bản dễ đọc được tạo từ nguồn bài, không chứa cú pháp Markdown hoặc markup HTML.

#### Scenario: Explicit description takes precedence
- **WHEN** bài có description frontmatter tạo ra văn bản có nghĩa
- **THEN** các description của bài dùng văn bản sạch được chuyển đổi từ description đó và giữ nguyên ý nghĩa, dấu tiếng Việt và dấu câu

#### Scenario: Excerpt is used as fallback
- **WHEN** description riêng thiếu, trống hoặc không tạo ra văn bản có nghĩa và excerpt có nội dung
- **THEN** các description dùng văn bản sạch từ excerpt của chính bài đó

#### Scenario: Markdown and markup are converted to readable text
- **WHEN** nguồn description chứa nhấn mạnh, liên kết, ảnh, HTML, entity hoặc khoảng trắng nhiều dòng
- **THEN** văn bản đầu ra giữ chữ có nghĩa, nhãn liên kết và alt ảnh khi có, bỏ cú pháp và URL đích không hiển thị, giải mã entity và chuẩn hóa khoảng trắng

#### Scenario: No usable source exists
- **WHEN** cả description riêng và excerpt không tạo ra văn bản có nghĩa
- **THEN** hệ thống không bịa description hoặc lấy nội dung của bài khác và giữ cách xử lý description rỗng hiện có của trang

#### Scenario: Long description remains editorially intact
- **WHEN** văn bản sạch dài hơn 160 ký tự
- **THEN** hệ thống không tự cắt chỉ để đáp ứng ngưỡng 160 ký tự

### Requirement: Service category and footer headings reflect content structure
HTML ban đầu SHALL dùng heading cho cấu trúc nội dung. Nhãn thương hiệu và nhãn cột của footer dùng chung SHALL là văn bản thường. Danh mục dịch vụ SHALL có một `h1`, mô tả dạng đoạn văn và heading card theo cấp mục chứa lưới.

#### Scenario: A page contains the shared footer
- **WHEN** người đọc mở trang dùng footer chung
- **THEN** nhãn thương hiệu, bản quyền và nhóm liên kết trong footer hiện dưới dạng văn bản thường
- **AND** hình thức trình bày, nội dung liên hệ và các liên kết footer được giữ

#### Scenario: Service cards follow the page title
- **WHEN** người đọc mở `/services` hoặc danh mục dịch vụ có lưới trực tiếp sau tiêu đề trang
- **THEN** mô tả sau `h1` là đoạn văn và tiêu đề từng card là `h2`

#### Scenario: Sticker cards follow a section heading
- **WHEN** người đọc mở `/services/sticker` và đến nhóm chọn loại sticker
- **THEN** heading của nhóm là `h2`, các tiêu đề card trong nhóm là `h3`

### Requirement: Sticker Sheet article answers the definition intent
Bài Sticker Sheet SHALL trả lời trực tiếp khái niệm sticker tờ ở nội dung mở đầu hiện có và cung cấp liên kết HTML đến landing đặt in tương ứng.

#### Scenario: Reader wants to understand or order Sticker Sheet
- **WHEN** người đọc mở `/blog/sticker-sheet-in-tat-ca-tren-1-to`
- **THEN** phần mở đầu cho biết nhiều hình được bố trí trên một tờ và có thể bóc từng hình, đồng thời giải thích khác biệt với sticker cắt rời ngay ở mục hiện có
- **AND** liên kết đặt in dẫn tới `/services/sticker/sticker-sheet`
- **AND** slug, canonical và anchor của mục mở đầu tiếp tục trỏ đúng nội dung

### Requirement: Selected blog articles use concise editorial descriptions
Mỗi bài được chọn trong nhóm magnet, sticker sheet, bật lửa, banner và bì thư SHALL có mô tả riêng tóm tắt đúng nội dung bằng văn bản thuần. Khoảng 130–155 ký tự là mục tiêu biên tập, đi cùng quy tắc fallback và chuẩn hóa hiện có.

#### Scenario: An article receives an editorial description
- **WHEN** một bài trong nhóm đã chọn được mở
- **THEN** meta description, Open Graph, Twitter và `BlogPosting` dùng cùng mô tả văn bản thuần của bài đó
- **AND** bài giữ slug, canonical, tác giả, ngày và tiêu đề nguồn hiện có
