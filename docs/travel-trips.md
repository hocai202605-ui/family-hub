# Du lịch gia đình

Danh sách chuyến đi nằm ở `/travel/details`, dùng quyền `travel.details`. Bản đồ tại `/travel` vẫn dùng `travel.overview`. Migration `20270102180000_family_trips` tạo bảng `travel_trips` cùng chỉ mục theo ngày đi. Nếu máy chủ đã áp dụng trực tiếp SQL bằng `prisma db execute`, không chạy lại tệp này. Kiểm tra lịch sử migration trước khi chạy deploy.

Năm báo cáo lấy theo ngày khởi hành. Tổng ngân sách là tổng dự toán của các chuyến đi trong năm. Đếm ngược lấy chuyến gần nhất mang trạng thái Sắp đi, bao gồm hôm nay. Người dùng có thể chỉnh trạng thái ở nút bút chì trên đầu cửa sổ chi tiết.

Đồng bộ yêu cầu thêm quyền `expenses.monthly`. Chọn một danh mục chi đã gán vào lọ Hưởng thụ (PLAY). Mỗi khoản được chuyển thành một giao dịch của Gia đình theo ngày chi. Ngày mặc định là ngày khởi hành. Ghi chú chứa tên chuyến, nhóm và tên khoản chi. Hệ thống không thay đổi kế hoạch phân bổ của các lọ.

Trong cùng giao dịch cơ sở dữ liệu, máy chủ kiểm tra phiên bản chuyến đi, tạo các khoản chi mới và ghi lại mã giao dịch. Nếu có người đã sửa chuyến đi, yêu cầu dùng phiên bản cũ bị từ chối. Các thay đổi sau đó tại Chi tiêu tháng không tự sửa sổ chuyến đi. Xóa giao dịch đã đồng bộ ở Chi tiêu tháng cũng không tự động tạo lại khoản đó.
