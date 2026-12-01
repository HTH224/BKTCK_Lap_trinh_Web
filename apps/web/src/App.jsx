import { useEffect, useState } from "react";
import { useAuth } from "./AuthContext";

export default function App() {
  const { user, loading, register, login, logout } = useAuth();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ fullName: "", email: "", password: "", confirmPassword: "" });
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiStatus, setApiStatus] = useState("Đang kiểm tra API…");
  const [databaseReady, setDatabaseReady] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((response) => {
        if (!response.ok) throw new Error("API chưa phản hồi.");
        return response.json();
      })
      .then((data) => {
        setApiStatus(data.message);
        setDatabaseReady(data.databaseReady);
      })
      .catch(() => setApiStatus("Chưa kết nối được API."));
  }, []);

  function changeMode(nextMode) {
    setMode(nextMode);
    setFeedback("");
    setForm({ fullName: "", email: "", password: "", confirmPassword: "" });
  }

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submitForm(event) {
    event.preventDefault();
    setFeedback("");

    if (mode === "register" && form.password !== form.confirmPassword) {
      setFeedback("Mật khẩu nhập lại chưa khớp.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "register") {
        await register(form.fullName, form.email, form.password);
      } else {
        await login(form.email, form.password);
      }
    } catch (error) {
      setFeedback(error.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (loading) {
    return <main className="page"><p className="loading">Đang kiểm tra phiên đăng nhập…</p></main>;
  }

  return (
    <main className="page">
      <section className="auth-card">
        <div className="brand-mark">NT</div>
        <p className="eyebrow">BÀI TẬP LỚN · LẬP TRÌNH WEB</p>

        {user ? (
          <div className="signed-in">
            <h1>Xin chào, {user.fullName}</h1>
            <p className="intro">Bạn đã đăng nhập vào hệ thống quản lý nhà trọ.</p>
            <div className="account-info">
              <span>Email</span><strong>{user.email}</strong>
              <span>Vai trò</span><strong>{user.role === "owner" ? "Chủ nhà trọ" : "Nhân viên"}</strong>
            </div>
            <button className="primary-button" onClick={logout}>Đăng xuất</button>
          </div>
        ) : (
          <>
            <h1>{mode === "register" ? "Tạo tài khoản" : "Đăng nhập"}</h1>
            <p className="intro">
              {mode === "register"
                ? "Tạo tài khoản để bắt đầu quản lý nhà trọ của bạn."
                : "Đăng nhập để tiếp tục quản lý nhà trọ."}
            </p>

            <form className="auth-form" onSubmit={submitForm}>
              {mode === "register" && (
                <label>
                  Họ và tên
                  <input name="fullName" value={form.fullName} onChange={updateField} autoComplete="name" minLength={2} maxLength={80} required />
                </label>
              )}
              <label>
                Email
                <input name="email" type="email" value={form.email} onChange={updateField} autoComplete="email" required />
              </label>
              <label>
                Mật khẩu
                <input name="password" type="password" value={form.password} onChange={updateField} autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={8} required />
                {mode === "register" && <small>Mật khẩu có ít nhất 8 ký tự.</small>}
              </label>
              {mode === "register" && (
                <label>
                  Nhập lại mật khẩu
                  <input name="confirmPassword" type="password" value={form.confirmPassword} onChange={updateField} autoComplete="new-password" minLength={8} required />
                </label>
              )}
              {feedback && <p className="form-message" role="alert">{feedback}</p>}
              <button className="primary-button" type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Đang xử lý…" : mode === "register" ? "Đăng ký" : "Đăng nhập"}
              </button>
            </form>

            <p className="switch-mode">
              {mode === "register" ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
              <button type="button" onClick={() => changeMode(mode === "register" ? "login" : "register")}>
                {mode === "register" ? "Đăng nhập" : "Đăng ký"}
              </button>
            </p>
          </>
        )}

        <div className={"connection " + (apiStatus.includes("sẵn sàng") ? "connected" : "waiting")}>
          <span className="dot" />
          <span>{apiStatus}</span>
        </div>
        <p className={"database-status " + (databaseReady ? "database-connected" : "")}>
          {databaseReady ? "MongoDB đã kết nối" : "MongoDB chưa kết nối"}
        </p>
      </section>
      <footer>Quản lý nhà trọ · Giai đoạn đăng ký và đăng nhập</footer>
    </main>
  );
}
