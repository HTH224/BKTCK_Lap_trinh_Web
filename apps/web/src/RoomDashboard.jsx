import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { useNavigate } from "react-router-dom";
import Icon from "./Icon";
import RoomDialog from "./RoomDialog";
import TenantManagement from "./TenantManagement";
import ContractManagement from "./ContractManagement";
import BillManagement from "./BillManagement";
import NotificationCenter from "./NotificationCenter";

const statusLabels = {
  available: "Còn trống",
  reserved: "Chờ hợp đồng",
  occupied: "Đang thuê",
  maintenance: "Bảo trì",
};

const statusFilters = [
  { id: "all", label: "Tất cả" },
  { id: "available", label: "Còn trống" },
  { id: "reserved", label: "Chờ hợp đồng" },
  { id: "occupied", label: "Đang thuê" },
  { id: "maintenance", label: "Bảo trì" },
];

function formatMoney(value) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export default function RoomDashboard({ view = "overview" }) {
  const { user, logout, apiRequest } = useAuth();
  const navigate = useNavigate();
  const activeView = view;
  const setActiveView = (nextView) => navigate(`/owner/${nextView}`);
  const displayName = typeof user?.fullName === "string" && user.fullName.trim()
    ? user.fullName.trim()
    : typeof user?.email === "string" && user.email
      ? user.email.split("@")[0]
      : "Người dùng";
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);

  const loadRooms = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const result = await apiRequest("/api/rooms");
      setRooms(result.rooms);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const counts = useMemo(() => ({
    all: rooms.length,
    available: rooms.filter((room) => room.status === "available").length,
    reserved: rooms.filter((room) => room.status === "reserved").length,
    occupied: rooms.filter((room) => room.status === "occupied").length,
    maintenance: rooms.filter((room) => room.status === "maintenance").length,
  }), [rooms]);
  const occupiedMonthlyRent = rooms.reduce(
    (total, room) => total + (room.status === "occupied" ? Number(room.monthlyRent) || 0 : 0),
    0
  );

  const filteredRooms = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return rooms.filter((room) => {
      const matchesStatus = filter === "all" || room.status === filter;
      const matchesSearch = !normalizedSearch
        || room.roomNumber.toLowerCase().includes(normalizedSearch)
        || (room.note || "").toLowerCase().includes(normalizedSearch);
      return matchesStatus && matchesSearch;
    });
  }, [filter, rooms, search]);

  async function saveRoom(roomData) {
    setSaving(true);
    try {
      if (editingRoom) {
        const result = await apiRequest(`/api/rooms/${editingRoom._id}`, { method: "PATCH", body: roomData });
        setRooms((current) => current.map((room) => room._id === result.room._id ? result.room : room));
        setNotice("Đã cập nhật thông tin phòng.");
      } else {
        const result = await apiRequest("/api/rooms", { method: "POST", body: roomData });
        setRooms((current) => [result.room, ...current]);
        setNotice("Đã thêm phòng mới.");
      }
      setIsDialogOpen(false);
      setEditingRoom(null);
    } finally {
      setSaving(false);
    }
  }

  function openNewRoom() {
    setEditingRoom(null);
    setIsDialogOpen(true);
  }

  function openEditRoom(room) {
    setEditingRoom(room);
    setIsDialogOpen(true);
  }

  async function deleteRoom(room) {
    const accepted = window.confirm(`Bạn muốn xóa phòng ${room.roomNumber}?`);
    if (!accepted) return;

    setError("");
    try {
      await apiRequest(`/api/rooms/${room._id}`, { method: "DELETE" });
      setRooms((current) => current.filter((item) => item._id !== room._id));
      setNotice(`Đã xóa phòng ${room.roomNumber}.`);
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  const occupancyRate = counts.all ? Math.round((counts.occupied / counts.all) * 100) : 0;
  const today = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "2-digit", month: "long" }).format(new Date());

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-icon"><Icon name="building" size={19} /></span>
          <span>NhàTrọ<span className="brand-light">.app</span></span>
        </div>

        <div className="nav-caption">MENU CHÍNH</div>
        <nav className="side-nav" aria-label="Điều hướng chính">
          <button className={`nav-item ${activeView === "overview" ? "active" : ""}`} type="button" onClick={() => setActiveView("overview")} aria-current={activeView === "overview" ? "page" : undefined}><Icon name="dashboard" /><span>Tổng quan</span></button>
          <button className={`nav-item ${activeView === "rooms" ? "active" : ""}`} type="button" onClick={() => setActiveView("rooms")} aria-current={activeView === "rooms" ? "page" : undefined}><Icon name="rooms" /><span>Quản lý phòng</span><i>{counts.all}</i></button>
          <button className={`nav-item ${activeView === "tenants" ? "active" : ""}`} type="button" onClick={() => setActiveView("tenants")} aria-current={activeView === "tenants" ? "page" : undefined}><Icon name="people" /><span>Người thuê</span></button>
          <button className={`nav-item ${activeView === "contracts" ? "active" : ""}`} type="button" onClick={() => setActiveView("contracts")} aria-current={activeView === "contracts" ? "page" : undefined}><Icon name="file" /><span>Hợp đồng</span></button>
          <button className={`nav-item ${activeView === "bills" ? "active" : ""}`} type="button" onClick={() => setActiveView("bills")} aria-current={activeView === "bills" ? "page" : undefined}><Icon name="receipt" /><span>Hóa đơn</span></button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-help">
          <span className="help-icon"><Icon name="spark" size={17} /></span>
          <strong>Quản lý dễ dàng</strong>
          <p>Cập nhật hồ sơ người thuê và tiền trọ ngay trong một không gian.</p>
        </div>
        <div className="sidebar-user">
          <span className="user-avatar">{displayName.charAt(0).toUpperCase()}</span>
          <span className="user-details">
            <strong>{displayName}</strong>
            <small>{user.role === "owner" ? "Chủ nhà trọ" : "Nhân viên"}</small>
          </span>
          <button className="logout-button" type="button" onClick={logout} title="Đăng xuất" aria-label="Đăng xuất"><Icon name="logout" size={17} /></button>
        </div>
      </aside>

      <main className="dashboard-main" id="tong-quan">
        <header className="topbar">
          <div className="breadcrumb"><span>Không gian của tôi</span><b>/</b><strong>{{ tenants: "Người thuê", rooms: "Quản lý phòng", contracts: "Hợp đồng", bills: "Hóa đơn" }[activeView] || "Tổng quan"}</strong></div>
          <div className="topbar-right"><span className="date-label">{today}</span><span className="topbar-divider" /><span className="online-pill"><i /> Đang hoạt động</span><NotificationCenter /></div>
        </header>

        <div className="dashboard-content" id="phong-tro">
          {!['tenants', 'contracts', 'bills'].includes(activeView) && <section className="page-heading">
            <div>
              <span className="section-kicker">{activeView === "rooms" ? "QUẢN LÝ TÀI SẢN" : "TỔNG QUAN NHÀ TRỌ"}</span>
              <h1>{activeView === "rooms" ? "Quản lý phòng" : "Tổng quan"}</h1>
              <p>{activeView === "rooms" ? "Theo dõi tình trạng và thông tin các phòng của bạn." : "Nắm nhanh hoạt động nhà trọ và tình trạng cho thuê."}</p>
            </div>
            {activeView === "rooms" && <button className="button-primary add-room-button" type="button" onClick={openNewRoom}><Icon name="plus" size={17} /> Thêm phòng</button>}
          </section>}

          {(activeView === "overview" || activeView === "rooms") && <section className="stats-grid" aria-label="Thống kê phòng">
            <article className="stat-card">
              <div className="stat-card-top"><span>Tổng số phòng</span><span className="stat-icon stat-blue"><Icon name="rooms" /></span></div>
              <strong>{counts.all}</strong>
              <small>Phòng đang quản lý</small>
            </article>
            <article className="stat-card">
              <div className="stat-card-top"><span>Đang cho thuê</span><span className="stat-icon stat-purple"><Icon name="people" /></span></div>
              <strong>{counts.occupied}</strong>
              <small>{occupancyRate}% tổng số phòng</small>
            </article>
            <article className="stat-card">
              <div className="stat-card-top"><span>Còn trống</span><span className="stat-icon stat-green"><Icon name="check" /></span></div>
              <strong>{counts.available}</strong>
              <small>Sẵn sàng đón khách</small>
            </article>
            <article className="stat-card">
              <div className="stat-card-top"><span>Đang bảo trì</span><span className="stat-icon stat-orange"><Icon name="building" /></span></div>
              <strong>{counts.maintenance}</strong>
              <small>Chưa thể cho thuê</small>
            </article>
          </section>}

          {activeView === "overview" && <section className="overview-showcase" aria-label="Tổng quan hoạt động">
            <article className="overview-banner">
              <div className="overview-banner-copy">
                <span className="overview-kicker"><Icon name="spark" size={13} /> KHÔNG GIAN CỦA BẠN</span>
                <h2>Quản lý gọn gàng,<br /><span>vận hành an tâm.</span></h2>
                <p>{counts.all ? `Bạn đang quản lý ${counts.all} phòng, trong đó ${counts.occupied} phòng có khách thuê.` : "Bắt đầu thêm phòng để theo dõi hoạt động nhà trọ tại một nơi."}</p>
                <div className="overview-facts"><span><Icon name="rooms" size={15} />{counts.all} phòng</span><span><Icon name="check" size={15} />{counts.available} phòng trống</span></div>
              </div>
              <div className="property-art" role="img" aria-label="Minh họa tòa nhà cho thuê">
                <svg viewBox="0 0 340 220" role="img" aria-hidden="true">
                  <defs><linearGradient id="property-sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#dce8ff" /><stop offset="1" stopColor="#f1f5ff" /></linearGradient><linearGradient id="property-building" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dce7fb" /></linearGradient></defs>
                  <rect width="340" height="220" rx="22" fill="url(#property-sky)" />
                  <circle cx="272" cy="48" r="22" fill="#ffd991" />
                  <path d="M0 167c41-24 76-21 112-6 40 17 73 15 111-3 43-21 75-14 117 6v56H0z" fill="#c9ddcf" />
                  <path d="M63 194V83l58-29 59 29v111z" fill="url(#property-building)" stroke="#c4d2ea" strokeWidth="2" />
                  <path d="M121 54v140" stroke="#c4d2ea" strokeWidth="2" />
                  <path d="M63 111h117M63 148h117" stroke="#c4d2ea" strokeWidth="2" />
                  <path d="M78 96h20v-20H78zm39 0h20v-20h-20zm39 0h10V76h-10zM78 134h20v-20H78zm39 0h20v-20h-20zm39 0h10v-20h-10z" fill="#91ade4" />
                  <path d="M101 194v-29a20 20 0 0 1 40 0v29" fill="#617fc6" />
                  <path d="M52 194h133" stroke="#a8bcae" strokeWidth="4" strokeLinecap="round" />
                  <path d="M235 190v-36h24v36m-18-26h12m-12 9h12" fill="#89a58c" stroke="#6f9276" strokeWidth="3" strokeLinejoin="round" />
                  <path d="M242 154c-12-9-8-23 1-27 8 7 10 17 5 27m10 1c1-11 11-16 19-12-1 11-8 17-19 17" fill="#75a583" />
                  <path d="M225 194h61" stroke="#a8bcae" strokeWidth="4" strokeLinecap="round" />
                </svg>
                <div className="property-art-note"><span><Icon name="check" size={14} /></span><div><strong>Nhà trọ của bạn</strong><small>Mọi thông tin trong tầm tay</small></div></div>
              </div>
            </article>

            <article className="overview-occupancy">
              <div className="overview-panel-heading"><div><span>HIỆU SUẤT</span><strong>Tình trạng cho thuê</strong></div><span className="overview-panel-icon"><Icon name="dashboard" size={17} /></span></div>
              <div className="occupancy-body">
                <svg className="occupancy-ring" viewBox="0 0 100 100" role="img" aria-label={`Tỷ lệ lấp đầy ${occupancyRate}%`}>
                  <circle cx="50" cy="50" r="39" fill="none" stroke="#edf1f7" strokeWidth="9" />
                  <circle cx="50" cy="50" r="39" fill="none" stroke="#5676d0" strokeWidth="9" strokeLinecap="round" strokeDasharray="245" strokeDashoffset={245 - occupancyRate * 2.45} transform="rotate(-90 50 50)" />
                  <text x="50" y="47" textAnchor="middle" className="occupancy-value">{occupancyRate}%</text>
                  <text x="50" y="61" textAnchor="middle" className="occupancy-caption">LẤP ĐẦY</text>
                </svg>
                <div className="occupancy-copy"><strong>{counts.occupied} phòng đang thuê</strong><p>{counts.all ? `${counts.available} phòng có thể đón khách mới` : "Thêm phòng để xem tỷ lệ lấp đầy"}</p></div>
              </div>
              <div className="occupancy-revenue"><span>Giá thuê các phòng đang có khách / tháng</span><strong>{formatMoney(occupiedMonthlyRent)}</strong></div>
            </article>
          </section>}

          {activeView === "rooms" && <section className="room-section">
            <div className="list-heading">
              <div><h2>Danh sách phòng</h2><p>Thông tin chi tiết các phòng trong nhà trọ.</p></div>
              <span className="room-count">{filteredRooms.length} phòng</span>
            </div>

            <div className="room-toolbar">
              <label className="search-box"><Icon name="search" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo mã phòng, ghi chú…" aria-label="Tìm phòng" />{search && <button type="button" className="search-clear" onClick={() => setSearch("")} aria-label="Xóa tìm kiếm"><Icon name="close" size={14} /></button>}</label>
              <div className="filter-tabs" role="tablist" aria-label="Lọc theo tình trạng">
                {statusFilters.map((item) => (
                  <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className={filter === item.id ? "filter-tab selected" : "filter-tab"} onClick={() => setFilter(item.id)}>
                    {item.label}<span>{counts[item.id]}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && <div className="notice error-notice"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng thông báo"><Icon name="close" size={16} /></button></div>}
            {notice && <div className="notice success-notice"><Icon name="check" size={16} /><span>{notice}</span></div>}

            <div className="table-wrap">
              <table className="rooms-table">
                <thead><tr><th>PHÒNG</th><th>TẦNG</th><th>DIỆN TÍCH</th><th>GIÁ THUÊ / THÁNG</th><th>TÌNH TRẠNG</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan="6"><div className="table-loading"><span className="spinner" /> Đang tải danh sách phòng…</div></td></tr>
                  ) : filteredRooms.length === 0 ? (
                    <tr><td colSpan="6"><div className="empty-state"><span className="empty-icon"><Icon name={search ? "search" : "rooms"} size={22} /></span><strong>{search || filter !== "all" ? "Không tìm thấy phòng phù hợp" : "Chưa có phòng nào"}</strong><p>{search || filter !== "all" ? "Thử đổi từ khóa hoặc bộ lọc." : "Thêm phòng đầu tiên để bắt đầu quản lý."}</p>{!search && filter === "all" && <button className="button-primary" type="button" onClick={openNewRoom}><Icon name="plus" size={16} /> Thêm phòng đầu tiên</button>}</div></td></tr>
                  ) : filteredRooms.map((room) => (
                    <tr key={room._id}>
                      <td><div className="room-name"><span className="room-mini-icon"><Icon name="rooms" size={16} /></span><span><strong>Phòng {room.roomNumber}</strong><small>{room.propertyAddress || "Chưa cập nhật địa chỉ"}</small><small>{room.note || "Chưa có ghi chú"}</small></span></div></td>
                      <td><span className="table-muted">Tầng {room.floor}</span></td>
                      <td><span className="table-muted">{room.area} m²</span></td>
                      <td><strong className="rent-value">{formatMoney(room.monthlyRent)}</strong></td>
                      <td><span className={`status-pill status-${room.status}`}><i />{statusLabels[room.status]}</span></td>
                      <td><div className="row-actions"><button className="icon-button" type="button" onClick={() => openEditRoom(room)} title="Chỉnh sửa" aria-label={`Chỉnh sửa phòng ${room.roomNumber}`}><Icon name="edit" size={16} /></button><button className="icon-button delete-action" type="button" onClick={() => deleteRoom(room)} title="Xóa phòng" aria-label={`Xóa phòng ${room.roomNumber}`}><Icon name="trash" size={16} /></button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!loading && filteredRooms.length > 0 && <div className="table-footer">Đang hiển thị <strong>{filteredRooms.length}</strong> trên <strong>{rooms.length}</strong> phòng</div>}
          </section>}
          {activeView === "tenants" && <TenantManagement rooms={rooms} onOpenRooms={() => setActiveView("rooms")} onRoomsChanged={loadRooms} />}
          {activeView === "contracts" && <ContractManagement />}
          {activeView === "bills" && <BillManagement />}
          <footer className="dashboard-footer">NhàTrọ.app <span>·</span> Quản lý nhà trọ đơn giản hơn mỗi ngày</footer>
        </div>
      </main>

      {isDialogOpen && <RoomDialog room={editingRoom} onClose={() => { setIsDialogOpen(false); setEditingRoom(null); }} onSave={saveRoom} saving={saving} />}
    </div>
  );
}
