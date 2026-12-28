# Khách sạn An Nhiên

## GĐ2.02 · Máy chủ có xác thực

Dùng Node.js 24 trở lên có node:sqlite. Chạy trong PowerShell tại thư mục dự án. Dùng cùng HOTEL_DATA_DIR cho máy chủ và lệnh quản trị. Nếu bỏ biến này, dữ liệu nằm tại .private/hotel.sqlite trong dự án. Không công khai thư mục dữ liệu qua web tĩnh. Cơ sở dữ liệu mới chứa dữ liệu khách sạn mẫu, chưa có tài khoản.

```powershell
$env:HOTEL_DATA_DIR = Join-Path $env:LOCALAPPDATA 'AnNhien'
$secret = Read-Host 'Mật khẩu Admin (12–256 ký tự)' -AsSecureString
try {
  $env:HOTEL_PASSWORD = [Net.NetworkCredential]::new('', $secret).Password
  node server.cjs account quanly Admin
} finally {
  Remove-Item Env:HOTEL_PASSWORD
  $secret.Dispose()
}
npm.cmd start
```

Mở http://127.0.0.1:3000/login. Để cấp từng tài khoản, lặp lại phần nhập mật khẩu với mật khẩu riêng và thay lệnh account bằng một trong các lệnh sau.

```powershell
node server.cjs account letan 'Lễ tân'
node server.cjs account buong01 'Buồng phòng'
node server.cjs account ketoan 'Kế toán'
node server.cjs account khach01 'Khách' G1
```

Xác minh chủ hồ sơ trước khi gắn mã khách. Cấp lại cùng tên sẽ thay mật khẩu, quyền và thu hồi mọi phiên cũ. Lệnh `node server.cjs revoke khach01` xóa tài khoản và mọi phiên, giữ nguyên hồ sơ và giao dịch. Chỉ quản trị tài khoản trực tiếp trên máy chủ.

- POST /api/login nhận JSON `{username,password}`. GET /api/session trả username, role, expires (mili giây Unix). POST /api/logout nhận `{}` và kết thúc phiên hiện tại. POST yêu cầu Origin trùng cấu hình và Content-Type application/json.
- Cookie HttpOnly, SameSite=Strict. Phiên hết hạn sau 30 phút không hoạt động hoặc tối đa 8 giờ. Khi triển khai qua reverse proxy HTTPS, đặt HOTEL_ORIGIN bằng origin HTTPS công khai, không có dấu / cuối. Cookie khi đó có Secure. HTTP chỉ dùng ở loopback.
- GET /api/snapshot và POST /api/{action} lấy quyền từ phiên. Khách chỉ đọc hồ sơ của mình, tìm phòng và đặt cho chính mình. Máy chủ từ chối role, reset và recoverSession. Mã 401 yêu cầu đăng nhập lại, 403 thiếu quyền, 429 giới hạn đăng nhập trong 5 phút.

## GĐ2.03 · Ghi đồng thời trên nhiều thiết bị

Các máy trạm dùng chung máy chủ và tệp SQLite. Mỗi lệnh ghi nghiệp vụ chạy trong `BEGIN IMMEDIATE`, đọc lại dữ liệu, kiểm tra quyền, revision và điều kiện nghiệp vụ rồi ghi toàn bộ thay đổi trong một lần cập nhật có điều kiện. Mỗi lần ghi thành công tăng revision chung của khách sạn thêm 1. Lỗi ghi sẽ hoàn tác giao dịch. Bản HTML tĩnh không đồng bộ giữa thiết bị.

- `409 STALE_REVISION` báo phiên bản cũ, kể cả khi thiết bị khác sửa phòng khác. Giao diện hỏi trước khi tải lại. Hủy để giữ nội dung đang nhập. Sau khi tải lại, đối chiếu hồ sơ trước khi gửi lại, đặc biệt nếu lần trước bị mất kết nối.
- `409 CONFLICT` báo xung đột nghiệp vụ. Đọc thông báo để kiểm tra hồ sơ hoặc đổi phòng, đổi ngày. Khoảng đặt phòng tính từ giờ nhận đến trước giờ trả, cho phép hai lịch nối tiếp. Nhận phòng vẫn phải kiểm tra tình trạng dọn phòng.
- `503 DB_BUSY` báo SQLite bận sau thời gian chờ khóa 3 giây. Không tự động gửi lại lệnh ghi.

## Bản mô phỏng tĩnh

Mở index.html trực tiếp. Thứ tự nạp là data.js (mẫu), api.js (adapter), dashboard.js (ánh xạ), app.js (controller). Dữ liệu v2 chỉ lưu trong phiên trình duyệt, không nhập lại số đã thu sai của v1.

## Giao diện tích hợp

```js
const {status, data, error} = await window.hotelApi();
if (!error) {
  const state = window.dashboardState(data);
  const showCalendar = state.permissions.includes('calendar');
  const result = await window.hotelApi('checkin', {id:'DP-103', revision:data.revision});
  if (result.error) console.warn(result.error.message);
}
```

GET /snapshot và các lệnh ghi nghiệp vụ trả lại toàn bộ snapshot theo quyền sau khi thành công. Mỗi lệnh ghi gửi revision của snapshot đang hiển thị. Xử lý 409 theo mã lỗi ở trên.

Với createBooking, reserveRoom, checkin và checkout, HotelAPI.create tự thêm request_id nếu bên gọi chưa cấp. pay dùng request_id của phiếu thu. Giữ nguyên mã khi thử lại cùng yêu cầu sau lỗi mạng. Trong lúc chờ, client từ chối lần gửi tiếp theo với 409 IN_PROGRESS, không cần tải lại cho lỗi này. Máy chủ cần kiểm tra quyền và lưu mã duy nhất cùng giao dịch nghiệp vụ, trả 409 khi mã đã ghi thành công. Mock lưu mã trong phiên và xóa khi đặt lại dữ liệu mẫu.

- Thành công dùng `{status:200,data:{...},error:null}`.
- Lỗi dùng `{status:409,data:null,error:{code:"CONFLICT",message:"..."}}`. Các mã khác gồm 403, 404, 422, 503 và 502 nếu HTTP trả thành công nhưng thiếu data.
- Snapshot gồm rooms, room_types, rates, reservations, guests, services, folios, invoices, payments và hotel, roles, role, permissions, revision, now, occupancy30Days. ID kiểu chuỗi. Giờ ISO 8601 +07:00. Tiền VND nguyên.
- rooms.room_type_id và rates.room_type_id tham chiếu room_types. reservations liên kết room_id, guest_id, rate_id. stay_id phát sinh khi nhận phòng. folios.reservation_id nối đặt phòng với invoices và payments qua folio_id.
- Chỉ tính payments có status SUCCEEDED, cộng khoản thu và trừ REFUND. Số dư folio bằng room_amount + surcharge − paid_amount. Trả phòng giữ nguyên giao dịch và chuyển housekeeping sang DIRTY. Phòng sẵn sàng khi sạch, không có khách ở và chưa giữ cho khách đến.

| Lệnh | Trường ngoài revision | Quyền |
|---|---|---|
| checkin | id đặt phòng | operate |
| time | id đặt phòng, time HH:mm | operate |
| checkout, extend | id đặt phòng, note, fee tùy chọn | operate |
| requestService | id đặt phòng, service_id, quantity, request_id | portal |
| processService | id đặt phòng, service_request_id, op, reason khi từ chối, request_id | operate |
| clean | id phòng | operate |
| reconcile | id đặt phòng | reconcile |
| reset | không | reset, chỉ mô phỏng |
| role | role | chỉ mô phỏng |

## GĐ2 · Phòng và bảng giá

Đọc danh mục từ snapshot. Chỉ quyền rooms (Admin) được ghi. POST /create gửi {entity, values, revision}, /update gửi thêm id và chỉ cần các trường thay đổi, /delete gửi {entity, id, revision}. ID do adapter cấp. Mỗi lần thành công dùng snapshot mới trả về.

| entity | values |
|---|---|
| rooms | number là chuỗi duy nhất, floor là số nguyên, room_type_id, housekeeping mặc định CLEAN hoặc chọn DIRTY |
| room_types | name duy nhất, capacity là số khách tối đa, nguyên dương |
| rates | room_type_id, unit là HOUR/NIGHT/DAY, amount nguyên dương VND, valid_from và valid_to dạng YYYY-MM-DD, season là tên mùa tùy chọn |

Giá tính theo ngày địa phương, gồm cả ngày đầu và cuối. Tên mùa trống là giá chuẩn. Giá mùa thay thế giá chuẩn cùng loại phòng và đơn vị. Không cho hai giá chuẩn hoặc hai giá mùa giao nhau trong cùng nhóm. Không có giá trả về null. Giá và sức chứa bổ sung trong data.js chỉ là mẫu.

```js
const {data: current} = await hotelApi();
const price = HotelAPI.rateFor(current.rates, 'T1', 'NIGHT', '2026-12-30');
const result = await hotelApi('create', {
  entity:'rooms', revision:current.revision,
  values:{number:'401', floor:4, room_type_id:'T1'}
});
```

Không xóa phòng hoặc giá có đặt phòng tham chiếu, không xóa loại còn phòng hoặc giá. Không đổi số hoặc hạng phòng có khách ở hay đã xác nhận. Không giảm sức chứa xuống dưới số khách đã đặt. Xung đột trả 409, dữ liệu sai trả 422. Đơn giá khi đặt nằm ở reservations.booked_amount, tổng tiền phòng lấy từ folios.room_amount. Thay đổi bảng giá không tính lại folio. Lịch phòng dùng giá đêm tại ngày mô phỏng. Dashboard dùng totalRooms riêng từng ngày.

## Điều hướng cho Antigravity

Dùng permissions từ snapshot để lọc menu. dashboard, calendar, booking, stay, rooms, billing, reports lần lượt ứng với 7 phân hệ nội bộ. Khách dùng portal và availability riêng. Giữ ID DOM và data-* hiện có. Lịch hiện chỉ phản ánh ngày mô phỏng. Các chức năng chưa triển khai cần ghi rõ giai đoạn.

Admin có tất cả quyền nội bộ. Lễ tân thao tác lưu trú và xem công nợ. Kế toán xem và đối chiếu. Khách chỉ nhận hồ sơ của mình và phòng còn trống sẵn sàng.

### Khách tự đặt phòng từ Tổng quan

- POST guestAvailability nhận {revision, arrival, departure, guest_count}. Ngày theo YYYY-MM-DD, nhận 14 giờ và trả 12 giờ theo giờ Việt Nam. Trả data là danh sách {id, number, type, total, season} theo giá đêm, không tăng revision. season là tên mùa của mức giá dùng để tính total theo ngày nhận phòng, hoặc chuỗi rỗng khi áp dụng giá chuẩn. Snapshot Khách có available_today cho mỗi phòng để hiển thị lịch một đêm từ hôm nay.
- POST reserveRoom nhận thêm room_id. Kiểm tra lại lịch, sức chứa, giá và tình trạng phòng trong ngày. Tạo đơn CONFIRMED và folio rồi trả snapshot cá nhân. Quyền tạo, sửa, hủy đơn nội bộ vẫn bị chặn.
- Bản mô phỏng lấy chủ đơn từ meta.guestId. Khi dùng HOTEL_API_URL, máy chủ cần triển khai hai endpoint trên, lấy danh tính từ phiên đăng nhập và kiểm tra lịch trong giao dịch ghi đơn.

## Khi có Backend

Đặt window.HOTEL_API_URL trước api.js, bỏ script data.js ở bản thật. Backend phải xác thực phiên, phân quyền, lọc bản ghi và kiểm tra revision trong giao dịch. Không cung cấp endpoint đổi vai trò hoặc reset mô phỏng trên production. Mock không khóa liên trình duyệt. Dữ liệu phòng thiếu hồ sơ gốc dùng thời gian, kênh và giá mẫu.

Chạy npm test cho nghiệp vụ. Sau khi cài devDependencies, chạy npm run qa với Chrome cho 1440px và 390px.

## GĐ4 · Folio, thu tiền và hóa đơn mô phỏng

- Đọc bằng snapshot. Trang thanh-toan.html hỗ trợ ?folio=F4 và ?invoice=I6 (sau khi phát hành). Tra invoices theo id hoặc folio_id và status ISSUED. Chỉ dùng bản lưu trong invoices để xem lại hóa đơn.
- Folio dùng khoảng start_at → end_at đã đặt/gia hạn và giá booked_amount đã chốt. NIGHT tính số ngày lịch chênh lệch, tối thiểu một đêm. HOUR và DAY làm tròn lên theo 60 phút và 24 giờ. Hủy đặt phòng đưa tiền phòng về 0, bảo toàn cọc.
- total = quantity × unit_price + service_amount + late_fee. surcharge đã bao gồm dịch vụ và phí trả muộn. Giá gồm VAT. meta.hotel.vat_percent trong data.js là phần trăm nguyên 0–100, mẫu 10, chốt theo folio. vat_amount = làm tròn(total × vat_percent / (100 + vat_percent)), subtotal = total − vat_amount. Số dư âm là thu dư, không bù chéo nợ hồ sơ khác.
- pay nhận {revision, folio_id, amount, method, request_id}. Admin, Lễ tân và Kế toán có quyền billing. CASH, CARD hoặc TRANSFER, số nguyên VND dương không vượt dư. Mỗi lần thu có một request_id duy nhất, dùng lại khi gửi lại cùng yêu cầu. Mock ghi SUCCEEDED ngay khi xác nhận, dùng DEPOSIT trước nhận phòng. Chỉ khoản thu SUCCEEDED làm giảm balance. Trùng mã, revision cũ, hồ sơ hủy hoặc vượt dư trả 409. Dữ liệu sai trả 422.
- reconcile nhận {revision, id} với id đặt phòng. Admin và Kế toán ghi nhận số dư hiện tại dù còn nợ. Khi chi phí hoặc khoản thu đổi, reconciled chuyển false. reconciled_balance và reconciled_at là lần đối soát gần nhất.
- issueInvoice nhận {revision, folio_id} với quyền reconcile sau trả phòng. Chuyển DRAFT thành ISSUED hoặc tạo mới duy nhất một lần. Chốt khách, phòng, dịch vụ, giá, thuế và số dư tại thời điểm lập. Có thể thu nợ sau đó mà không sửa hóa đơn. Khách chỉ đọc dữ liệu của mình qua snapshot.
- Mock lưu trong sessionStorage của tab. Không kết nối cổng thanh toán hoặc phát hành hóa đơn điện tử thật. Backend thật cần xác thực vai trò, giao dịch nguyên tử, ràng buộc duy nhất cho request_id và hóa đơn phát hành theo folio.
- Chỉ xác nhận thao tác sau khi đọc lại đúng bản ghi chính. Lỗi quyền lưu `STORAGE_UNAVAILABLE` hoặc hết dung lượng `STORAGE_FULL` không tăng revision. Với `STORAGE_UNVERIFIED`, tải lại và đối chiếu trước khi gửi lại vì lần ghi có thể đã hoàn tất.
- Bản dự phòng `an_nhien_hotel_v2_backup` nằm trong cùng phiên, có thể cũ hơn nếu phản hồi có `warning`. Khi gặp `STORAGE_CORRUPT`, sáu trang chặn nghiệp vụ và yêu cầu xác nhận `recoverSession` để phục hồi bản dự phòng hoặc dùng mẫu nếu không còn bản hợp lệ. Đóng tab hoặc xóa dữ liệu trình duyệt có thể làm mất cả hai bản.

## GĐ5 · Báo cáo vận hành

Dùng HotelAPI.report(snapshot, {from, to}) sau khi đọc hotelApi(). Đây là phép tính chỉ đọc, không tăng revision. Admin và Kế toán có quyền reports. Vai trò khác nhận 403. Backend thật phải kiểm tra quyền ở máy chủ, không dựa vào việc ẩn menu hay dữ liệu client.

- bao-cao.html?from=2026-12-20&to=2026-12-26 nhận ngày ISO theo UTC+7, gồm hai đầu. Mặc định 7 ngày, tối đa 30 ngày có lịch sử liên tiếp đến ngày phiên. Ngày không tồn tại, đảo khoảng hoặc vượt lịch sử trả 422. Xóa lọc về 7 ngày.
- data.days theo thứ tự tăng dần, mỗi ngày chứa date, occupied, totalRooms, pct, revenue, provisional, debt, received và danh sách mã folios, payments để đối chiếu. data.totals tổng hợp toàn kỳ. Tiền là VND nguyên.
- Doanh thu vận hành tính toàn bộ total đã gồm VAT của mỗi folio CHECKED_IN hoặc CHECKED_OUT đúng một lần vào ngày nhận phòng thực tế. provisional là phần đang ở nằm trong revenue. Đây là số tạm tính theo hồ sơ, có thể thay đổi sau gia hạn hoặc thêm dịch vụ. Không cộng lại hóa đơn hay chia theo đêm.
- debt cộng số dư dương hiện tại của chính các folio trên. Không phải số dư cuối ngày lịch sử. Trang thanh toán còn bao gồm đặt phòng chưa nhận. received tính thu trừ hoàn với giao dịch SUCCEEDED theo paid_at, kể cả tiền cọc còn giữ khi hủy. Hai chỉ tiêu có thể thuộc các kỳ khác nhau.
- Công suất dùng cùng lịch sử occupancy30Days với Dashboard. Ngày hiện tại lấy số phòng đang ở và tổng phòng trong phiên. Tỷ lệ kỳ bằng tổng phòng có khách chia tổng phòng khả dụng theo quy mô từng ngày, làm tròn một chữ số thập phân. Lịch sử mẫu chỉ chứa thống kê phòng, không tự tạo giao dịch cho các ngày thiếu chứng từ.
- Liên kết trực tiếp hỗ trợ index.html#phong-gia, lich-phong.html?date=2026-12-26, dat-phong.html?id=DP-103, luu-tru.html?id=LT-104 và thanh-toan.html?folio=F4. Dùng cùng tab và cùng origin HTTP để giữ sessionStorage. Trên file:// trình duyệt có thể tách phiên theo từng tệp.

## GĐ2.04 · Sao lưu và phục hồi máy chủ

Chạy từ thư mục dự án bằng tài khoản hệ điều hành quản lý HOTEL_DATA_DIR. Mặc định dữ liệu nằm trong .private. Các lệnh chỉ có trên máy chủ.

- Dùng `node server.cjs backup .private/ca-01.json` với tên tệp mới mỗi lần. Lệnh chụp dữ liệu nghiệp vụ, mã chống gửi lặp và nhật ký trong cùng giao dịch, kiểm tra cấu trúc và đọc lại tệp. Lưu thêm một bản ngoài máy chủ ở nơi mã hóa, giới hạn quyền đọc. JSON chứa dữ liệu cá nhân. SHA-256 giúp phát hiện lỗi sao chép, chỉ dùng tệp từ nguồn tin cậy.
- Dùng `node server.cjs audit` để xem các lần ghi thành công từ khi nâng cấp. Mỗi revision có tên tài khoản, vai trò, thời điểm UTC máy chủ, hành động, mã yêu cầu nếu có và thay đổi theo từng bản ghi. Tên, điện thoại khách và ghi chú chỉ đánh dấu thay đổi. Lỗi ghi nhật ký làm hoàn tác cả nghiệp vụ.
- Dừng nhận giao dịch, kiểm tra đúng bản và chạy `node server.cjs restore .private/ca-01.json --confirm`. Máy chủ tự lưu trạng thái trước khi phục hồi vào before-*.json trong thư mục dữ liệu, in đường dẫn khi thành công, giữ lịch sử hiện có, tăng revision và thu hồi mọi phiên. Muốn quay lại dùng cùng lệnh với tệp before tương ứng. Đối chiếu các khoản thu sau mốc sao lưu với chứng từ trước khi mở lại, tránh thu lần hai.
- Khi mất cơ sở dữ liệu hoặc lịch sử khác nhánh, đặt HOTEL_DATA_DIR tới thư mục mới trống, phục hồi bằng đường dẫn tuyệt đối rồi tạo lại tài khoản. Bản sao không mang theo tài khoản, mật khẩu hay phiên. Khi phục hồi tại chỗ, tài khoản hiện có được giữ nguyên. Kiểm tra lại liên kết mã khách trước khi cho đăng nhập.


## Đồng hồ vận hành

- Máy chủ lấy giờ UTC+7 một lần khi xử lý nghiệp vụ, làm tròn xuống phút. Đúng phút hẹn trả vẫn đúng hạn, từ phút sau tính quá giờ. Nhật ký và hạn phiên vẫn dùng thời điểm chính xác.
- GET /api/live trả cùng dữ liệu và kiểm tra quyền như GET /api/snapshot nhưng không gia hạn phiên. X-Next-Minute là số mili giây tới phút mới. Đọc nền không đổi revision. Khi mất mạng, trang giữ dữ liệu lần cuối và thử lại sau khoảng 10 giây.
- Sáu trang cập nhật theo phút, khi quay lại tab và khi đóng hộp thoại. Khi đang nhập trong hộp thoại, tạm dừng thay đổi giao diện. Máy chủ luôn kiểm tra lại theo giờ xử lý.
- Lịch sử 30 ngày tính theo giờ nhận và trả thực tế cuối mỗi ngày, hôm nay lấy số đang ở. Mẫu số dùng danh mục phòng hiện tại vì chưa có lịch sử quy mô khách sạn. Ngày thiếu hồ sơ được tính là 0. Không tự trả phòng, tự hủy đặt phòng hay tự đổi thời hạn bảng giá.
- Mở HTML trực tiếp hoặc qua máy chủ tĩnh dùng data.js, giữ giờ demo 12:30 ngày 26/12/2026.

## Hủy đặt phòng và khách không đến

- Admin và Lễ tân gửi POST cancelBooking hoặc noShowBooking với {revision, id, reason, request_id}. Giao diện yêu cầu lý do 1–300 ký tự. API hủy cũ vẫn chấp nhận thiếu reason và dùng “Hủy đặt phòng”. Dùng lại request_id khi thử lại cùng lệnh.
- Chỉ đóng CONFIRMED chưa nhận phòng, có folio, chưa xuất hóa đơn và chưa phát sinh dịch vụ hoặc phụ thu. Hủy trước giờ nhận là FREE_CANCEL, từ giờ nhận là LATE_CANCEL. NO_SHOW cần nhân viên xác nhận sau 60 phút chờ hoặc đúng giờ kết thúc nếu sớm hơn. Giờ máy chủ UTC+7 quyết định. Không tự hủy.
- Chính sách mặc định miễn phí cả ba trường hợp. Xóa tiền phòng trên folio, giữ giao dịch gốc, ghi số dư âm và refund_due trong history để đối soát. Không tự chi hoàn. Lý do nội bộ không trả cho khách. Lịch bỏ giữ chỗ riêng đơn này, không đổi tình trạng dọn phòng hay đơn khác.

## Hoàn cọc và hoàn tiền

- Trong Folio & Hóa đơn, mở hồ sơ, chọn Hoàn cọc hoặc hoàn tiền. Admin và Kế toán duyệt trực tiếp khi xác nhận đã trả tiền cho khách. Lễ tân không có quyền duyệt. Hệ thống ghi sổ, không gọi ngân hàng hay cổng thẻ.
- POST /api/refund nhận {revision, folio_id, payment_id, amount, reason, request_id}. Số nguyên VND dương tối đa bằng số còn lại của phiếu thu thành công cùng folio. Lý do nội bộ bắt buộc, tối đa 300 ký tự. Dùng lại request_id khi thử lại cùng lệnh. Mã lặp hoặc vượt hạn mức trả 409, sai dữ liệu 422, sai phiếu 404, thiếu quyền 403.
- Ghi thêm payment loại REFUND, giá trị amount dương, original_payment_id trỏ phiếu gốc. Kế thừa phương thức gốc, dùng UNKNOWN nếu dữ liệu cũ thiếu phương thức. Máy chủ ghi người duyệt và thời gian. Khách không nhận lý do, tên tài khoản duyệt hoặc request_id.
- Mỗi lần hoàn giảm paid_amount, tăng balance và yêu cầu đối soát lại. Hoàn khoản đã thanh toán có thể mở lại công nợ. Không sửa hóa đơn đã phát hành, giá phòng, doanh thu hay lịch sử hủy. Thực thu có thể âm vào ngày hoàn.

## Quản lý ca và bàn giao quầy

- Trên trang Thanh toán, Admin, Lễ tân và Kế toán dùng chung một ca tại quầy. Chọn Mở ca, nhập tiền mặt đầu ca. Ca có thể qua nửa đêm. Trước lần mở ca đầu tiên, hệ thống vẫn cho thu và hoàn như phiên bản cũ. Từ lần mở đầu tiên, chỉ cho thu và hoàn khi có ca mở. Giao dịch trước đó không được tính hồi tố.
- POST /api/openShift nhận {revision, request_id, opening_cash}. Tiền mặt đầu ca là số nguyên VND không âm. Máy chủ cấp mã ca, ghi tài khoản và giờ mở UTC+7. Snapshot Admin, Lễ tân và Kế toán có shifts, ca OPEN nếu có nằm cuối danh sách. Khách không nhận shifts hay payment.shift_id.
- Máy chủ gắn shift_id cho từng phiếu thu và hoàn theo ca đang mở. Chỉ tính SUCCEEDED. CASH bằng tiền đầu ca cộng thu tiền mặt trừ hoàn tiền mặt. TRANSFER và CARD bằng thu trừ hoàn từng kênh. Khoản hoàn ở ca sau không sửa ca cũ. Nếu phiếu gốc thiếu phương thức, gửi thêm refund_method là CASH, TRANSFER hoặc CARD khi hoàn trong ca. Quyền hoàn vẫn chỉ dành cho Admin và Kế toán.
- Chọn Đối soát, kiểm tra danh sách giao dịch, nhập tiền mặt thực đếm và số ròng trên sao kê chuyển khoản, thẻ. Nhập người nhận và nội dung bàn giao, giải thích nếu lệch. Xác nhận đóng ca để lưu lịch sử. Người nhận là tên nhập tay, không có bước ký nhận điện tử hay tự chuyển số dư sang ca mới.
- POST /api/closeShift nhận {revision, request_id, shift_id, actual, handover_to, note}. actual gồm đủ CASH, TRANSFER, CARD theo số nguyên VND. CASH không âm, hai kênh còn lại có thể âm. Tên người nhận dài 1–100 ký tự, nội dung 1–500 ký tự. Máy chủ tính expected và difference = actual − expected từng kênh. Số âm là thiếu, số dương là dư. Chênh lệch không sinh phiếu thu chi hay sửa công nợ.
- Gửi lại cùng request_id nếu mất phản hồi. Lỗi 409 khi trùng lệnh, sai ca hoặc revision cũ. Tải lại và đối chiếu giao dịch mới trước khi xác nhận lại. Dữ liệu sai trả 422, thiếu quyền trả 403. Bản sao lưu gồm ca, phiếu và nhật ký thao tác.

## Buồng phòng

- Admin và Lễ tân mở Buồng phòng từ Tổng quan. Tài khoản Buồng phòng được chuyển thẳng đến `buong-phong.html`. Bản demo có nhân viên buong01. Bản máy chủ lấy danh sách workers từ tài khoản thật.
- POST /api/manageRoom cần quyền manageHousekeeping. Gửi id phòng, revision, op và request_id để chống lặp. assign cần thêm assignee là tên tài khoản Buồng phòng. Giao lại đặt trạng thái về DIRTY. Không giao hoặc bảo trì phòng đang có khách ở.
- POST /api/roomWork cần quyền housekeeping. Cùng cấu trúc lệnh, máy chủ lấy người thực hiện từ phiên. Chỉ người nhận việc được start (DIRTY → CLEANING), finish (CLEANING → INSPECTION) hoặc báo maintenance trước khi gửi kiểm tra. Snapshot và live chỉ trả role, permissions, revision, now và các phòng được giao với id, number, floor, housekeeping, updated_at.
- Admin hoặc Lễ tân duyệt approve (INSPECTION → CLEAN) hoặc redo (INSPECTION → DIRTY, giữ người dọn). clean cũ chỉ áp dụng cho DIRTY chưa giao. Không thể sửa danh mục để bỏ qua bước duyệt.
- maintenance đưa phòng trống vào MAINTENANCE và xóa phân công. Chặn đặt mới đến khi quản lý hoặc lễ tân xác nhận repairDone, đưa về DIRTY. Giữ lịch đã đặt. Chỉ nhận khách và chuyển khách sang phòng CLEAN đủ điều kiện.

## Đổi phòng và gia hạn

Admin và Lễ tân dùng `HotelAPI.stayQuote(snapshot, action, body)` để xem trước. Khi ghi, gửi thêm `revision`, `request_id` và `expected_delta` (thay đổi tổng tiền có dấu). Máy chủ tính lại theo giờ hiện tại, chặn trùng lịch và trả 409 nếu số tiền khác dự kiến. Không gửi giá tự nhập.

- `transfer` nhận `id, room_id, apply_rate`. Mặc định giữ giá. Nếu chọn áp giá mới, dùng giá phòng đích ngày chuyển với cùng đơn vị đặt. Giữ nguyên đêm trước ngày chuyển và các giờ hoặc ngày 24 tiếng đã bắt đầu. Chỉ đơn vị còn lại và phát sinh sau đó dùng giá mới. Thiếu giá đích chỉ cho giữ giá cũ. Phòng cũ chờ dọn.
- `extend` nhận `id, note, fee`. Tăng hai giờ trong ngày trả, hạn mới sau hiện tại và tối đa 20:00. Được phép kết thúc đúng lúc đặt phòng tiếp theo bắt đầu.
- Báo giá và lịch sử lưu giá cũ/mới, hạn cũ/mới, phụ thu, thay đổi tiền phòng (room_delta), thay đổi tổng (delta), tổng và số dư. Số dư âm là thu dư. Folio và hóa đơn có room_lines khi tách đơn giá. Mỗi dòng gồm quantity và unit_price.

### GĐ3.06 — Dịch vụ tại phòng

- Khách gửi POST `/api/requestService` cho đơn CHECKED_IN của chính mình. Chọn dịch vụ từ `services`, loại S2 (phụ thu), số lượng nguyên 1–99. Máy chủ lưu tên và đơn giá tại thời điểm gửi.
- Mỗi folio có thể có `service_requests`. Nếu thiếu, coi như danh sách trống. Mỗi yêu cầu gồm `id`, `service_id`, `name`, `quantity`, `unit_price`, `amount`, `status`, `created_at`. Cổng khách đọc trạng thái từ snapshot cá nhân và cập nhật theo nhịp đồng bộ của trang. Tài khoản nhân viên xử lý được ẩn với khách.
- Lễ tân hoặc Admin gọi POST `/api/processService` với `service_request_id` bằng id yêu cầu. Thao tác `accept` chuyển PENDING sang ACCEPTED, `complete` chuyển ACCEPTED sang COMPLETED. Thao tác `reject` chuyển PENDING hoặc ACCEPTED sang REJECTED và cần lý do 1–300 ký tự hiển thị cho khách. Lưu `accepted_at`, `closed_at` theo từng bước.
- Cả hai API cần `revision` và `request_id` riêng cho từng thao tác. HotelAPI.create tự cấp mã khi chưa có. Giữ nguyên mã nếu thử lại. Xung đột trả 409, đọc lại snapshot trước khi tiếp tục.
- Chỉ `complete` thêm một dòng `items` có `service_request_id` vào folio trong cùng giao dịch đổi trạng thái. Dùng phòng hiện tại sau khi chuyển. Không gọi thêm `addService` cho yêu cầu này. Trả phòng bị chặn nếu còn PENDING hoặc ACCEPTED.
