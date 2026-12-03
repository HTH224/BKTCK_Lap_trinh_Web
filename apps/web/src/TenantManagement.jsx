import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";
import TenantDialog from "./TenantDialog";

const paymentLabels = {
  paid: "Đã đóng tiền trọ",
  unpaid: "Chưa đóng tiền trọ",
  partial: "Còn thiếu",
};

function formatMoney(value) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatPaymentMonth(value) {
  if (!value) return "Kỳ hiện tại";
  return new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(new Date(`${value}-01T00:00:00`));
}

export default function TenantManagement({ rooms, onOpenRooms, onRoomsChanged }) {
  const { apiRequest } = useAuth();
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState(null);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest("/api/tenants");
      setTenants(result.tenants);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const roomsWithAssignments = useMemo(() => {
    const assignedRoomIds = new Set(tenants.map((tenant) => tenant.room?._id).filter(Boolean));
    return rooms.map((room) => ({ ...room, tenantId: assignedRoomIds.has(room._id) }));
  }, [rooms, tenants]);
  const availableRoomCount = roomsWithAssignments.filter((room) => !room.tenantId && room.status !== "maintenance").length;

  const filteredTenants = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tenants;
    return tenants.filter((tenant) => [tenant.fullName, tenant.email, tenant.phone, tenant.room?.roomNumber]
      .some((value) => String(value || "").toLowerCase().includes(query)));
  }, [search, tenants]);

  async function saveTenant(data) {
    setSaving(true);
    try {
      if (editingTenant) {
        const result = await apiRequest(`/api/tenants/${editingTenant._id}`, { method: "PATCH", body: data });
        setTenants((current) => current.map((tenant) => tenant._id === result.tenant._id ? result.tenant : tenant));
        setNotice("Đã cập nhật hồ sơ và thanh toán của người thuê.");
      } else {
        const result = await apiRequest("/api/tenants", { method: "POST", body: data });
        setTenants((current) => [...current, result.tenant].sort((first, second) => first.fullName.localeCompare(second.fullName, "vi")));
        setNotice("Đã thêm người thuê và liên kết phòng.");
      }
      setDialogOpen(false);
      setEditingTenant(null);
      await onRoomsChanged();
    } finally {
      setSaving(false);
    }
  }

  async function deleteTenant(tenant) {
    if (!window.confirm(`Bạn muốn xóa hồ sơ người thuê ${tenant.fullName}?`)) return;
    setError("");
    try {
      await apiRequest(`/api/tenants/${tenant._id}`, { method: "DELETE" });
      setTenants((current) => current.filter((item) => item._id !== tenant._id));
      await onRoomsChanged();
      setNotice(`Đã xóa hồ sơ ${tenant.fullName} và giải phóng phòng.`);
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  function openNewTenant() {
    setEditingTenant(null);
    setDialogOpen(true);
  }

  return (
    <section className="tenant-management" id="nguoi-thue">
      <div className="page-heading">
        <div><span className="section-kicker">HỒ SƠ VÀ THANH TOÁN</span><h1>Người thuê</h1><p>Liên kết tài khoản người thuê với phòng và cập nhật tiền trọ mỗi kỳ.</p></div>
        <button className="button-primary add-room-button" type="button" onClick={openNewTenant} disabled={availableRoomCount === 0}><Icon name="plus" size={17} /> Thêm người thuê</button>
      </div>

      <div className="tenant-admin-note"><Icon name="lock" size={15} /><span>Chỉ chủ nhà có thể chỉnh sửa hồ sơ và trạng thái thanh toán. Người thuê đăng nhập bằng email được liên kết để xem thông tin của chính mình.</span></div>
      {error && <div className="notice error-notice tenant-notice"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng thông báo"><Icon name="close" size={16} /></button></div>}
      {notice && <div className="notice success-notice tenant-notice"><Icon name="check" size={16} /><span>{notice}</span></div>}

      <section className="room-section tenant-table-section">
        <div className="list-heading"><div><h2>Danh sách người thuê</h2><p>Thông tin liên hệ, phòng đang thuê và tình trạng tiền trọ.</p></div><span className="room-count">{tenants.length} người</span></div>
        <div className="tenant-toolbar"><label className="search-box"><Icon name="search" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên, email, số điện thoại, phòng…" aria-label="Tìm người thuê" /></label><span className="tenant-period-note">Tình trạng theo kỳ thu tiền của từng hồ sơ</span></div>
        <div className="table-wrap">
          <table className="rooms-table tenants-table">
            <thead><tr><th>NGƯỜI THUÊ</th><th>LIÊN HỆ</th><th>PHÒNG TRỌ</th><th>TIỀN THUÊ / THÁNG</th><th>TÌNH TRẠNG TIỀN TRỌ</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6"><div className="table-loading"><span className="spinner" /> Đang tải danh sách người thuê…</div></td></tr>
              ) : filteredTenants.length === 0 ? (
                <tr><td colSpan="6"><div className="empty-state"><span className="empty-icon"><Icon name={search ? "search" : "people"} size={22} /></span><strong>{search ? "Không tìm thấy người thuê" : "Chưa có người thuê nào"}</strong><p>{search ? "Thử đổi từ khóa tìm kiếm." : !rooms.length ? "Hãy thêm phòng trọ trước khi tạo hồ sơ người thuê." : availableRoomCount ? "Thêm hồ sơ người thuê rồi liên kết email với phòng trọ." : "Các phòng hiện tại đã được gán người thuê hoặc đang bảo trì."}</p>{!search && <button className="button-primary" type="button" onClick={availableRoomCount ? openNewTenant : onOpenRooms}><Icon name="plus" size={16} /> {availableRoomCount ? "Thêm người thuê đầu tiên" : "Quản lý phòng trọ"}</button>}</div></td></tr>
              ) : filteredTenants.map((tenant) => (
                <tr key={tenant._id}>
                  <td><div className="room-name"><span className="tenant-avatar">{tenant.fullName.charAt(0).toUpperCase()}</span><span><strong>{tenant.fullName}</strong><small>{tenant.email}</small></span></div></td>
                  <td><a className="tenant-phone" href={`tel:${tenant.phone}`}>{tenant.phone}</a></td>
                  <td><span className="tenant-room-label">Phòng {tenant.room?.roomNumber || "—"}</span><small className="tenant-room-sub">{tenant.room ? `Tầng ${tenant.room.floor} · ${tenant.room.area} m²` : "Chưa gán phòng"}</small></td>
                  <td><strong className="rent-value">{formatMoney(tenant.monthlyRent)}</strong></td>
                  <td><span className={`tenant-payment-pill payment-${tenant.paymentStatus}`}>{paymentLabels[tenant.paymentStatus]}</span><small className="tenant-payment-sub">{tenant.paymentStatus === "paid" ? `Đã thu ${formatMoney(tenant.amountPaid)}` : `Còn thiếu ${formatMoney(tenant.amountDue)}`} · {formatPaymentMonth(tenant.paymentMonth)}</small></td>
                  <td><div className="row-actions"><button className="icon-button" type="button" onClick={() => { setEditingTenant(tenant); setDialogOpen(true); }} title="Chỉnh sửa hồ sơ và thanh toán" aria-label={`Chỉnh sửa người thuê ${tenant.fullName}`}><Icon name="edit" size={16} /></button><button className="icon-button delete-action" type="button" onClick={() => deleteTenant(tenant)} title="Xóa hồ sơ" aria-label={`Xóa người thuê ${tenant.fullName}`}><Icon name="trash" size={16} /></button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && filteredTenants.length > 0 && <div className="table-footer">Đang hiển thị <strong>{filteredTenants.length}</strong> trên <strong>{tenants.length}</strong> người thuê</div>}
      </section>
      <p className="tenant-registration-tip">Người thuê có thể đăng ký trước. Khi thêm hồ sơ ở đây, hãy nhập đúng email họ dùng để đăng nhập.</p>

      {dialogOpen && <TenantDialog tenant={editingTenant} rooms={roomsWithAssignments} onClose={() => { setDialogOpen(false); setEditingTenant(null); }} onSave={saveTenant} saving={saving} />}
    </section>
  );
}
