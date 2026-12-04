import { useEffect, useState } from "react";
import Icon from "./Icon";

const emptyRoom = {
  roomNumber: "",
  floor: "1",
  area: "24",
  monthlyRent: "3000000",
  status: "available",
  note: "",
  description: "",
  imageUrl: "",
  imageSource: "",
  amenities: "",
  propertyAddress: "",
};

export default function RoomDialog({ room, onClose, onSave, saving }) {
  const [form, setForm] = useState(emptyRoom);
  const [error, setError] = useState("");
  const isEditing = Boolean(room);

  useEffect(() => {
    if (room) {
      setForm({
        roomNumber: room.roomNumber,
        floor: String(room.floor),
        area: String(room.area),
        monthlyRent: String(room.monthlyRent),
        status: room.status,
        note: room.note || "",
        description: room.description || "",
        imageUrl: room.imageUrl || "",
        imageSource: room.imageSource || "",
        amenities: Array.isArray(room.amenities) ? room.amenities.join(", ") : "",
        propertyAddress: room.propertyAddress || "",
      });
    }
  }, [room]);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await onSave({
        roomNumber: form.roomNumber.trim(),
        floor: Number(form.floor),
        area: Number(form.area),
        monthlyRent: Number(form.monthlyRent),
        status: form.status,
        note: form.note.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim(),
        imageSource: form.imageSource.trim(),
        amenities: form.amenities.split(",").map((item) => item.trim()).filter(Boolean),
        propertyAddress: form.propertyAddress.trim(),
      });
    } catch (saveError) {
      setError(saveError.message);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="room-modal" role="dialog" aria-modal="true" aria-labelledby="room-modal-title">
        <div className="modal-heading">
          <div>
            <span className="form-kicker">THÔNG TIN PHÒNG</span>
            <h2 id="room-modal-title">{isEditing ? "Chỉnh sửa phòng" : "Thêm phòng mới"}</h2>
            <p>Nhập các thông tin cơ bản của phòng trọ.</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Đóng"><Icon name="close" /></button>
        </div>

        <form className="room-form" onSubmit={submit}>
          <div className="form-grid">
            <label className="field-wide">Mã phòng
              <input name="roomNumber" value={form.roomNumber} onChange={updateField} maxLength={20} placeholder="Ví dụ: 101 hoặc A02" required autoFocus />
            </label>
            <label>Tầng
              <input name="floor" type="number" min="0" max="100" step="1" value={form.floor} onChange={updateField} required />
            </label>
            <label>Diện tích (m²)
              <input name="area" type="number" min="1" max="1000" step="0.5" value={form.area} onChange={updateField} required />
            </label>
            <label className="field-wide">Giá thuê mỗi tháng (₫)
              <input name="monthlyRent" type="number" inputMode="numeric" min="1" max="1000000000" step="1" value={form.monthlyRent} onChange={updateField} required />
              <small className="field-hint">Nhập số nguyên đồng, ví dụ 200000.</small>
            </label>
            <label className="field-wide">Tình trạng
              <select name="status" value={form.status} onChange={updateField}>
                <option value="available">Còn trống</option>
                <option value="reserved" disabled={room?.status !== "reserved"}>Đã có đề nghị thuê</option>
                <option value="occupied">Đang thuê</option>
                <option value="maintenance">Đang bảo trì</option>
              </select>
            </label>
            <label className="field-wide">Ghi chú <span className="optional-label">Không bắt buộc</span>
              <textarea name="note" value={form.note} onChange={updateField} maxLength={300} rows={3} placeholder="Ví dụ: Có ban công, gần cầu thang…" />
            </label>
            <label className="field-wide">Mô tả phòng <span className="optional-label">Không bắt buộc</span>
              <textarea name="description" value={form.description} onChange={updateField} maxLength={500} rows={3} placeholder="Mô tả ánh sáng, nội thất và điểm nổi bật của phòng…" />
            </label>
            <label className="field-wide">Địa chỉ phòng <span className="optional-label">Người thuê sẽ thấy</span>
              <input name="propertyAddress" value={form.propertyAddress} onChange={updateField} maxLength={250} placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố" />
              <small className="field-hint">Nhập địa chỉ thật của phòng. Người thuê xem được trước khi gửi đề nghị thuê.</small>
            </label>
            <label className="field-wide">Tiện nghi <span className="optional-label">Ngăn cách bằng dấu phẩy</span>
              <input name="amenities" value={form.amenities} onChange={updateField} placeholder="Wi-Fi, máy lạnh, chỗ để xe" />
            </label>
            <label className="field-wide">Đường dẫn ảnh phòng <span className="optional-label">Không bắt buộc</span>
              <input name="imageUrl" type="url" value={form.imageUrl} onChange={updateField} maxLength={1000} placeholder="https://images.unsplash.com/…" />
            </label>
            <label className="field-wide">Nguồn ảnh <span className="optional-label">Không bắt buộc</span>
              <input name="imageSource" type="url" value={form.imageSource} onChange={updateField} maxLength={1000} placeholder="Liên kết trang chứa ảnh" />
              <small className="field-hint">Ảnh trên trang cho thuê chỉ mang tính minh họa; hãy thay bằng ảnh đúng phòng trước khi công khai.</small>
            </label>
          </div>
          {error && <p className="form-message" role="alert">{error}</p>}
          <div className="modal-actions">
            <button className="button-secondary" type="button" onClick={onClose}>Hủy</button>
            <button className="button-primary" type="submit" disabled={saving}>
              {saving ? "Đang lưu…" : isEditing ? "Lưu thay đổi" : "Thêm phòng"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
