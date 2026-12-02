import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";
import RoomDialog from "./RoomDialog";

const statusLabels = {
  available: "Còn trống",
  occupied: "Đang thuê",
  maintenance: "Bảo trì",
};

const statusFilters = [
  { id: "all", label: "Tất cả" },
  { id: "available", label: "Còn trống" },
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

export default function RoomDashboard() {
  const { user, logout, apiRequest } = useAuth();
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
    occupied: rooms.filter((room) => room.status === "occupied").length,
    maintenance: rooms.filter((room) => room.status === "maintenance").length,
  }), [rooms]);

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
          <a className="nav-item" href="#tong-quan"><Icon name="dashboard" /><span>Tổng quan</span></a>
          <a className="nav-item active" href="#phong-tro" aria-current="page"><Icon name="rooms" /><span>Quản lý phòng</span><i>{counts.all}</i></a>
          <span className="nav-item nav-disabled"><Icon name="people" /><span>Khách thuê</span><small>Sắp tới</small></span>
          <span className="nav-item nav-disabled"><Icon name="file" /><span>Hợp đồng</span><small>Sắp tới</small></span>
          <span className="nav-item nav-disabled"><Icon name="receipt" /><span>Hóa đơn</span><small>Sắp tới</small></span>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-help">
          <span className="help-icon"><Icon name="spark" size={17} /></span>
          <strong>Quản lý dễ dàng</strong>
          <p>Các tính năng khách thuê và hóa đơn sẽ được bổ sung tiếp theo.</p>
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
          <div className="breadcrumb"><span>Không gian của tôi</span><b>/</b><strong>Quản lý phòng</strong></div>
          <div className="topbar-right"><span className="date-label">{today}</span><span className="topbar-divider" /><span className="online-pill"><i /> Đang hoạt động</span></div>
        </header>

        <div className="dashboard-content" id="phong-tro">
          <section className="page-heading">
            <div>
              <span className="section-kicker">TỔNG QUAN NHÀ TRỌ</span>
              <h1>Quản lý phòng</h1>
              <p>Theo dõi tình trạng và thông tin các phòng của bạn.</p>
            </div>
            <button className="button-primary add-room-button" type="button" onClick={openNewRoom}><Icon name="plus" size={17} /> Thêm phòng</button>
          </section>

          <section className="stats-grid" aria-label="Thống kê phòng">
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
          </section>

          <section className="room-section">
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
                      <td><div className="room-name"><span className="room-mini-icon"><Icon name="rooms" size={16} /></span><span><strong>Phòng {room.roomNumber}</strong><small>{room.note || "Chưa có ghi chú"}</small></span></div></td>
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
          </section>
          <footer className="dashboard-footer">NhàTrọ.app <span>·</span> Quản lý nhà trọ đơn giản hơn mỗi ngày</footer>
        </div>
      </main>

      {isDialogOpen && <RoomDialog room={editingRoom} onClose={() => { setIsDialogOpen(false); setEditingRoom(null); }} onSave={saveRoom} saving={saving} />}
    </div>
  );
}
