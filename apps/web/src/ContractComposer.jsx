import { useEffect, useState } from "react";
import Icon from "./Icon";

function todayValue() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function money(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function initialTenantName(contract, user) {
  const name = String(contract?.tenant?.fullName || user?.fullName || "").trim();
  const email = String(contract?.tenant?.email || user?.email || "").trim();
  const emailAlias = email.split("@")[0] || "";
  return name && name.toLocaleLowerCase("vi") !== emailAlias.toLocaleLowerCase("vi") ? name : "";
}

function renewalStartDate(contract) {
  const today = todayValue();
  const endDate = new Date(contract?.terms?.endDate || "");
  if (Number.isNaN(endDate.getTime())) return today;
  endDate.setUTCHours(0, 0, 0, 0);
  endDate.setUTCDate(endDate.getUTCDate() + 1);
  const nextDay = endDate.toISOString().slice(0, 10);
  return nextDay > today ? nextDay : today;
}

export default function ContractComposer({ room, contract, role = "tenant", mode = "proposal", user, onClose, onSubmit, saving }) {
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    propertyAddress: contract?.propertyAddress || room?.propertyAddress || "",
    monthlyRent: String(contract?.terms?.monthlyRent ?? room?.monthlyRent ?? ""),
    depositMonths: String(contract?.terms?.depositMonths ?? 1),
    durationMonths: String(contract?.terms?.durationMonths ?? 12),
    startDate: mode === "renewal" ? renewalStartDate(contract) : contract?.terms?.startDate?.slice(0, 10) || todayValue(),
    paymentDueDay: String(contract?.terms?.paymentDueDay ?? 5),
    paymentMethod: contract?.terms?.paymentMethod || "Chuyển khoản",
    electricityPrice: String(contract?.terms?.electricityPrice ?? 3500),
    waterPrice: String(contract?.terms?.waterPrice ?? 15000),
    internetPrice: String(contract?.terms?.internetPrice ?? 100000),
    additionalTerms: contract?.terms?.additionalTerms || "",
    fullName: role === "tenant" ? initialTenantName(contract, user) : "",
    phone: role === "owner" ? contract?.owner?.phone || "" : contract?.tenant?.phone || "",
    identityNumber: contract?.tenant?.identityNumber || "",
    address: role === "owner" ? contract?.owner?.address || "" : contract?.tenant?.address || "",
  });

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose, saving]);

  function change(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      const payload = {
        terms: {
          monthlyRent: Number(form.monthlyRent),
          depositMonths: Number(form.depositMonths),
          durationMonths: Number(form.durationMonths),
          startDate: form.startDate,
          paymentDueDay: Number(form.paymentDueDay),
          paymentMethod: form.paymentMethod,
          electricityPrice: Number(form.electricityPrice),
          waterPrice: Number(form.waterPrice),
          internetPrice: Number(form.internetPrice),
          additionalTerms: form.additionalTerms.trim(),
        },
      };
      if (role === "owner") {
        payload.ownerPhone = form.phone.trim();
        payload.ownerAddress = form.address.trim();
      }
      else payload.tenant = { fullName: form.fullName.trim(), phone: form.phone.trim(), identityNumber: form.identityNumber.trim(), address: form.address.trim() };
      await onSubmit(payload);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  const depositAmount = (Number(form.monthlyRent) || 0) * (Number(form.depositMonths) || 0);
  const roomLabel = room?.roomNumber || contract?.roomSnapshot?.roomNumber || "—";
  const renterName = role === "tenant" ? form.fullName || "Chưa nhập họ tên" : contract?.tenant?.fullName || "Người thuê";
  const renterEmail = contract?.tenant?.email || user?.email || "";
  const landlordName = contract?.owner?.fullName || "Chủ trọ";
  const landlordEmail = contract?.owner?.email || "";

  return (
    <div className="modal-backdrop contract-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}>
      <section className="room-modal contract-composer" role="dialog" aria-modal="true" aria-labelledby="contract-composer-title">
        <div className="modal-heading">
          <div>
            <span className="form-kicker">HỢP ĐỒNG THUÊ NHÀ · {mode === "renewal" ? "ĐỀ NGHỊ GIA HẠN" : "DỰ THẢO"}</span>
            <h2 id="contract-composer-title">{mode === "renewal" ? "Đề nghị gia hạn hợp đồng" : role === "owner" ? "Gửi điều khoản đã điều chỉnh" : contract ? "Đề xuất điều khoản mới" : `Đề nghị thuê phòng ${roomLabel}`}</h2>
            <p>Hai bên có thể thương lượng trước khi xác nhận phiên bản cuối.</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Đóng" disabled={saving}><Icon name="close" /></button>
        </div>

        <form className="room-form contract-form" onSubmit={submit}>
          <div className="contract-parties-preview">
            <div><span>BÊN CHO THUÊ</span><strong>{landlordName}</strong><small>{landlordEmail}</small></div>
            <i><Icon name="arrow" size={16} /></i>
            <div><span>BÊN THUÊ</span><strong>{renterName}</strong><small>{renterEmail}</small></div>
          </div>

          <div className="contract-room-summary"><span className="contract-room-icon"><Icon name="rooms" size={17} /></span><div><small>PHÒNG ĐANG THỎA THUẬN</small><strong>Phòng {roomLabel}</strong><span className="contract-room-address">{form.propertyAddress || "Chủ trọ chưa cập nhật địa chỉ"}</span></div><b>{room?.area ?? contract?.roomSnapshot?.area ?? "—"} m²</b></div>

          <div className="contract-form-section"><span className="contract-section-number">01</span><div className="contract-section-title"><strong>Thông tin liên hệ hai bên</strong><small>Địa chỉ nhà trọ do chủ trọ quản lý</small></div></div>
          <div className="form-grid">
            {role === "tenant" && <label className="field-wide">Họ và tên ghi trên hợp đồng
              <input name="fullName" value={form.fullName} onChange={change} minLength={2} maxLength={80} placeholder="Nhập họ tên theo giấy tờ" required />
              <small className="field-hint">Kiểm tra đúng họ tên trước khi gửi hoặc xác nhận thỏa thuận.</small>
            </label>}
            <label>Số điện thoại {role === "owner" ? "chủ trọ" : "người thuê"}
              <input name="phone" type="tel" value={form.phone} onChange={change} minLength={8} maxLength={20} placeholder="09xx xxx xxx" required />
            </label>
            {role === "tenant" && <label>Số CCCD / hộ chiếu <span className="optional-label">Tùy chọn</span>
              <input name="identityNumber" value={form.identityNumber} onChange={change} maxLength={30} placeholder="Chỉ nhập nếu cần ghi vào hợp đồng" />
            </label>}
            <label className="field-wide">{role === "owner" ? "Địa chỉ liên hệ chủ trọ" : "Địa chỉ thường trú người thuê"}
              <input name="address" value={form.address} onChange={change} minLength={5} maxLength={250} placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố" required />
            </label>
          </div>

          <div className="contract-form-section"><span className="contract-section-number">02</span><div className="contract-section-title"><strong>Giá thuê và thời hạn</strong><small>Điều khoản này sẽ được lưu theo phiên bản</small></div></div>
          <div className="form-grid">
            <label>Tiền thuê mỗi tháng (₫)
              <input name="monthlyRent" type="number" min="1" max="1000000000" step="1" value={form.monthlyRent} onChange={change} required />
            </label>
            <label>Tiền cọc
              <select name="depositMonths" value={form.depositMonths} onChange={change}><option value="0">Không đặt cọc</option><option value="1">1 tháng</option><option value="2">2 tháng</option><option value="3">3 tháng</option></select>
            </label>
            <div className="contract-deposit-preview field-wide"><span>Tiền cọc theo điều khoản hiện tại</span><strong>{money(depositAmount)}</strong></div>
            <label>Thời hạn hợp đồng
              <select name="durationMonths" value={form.durationMonths} onChange={change}><option value="1">1 tháng</option><option value="3">3 tháng</option><option value="6">6 tháng</option><option value="12">12 tháng</option><option value="24">24 tháng</option></select>
            </label>
            <label>Ngày bắt đầu
              <input name="startDate" type="date" min={todayValue()} value={form.startDate} onChange={change} required />
            </label>
            <label className="field-wide">Hạn đóng tiền hằng tháng
              <select name="paymentDueDay" value={form.paymentDueDay} onChange={change}>{Array.from({ length: 28 }, (_, index) => <option value={index + 1} key={index + 1}>Ngày {index + 1} hằng tháng</option>)}</select>
            </label>
            <label className="field-wide">Phương thức thanh toán
              <select name="paymentMethod" value={form.paymentMethod} onChange={change}><option value="Chuyển khoản">Chuyển khoản</option><option value="Tiền mặt">Tiền mặt, có biên nhận</option></select>
            </label>
          </div>

          <div className="contract-form-section"><span className="contract-section-number">03</span><div className="contract-section-title"><strong>Chi phí và thỏa thuận khác</strong><small>Đơn giá ví dụ, hai bên có thể điều chỉnh</small></div></div>
          <div className="form-grid">
            <label>Điện (₫/kWh)
              <input name="electricityPrice" type="number" min="0" max="10000000" step="1" value={form.electricityPrice} onChange={change} required />
            </label>
            <label>Nước (₫/m³)
              <input name="waterPrice" type="number" min="0" max="10000000" step="1" value={form.waterPrice} onChange={change} required />
            </label>
            <label className="field-wide">Internet (₫/tháng)
              <input name="internetPrice" type="number" min="0" max="10000000" step="1" value={form.internetPrice} onChange={change} required />
            </label>
            <label className="field-wide">Điều khoản bổ sung <span className="optional-label">Không bắt buộc</span>
              <textarea name="additionalTerms" value={form.additionalTerms} onChange={change} maxLength={1000} rows={3} placeholder="Ví dụ: quy định vật nuôi, chỗ để xe, tài sản bàn giao…" />
            </label>
          </div>

          <div className="contract-template-note"><Icon name="file" size={16} /><p><strong>Mẫu tham khảo cho đồ án.</strong> Trước khi dùng cho giao dịch thực tế, hai bên cần kiểm tra giấy tờ, địa chỉ, nội dung và phương thức xác nhận phù hợp.</p></div>
          {error && <p className="form-message" role="alert">{error}</p>}
          <div className="modal-actions">
            <button className="button-secondary" type="button" onClick={onClose} disabled={saving}>Để sau</button>
            <button className="button-primary" type="submit" disabled={saving}><Icon name="file" size={16} />{saving ? "Đang lưu…" : role === "owner" ? "Gửi người thuê duyệt" : contract ? "Gửi lại chủ trọ" : "Gửi đề nghị thuê"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
