import { useAuth } from "./AuthContext";
import AuthScreen from "./AuthScreen";
import RoomDashboard from "./RoomDashboard";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="loading-screen">
        <span className="loading-mark"><span>NT</span></span>
        <p>Đang kiểm tra phiên đăng nhập…</p>
      </main>
    );
  }

  return user ? <RoomDashboard /> : <AuthScreen />;
}
