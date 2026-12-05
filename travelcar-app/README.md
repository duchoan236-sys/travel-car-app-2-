# TRAVEL CAR – bản dùng thử

## Chạy trên máy
1. Cài Node.js bản LTS (https://nodejs.org) rồi mở lại VS Code.
2. Mở thư mục này trong VS Code: File > Open Folder.
3. Mở Terminal (Ctrl + `) và chạy:
       npm install
       npm run dev
4. Mở địa chỉ hiện ra (thường http://localhost:5173).

Trên máy tính app hiện trong khung iPhone; trên điện thoại thật thì chạy toàn màn hình
(chạy `npm run dev` rồi mở địa chỉ "Network" trên điện thoại cùng wifi).

Trong VS Code, mở **Run and Debug**, chọn **TRAVEL CAR (Vite)** rồi nhấn **F5** để tự chạy máy chủ và mở ứng dụng trên Chrome. Phiên **Demo** đã chọn được lưu trên trình duyệt này để mở lại vẫn vào đúng giao diện; đăng xuất sẽ xóa phiên demo đó.

Lưu ý: camera, Face ID (WebAuthn) chỉ hoạt động trên localhost hoặc https.

## Ví và phương thức thanh toán

Trang Ví có luồng nạp tiền mô phỏng, lựa chọn một số ngân hàng Việt Nam, thẻ NAPAS/Visa/Mastercard/JCB và ví MoMo/ZaloPay/VNPay. Biểu mẫu thẻ có tên chủ thẻ, số thẻ, ngày hết hạn và CVV để thử giao diện; **chỉ dùng dữ liệu thẻ thử, tuyệt đối không nhập thẻ thật**. Bản hiện tại không kết nối ngân hàng và không thu/trừ tiền thật. Số thẻ/CVV chỉ được xử lý tạm trong trình duyệt rồi xóa khi thêm; không gửi đi hoặc lưu. Danh sách chỉ giữ tên, ngân hàng, mạng thẻ, 4 số cuối và ngày hết hạn trong phiên. Để nhận thanh toán thật cần dùng trang/ô thanh toán bảo mật của nhà cung cấp và xác thực giao dịch ở máy chủ, không đặt khóa bí mật trong ứng dụng web.

### Migration ví và quyết toán PostgreSQL/Supabase

Migration `supabase/migrations/20261204231500_wallets_bookings.sql` tạo các bảng ví, đặt xe và sổ cái, đồng thời quyết toán phí sàn trong cùng giao dịch khi trạng thái chuyến được cập nhật sang `COMPLETED`. Quyết toán online bị từ chối nếu thanh toán chưa được xác nhận `PAID`; phí chuyến tiền mặt bị từ chối nếu vượt hạn mức tín dụng của ví tài xế.

Áp dụng SQL trong Supabase SQL Editor, hoặc chép migration vào dự án Supabase đã khởi tạo và liên kết CLI rồi chạy `supabase db push`. Trước khi hoàn tất chuyến, backend cần khởi tạo ví tài xế và ví nền tảng (`owner_id = 'PLATFORM_TRAVEL_CAR'`). RLS chỉ cho người dùng đã xác thực đọc dữ liệu của chính họ; thao tác ghi và cập nhật trạng thái hoàn tất cần thực hiện từ backend tin cậy bằng `service_role`. **Không đưa khóa `service_role` vào ứng dụng trình duyệt.**

Ứng dụng hiện vẫn là bản demo và chưa kết nối các bảng PostgreSQL/Supabase này; migration chỉ chuẩn bị cấu trúc và nghiệp vụ ở backend, chưa bật thu tiền hoặc cập nhật ví trong giao diện.

## Ảnh xe thực tế

Trong **App Nhà Xe & Tài Xế > Gara > Xe**, chọn **Thêm xe** hoặc **Sửa** để tải ảnh xe thực tế, ngoại thất và nội thất. Ảnh JPG, PNG, WebP được nén trước khi hiển thị trong hồ sơ báo giá cho khách.

Đây là bản demo: ảnh và dữ liệu gara chỉ nằm trong trạng thái của phiên ứng dụng hiện tại, chưa được lưu lên máy chủ hoặc chia sẻ giữa các thiết bị. Muốn khách xem ảnh sau khi đăng nhập trên thiết bị khác cần tích hợp dịch vụ lưu trữ và cơ sở dữ liệu backend.

## Bản đồ miễn phí và chia sẻ GPS trực tiếp

Ứng dụng dùng MapLibre GL JS với bản đồ nền OpenStreetMap, tìm kiếm địa điểm qua Nominatim và tuyến đường qua OSRM. Các dịch vụ bản đồ công khai này không yêu cầu Google API key hoặc bật billing.

1. Nếu chưa có `.env.local`, chạy `if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }` trong PowerShell và điền cấu hình Firebase Web App nếu cần chia sẻ vị trí giữa các thiết bị. Không commit `.env.local`.
2. Trong Firebase Console, bật Authentication > Anonymous, tạo Realtime Database, rồi áp dụng quy tắc từ `database.rules.json`.
3. Khởi động lại Vite sau khi thay đổi `.env.local`.
4. Mở chuyến trên ứng dụng, chọn **Sao chép link**, rồi gửi liên kết riêng cho tài xế/khách. Người muốn chia sẻ tọa độ phải bấm **Chia sẻ GPS của tôi** và cấp quyền vị trí cho trình duyệt. Tắt chia sẻ bằng nút **Dừng chia sẻ GPS**.

Ở form đặt xe, **Chọn điểm đón trên bản đồ miễn phí** hoặc nút cạnh điểm trả mở bản đồ để tìm địa chỉ, dán cặp `lat,lng` hoặc link Google Maps có tọa độ để ghim trực tiếp, chọn kết quả, chạm lên bản đồ để ghim, hoặc bấm **Vị trí hiện tại** ở góc trái dưới để lấy GPS một lần (cần cấp quyền vị trí cho trình duyệt). Trên bản đồ theo dõi chuyến, nút **Cập nhật vị trí** cũng lấy GPS một lần và cập nhật ghim trên thiết bị hiện tại; để chia sẻ vị trí này cho bên kia, khách cần bấm riêng **Chia sẻ GPS của tôi**. Nominatim chỉ được gọi khi bạn bấm **Tìm**, không gửi truy vấn tự động khi đang gõ, và giới hạn tối thiểu một giây giữa các yêu cầu theo chính sách dịch vụ. Bản đồ ghi nhận nguồn © OpenStreetMap contributors.

Nhập **Hoàng Sa** hoặc **Trường Sa** sẽ mở bản đồ ở tâm khu vực tham khảo; đây không phải tọa độ đón khách chính xác, hãy chạm vào đảo cụ thể để chọn điểm. Dữ liệu và nhãn OpenStreetMap do cộng đồng duy trì; cách thể hiện tại các khu vực có tranh chấp có thể khác nhau và không thay thế nguồn bản đồ pháp lý/chính thức.

OpenStreetMap tiles, Nominatim và máy chủ OSRM công khai được cung cấp miễn phí theo chính sách sử dụng hợp lý; chúng có thể giới hạn lưu lượng hoặc gián đoạn và không có SLA. Chúng phù hợp với bản demo/lưu lượng thấp, không bảo đảm mức dịch vụ production. Với lưu lượng lớn, cần dùng nhà cung cấp có cam kết hoặc tự host dịch vụ.

## Logo và ảnh giao diện

Logo ứng dụng dùng biểu tượng trung tâm được tách nền từ ảnh do người dùng cung cấp. Thanh trên cùng tự chuyển ảnh Vịnh Hạ Long (Disdero, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), Chùa Hương (Richard Mortel, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), bán đảo Sơn Trà/Đà Nẵng (lumoplank, [CC0](https://creativecommons.org/publicdomain/zero/1.0/)), Nha Trang (Kevin King, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), hồ Hoàn Kiếm/Hà Nội (Christophe95, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) và TP. Hồ Chí Minh (dronepicr, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)); ảnh trượt ngang mượt mỗi 6,5 giây và nguồn hiển thị trên thanh. Banner đăng nhập dùng ảnh Vịnh Hạ Long, có ghi nguồn ngay trên ảnh.

Liên kết chứa mã truy cập ngẫu nhiên 256-bit; bất kỳ ai có liên kết đều có thể xem và cập nhật cả hai vị trí của chuyến, vì vậy chỉ gửi cho người được phép. Dữ liệu GPS hiện được xóa khỏi vị trí trực tiếp khi người dùng dừng chia sẻ hoặc thiết bị mất kết nối; không dùng cơ chế liên kết này làm hệ thống phân quyền tài khoản cho sản phẩm production. Ứng dụng mẫu hiện dùng đăng nhập demo, không có tài khoản khách/nhà xe đã xác thực.

GPS trên điện thoại chỉ hoạt động trong ngữ cảnh bảo mật (HTTPS hoặc localhost). Để chia sẻ từ các điện thoại khác nhau, hãy triển khai ứng dụng trên HTTPS; URL `localhost` chỉ dùng được trên chính thiết bị đang chạy máy chủ.

Ở form đặt xe, **Đọc tọa độ** nhận cặp `lat,lng` hoặc link Google Maps có tọa độ (ví dụ `@lat,lng`, `?q=lat,lng`). Link rút gọn như `maps.app.goo.gl` hoặc link Zalo không chứa tọa độ cần mở trước và sao chép cặp tọa độ. Điểm tùy chỉnh hiển thị bằng tọa độ; ứng dụng chưa reverse-geocode thành địa chỉ và chưa xác minh đường vào/điểm đỗ.

Trong danh sách điểm dừng đề xuất, nút **Hủy thêm** sẽ gỡ yêu cầu còn chờ nhà xe; điểm đã được tài xế xác nhận không thể hủy bằng nút này.

