# Sức khỏe gia đình

Trang `/health` và API `/api/health` dùng quyền `health`. Người được cấp quyền xem và chỉnh sửa cả bốn hồ sơ của gia đình. Bộ lọc thành viên chọn hồ sơ đang thao tác.

- `health_profiles` lưu thông tin y tế và mục tiêu riêng của từng người. Mục tiêu chạy ban đầu là 40 km mỗi tháng. Mục tiêu nước và giờ ngủ được để trống cho đến khi gia đình tự đặt.
- `health_days` lưu một dòng cho mỗi cặp thành viên và ngày. Mỗi môn được tích đếm một buổi. Chạy bộ dùng đơn vị 0,1 km, nước dùng đơn vị 0,25 lít. Giấc ngủ được ghi theo ngày thức dậy. Xóa ngày xóa danh sách môn, quãng đường và các thói quen xấu của ngày đó. Nước uống, cân nặng và giấc ngủ ghi riêng vẫn được giữ. Mỗi thói quen xấu được tính tối đa một lần trong ngày. Ngày chỉ có thói quen xấu vẫn xuất hiện trong nhật ký và không tính là ngày vận động.
- `health_records` lưu lịch khám, tiêm và đơn thuốc theo thành viên. Trạng thái do người dùng chọn. Hồ sơ y tế hiển thị độc lập với tháng vận động.

## Triển khai

Migration `prisma/migrations/20270102160000_family_health/migration.sql` tạo ba bảng và chỉ mục ngày hẹn. Migration `20270102170000_health_habits` bổ sung `customHabits` cho danh sách riêng của từng thành viên và `habits` cho các ghi chú, giờ ngủ theo ngày. Chạy `npm run prisma:generate` sau khi cập nhật schema và khởi động lại tiến trình ứng dụng để dùng client mới.

Với database đã có bảng nhưng chưa theo dõi lịch sử Prisma, kiểm tra bảng thực tế trước khi triển khai. Nếu đã áp dụng trực tiếp SQL này bằng `prisma db execute`, Prisma không tự ghi lịch sử. Không chạy lại tệp tạo bảng trên database đó. Đối chiếu và thiết lập lịch sử migration trước khi chuyển sang `prisma migrate deploy`.
