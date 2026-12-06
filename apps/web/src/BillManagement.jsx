import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";
import { useBillingStore } from "./billingStore";

const utilityPaymentLabels = { paid: "Đã thanh toán", unpaid: "Chưa thanh toán", partial: "Còn thiếu" };

function money(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function date(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function currentMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}`;
}

function monthLabel(value) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

function defaultDueDate(value) {
  const [year, month] = value.split("-").map(Number);
  const dueYear = month === 12 ? year + 1 : year;
  const dueMonth = month === 12 ? 1 : month + 1;
  return `${dueYear}-${String(dueMonth).padStart(2, "0")}-05`;
}

function escapeCsv(value) {
  const text = String(value ?? "");
  const safe = /^[=+@\-\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function exportBills(bills, month) {
  const columns = ["Mã hóa đơn", "Kỳ", "Người thuê", "Email", "Phòng", "Điện (kWh)", "Nước (m³)", "Tổng tiền", "Đã thu", "Còn thiếu", "Trạng thái", "Hạn thanh toán"];
  const rows = bills.map((bill) => [
    bill.invoiceNumber,
    bill.billingMonth,
    bill.tenant?.fullName,
    bill.tenant?.email,
    bill.room?.roomNumber,
    bill.electricityUsage,
    bill.waterUsage,
    bill.totalAmount,
    bill.amountPaid,
    bill.amountDue,
    utilityPaymentLabels[bill.paymentStatus],
    date(bill.dueDate),
  ]);
  const csv = `\uFEFF${[columns, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n")}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `hoa-don-nha-tro-${month}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function BillDialog({ bill, month, tenants, onClose, onSave, saving }) {
  const isEditing = Boolean(bill);
  const [error, setError] = useState("");
  const [form, setForm] = useState(() => bill ? {
    tenantId: bill.tenantId?._id || bill.tenant?._id || "",
    billingMonth: bill.billingMonth,
    electricityPreviousIndex: String(bill.electricityPreviousIndex),
    electricityCurrentIndex: String(bill.electricityCurrentIndex),
    electricityUnitPrice: String(bill.electricityUnitPrice),
    waterPreviousIndex: String(bill.waterPreviousIndex),
    waterCurrentIndex: String(bill.waterCurrentIndex),
    waterUnitPrice: String(bill.waterUnitPrice),
    internetAmount: String(bill.internetAmount),
    otherAmount: String(bill.otherAmount),
    otherDescription: bill.otherDescription || "",
    amountPaid: String(bill.amountPaid),
    dueDate: String(bill.dueDate || "").slice(0, 10),
    note: bill.note || "",
  } : {
    tenantId: "",
    billingMonth: month,
    electricityPreviousIndex: "0",
    electricityCurrentIndex: "0",
    electricityUnitPrice: "3500",
    waterPreviousIndex: "0",
    waterCurrentIndex: "0",
    waterUnitPrice: "15000",
    internetAmount: "100000",
    otherAmount: "0",
    otherDescription: "",
    amountPaid: "0",
    dueDate: defaultDueDate(month),
    note: "",
  });

  const selectedTenant = tenants.find((tenant) => tenant._id === form.tenantId);
  const contractRates = isEditing ? Boolean(bill.contractId) : selectedTenant?.rateSource === "contract";
  const electricUsage = Math.max(Number(form.electricityCurrentIndex) - Number(form.electricityPreviousIndex), 0);
  const waterUsage = Math.max(Number(form.waterCurrentIndex) - Number(form.waterPreviousIndex), 0);
  const total = electricUsage * Number(form.electricityUnitPrice || 0)
    + waterUsage * Number(form.waterUnitPrice || 0)
    + Number(form.internetAmount || 0)
    + Number(form.otherAmount || 0);
  const remaining = Math.max(total - Number(form.amountPaid || 0), 0);

  useEffect(() => {
    if (isEditing || form.tenantId || tenants.length === 0) return;
    const tenant = tenants[0];
    setForm((current) => ({
      ...current,
      tenantId: tenant._id,
      electricityPreviousIndex: String(tenant.electricityPreviousIndex || 0),
      electricityCurrentIndex: String(tenant.electricityPreviousIndex || 0),
      electricityUnitPrice: String(tenant.electricityUnitPrice ?? 3500),
      waterPreviousIndex: String(tenant.waterPreviousIndex || 0),
      waterCurrentIndex: String(tenant.waterPreviousIndex || 0),
      waterUnitPrice: String(tenant.waterUnitPrice ?? 15000),
      internetAmount: String(tenant.internetAmount ?? 100000),
    }));
  }, [form.tenantId, isEditing, tenants]);

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function chooseTenant(event) {
    const tenant = tenants.find((item) => item._id === event.target.value);
    setForm((current) => ({
      ...current,
      tenantId: event.target.value,
      electricityPreviousIndex: String(tenant?.electricityPreviousIndex || 0),
      electricityCurrentIndex: String(tenant?.electricityPreviousIndex || 0),
      electricityUnitPrice: String(tenant?.electricityUnitPrice ?? 3500),
      waterPreviousIndex: String(tenant?.waterPreviousIndex || 0),
      waterCurrentIndex: String(tenant?.waterPreviousIndex || 0),
      waterUnitPrice: String(tenant?.waterUnitPrice ?? 15000),
      internetAmount: String(tenant?.internetAmount ?? 100000),
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await onSave({
        ...(isEditing ? {} : { tenantId: form.tenantId, billingMonth: form.billingMonth }),
        electricityPreviousIndex: Number(form.electricityPreviousIndex),
        electricityCurrentIndex: Number(form.electricityCurrentIndex),
        electricityUnitPrice: Number(form.electricityUnitPrice),
        waterPreviousIndex: Number(form.waterPreviousIndex),
        waterCurrentIndex: Number(form.waterCurrentIndex),
        waterUnitPrice: Number(form.waterUnitPrice),
        internetAmount: Number(form.internetAmount),
        otherAmount: Number(form.otherAmount),
        otherDescription: form.otherDescription.trim(),
        amountPaid: Number(form.amountPaid),
        dueDate: form.dueDate,
        note: form.note.trim(),
      });
    } catch (saveError) {
      setError(saveError.message || "Chưa lưu được hóa đơn.");
    }
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="room-modal bill-dialog" role="dialog" aria-modal="true" aria-labelledby="bill-dialog-title">
      <div className="modal-heading"><div><span className="form-kicker">ĐIỆN NƯỚC VÀ DỊCH VỤ</span><h2 id="bill-dialog-title">{isEditing ? `Cập nhật ${bill.invoiceNumber}` : "Lập hóa đơn tháng"}</h2><p>Nhập chỉ số cuối kỳ. Hệ thống tự tính lượng sử dụng và tổng tiền.</p></div><button className="icon-button" type="button" onClick={onClose} aria-label="Đóng"><Icon name="close" /></button></div>
      {error && <div className="notice error-notice"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng"><Icon name="close" size={16} /></button></div>}
      <form className="bill-form" onSubmit={submit}>
        <div className="bill-form-grid">
          {!isEditing && <>
            <label className="field-wide">Người thuê và phòng
              <select name="tenantId" value={form.tenantId} onChange={chooseTenant} required disabled={!tenants.length}>
                <option value="">{tenants.length ? "Chọn người thuê" : "Chưa có người thuê đang gắn phòng"}</option>
                {tenants.map((tenant) => <option value={tenant._id} key={tenant._id}>{tenant.fullName} · Phòng {tenant.room.roomNumber}</option>)}
              </select>
            </label>
            <div className="bill-edit-identity"><span>Kỳ hóa đơn</span><strong>{monthLabel(month)}</strong></div>
          </>}
          {isEditing && <div className="bill-edit-identity"><span>{bill.tenant?.fullName || "Người thuê"} · Phòng {bill.room?.roomNumber || "—"}</span><strong>{monthLabel(bill.billingMonth)}</strong></div>}
        </div>
        {contractRates && <div className="bill-rate-note"><Icon name="lock" size={15} /> Đơn giá và phí internet được lấy từ hợp đồng đã xác nhận để giữ đúng thỏa thuận.</div>}

        <div className="bill-meter-group"><div className="bill-meter-heading"><span className="bill-meter-icon electric"><Icon name="spark" size={16} /></span><div><strong>Điện</strong><small>Đơn giá theo hợp đồng hoặc mức tham khảo</small></div></div><div className="bill-form-grid">
          <label>Chỉ số đầu kỳ<input name="electricityPreviousIndex" type="number" min="0" step="1" value={form.electricityPreviousIndex} onChange={update} required /></label>
          <label>Chỉ số cuối kỳ<input name="electricityCurrentIndex" type="number" min="0" step="1" value={form.electricityCurrentIndex} onChange={update} required /></label>
          <label>Đơn giá (đồng/kWh)<input name="electricityUnitPrice" type="number" min="0" max="10000000" step="1" value={form.electricityUnitPrice} onChange={update} required readOnly={contractRates} /></label>
          <div className="bill-usage-preview"><span>Lượng điện</span><strong>{electricUsage} kWh</strong></div>
        </div></div>

        <div className="bill-meter-group"><div className="bill-meter-heading"><span className="bill-meter-icon water"><Icon name="spark" size={16} /></span><div><strong>Nước</strong><small>Đơn giá theo hợp đồng hoặc mức tham khảo</small></div></div><div className="bill-form-grid">
          <label>Chỉ số đầu kỳ<input name="waterPreviousIndex" type="number" min="0" step="1" value={form.waterPreviousIndex} onChange={update} required /></label>
          <label>Chỉ số cuối kỳ<input name="waterCurrentIndex" type="number" min="0" step="1" value={form.waterCurrentIndex} onChange={update} required /></label>
          <label>Đơn giá (đồng/m³)<input name="waterUnitPrice" type="number" min="0" max="10000000" step="1" value={form.waterUnitPrice} onChange={update} required readOnly={contractRates} /></label>
          <div className="bill-usage-preview"><span>Lượng nước</span><strong>{waterUsage} m³</strong></div>
        </div></div>

        <div className="bill-form-grid">
          <label>Phí internet (đồng)<input name="internetAmount" type="number" min="0" step="1" value={form.internetAmount} onChange={update} required readOnly={contractRates} /></label>
          <label>Khoản thu khác (đồng)<input name="otherAmount" type="number" min="0" step="1" value={form.otherAmount} onChange={update} required /></label>
          {Number(form.otherAmount) > 0 && <label className="field-wide">Tên khoản thu<input name="otherDescription" value={form.otherDescription} onChange={update} maxLength="150" placeholder="Ví dụ: vệ sinh, gửi xe" /></label>}
          <label>Hạn thanh toán<input name="dueDate" type="date" value={form.dueDate} onChange={update} required /></label>
          <label>Đã thu (đồng)<input name="amountPaid" type="number" min="0" max={Math.floor(total)} step="1" value={form.amountPaid} onChange={update} required /><small className="field-hint">Chỉ chủ trọ cập nhật khoản đã thu.</small></label>
          <label className="field-wide">Ghi chú<input name="note" value={form.note} onChange={update} maxLength="300" placeholder="Thông tin thêm cho người thuê" /></label>
        </div>

        <div className="bill-preview-total"><div><span>{electricUsage} kWh điện + {waterUsage} m³ nước + dịch vụ</span><strong>{money(total)}</strong></div><div><span>Còn phải thu</span><strong>{money(remaining)}</strong></div></div>
        <div className="modal-actions"><button className="button-secondary" type="button" onClick={onClose} disabled={saving}>Hủy</button><button className="button-primary" type="submit" disabled={saving || (!isEditing && tenants.length === 0)}>{saving ? "Đang lưu…" : isEditing ? "Lưu thay đổi" : "Tạo hóa đơn"}</button></div>
      </form>
    </section>
  </div>;
}

export default function BillManagement() {
  const { apiRequest } = useAuth();
  const bills = useBillingStore((state) => state.ownerBills);
  const setOwnerBills = useBillingStore((state) => state.setOwnerBills);
  const upsertOwnerBill = useBillingStore((state) => state.upsertOwnerBill);
  const removeOwnerBill = useBillingStore((state) => state.removeOwnerBill);
  const [month, setMonth] = useState(currentMonth);
  const [tenants, setTenants] = useState([]);
  const [payments, setPayments] = useState([]);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBill, setEditingBill] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [billResult, optionResult, paymentResult] = await Promise.all([
        apiRequest(`/api/bills?month=${encodeURIComponent(month)}`),
        apiRequest(`/api/bills/options?month=${encodeURIComponent(month)}`),
        apiRequest(`/api/payments?month=${encodeURIComponent(month)}`),
      ]);
      setOwnerBills(billResult.bills || []);
      setTenants(optionResult.tenants || []);
      setPayments(paymentResult.payments || []);
    } catch (loadError) {
      setError(loadError.message || "Chưa tải được hóa đơn.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, month, setOwnerBills]);

  useEffect(() => { load(); }, [load]);

  const filteredBills = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("vi");
    return bills.filter((bill) => {
      const matchesStatus = status === "all" || bill.paymentStatus === status;
      const searchable = [bill.invoiceNumber, bill.tenant?.fullName, bill.tenant?.email, bill.room?.roomNumber].join(" ").toLocaleLowerCase("vi");
      return matchesStatus && (!normalized || searchable.includes(normalized));
    });
  }, [bills, search, status]);

  const totals = useMemo(() => bills.reduce((sum, bill) => ({
    billed: sum.billed + Number(bill.totalAmount || 0),
    paid: sum.paid + Number(bill.amountPaid || 0),
    remaining: sum.remaining + Number(bill.amountDue || 0),
  }), { billed: 0, paid: 0, remaining: 0 }), [bills]);

  async function saveBill(payload) {
    setSaving(true);
    try {
      if (editingBill) {
        const result = await apiRequest(`/api/bills/${editingBill._id}`, { method: "PATCH", body: payload });
        upsertOwnerBill(result.bill);
        setNotice("Đã cập nhật hóa đơn và số tiền đã thu.");
      } else {
        const result = await apiRequest("/api/bills", { method: "POST", body: payload });
        upsertOwnerBill(result.bill);
        setNotice(`Đã tạo hóa đơn ${result.bill.invoiceNumber}.`);
      }
      setDialogOpen(false);
      setEditingBill(null);
    } finally {
      setSaving(false);
    }
  }

  async function deleteBill(bill) {
    if (bill.amountPaid > 0) {
      setError("Hóa đơn đã ghi nhận tiền thu. Hãy chỉnh sửa để lưu lịch sử thay vì xóa.");
      return;
    }
    if (!window.confirm(`Xóa hóa đơn ${bill.invoiceNumber}?`)) return;
    setError("");
    try {
      await apiRequest(`/api/bills/${bill._id}`, { method: "DELETE" });
      removeOwnerBill(bill._id);
      setNotice(`Đã xóa hóa đơn ${bill.invoiceNumber}.`);
    } catch (deleteError) {
      setError(deleteError.message || "Chưa xóa được hóa đơn.");
    }
  }

  async function resolvePayment(payment, action) {
    if (action === "confirm" && !window.confirm(`Xác nhận đã nhận ${money(payment.totalAmount)} từ ${payment.tenant?.fullName || "người thuê"} phòng ${payment.room?.roomNumber || "—"}?`)) return;
    const reason = action === "reject" ? window.prompt("Lý do chưa thể xác nhận khoản thanh toán này:") : "";
    if (action === "reject" && reason === null) return;
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/api/payments/${payment._id}/${action}`, {
        method: "POST",
        body: action === "reject" ? { reason: reason.trim() } : {},
      });
      setNotice(action === "confirm" ? "Đã xác nhận thu tiền và cập nhật trạng thái tiền trọ, hóa đơn." : "Đã từ chối xác nhận; người thuê có thể kiểm tra và gửi lại.");
      await load();
    } catch (actionError) {
      setError(actionError.message || "Chưa xử lý được xác nhận thanh toán.");
    } finally {
      setSaving(false);
    }
  }

  function openCreate() {
    setEditingBill(null);
    setDialogOpen(true);
  }

  return <section className="bill-management">
    <div className="bill-page-heading"><div><span className="section-kicker">THEO DÕI CHI PHÍ HẰNG THÁNG</span><h2>Hóa đơn điện nước</h2><p>Lập hóa đơn theo chỉ số thực tế, theo dõi khoản đã thu và số còn thiếu của từng phòng.</p></div><div className="bill-heading-actions"><label className="bill-month-picker"><span>Kỳ hóa đơn</span><input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label><button className="button-primary" type="button" onClick={openCreate} disabled={!tenants.length}><Icon name="plus" size={16} /> Lập hóa đơn</button></div></div>
    <div className="bill-security-note"><Icon name="lock" size={16} /><span>Thông tin thanh toán chỉ chủ trọ được chỉnh sửa. Người thuê chỉ xem hóa đơn của phòng đã liên kết với tài khoản.</span></div>
    {error && <div className="notice error-notice"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng"><Icon name="close" size={16} /></button></div>}
    {notice && <div className="notice success-notice"><Icon name="check" size={16} /><span>{notice}</span></div>}

    <div className="bill-summary-grid">
      <article><span className="bill-summary-symbol billed"><Icon name="receipt" size={18} /></span><div><small>TỔNG HÓA ĐƠN · {monthLabel(month)}</small><strong>{money(totals.billed)}</strong><span>{bills.length} hóa đơn</span></div></article>
      <article><span className="bill-summary-symbol collected"><Icon name="check" size={18} /></span><div><small>ĐÃ THU</small><strong>{money(totals.paid)}</strong><span>Ghi nhận thanh toán</span></div></article>
      <article><span className="bill-summary-symbol outstanding"><Icon name="bell" size={18} /></span><div><small>CÒN PHẢI THU</small><strong>{money(totals.remaining)}</strong><span>{bills.filter((bill) => bill.amountDue > 0).length} hóa đơn chưa đủ</span></div></article>
    </div>

    <section className="bill-list-panel payment-review-panel">
      <div className="bill-list-heading"><div><h3>Xác nhận thanh toán của người thuê</h3><p>Kiểm tra phương thức và số tiền trước khi ghi nhận đã thu · {monthLabel(month)}.</p></div><span className="payment-request-count">{payments.filter((payment) => payment.status === "pending").length} đang chờ</span></div>
      {loading ? <div className="payment-review-empty"><span className="spinner" /> Đang tải xác nhận thanh toán…</div> : payments.length === 0 ? <div className="payment-review-empty"><span className="empty-icon"><Icon name="check" size={20} /></span><strong>Chưa có xác nhận thanh toán trong kỳ này</strong><p>Khi người thuê báo đã chuyển khoản hoặc nộp tiền mặt, yêu cầu sẽ hiển thị tại đây.</p></div> : <div className="payment-review-list">{payments.map((payment) => <article className="payment-review-card" key={payment._id}>
        <div className="payment-review-person"><span className="tenant-state-icon"><Icon name={payment.method === "cash" ? "people" : "receipt"} size={18} /></span><div><strong>{payment.tenant?.fullName || "Người thuê"} · Phòng {payment.room?.roomNumber || "—"}</strong><span>{payment.tenant?.email}{payment.tenant?.phone ? ` · ${payment.tenant.phone}` : ""}</span><small>Gửi lúc {date(payment.createdAt)} · {payment.methodLabel}</small></div></div>
        <div className="payment-review-amount"><span>Tiền trọ {money(payment.rentAmount)} + điện nước {money(payment.utilityAmount)}</span><strong>{money(payment.totalAmount)}</strong>{payment.transactionReference && <small>Mã giao dịch: {payment.transactionReference}</small>}</div>
        <div className="payment-review-actions"><span className={`payment-review-status status-${payment.status}`}>{payment.status === "pending" ? "Chờ xác nhận" : payment.status === "confirmed" ? "Đã xác nhận" : "Đã từ chối"}</span>{payment.status === "pending" && <><button className="button-secondary" type="button" onClick={() => resolvePayment(payment, "reject")} disabled={saving}>Từ chối</button><button className="button-primary" type="button" onClick={() => resolvePayment(payment, "confirm")} disabled={saving}><Icon name="check" size={14} /> Đã nhận tiền</button></>}{payment.status === "rejected" && payment.resolutionNote && <small>{payment.resolutionNote}</small>}</div>
      </article>)}</div>}
    </section>

    <section className="bill-list-panel">
      <div className="bill-list-heading"><div><h3>Danh sách hóa đơn</h3><p>Hóa đơn được lưu theo người thuê và kỳ thanh toán.</p></div><button className="button-secondary" type="button" onClick={() => exportBills(filteredBills, month)} disabled={!filteredBills.length}><Icon name="file" size={15} /> Tải bảng CSV</button></div>
      <div className="bill-toolbar"><label className="search-box"><Icon name="search" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên người thuê, email, mã phòng…" aria-label="Tìm hóa đơn" />{search && <button type="button" className="search-clear" onClick={() => setSearch("")} aria-label="Xóa tìm kiếm"><Icon name="close" size={14} /></button>}</label><label className="bill-status-filter"><span>Trạng thái</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">Tất cả</option><option value="unpaid">Chưa thanh toán</option><option value="partial">Còn thiếu</option><option value="paid">Đã thanh toán</option></select></label></div>
      <div className="bill-table-wrap"><table className="bill-table"><thead><tr><th>MÃ / KỲ</th><th>NGƯỜI THUÊ · PHÒNG</th><th>SỬ DỤNG</th><th>TỔNG / CÒN THIẾU</th><th>TRẠNG THÁI</th><th>HẠN THANH TOÁN</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>
        {loading ? <tr><td colSpan="7"><div className="table-loading"><span className="spinner" /> Đang tải hóa đơn…</div></td></tr> : filteredBills.length === 0 ? <tr><td colSpan="7"><div className="empty-state"><span className="empty-icon"><Icon name="receipt" size={22} /></span><strong>{bills.length ? "Không tìm thấy hóa đơn phù hợp" : "Chưa có hóa đơn trong kỳ này"}</strong><p>{bills.length ? "Thử tìm bằng tên khác hoặc thay đổi trạng thái." : tenants.length ? "Lập hóa đơn đầu tiên để theo dõi điện, nước và khoản đã thu." : "Hãy gắn người thuê vào phòng trước khi lập hóa đơn."}</p>{!bills.length && tenants.length > 0 && <button className="button-primary" type="button" onClick={openCreate}><Icon name="plus" size={15} /> Lập hóa đơn đầu tiên</button>}</div></td></tr> : filteredBills.map((bill) => <tr key={bill._id}>
          <td><div className="bill-table-code"><strong>{bill.invoiceNumber}</strong><span>{monthLabel(bill.billingMonth)}</span></div></td>
          <td><div className="bill-table-tenant"><strong>{bill.tenant?.fullName || "Người thuê"}</strong><span>Phòng {bill.room?.roomNumber || "—"} · {bill.tenant?.email}</span></div></td>
          <td><div className="bill-table-usage"><span>Điện <strong>{bill.electricityUsage} kWh</strong></span><span>Nước <strong>{bill.waterUsage} m³</strong></span></div></td>
          <td><div className="bill-table-total"><strong>{money(bill.totalAmount)}</strong><span>{bill.amountDue > 0 ? `Còn ${money(bill.amountDue)}` : "Đã thu đủ"}</span></div></td>
          <td><span className={`bill-status bill-status-${bill.paymentStatus}`}><i />{utilityPaymentLabels[bill.paymentStatus]}</span></td>
          <td><span className="bill-date">{date(bill.dueDate)}</span></td>
          <td><div className="row-actions"><button className="icon-button" type="button" onClick={() => { setEditingBill(bill); setDialogOpen(true); }} title="Chỉnh sửa hóa đơn" aria-label={`Chỉnh sửa ${bill.invoiceNumber}`}><Icon name="edit" size={16} /></button><button className="icon-button delete-action" type="button" onClick={() => deleteBill(bill)} disabled={bill.amountPaid > 0} title={bill.amountPaid > 0 ? "Không thể xóa hóa đơn đã ghi nhận tiền" : "Xóa hóa đơn"} aria-label={`Xóa ${bill.invoiceNumber}`}><Icon name="trash" size={16} /></button></div></td>
        </tr>)}
      </tbody></table></div>
      {!loading && filteredBills.length > 0 && <div className="bill-table-footer">Đang hiển thị <strong>{filteredBills.length}</strong> trên <strong>{bills.length}</strong> hóa đơn · {monthLabel(month)}</div>}
    </section>
    {dialogOpen && <BillDialog bill={editingBill} month={month} tenants={tenants} onClose={() => { setDialogOpen(false); setEditingBill(null); }} onSave={saveBill} saving={saving} />}
  </section>;
}
