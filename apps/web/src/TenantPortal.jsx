import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";
import ContractComposer from "./ContractComposer";
import ContractDocument from "./ContractDocument";
import { useBillingStore } from "./billingStore";

function money(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(value) || 0);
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

const contractStatuses = {
  pending_owner: { label: "Chờ chủ trọ duyệt", style: "pending" },
  pending_tenant: { label: "Chờ bạn xác nhận", style: "waiting" },
  signed: { label: "Hai bên đã xác nhận", style: "signed" },
  rejected: { label: "Đã từ chối", style: "closed" },
  cancelled: { label: "Đã hủy", style: "closed" },
};

const utilityPaymentLabels = { paid: "Đã thanh toán", unpaid: "Chưa thanh toán", partial: "Còn thiếu" };

function formatBillMonth(value) {
  if (!value) return "Kỳ hóa đơn";
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

function formatBillDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function RoomPhoto({ room }) {
  const [failed, setFailed] = useState(false);
  return <div className="rental-room-photo">
    {room.imageUrl && !failed ? <img src={room.imageUrl} alt={`Ảnh minh họa phòng ${room.roomNumber}`} loading="lazy" onError={() => setFailed(true)} /> : <div className="rental-room-placeholder"><Icon name="building" size={34} /><span>Ảnh phòng</span></div>}
    <span className="rental-photo-badge">ẢNH MINH HỌA</span>
  </div>;
}

export default function TenantPortal({ view = "rooms" }) {
  const { user, logout, apiRequest } = useAuth();
  const navigate = useNavigate();
  const bills = useBillingStore((state) => state.tenantBills);
  const setTenantBills = useBillingStore((state) => state.setTenantBills);
  const [tenant, setTenant] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [paymentSummary, setPaymentSummary] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [transactionReference, setTransactionReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeTab = view;
  const setActiveTab = (tab) => navigate(`/tenant/${tab}`);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [editingContract, setEditingContract] = useState(null);
  const [renewingContract, setRenewingContract] = useState(null);
  const [acceptedIds, setAcceptedIds] = useState({});

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError("");
    const [roomResult, contractResult, tenantResult, billResult, paymentResult] = await Promise.allSettled([
      apiRequest("/api/rooms/available"),
      apiRequest("/api/contracts"),
      apiRequest("/api/tenants/me"),
      apiRequest("/api/bills/my"),
      apiRequest("/api/payments/my"),
    ]);
    if (roomResult.status === "fulfilled") setRooms(roomResult.value.rooms || []);
    if (contractResult.status === "fulfilled") setContracts(contractResult.value.contracts || []);
    if (tenantResult.status === "fulfilled") setTenant(tenantResult.value.tenant);
    if (billResult.status === "fulfilled") setTenantBills(billResult.value.bills || []);
    if (paymentResult.status === "fulfilled") setPaymentSummary(paymentResult.value.summary || null);
    const failed = [roomResult, contractResult, tenantResult, billResult, paymentResult].find((result) => result.status === "rejected");
    if (failed) setError(failed.reason?.message || "Chưa tải được dữ liệu.");
    setLoading(false);
  }, [apiRequest, setTenantBills]);

  useEffect(() => { loadPortal(); }, [loadPortal]);

  async function sendContractRequest(room, payload) {
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest("/api/contracts", { method: "POST", body: { ...payload, roomId: room._id } });
      setContracts((current) => [result.contract, ...current]);
      setRooms((current) => current.filter((item) => item._id !== room._id));
      setSelectedRoom(null);
      setActiveTab("contracts");
      setNotice(`Đã gửi đề nghị thuê phòng ${room.roomNumber} cho chủ trọ.`);
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setSaving(false);
    }
  }

  async function contractAction(contract, action, body = {}) {
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest(`/api/contracts/${contract._id}/${action}`, { method: "POST", body });
      setContracts((current) => current.map((item) => item._id === result.contract._id ? result.contract : item));
      setAcceptedIds((current) => ({ ...current, [contract._id]: false }));
      setEditingContract(null);
      if (action === "accept") {
        setNotice("Hai bên đã xác nhận. Hợp đồng và thông tin phòng thuê đã được lưu.");
        await loadPortal();
      } else if (action === "counter") {
        setNotice("Đã gửi lại điều khoản đề xuất cho chủ trọ.");
      } else {
        setNotice("Đã rút đề nghị thuê.");
        await loadPortal();
      }
    } catch (actionError) {
      setError(actionError.message);
      throw actionError;
    } finally {
      setSaving(false);
    }
  }

  async function submitCounter(payload) {
    await contractAction(editingContract, "counter", payload);
  }

  async function sendRenewalRequest(contract, payload) {
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest(`/api/contracts/${contract._id}/renewal`, { method: "POST", body: payload });
      setContracts((current) => [result.contract, ...current]);
      setRenewingContract(null);
      setNotice(`Đã gửi yêu cầu gia hạn phòng ${contract.roomSnapshot?.roomNumber || ""} cho chủ trọ.`);
    } catch (requestError) {
      setError(requestError.message || "Chưa gửi được yêu cầu gia hạn.");
      throw requestError;
    } finally {
      setSaving(false);
    }
  }

  async function submitPaymentRequest(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest("/api/payments/my", {
        method: "POST",
        body: {
          billingMonth: paymentSummary?.billingMonth,
          method: paymentMethod,
          transactionReference: transactionReference.trim(),
        },
      });
      setPaymentSummary(result.summary || null);
      setTransactionReference("");
      setNotice(result.message || "Đã gửi xác nhận thanh toán cho chủ trọ.");
    } catch (requestError) {
      setError(requestError.message || "Chưa gửi được xác nhận thanh toán.");
    } finally {
      setSaving(false);
    }
  }

  const paymentStatus = tenant?.paymentStatus || "unpaid";
  const name = user?.fullName || user?.email || "Người thuê";
  const portalTitle = activeTab === "rooms" ? "Chọn nơi ở phù hợp" : "Không gian thuê của bạn";
  const portalDescription = activeTab === "rooms"
    ? "Xem phòng còn trống, thống nhất điều khoản và theo dõi hồ sơ thuê của bạn."
    : "Theo dõi phòng, hợp đồng và hóa đơn được chủ trọ chia sẻ với bạn.";

  return (
    <main className="tenant-portal">
      <header className="tenant-portal-header">
        <div className="restricted-brand"><span className="brand-icon"><Icon name="building" size={18} /></span><span>NhàTrọ<span className="brand-light">.app</span></span></div>
        <div className="tenant-portal-account"><span>{name}</span><button className="logout-button" type="button" onClick={logout} title="Đăng xuất" aria-label="Đăng xuất"><Icon name="logout" size={17} /></button></div>
      </header>

      <section className="tenant-portal-content">
        <div className="tenant-portal-heading"><span className="section-kicker">KHÔNG GIAN NGƯỜI THUÊ</span><h1>{portalTitle}</h1><p>{portalDescription}</p></div>
        <nav className="tenant-portal-tabs" aria-label="Các mục người thuê">
          <button className={activeTab === "rooms" ? "selected" : ""} type="button" onClick={() => setActiveTab("rooms")} aria-current={activeTab === "rooms" ? "page" : undefined}><Icon name="rooms" size={16} /> Phòng đang trống <span>{rooms.length}</span></button>
          <button className={activeTab === "contracts" ? "selected" : ""} type="button" onClick={() => setActiveTab("contracts")} aria-current={activeTab === "contracts" ? "page" : undefined}><Icon name="file" size={16} /> Hợp đồng <span>{contracts.length}</span></button>
          <button className={activeTab === "bills" ? "selected" : ""} type="button" onClick={() => setActiveTab("bills")} aria-current={activeTab === "bills" ? "page" : undefined}><Icon name="receipt" size={16} /> Hóa đơn <span>{bills.length}</span></button>
          <button className={activeTab === "profile" ? "selected" : ""} type="button" onClick={() => setActiveTab("profile")} aria-current={activeTab === "profile" ? "page" : undefined}><Icon name="people" size={16} /> Hồ sơ thuê</button>
        </nav>

        {error && <div className="notice error-notice tenant-portal-notice"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng thông báo"><Icon name="close" size={16} /></button></div>}
        {notice && <div className="notice success-notice tenant-portal-notice"><Icon name="check" size={16} /><span>{notice}</span></div>}

        {loading ? <div className="tenant-portal-state"><span className="spinner" /> Đang tải thông tin…</div> : <>
          {activeTab === "rooms" && <section className="rental-catalog">
            <div className="rental-catalog-heading"><div><span className="section-kicker">PHÒNG CÒN TRỐNG</span><h2>Không gian dành cho bạn</h2><p>Gửi đề nghị để chủ trọ xem xét; phòng được giữ trong lúc hai bên thống nhất.</p></div><button className="button-secondary" type="button" onClick={loadPortal}><Icon name="arrow" size={15} /> Làm mới</button></div>
            {rooms.length === 0 ? <div className="tenant-empty-card"><span className="tenant-state-icon"><Icon name="rooms" size={22} /></span><strong>Hiện chưa có phòng trống</strong><p>Phòng mới sẽ xuất hiện tại đây khi chủ trọ đăng tin.</p><button className="button-secondary" type="button" onClick={loadPortal}>Tải lại danh sách</button></div> : <div className="rental-room-grid">
              {rooms.map((room) => <article className="rental-room-card" key={room._id}>
                <RoomPhoto room={room} />
                <div className="rental-room-info"><div className="rental-room-title"><div><span>PHÒNG {room.roomNumber}</span><h3>{room.area} m² · Tầng {room.floor}</h3></div><span className="rental-available"><i /> Còn trống</span></div>
                  <div className={room.propertyAddress ? "rental-room-address" : "rental-room-address missing"}><Icon name="building" size={14} /><span>{room.propertyAddress || "Chủ trọ chưa cập nhật địa chỉ. Cần bổ sung trước khi gửi đề nghị thuê."}</span></div>
                  <p>{room.description || room.note || "Không gian gọn gàng, phù hợp cho nhu cầu sinh hoạt hằng ngày."}</p>
                  {room.amenities?.length > 0 && <div className="rental-amenities">{room.amenities.map((item) => <span key={item}>{item}</span>)}</div>}
                  <div className="rental-room-bottom"><div><small>GIÁ THUÊ / THÁNG</small><strong>{money(room.monthlyRent)}</strong></div><button className="button-primary" type="button" onClick={() => setSelectedRoom(room)} disabled={!room.propertyAddress}>Chọn phòng <Icon name="arrow" size={15} /></button></div>
                </div>
                {room.imageSource && <a className="rental-image-source" href={room.imageSource} target="_blank" rel="noreferrer">Nguồn ảnh</a>}
              </article>)}
            </div>}
            <p className="rental-photo-disclaimer"><Icon name="spark" size={14} /> Ảnh trên danh sách là ảnh minh họa; vui lòng xem phòng thực tế trước khi ký kết.</p>
          </section>}

          {activeTab === "contracts" && <section className="tenant-contracts">
            <div className="rental-catalog-heading"><div><span className="section-kicker">THỎA THUẬN CỦA BẠN</span><h2>Hợp đồng và đề nghị thuê</h2><p>Đọc kỹ thông tin phòng, khoản tiền, thời hạn và trạng thái xác nhận.</p></div></div>
            {contracts.length === 0 ? <div className="tenant-empty-card"><span className="tenant-state-icon"><Icon name="file" size={22} /></span><strong>Bạn chưa có đề nghị thuê</strong><p>Chọn một phòng đang trống để bắt đầu soạn dự thảo.</p><button className="button-primary" type="button" onClick={() => setActiveTab("rooms")}>Xem phòng đang trống</button></div> : <div className="contract-list tenant-contract-list">
              {contracts.map((contract) => {
                const state = contractStatuses[contract.status] || contractStatuses.pending_owner;
                const isRenewal = Boolean(contract.renewalOf);
                const hasPendingRenewal = contracts.some((item) => String(item.renewalOf || "") === String(contract._id)
                  && ["pending_owner", "pending_tenant"].includes(item.status));
                return <article className="contract-card" key={contract._id}>
                  <header className="contract-card-head"><div className="contract-card-room"><span className="contract-room-icon"><Icon name="rooms" size={17} /></span><div><small>{isRenewal ? "YÊU CẦU GIA HẠN" : `PHÒNG ${contract.roomSnapshot?.roomNumber || "—"}`}</small><strong>{contract.owner?.fullName || "Chủ trọ"}</strong><span>{contract.owner?.email}</span></div></div><div className="contract-card-state"><span className={`contract-status contract-status-${state.style}`}><i />{state.label}</span><small>Thời hạn {contract.terms?.durationMonths} tháng</small></div></header>
                  <div className="contract-card-summary"><div><span>Tiền thuê</span><strong>{money(contract.terms?.monthlyRent)}<small> / tháng</small></strong></div><div><span>Tiền cọc</span><strong>{money(contract.terms?.depositAmount)}</strong></div><div><span>Bắt đầu</span><strong>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(contract.terms?.startDate))}</strong></div><div><span>Địa chỉ</span><strong className="contract-address-value">{contract.propertyAddress}</strong></div></div>
                  {contract.status === "pending_owner" && <div className="contract-waiting-note"><Icon name="bell" size={15} /> {isRenewal ? "Yêu cầu gia hạn đã gửi. Chủ trọ sẽ xem xét thời hạn và điều khoản mới." : "Đề nghị đã gửi. Bạn sẽ thấy phản hồi của chủ trọ tại đây."}</div>}
                  {contract.status === "pending_tenant" && <div className="tenant-sign-box"><label><input type="checkbox" checked={Boolean(acceptedIds[contract._id])} onChange={(event) => setAcceptedIds((current) => ({ ...current, [contract._id]: event.target.checked }))} />Tôi đã đọc phòng thuê, giá, tiền cọc, thời hạn, chi phí dịch vụ và đồng ý với phiên bản dự thảo này.</label><div><button className="button-secondary" type="button" onClick={() => setEditingContract(contract)} disabled={saving}>Đề xuất chỉnh sửa</button><button className="button-primary" type="button" disabled={saving || !acceptedIds[contract._id]} onClick={() => contractAction(contract, "accept")}><Icon name="check" size={15} />Xác nhận và hoàn tất</button></div></div>}
                  {contract.status === "pending_owner" && <div className="tenant-contract-actions"><button className="button-secondary" type="button" onClick={() => { if (window.confirm(isRenewal ? "Rút yêu cầu gia hạn này? Hợp đồng hiện tại vẫn được giữ nguyên." : "Rút đề nghị thuê phòng này?")) contractAction(contract, "cancel"); }} disabled={saving}>Rút {isRenewal ? "yêu cầu gia hạn" : "đề nghị"}</button></div>}
                  {contract.status === "signed" && <div className="tenant-renewal-bar"><div className="contract-waiting-note contract-signed-note"><Icon name="check" size={15} /> Hợp đồng đã được xác nhận. Bạn có thể gửi yêu cầu gia hạn cho chủ trọ.</div>{!hasPendingRenewal && <button className="button-secondary" type="button" onClick={() => setRenewingContract(contract)} disabled={saving}><Icon name="file" size={15} /> Yêu cầu gia hạn</button>}</div>}
                  {isRenewal && contract.status === "pending_tenant" && <div className="contract-waiting-note contract-signed-note"><Icon name="bell" size={15} /> Chủ trọ đã phản hồi. Hãy đọc kỹ ngày bắt đầu, giá thuê và chi phí trước khi xác nhận gia hạn.</div>}
                  {contract.status === "rejected" && <div className="contract-closed-note">{isRenewal ? "Chủ trọ đã từ chối gia hạn; hợp đồng hiện tại vẫn được giữ nguyên." : "Chủ trọ đã từ chối đề nghị này. Bạn có thể chọn một phòng khác nếu còn trống."}</div>}
                  {contract.status === "cancelled" && <div className="contract-closed-note">{isRenewal ? "Yêu cầu gia hạn đã được rút." : "Đề nghị thuê đã được hủy."}</div>}
                  <details className="contract-document-details" open={contract.status === "pending_tenant"}><summary><Icon name="file" size={15} /> Đọc toàn bộ dự thảo hợp đồng <span>{contract.history?.length || 0} thao tác</span></summary><ContractDocument contract={contract} /></details>
                </article>;
              })}
            </div>}
            <div className="contract-legal-note"><strong>Lưu ý:</strong> Đây là mẫu tham khảo cho đồ án; trước giao dịch thực tế, hai bên cần kiểm tra giấy tờ và nội dung hợp đồng.</div>
          </section>}

          {activeTab === "bills" && <section className="tenant-bills-section">
            <div className="rental-catalog-heading"><div><span className="section-kicker">ĐIỆN, NƯỚC VÀ DỊCH VỤ</span><h2>Hóa đơn của bạn</h2><p>Thông tin được chủ trọ lập và quản lý. Bạn có thể xem số sử dụng, khoản đã thu và số tiền còn lại.</p></div><button className="button-secondary" type="button" onClick={loadPortal}><Icon name="arrow" size={15} /> Làm mới</button></div>
            {paymentSummary?.tenant ? <section className="tenant-payment-request">
              <header className="tenant-payment-request-head"><div><span className="section-kicker">THANH TOÁN THÁNG {paymentSummary.billingMonth}</span><h3>Khoản cần thanh toán</h3><p>Tiền thuê còn thiếu cộng với hóa đơn điện nước, dịch vụ còn thiếu của kỳ này.</p></div><span className="tenant-payment-total">{money(paymentSummary.totalDue)}</span></header>
              <div className="tenant-payment-breakdown"><div><span>Tiền phòng còn thiếu</span><strong>{money(paymentSummary.rentDue)}</strong></div><div><span>Điện, nước và dịch vụ còn thiếu</span><strong>{money(paymentSummary.utilityDue)}</strong></div></div>
              {!paymentSummary.utilityBill && <p className="tenant-payment-hint"><Icon name="bell" size={14} /> Chủ trọ chưa lập hóa đơn điện nước kỳ này; khoản này sẽ được cộng vào tổng khi hóa đơn có sẵn.</p>}
              {paymentSummary.latestPayment?.status === "pending" && <div className="tenant-payment-result pending"><Icon name="bell" size={15} /><span>Bạn đã gửi xác nhận bằng {paymentSummary.latestPayment.methodLabel?.toLowerCase() || "phương thức đã chọn"}. Đang chờ chủ trọ kiểm tra.</span></div>}
              {paymentSummary.latestPayment?.status === "confirmed" && paymentSummary.totalDue === 0 && <div className="tenant-payment-result confirmed"><Icon name="check" size={15} /><span>Chủ trọ đã xác nhận khoản thanh toán tháng này.</span></div>}
              {paymentSummary.latestPayment?.status === "rejected" && <div className="tenant-payment-result rejected"><Icon name="bell" size={15} /><span>Chủ trọ chưa xác nhận: {paymentSummary.latestPayment.resolutionNote}</span></div>}
              {paymentSummary.totalDue > 0 && paymentSummary.latestPayment?.status !== "pending" ? <form className="tenant-payment-form" onSubmit={submitPaymentRequest}>
                <span className="tenant-payment-form-label">Chọn phương thức thanh toán</span>
                <div className="tenant-payment-methods"><button className={paymentMethod === "bank_transfer" ? "selected" : ""} type="button" onClick={() => setPaymentMethod("bank_transfer")}><Icon name="receipt" size={17} /><span><strong>Chuyển khoản</strong><small>Quét mã QR hoặc nhập thông tin tài khoản</small></span></button><button className={paymentMethod === "cash" ? "selected" : ""} type="button" onClick={() => setPaymentMethod("cash")}><Icon name="cash" size={17} /><span><strong>Tiền mặt</strong><small>Chủ trọ xác nhận sau khi nhận tiền</small></span></button></div>
                {paymentMethod === "bank_transfer" && <div className="tenant-bank-transfer"><img src="/images/owner-bank-qr.jpg" alt="Mã QR nhận tiền thuê nhà của chủ trọ" /><div className="tenant-bank-details"><span className="section-kicker">THÔNG TIN NHẬN TIỀN</span><strong>MB Bank</strong><div><span>Chủ tài khoản</span><b>HOANG TUAN HUY</b></div><div><span>Số tài khoản</span><b>99903422042007</b></div><p>Chuyển đúng tổng số tiền <strong>{money(paymentSummary.totalDue)}</strong>. Sau khi chuyển khoản, bạn có thể nhập mã giao dịch để chủ trọ đối soát nhanh hơn.</p><label>Mã giao dịch (nếu có)<input value={transactionReference} onChange={(event) => setTransactionReference(event.target.value)} maxLength={120} placeholder="Ví dụ: FT123456789" /></label></div></div>}
                <button className="button-primary tenant-payment-submit" type="submit" disabled={saving}>{saving ? "Đang gửi…" : paymentMethod === "cash" ? "Báo đã thanh toán tiền mặt" : "Báo đã chuyển khoản"}<Icon name="arrow" size={15} /></button>
                <p className="tenant-payment-hint"><Icon name="lock" size={14} /> Trạng thái chỉ được cập nhật sau khi chủ trọ xác nhận đã nhận tiền.</p>
              </form> : paymentSummary.totalDue === 0 && paymentSummary.latestPayment?.status !== "confirmed" && <div className="tenant-payment-result confirmed"><Icon name="check" size={15} /><span>Kỳ này không còn khoản phải thanh toán.</span></div>}
            </section> : <div className="tenant-empty-card tenant-payment-unlinked"><span className="tenant-state-icon"><Icon name="receipt" size={22} /></span><strong>Chưa có khoản thanh toán gắn với tài khoản</strong><p>Sau khi chủ trọ liên kết hồ sơ thuê với hợp đồng của bạn, tổng tiền tháng sẽ hiển thị tại đây.</p></div>}
            {bills.length === 0 ? <div className="tenant-empty-card"><span className="tenant-state-icon"><Icon name="receipt" size={22} /></span><strong>Chưa có hóa đơn điện nước</strong><p>Khi chủ trọ lập hóa đơn cho phòng của bạn, hóa đơn sẽ xuất hiện tại đây.</p><button className="button-secondary" type="button" onClick={loadPortal}>Kiểm tra hóa đơn</button></div> : <div className="tenant-bill-list">
              {bills.map((bill) => <article className="tenant-bill-card" key={bill._id}>
                <header className="tenant-bill-header"><div><span className="section-kicker">{bill.invoiceNumber}</span><h3>{formatBillMonth(bill.billingMonth)}</h3><p>Phòng {bill.room?.roomNumber || tenant?.room?.roomNumber || "—"} · Hạn thanh toán {formatBillDate(bill.dueDate)}</p></div><span className={`bill-status bill-status-${bill.paymentStatus}`}><i />{utilityPaymentLabels[bill.paymentStatus] || "Chưa thanh toán"}</span></header>
                <div className="tenant-bill-lines">
                  <div><span>Điện · {bill.electricityUsage} kWh × {money(bill.electricityUnitPrice)}</span><strong>{money(bill.electricityUsage * bill.electricityUnitPrice)}</strong></div>
                  <div><span>Nước · {bill.waterUsage} m³ × {money(bill.waterUnitPrice)}</span><strong>{money(bill.waterUsage * bill.waterUnitPrice)}</strong></div>
                  <div><span>Internet</span><strong>{money(bill.internetAmount)}</strong></div>
                  {bill.otherAmount > 0 && <div><span>{bill.otherDescription || "Khoản thu khác"}</span><strong>{money(bill.otherAmount)}</strong></div>}
                </div>
                {bill.note && <p className="tenant-bill-note"><Icon name="file" size={14} />{bill.note}</p>}
                <footer className="tenant-bill-total"><div><span>Tổng hóa đơn</span><strong>{money(bill.totalAmount)}</strong></div><div><span>Đã thanh toán</span><strong>{money(bill.amountPaid)}</strong></div><div className={bill.amountDue > 0 ? "bill-remaining" : "bill-settled"}><span>{bill.amountDue > 0 ? "Còn phải thanh toán" : "Trạng thái"}</span><strong>{bill.amountDue > 0 ? money(bill.amountDue) : "Đã hoàn tất"}</strong></div></footer>
              </article>)}
            </div>}
            <p className="tenant-readonly-note"><Icon name="lock" size={14} /> Chỉ chủ trọ có quyền lập hóa đơn và cập nhật tiền đã thu.</p>
          </section>}

          {activeTab === "profile" && (tenant ? <div className="tenant-info-grid">
            <article className="tenant-room-card"><div className="tenant-room-art"><Icon name="building" size={28} /><span>THÔNG TIN PHÒNG</span></div><div className="tenant-room-content"><span className="section-kicker">PHÒNG TRỌ CỦA BẠN</span><h2>Phòng {tenant.room?.roomNumber || "Chưa xác định"}</h2><div className="tenant-room-meta"><span><Icon name="rooms" size={15} /> Tầng {tenant.room?.floor ?? "—"}</span><span><Icon name="dashboard" size={15} /> {tenant.room?.area ?? "—"} m²</span></div><div className="tenant-rent-line"><span>Tiền thuê mỗi tháng</span><strong>{money(tenant.monthlyRent)}</strong></div></div></article>
            <article className={`tenant-payment-card tenant-payment-${paymentStatus}`}><div className="tenant-payment-top"><span className="tenant-payment-symbol"><Icon name={paymentStatus === "paid" ? "check" : "receipt"} size={20} /></span><span>KỲ THANH TOÁN</span></div><p>{formatPaymentMonth(tenant.paymentMonth)}</p><strong>{paymentLabels[paymentStatus]}</strong><div className="tenant-payment-amount"><span>{paymentStatus === "paid" ? "Đã thanh toán" : paymentStatus === "partial" ? "Số tiền còn thiếu" : "Chưa thanh toán"}</span><b>{money(paymentStatus === "paid" ? tenant.amountPaid : tenant.amountDue)}</b></div></article>
            <article className="tenant-contact-card"><div className="tenant-card-heading"><span className="tenant-state-icon"><Icon name="people" size={19} /></span><div><span className="section-kicker">HỒ SƠ CỦA BẠN</span><h2>Thông tin người thuê</h2></div></div><dl className="tenant-details-list"><div><dt>Họ và tên</dt><dd>{tenant.fullName}</dd></div><div><dt>Email đăng nhập</dt><dd>{tenant.email}</dd></div><div><dt>Số điện thoại</dt><dd>{tenant.phone}</dd></div></dl><p className="tenant-readonly-note"><Icon name="lock" size={14} /> Thông tin và tình trạng thanh toán do chủ trọ quản lý.</p></article>
          </div> : <div className="tenant-empty-card"><span className="tenant-state-icon"><Icon name="people" size={22} /></span><strong>Chưa có hồ sơ thuê được liên kết</strong><p>Bạn vẫn có thể xem phòng và gửi đề nghị thuê. Sau khi hai bên xác nhận hợp đồng, hồ sơ người thuê sẽ được tạo tự động.</p><div className="tenant-linked-email"><Icon name="people" size={16} /><span>{user?.email}</span></div><button className="button-primary" type="button" onClick={() => setActiveTab("rooms")}>Xem phòng đang trống</button></div>)}
        </>}

        <footer className="dashboard-footer">NhàTrọ.app <span>·</span> Thông tin riêng tư chỉ hiển thị cho người thuê và chủ trọ liên quan</footer>
      </section>
      {selectedRoom && <ContractComposer room={selectedRoom} role="tenant" user={user} onClose={() => setSelectedRoom(null)} onSubmit={(payload) => sendContractRequest(selectedRoom, payload)} saving={saving} />}
      {editingContract && <ContractComposer contract={editingContract} role="tenant" user={user} onClose={() => setEditingContract(null)} onSubmit={submitCounter} saving={saving} />}
      {renewingContract && <ContractComposer contract={renewingContract} role="tenant" mode="renewal" user={user} onClose={() => setRenewingContract(null)} onSubmit={(payload) => sendRenewalRequest(renewingContract, payload)} saving={saving} />}
    </main>
  );
}
