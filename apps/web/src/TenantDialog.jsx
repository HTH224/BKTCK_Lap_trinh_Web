import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function statusFromAmount(amount, rent) {
  if (amount >= rent && rent > 0) return "paid";
  if (amount > 0) return "partial";
  return "unpaid";
}

const statusLabels = {
  paid: "Đã đóng tiền trọ",
  unpaid: "Chưa đóng tiền trọ",
  partial: "Còn thiếu tiền trọ",
};

export default function TenantDialog({ tenant, rooms, onClose, onSave, saving }) {
  const availableRooms = useMemo(() => {
    const assignedElsewhere = new Set(rooms.filter((room) => room.tenantId).map((room) => room._id));
    const currentRoomId = tenant?.room?._id;
    return rooms.filter((room) => {
      const isCurrentRoom = room._id === currentRoomId;
      const isFree = !assignedElsewhere.has(room._id) || isCurrentRoom;
      return isFree && (room.status !== "maintenance" || isCurrentRoom);
    });
  }, [rooms, tenant]);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", roomId: "", paymentMonth: currentMonth(), amountPaid: "0", paymentStatus: "unpaid" });
  const [error, setError] = useState("");
  const selectedRoom = availableRooms.find((room) => room._id === form.roomId);
  const monthlyRent = Number(selectedRoom?.monthlyRent) || 0;
  const amountPaid = Number(form.amountPaid) || 0;
  const amountDue = Math.max(monthlyRent - amountPaid, 0);

  useEffect(() => {
    if (tenant) {
      setForm({
        fullName: tenant.fullName,
        email: tenant.email,
        phone: tenant.phone,
        roomId: tenant.room?._id || "",
        paymentMonth: tenant.paymentMonth || currentMonth(),
        amountPaid: String(tenant.amountPaid || 0),
        paymentStatus: tenant.paymentStatus || "unpaid",
      });
      return;
    }
    setForm((current) => ({ ...current, roomId: availableRooms[0]?._id || "" }));
  }, [tenant, availableRooms]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === "roomId") {
        const nextRoom = availableRooms.find((room) => room._id === value);
        const nextRent = Number(nextRoom?.monthlyRent) || 0;
        const currentRent = Number(availableRooms.find((room) => room._id === current.roomId)?.monthlyRent) || 0;
        if (current.paymentStatus === "paid") next.amountPaid = String(nextRent);
        else next.amountPaid = String(Math.min(Number(current.amountPaid) || 0, nextRent));
        next.paymentStatus = statusFromAmount(Number(next.amountPaid), nextRent);
        if (!currentRent && nextRent) next.amountPaid = "0";
      }
      if (name === "amountPaid") {
        next.paymentStatus = statusFromAmount(Number(value) || 0, Number(availableRooms.find((room) => room._id === current.roomId)?.monthlyRent) || 0);
      }
      return next;
    });
  }

  function updatePaymentStatus(event) {
    const paymentStatus = event.target.value;
    setForm((current) => {
      const rent = Number(availableRooms.find((room) => room._id === current.roomId)?.monthlyRent) || 0;
      let nextAmount = Number(current.amountPaid) || 0;
      if (paymentStatus === "paid") nextAmount = rent;
      if (paymentStatus === "unpaid") nextAmount = 0;
      if (paymentStatus === "partial") nextAmount = Math.max(0, Math.min(rent - 1, Math.floor(rent / 2)));
      return { ...current, paymentStatus: statusFromAmount(nextAmount, rent), amountPaid: String(nextAmount) };
    });
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await onSave({
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        roomId: form.roomId,
        paymentMonth: form.paymentMonth,
        amountPaid: Number(form.amountPaid),
      });
    } catch (saveError) {
      setError(saveError.message);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="room-modal tenant-modal" role="dialog" aria-modal="true" aria-labelledby="tenant-modal-title">
        <div className="modal-heading">
          <div><span className="form-kicker">HỒ SƠ NGƯỜI THUÊ</span><h2 id="tenant-modal-title">{tenant ? "Chỉnh sửa người thuê" : "Thêm người thuê"}</h2><p>Người thuê đăng nhập bằng chính email được liên kết ở đây.</p></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Đóng"><Icon name="close" /></button>
        </div>

        <form className="room-form" onSubmit={submit}>
          <div className="form-grid">
            <label className="field-wide">Họ và tên
              <input name="fullName" value={form.fullName} onChange={updateField} minLength={2} maxLength={80} placeholder="Nguyễn Văn A" required autoFocus />
            </label>
            <label>Email đăng nhập
              <input name="email" type="email" value={form.email} onChange={updateField} maxLength={254} placeholder="nguoithue@gmail.com" required />
            </label>
            <label>Số điện thoại
              <input name="phone" type="tel" value={form.phone} onChange={updateField} minLength={8} maxLength={20} placeholder="09xx xxx xxx" required />
            </label>
            <label className="field-wide">Phòng trọ
              <select name="roomId" value={form.roomId} onChange={updateField} required>
                <option value="" disabled>Chọn phòng muốn gán</option>
                {availableRooms.map((room) => <option key={room._id} value={room._id}>Phòng {room.roomNumber} · Tầng {room.floor} · {new Intl.NumberFormat("vi-VN").format(room.monthlyRent)} ₫/tháng</option>)}
              </select>
            </label>
            <label>Kỳ thu tiền
              <input name="paymentMonth" type="month" value={form.paymentMonth} onChange={updateField} required />
            </label>
            <label>Trạng thái thanh toán
              <select name="paymentStatus" value={form.paymentStatus} onChange={updatePaymentStatus} disabled={!selectedRoom}>
                <option value="paid">Đã đóng đủ</option>
                <option value="unpaid">Chưa đóng</option>
                <option value="partial">Đóng một phần</option>
              </select>
            </label>
            <label className="field-wide">Số tiền đã thu (₫)
              <input name="amountPaid" type="number" inputMode="numeric" min="0" max={monthlyRent || undefined} step="1" value={form.amountPaid} onChange={updateField} required disabled={!selectedRoom} />
              <small className="field-hint">Tiền thuê tháng: {new Intl.NumberFormat("vi-VN").format(monthlyRent)} ₫ · Còn thiếu: {new Intl.NumberFormat("vi-VN").format(amountDue)} ₫</small>
            </label>
          </div>
          {selectedRoom && <div className={`tenant-payment-preview tenant-payment-${statusFromAmount(amountPaid, monthlyRent)}`}><span>Trạng thái kỳ này</span><strong>{statusLabels[statusFromAmount(amountPaid, monthlyRent)]}</strong></div>}
          {error && <p className="form-message" role="alert">{error}</p>}
          <div className="modal-actions"><button className="button-secondary" type="button" onClick={onClose}>Hủy</button><button className="button-primary" type="submit" disabled={saving || !selectedRoom}>{saving ? "Đang lưu…" : tenant ? "Lưu thay đổi" : "Thêm người thuê"}</button></div>
        </form>
      </section>
    </div>
  );
}
