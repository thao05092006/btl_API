// Dữ liệu mẫu khách sạn. Tiền tệ theo VND nguyên.
globalThis.HotelSeed = {
  "meta": {
    "hotel": {
      "vat_percent": 10,
      "name": "Khách sạn An Nhiên",
      "totalRooms": 12,
      "previousWaiting": 1,
      "snapshotDate": "26/12/2026",
      "snapshotWeekday": "Thứ Bảy",
      "snapshotTime": "12:30",
      "snapshotLabel": "12:30 ngày 26/12/2026",
      "simulationNote": "Mô phỏng bằng dữ liệu mẫu cục bộ"
    },
    "roles": {
      "Buồng phòng": {
        "id": "Buồng phòng",
        "label": "Buồng phòng",
        "summary": "Xem phòng được giao, cập nhật tiến độ dọn và báo bảo trì."
      },
      "Admin": {
        "id": "Admin",
        "label": "Admin",
        "summary": "Quyền quản trị đầy đủ: xem công suất, hồ sơ nhận trả phòng, thông tin thanh toán và cập nhật trạng thái mô phỏng."
      },
      "Lễ tân": {
        "id": "Lễ tân",
        "label": "Lễ tân",
        "summary": "Quyền lễ tân: theo dõi tình trạng phòng trong ngày, xử lý khách trả phòng quá giờ và làm thủ tục nhận phòng."
      },
      "Kế toán": {
        "id": "Kế toán",
        "label": "Kế toán",
        "summary": "Quyền kế toán: xem số liệu công suất và đối chiếu hóa đơn, phụ thu, tiền cọc; ẩn thao tác nhận trả phòng."
      },
      "Khách": {
        "id": "Khách",
        "label": "Khách",
        "summary": "Tìm phòng theo ngày, đặt phòng và xem các đơn của bạn."
      }
    },
    "occupancy30Days": [
      {
        "date": "27/11",
        "weekday": "Thứ Sáu",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Bằng mức trung bình cuối tháng 11",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "3 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "28/11",
        "weekday": "Thứ Bảy",
        "pct": 75,
        "occupied": 9,
        "diffText": "Tăng 16,7 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả lúc 11:30",
        "arrivals": "3 lượt khách cuối tuần",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "29/11",
        "weekday": "Chủ Nhật",
        "pct": 66.7,
        "occupied": 8,
        "diffText": "Giảm 8,3 điểm phần trăm so với hôm trước",
        "departures": "3 phòng trả buổi trưa",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "30/11",
        "weekday": "Thứ Hai",
        "pct": 50,
        "occupied": 6,
        "diffText": "Giảm 16,7 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả buổi sáng",
        "arrivals": "0 lượt nhận mới",
        "issue": "Bảo trì điều hòa phòng 304"
      },
      {
        "date": "01/12",
        "weekday": "Thứ Ba",
        "pct": 41.7,
        "occupied": 5,
        "diffText": "Giảm 8,3 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "1 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "02/12",
        "weekday": "Thứ Tư",
        "pct": 50,
        "occupied": 6,
        "diffText": "Tăng 8,3 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả lúc 11:00",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "03/12",
        "weekday": "Thứ Năm",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Tăng 8,3 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả đúng giờ",
        "arrivals": "2 lượt khách công tác",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "04/12",
        "weekday": "Thứ Sáu",
        "pct": 66.7,
        "occupied": 8,
        "diffText": "Tăng 8,4 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả buổi trưa",
        "arrivals": "3 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "05/12",
        "weekday": "Thứ Bảy",
        "pct": 83.3,
        "occupied": 10,
        "diffText": "Tăng 16,6 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả đúng giờ",
        "arrivals": "3 lượt nhận cuối tuần",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "06/12",
        "weekday": "Chủ Nhật",
        "pct": 66.7,
        "occupied": 8,
        "diffText": "Giảm 16,6 điểm phần trăm so với hôm trước",
        "departures": "4 phòng trả đúng giờ",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "07/12",
        "weekday": "Thứ Hai",
        "pct": 50,
        "occupied": 6,
        "diffText": "Giảm 16,7 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả buổi sáng",
        "arrivals": "0 lượt nhận mới",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "08/12",
        "weekday": "Thứ Ba",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Tăng 8,3 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả đúng giờ",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "09/12",
        "weekday": "Thứ Tư",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Giữ nguyên so với hôm trước",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "10/12",
        "weekday": "Thứ Năm",
        "pct": 66.7,
        "occupied": 8,
        "diffText": "Tăng 8,4 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả lúc 12:00",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "11/12",
        "weekday": "Thứ Sáu",
        "pct": 75,
        "occupied": 9,
        "diffText": "Tăng 8,3 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "3 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "12/12",
        "weekday": "Thứ Bảy",
        "pct": 83.3,
        "occupied": 10,
        "diffText": "Tăng 8,3 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "3 lượt khách gia đình",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "13/12",
        "weekday": "Chủ Nhật",
        "pct": 75,
        "occupied": 9,
        "diffText": "Giảm 8,3 điểm phần trăm so với hôm trước",
        "departures": "3 phòng trả đúng giờ",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "14/12",
        "weekday": "Thứ Hai",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Giảm 16,7 điểm phần trăm so với hôm trước",
        "departures": "3 phòng trả buổi sáng",
        "arrivals": "1 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "15/12",
        "weekday": "Thứ Ba",
        "pct": 50,
        "occupied": 6,
        "diffText": "Giảm 8,3 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "1 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "16/12",
        "weekday": "Thứ Tư",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Tăng 8,3 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả đúng giờ",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "17/12",
        "weekday": "Thứ Năm",
        "pct": 66.7,
        "occupied": 8,
        "diffText": "Tăng 8,4 điểm phần trăm so với hôm trước",
        "departures": "1 phòng trả đúng giờ",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "18/12",
        "weekday": "Thứ Sáu",
        "pct": 75,
        "occupied": 9,
        "diffText": "Tăng 8,3 điểm phần trăm so với hôm trước",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "3 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "19/12",
        "weekday": "Thứ Bảy",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Giảm 16,7 điểm phần trăm so với hôm trước",
        "departures": "4 phòng trả buổi trưa",
        "arrivals": "2 lượt nhận phòng",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "20/12",
        "weekday": "Chủ Nhật",
        "pct": 50,
        "occupied": 6,
        "diffText": "Thấp hơn hôm trước 8,3 điểm phần trăm",
        "departures": "3 phòng trả đúng giờ",
        "arrivals": "2 lượt nhận mới",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "21/12",
        "weekday": "Thứ Hai",
        "pct": 58.3,
        "occupied": 7,
        "diffText": "Cao hơn hôm trước 8,3 điểm phần trăm",
        "departures": "1 phòng trả lúc 11:30",
        "arrivals": "2 lượt khách công tác",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "22/12",
        "weekday": "Thứ Ba",
        "pct": 75,
        "occupied": 9,
        "diffText": "Cao hơn hôm trước 16,7 điểm phần trăm",
        "departures": "1 phòng trả đúng giờ",
        "arrivals": "3 lượt khách đặt trước",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "23/12",
        "weekday": "Thứ Tư",
        "pct": 83.3,
        "occupied": 10,
        "diffText": "Cao hơn hôm trước 8,3 điểm phần trăm",
        "departures": "2 phòng trả đúng giờ",
        "arrivals": "3 lượt nhận phòng dịp lễ",
        "issue": "1 yêu cầu thêm giường phụ đã xử lý"
      },
      {
        "date": "24/12",
        "weekday": "Thứ Năm",
        "pct": 91.7,
        "occupied": 11,
        "diffText": "Cao nhất tuần, tăng 8,4 điểm phần trăm",
        "departures": "1 phòng trả lúc 11:00",
        "arrivals": "2 lượt nhận phòng đêm Giáng sinh",
        "issue": "Chỉ còn 1 phòng trống cuối ngày"
      },
      {
        "date": "25/12",
        "weekday": "Thứ Sáu",
        "pct": 66.7,
        "occupied": 8,
        "diffText": "Giảm 25 điểm phần trăm sau đêm cao điểm",
        "departures": "4 phòng trả sau kỳ nghỉ",
        "arrivals": "1 lượt nhận mới",
        "issue": "Không có trường hợp quá giờ"
      },
      {
        "date": "26/12",
        "weekday": "Thứ Bảy",
        "pct": 75,
        "occupied": 9,
        "isToday": true,
        "diffText": "Công suất cao hơn hôm qua 8,3 điểm phần trăm",
        "departures": "Phòng 202 lúc 13:00 và phòng 301 lúc 14:00",
        "arrivals": "2 khách chờ nhận phòng (103, 204)",
        "issue": "Phòng 104 đã quá giờ trả 30 phút"
      }
    ],
    "now": "2026-12-26T12:30:00+07:00",
    "guestId": "G3"
  },
  "db": {
    "rooms": [
      {
        "id": "R1",
        "number": "101",
        "floor": 1,
        "room_type_id": "T1",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R2",
        "number": "102",
        "floor": 1,
        "room_type_id": "T1",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R3",
        "number": "103",
        "floor": 1,
        "room_type_id": "T1",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R4",
        "number": "104",
        "floor": 1,
        "room_type_id": "T4",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R5",
        "number": "201",
        "floor": 2,
        "room_type_id": "T4",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R6",
        "number": "202",
        "floor": 2,
        "room_type_id": "T4",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R7",
        "number": "203",
        "floor": 2,
        "room_type_id": "T7",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R8",
        "number": "204",
        "floor": 2,
        "room_type_id": "T4",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R9",
        "number": "301",
        "floor": 3,
        "room_type_id": "T9",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R10",
        "number": "302",
        "floor": 3,
        "room_type_id": "T9",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R11",
        "number": "303",
        "floor": 3,
        "room_type_id": "T7",
        "housekeeping": "CLEAN"
      },
      {
        "id": "R12",
        "number": "304",
        "floor": 3,
        "room_type_id": "T1",
        "housekeeping": "CLEAN"
      }
    ],
    "room_types": [
      {
        "id": "T1",
        "name": "Tiêu chuẩn Đôi", "capacity": 2
      },
      {
        "id": "T4",
        "name": "Cao cấp Ban công", "capacity": 2
      },
      {
        "id": "T7",
        "name": "Gia đình 3 khách", "capacity": 3
      },
      {
        "id": "T9",
        "name": "Suite Vườn", "capacity": 4
      }
    ],
    "rates": [
      {
        "id": "N1",
        "room_type_id": "T1",
        "unit": "NIGHT",
        "currency": "VND",
        "amount": 850000,
        "valid_from": "2026-01-01",
        "valid_to": "2026-12-31"
      },
      {
        "id": "N4",
        "room_type_id": "T4",
        "unit": "NIGHT",
        "currency": "VND",
        "amount": 1100000,
        "valid_from": "2026-01-01",
        "valid_to": "2026-12-31"
      },
      {
        "id": "N7",
        "room_type_id": "T7",
        "unit": "NIGHT",
        "currency": "VND",
        "amount": 1450000,
        "valid_from": "2026-01-01",
        "valid_to": "2026-12-31"
      },
      {
        "id": "N9",
        "room_type_id": "T9",
        "unit": "NIGHT",
        "currency": "VND",
        "amount": 1800000,
        "valid_from": "2026-01-01",
        "valid_to": "2026-12-31"
      }
    ],
    "reservations": [
      {
        "id": "B1",
        "room_id": "R1",
        "guest_id": "G1",
        "rate_id": "N1",
        "booked_amount": 850000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-101",
        "start_at": "2026-12-25T14:00:00+07:00",
        "end_at": "2026-12-27T12:00:00+07:00",
        "checked_in_at": "2026-12-25T14:00:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": ""
      },
      {
        "id": "B2",
        "room_id": "R2",
        "guest_id": "G2",
        "rate_id": "N1",
        "booked_amount": 850000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-102",
        "start_at": "2026-12-25T14:00:00+07:00",
        "end_at": "2026-12-27T12:00:00+07:00",
        "checked_in_at": "2026-12-25T14:00:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": ""
      },
      {
        "id": "DP-103",
        "room_id": "R3",
        "guest_id": "G3",
        "rate_id": "N1",
        "booked_amount": 850000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CONFIRMED",
        "stay_id": null,
        "start_at": "2026-12-26T14:00:00+07:00",
        "end_at": "2026-12-28T12:00:00+07:00",
        "checked_in_at": null,
        "checked_out_at": null,
        "guest_count": 2,
        "note": "Yêu cầu 2 gối mềm và phòng yên tĩnh xa thang máy."
      },
      {
        "id": "B4",
        "room_id": "R4",
        "guest_id": "G4",
        "rate_id": "N4",
        "booked_amount": 1100000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-104",
        "start_at": "2026-12-24T14:15:00+07:00",
        "end_at": "2026-12-26T12:00:00+07:00",
        "checked_in_at": "2026-12-24T14:15:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": "Khách báo đang hoàn tất thu dọn hành lý tại phòng, cần lễ tân liên hệ xác nhận giờ trả hoặc phụ thu."
      },
      {
        "id": "B5",
        "room_id": "R5",
        "guest_id": "G5",
        "rate_id": "N4",
        "booked_amount": 1100000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-201",
        "start_at": "2026-12-25T14:00:00+07:00",
        "end_at": "2026-12-27T12:00:00+07:00",
        "checked_in_at": "2026-12-25T14:00:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": ""
      },
      {
        "id": "B6",
        "room_id": "R6",
        "guest_id": "G6",
        "rate_id": "N4",
        "booked_amount": 1100000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-202",
        "start_at": "2026-12-25T13:45:00+07:00",
        "end_at": "2026-12-26T13:00:00+07:00",
        "checked_in_at": "2026-12-25T13:45:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": "Đã thanh toán đủ tiền phòng khi nhận phòng. Yêu cầu gọi taxi lúc 13:15."
      },
      {
        "id": "B7",
        "room_id": "R7",
        "guest_id": "G7",
        "rate_id": "N7",
        "booked_amount": 1450000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-203",
        "start_at": "2026-12-25T14:00:00+07:00",
        "end_at": "2026-12-27T12:00:00+07:00",
        "checked_in_at": "2026-12-25T14:00:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": ""
      },
      {
        "id": "DP-204",
        "room_id": "R8",
        "guest_id": "G8",
        "rate_id": "N4",
        "booked_amount": 1100000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CONFIRMED",
        "stay_id": null,
        "start_at": "2026-12-26T15:30:00+07:00",
        "end_at": "2026-12-27T12:00:00+07:00",
        "checked_in_at": null,
        "checked_out_at": null,
        "guest_count": 2,
        "note": "Khách công tác, cần xuất hóa đơn điện tử khi thanh toán."
      },
      {
        "id": "B9",
        "room_id": "R9",
        "guest_id": "G9",
        "rate_id": "N9",
        "booked_amount": 1800000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-301",
        "start_at": "2026-12-24T15:00:00+07:00",
        "end_at": "2026-12-26T14:00:00+07:00",
        "checked_in_at": "2026-12-24T15:00:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": "Được duyệt trả phòng muộn miễn phí đến 14:00. Còn thanh toán phần dư 1.600.000 đ khi trả phòng."
      },
      {
        "id": "B10",
        "room_id": "R10",
        "guest_id": "G10",
        "rate_id": "N9",
        "booked_amount": 1800000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-302",
        "start_at": "2026-12-25T14:00:00+07:00",
        "end_at": "2026-12-27T12:00:00+07:00",
        "checked_in_at": "2026-12-25T14:00:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": ""
      },
      {
        "id": "B11",
        "room_id": "R11",
        "guest_id": "G11",
        "rate_id": "N7",
        "booked_amount": 1450000,
        "booked_unit": "NIGHT",
        "channel": "DIRECT",
        "status": "CHECKED_IN",
        "stay_id": "LT-303",
        "start_at": "2026-12-25T14:00:00+07:00",
        "end_at": "2026-12-27T12:00:00+07:00",
        "checked_in_at": "2026-12-25T14:00:00+07:00",
        "checked_out_at": null,
        "guest_count": 1,
        "note": ""
      }
    ],
    "guests": [
      {
        "id": "G1",
        "name": "Đặng Hoàng Nam",
        "phone": null
      },
      {
        "id": "G2",
        "name": "Ngô Thị Thảo",
        "phone": null
      },
      {
        "id": "G3",
        "name": "Phạm Thu Hà",
        "phone": "0932 711 103"
      },
      {
        "id": "G4",
        "name": "Nguyễn Minh An",
        "phone": "0904 218 604"
      },
      {
        "id": "G5",
        "name": "Bùi Thanh Tùng",
        "phone": null
      },
      {
        "id": "G6",
        "name": "Lê Mai Phương",
        "phone": "0918 532 202"
      },
      {
        "id": "G7",
        "name": "Hoàng Minh Đức",
        "phone": null
      },
      {
        "id": "G8",
        "name": "Võ Gia Bảo",
        "phone": "0976 340 204"
      },
      {
        "id": "G9",
        "name": "Trần Quốc Huy",
        "phone": "0987 409 301"
      },
      {
        "id": "G10",
        "name": "Phan Ngọc Linh",
        "phone": null
      },
      {
        "id": "G11",
        "name": "Vũ Khánh Ly",
        "phone": null
      }
    ],
    "services": [
      {"id":"S3","name":"Nước ngọt","unit_price":30000},
      {"id":"S4","name":"Giặt ủi","unit_price":50000},
      {
        "id": "S1",
        "name": "Nước khoáng",
        "unit_price": 20000
      },
      {
        "id": "S2",
        "name": "Phụ thu trả muộn",
        "unit_price": 150000
      }
    ],
    "folios": [
      {
        "id": "F1",
        "reservation_id": "B1",
        "room_amount": 1700000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F2",
        "reservation_id": "B2",
        "room_amount": 1700000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F3",
        "reservation_id": "DP-103",
        "room_amount": 1700000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F4",
        "reservation_id": "B4",
        "room_amount": 2200000,
        "surcharge": 150000,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F5",
        "reservation_id": "B5",
        "room_amount": 2200000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F6",
        "reservation_id": "B6",
        "room_amount": 1100000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F7",
        "reservation_id": "B7",
        "room_amount": 2900000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F8",
        "reservation_id": "DP-204",
        "room_amount": 1100000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F9",
        "reservation_id": "B9",
        "room_amount": 3600000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F10",
        "reservation_id": "B10",
        "room_amount": 3600000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      },
      {
        "id": "F11",
        "reservation_id": "B11",
        "room_amount": 2900000,
        "surcharge": 0,
        "currency": "VND",
        "reconciled": false
      }
    ],
    "invoices": [
      {
        "id": "I6",
        "folio_id": "F6",
        "status": "DRAFT",
        "total": 1100000,
        "currency": "VND"
      }
    ],
    "payments": [
      {
        "id": "P3",
        "folio_id": "F3",
        "amount": 850000,
        "status": "SUCCEEDED",
        "kind": "DEPOSIT",
        "paid_at": "2026-12-24T10:00:00+07:00"
      },
      {
        "id": "P4",
        "folio_id": "F4",
        "amount": 2200000,
        "status": "SUCCEEDED",
        "kind": "ROOM",
        "paid_at": "2026-12-24T14:15:00+07:00"
      },
      {
        "id": "P6",
        "folio_id": "F6",
        "amount": 1100000,
        "status": "SUCCEEDED",
        "kind": "ROOM",
        "paid_at": "2026-12-25T13:45:00+07:00"
      },
      {
        "id": "P8",
        "folio_id": "F8",
        "amount": 550000,
        "status": "SUCCEEDED",
        "kind": "DEPOSIT",
        "paid_at": "2026-12-24T10:00:00+07:00"
      },
      {
        "id": "P9",
        "folio_id": "F9",
        "amount": 2000000,
        "status": "SUCCEEDED",
        "kind": "ROOM",
        "paid_at": "2026-12-24T15:00:00+07:00"
      }
    ]
  }
};

// Biểu giá minh họa. Mùa áp dụng trên từng đơn vị tính.
for (const base of [...HotelSeed.db.rates]) {
  base.season = '';
  const suffix = base.id.slice(1);
  HotelSeed.db.rates.push(
    {...base,id:'H'+suffix,unit:'HOUR',amount:base.amount / 5},
    {...base,id:'D'+suffix,unit:'DAY',amount:base.amount * 1.5},
    {...base,id:'S'+suffix,season:'Tết Dương lịch',valid_from:'2026-12-30',
      valid_to:'2027-01-02',amount:base.amount + 250000}
  );
}
