import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { useAuth } from "./AuthContext";
import AuthScreen from "./AuthScreen";
import RoomDashboard from "./RoomDashboard";
import TenantPortal from "./TenantPortal";

const ownerViews = new Set(["overview", "rooms", "tenants", "contracts", "bills"]);
const tenantViews = new Set(["rooms", "contracts", "profile", "bills"]);

function OwnerPage() {
  const { view } = useParams();
  return ownerViews.has(view)
    ? <RoomDashboard view={view} />
    : <Navigate to="/owner/overview" replace />;
}

function TenantPage() {
  const { view } = useParams();
  return tenantViews.has(view)
    ? <TenantPortal view={view} />
    : <Navigate to="/tenant/rooms" replace />;
}

export default function App() {
  const { user, loading } = useAuth();
  const home = user?.role === "owner" ? "/owner/overview" : user ? "/tenant/rooms" : "/login";

  if (loading) {
    return (
      <main className="loading-screen">
        <span className="loading-mark"><span>NT</span></span>
        <p>Đang kiểm tra phiên đăng nhập…</p>
      </main>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={user ? <Navigate to={home} replace /> : <AuthScreen />} />
        <Route path="/owner/:view" element={user?.role === "owner" ? <OwnerPage /> : <Navigate to={home} replace />} />
        <Route path="/tenant/:view" element={user && user.role !== "owner" ? <TenantPage /> : <Navigate to={home} replace />} />
        <Route path="/" element={<Navigate to={home} replace />} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
