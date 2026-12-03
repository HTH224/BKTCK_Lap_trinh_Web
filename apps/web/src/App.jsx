import { useAuth } from "./AuthContext";
import AuthScreen from "./AuthScreen";
import Icon from "./Icon";
import RoomDashboard from "./RoomDashboard";

export default function App() {
  const { user, loading, logout } = useAuth();

  if (loading) {
    return (
      <main className="loading-screen">
        <span className="loading-mark"><span>NT</span></span>
        <p>Đang kiểm tra phiên đăng nhập…</p>
      </main>
    );
  }

  if (!user) return <AuthScreen />;
  if (user.role === "owner") return <RoomDashboard />;

  const accountLabel = user.fullName || user.email || "Tài khoản";
  return (
    <main className="restricted-page">
      <section className="restricted-card">
        <div className="restricted-brand"><span className="brand-icon"><Icon name="building" size={18} /></span><span>NhàTrọ<span className="brand-light">.app</span></span></div>
        <span className="restricted-icon"><Icon name="lock" size={22} /></span>
        <span className="form-kicker">TÀI KHOẢN ĐÃ ĐĂNG KÝ</span>
        <h1>Chưa được cấp quyền quản lý phòng</h1>
        <p>Tài khoản của bạn đã được lưu và có thể đăng nhập. Chỉ email chủ nhà được cấu hình mới được truy cập và chỉnh sửa dữ liệu phòng.</p>
        <div className="restricted-account"><span className="user-avatar">{accountLabel.charAt(0).toUpperCase()}</span><span><strong>{accountLabel}</strong><small>Tài khoản đăng ký</small></span></div>
        <button className="button-primary restricted-logout" type="button" onClick={logout}><Icon name="logout" size={16} /> Đăng xuất</button>
      </section>
    </main>
  );
}
