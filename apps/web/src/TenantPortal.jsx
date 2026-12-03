import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";

function formatMoney(value) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatPaymentMonth(value) {
  if (!value) return "Kỳ hiện tại";
  const date = new Date(`${value}-01T00:00:00`);
  return new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(date);
}

const paymentLabels = {
  paid: "Đã đóng tiền trọ",
  unpaid: "Chưa đóng tiền trọ",
  partial: "Còn thiếu tiền trọ",
};

export default function TenantPortal() {
  const { user, logout, apiRequest } = useAuth();
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTenant = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest("/api/tenants/me");
      setTenant(result.tenant);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    loadTenant();
  }, [loadTenant]);

  const paymentStatus = tenant?.paymentStatus || "unpaid";

  return (
    <main className="tenant-portal">
      <header className="tenant-portal-header">
        <div className="restricted-brand"><span className="brand-icon"><Icon name="building" size={18} /></span><span>NhàTrọ<span className="brand-light">.app</span></span></div>
        <div className="tenant-portal-account"><span>{user?.fullName || user?.email}</span><button className="logout-button" type="button" onClick={logout} title="Đăng xuất" aria-label="Đăng xuất"><Icon name="logout" size={17} /></button></div>
      </header>

      <section className="tenant-portal-content">
        <div className="tenant-portal-heading"><span className="section-kicker">KHÔNG GIAN NGƯỜI THUÊ</span><h1>Thông tin thuê trọ</h1><p>Xem thông tin phòng và tình trạng tiền trọ do chủ nhà cập nhật.</p></div>

        {loading ? (
          <div className="tenant-portal-state"><span className="spinner" /> Đang tải thông tin của bạn…</div>
        ) : error ? (
          <div className="tenant-empty-card"><span className="tenant-state-icon warning"><Icon name="spark" size={22} /></span><strong>Chưa tải được thông tin</strong><p>{error}</p><button className="button-primary" type="button" onClick={loadTenant}>Thử lại</button></div>
        ) : !tenant ? (
          <div className="tenant-empty-card"><span className="tenant-state-icon"><Icon name="rooms" size={22} /></span><strong>Chưa có hồ sơ thuê trọ được liên kết</strong><p>Tài khoản của bạn đã đăng ký. Chủ nhà cần thêm hồ sơ với đúng email này và gán phòng trọ cho bạn.</p><div className="tenant-linked-email"><Icon name="people" size={16} /><span>{user?.email}</span></div><div className="tenant-empty-actions"><button className="button-secondary" type="button" onClick={loadTenant}>Tải lại thông tin</button><button className="button-secondary" type="button" onClick={logout}>Đăng xuất</button></div></div>
        ) : (
          <div className="tenant-info-grid">
            <article className="tenant-room-card">
              <div className="tenant-room-art"><Icon name="building" size={28} /><span>THÔNG TIN PHÒNG</span></div>
              <div className="tenant-room-content"><span className="section-kicker">PHÒNG TRỌ CỦA BẠN</span><h2>Phòng {tenant.room?.roomNumber || "Chưa xác định"}</h2><div className="tenant-room-meta"><span><Icon name="rooms" size={15} /> Tầng {tenant.room?.floor ?? "—"}</span><span><Icon name="dashboard" size={15} /> {tenant.room?.area ?? "—"} m²</span></div><div className="tenant-rent-line"><span>Tiền thuê mỗi tháng</span><strong>{formatMoney(tenant.monthlyRent)}</strong></div></div>
            </article>

            <article className={`tenant-payment-card tenant-payment-${paymentStatus}`}>
              <div className="tenant-payment-top"><span className="tenant-payment-symbol"><Icon name={paymentStatus === "paid" ? "check" : "receipt"} size={20} /></span><span>KỲ THANH TOÁN</span></div>
              <p>{formatPaymentMonth(tenant.paymentMonth)}</p>
              <strong>{paymentLabels[paymentStatus]}</strong>
              <div className="tenant-payment-amount"><span>{paymentStatus === "paid" ? "Đã thanh toán" : paymentStatus === "partial" ? "Số tiền còn thiếu" : "Chưa thanh toán"}</span><b>{formatMoney(paymentStatus === "paid" ? tenant.amountPaid : tenant.amountDue)}</b></div>
            </article>

            <article className="tenant-contact-card">
              <div className="tenant-card-heading"><span className="tenant-state-icon"><Icon name="people" size={19} /></span><div><span className="section-kicker">HỒ SƠ CỦA BẠN</span><h2>Thông tin người thuê</h2></div></div>
              <dl className="tenant-details-list"><div><dt>Họ và tên</dt><dd>{tenant.fullName}</dd></div><div><dt>Email đăng nhập</dt><dd>{tenant.email}</dd></div><div><dt>Số điện thoại</dt><dd>{tenant.phone}</dd></div></dl>
              <p className="tenant-readonly-note"><Icon name="lock" size={14} /> Thông tin và tình trạng thanh toán do chủ nhà quản lý.</p>
            </article>
          </div>
        )}
        <footer className="dashboard-footer">NhàTrọ.app <span>·</span> Thông tin được cập nhật bởi chủ nhà</footer>
      </section>
    </main>
  );
}
