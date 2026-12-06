import { useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";

const API_BASE_URL = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export default function AuthScreen() {
  const { register, login } = useAuth();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ fullName: "", email: "", password: "", confirmPassword: "" });
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiStatus, setApiStatus] = useState("Đang kiểm tra kết nối");
  const [databaseReady, setDatabaseReady] = useState(false);

  useEffect(() => {
    if (import.meta.env.PROD && !API_BASE_URL) {
      setApiStatus("Chưa cấu hình địa chỉ API");
      return undefined;
    }

    fetch(`${API_BASE_URL}/api/health`)
      .then((response) => {
        if (!response.ok) throw new Error("API chưa phản hồi.");
        return response.json();
      })
      .then((data) => {
        setApiStatus(data.message);
        setDatabaseReady(data.databaseReady);
      })
      .catch(() => setApiStatus("Chưa kết nối được API"));

    return undefined;
  }, []);

  function switchMode() {
    setMode((current) => current === "login" ? "register" : "login");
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

  return (
    <main className="auth-page">
      <section className="auth-hero">
        <div className="auth-brand">
          <span className="brand-icon"><Icon name="building" size={19} /></span>
          <span>NhàTrọ<span className="brand-light">.app</span></span>
        </div>

        <div className="hero-copy">
          <span className="hero-kicker"><Icon name="spark" size={14} /> NỀN TẢNG QUẢN LÝ NHÀ TRỌ</span>
          <h1>Quản lý nhà trọ<br /><span>nhẹ nhàng hơn.</span></h1>
          <p>Theo dõi phòng, khách thuê và hoạt động hằng ngày trong một nơi rõ ràng, dễ dùng.</p>
          <ul className="hero-points">
            <li><Icon name="check" size={17} /> Nắm nhanh tình trạng từng phòng</li>
            <li><Icon name="check" size={17} /> Thông tin được lưu tập trung</li>
            <li><Icon name="check" size={17} /> Làm việc thuận tiện trên mọi màn hình</li>
          </ul>
        </div>

        <div className="hero-preview" aria-hidden="true">
          <div className="preview-top"><span>Danh sách phòng</span><span className="preview-dot" /></div>
          <div className="preview-room"><span className="preview-room-icon"><Icon name="rooms" size={16} /></span><span><strong>Phòng 101</strong><small>Tầng 1 · 24 m²</small></span><em className="status-pill status-available">Còn trống</em></div>
          <div className="preview-room"><span className="preview-room-icon"><Icon name="rooms" size={16} /></span><span><strong>Phòng 102</strong><small>Tầng 1 · 28 m²</small></span><em className="status-pill status-occupied">Đang thuê</em></div>
          <div className="preview-room"><span className="preview-room-icon"><Icon name="rooms" size={16} /></span><span><strong>Phòng 201</strong><small>Tầng 2 · 22 m²</small></span><em className="status-pill status-maintenance">Bảo trì</em></div>
        </div>
        <span className="hero-orb hero-orb-one" />
        <span className="hero-orb hero-orb-two" />
        <div className="hero-footer">Bài tập lớn · Lập trình Web</div>
      </section>

      <section className="auth-panel">
        <div className="auth-panel-top"><span>Không gian quản lý của bạn</span><span className="secure-label"><span /> BẢO MẬT</span></div>
        <div className="auth-content">
          <span className="form-kicker">{mode === "login" ? "CHÀO MỪNG TRỞ LẠI" : "BẮT ĐẦU SỬ DỤNG"}</span>
          <h2>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</h2>
          <p className="auth-description">{mode === "login" ? "Nhập thông tin để vào không gian của bạn." : "Đăng ký bằng email. Chủ nhà sẽ liên kết người thuê với phòng trọ."}</p>

          <form className="auth-form" onSubmit={submitForm}>
            {mode === "register" && (
              <label>
                Họ và tên
                <input name="fullName" value={form.fullName} onChange={updateField} autoComplete="name" minLength={2} maxLength={80} placeholder="Nguyễn Văn A" required />
              </label>
            )}
            <label>
              Email
              <input name="email" type="email" value={form.email} onChange={updateField} autoComplete="email" placeholder="ban@gmail.com" required />
            </label>
            <label>
              Mật khẩu
              <input name="password" type="password" value={form.password} onChange={updateField} autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={8} placeholder="Nhập mật khẩu" required />
              {mode === "register" && <small>Tối thiểu 8 ký tự.</small>}
            </label>
            {mode === "register" && (
              <label>
                Nhập lại mật khẩu
                <input name="confirmPassword" type="password" value={form.confirmPassword} onChange={updateField} autoComplete="new-password" minLength={8} placeholder="Nhập lại mật khẩu" required />
              </label>
            )}
            {feedback && <p className="form-message" role="alert">{feedback}</p>}
            <button className="auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Đang xử lý…" : mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}
              {!isSubmitting && <Icon name="arrow" size={17} />}
            </button>
          </form>

          <p className="switch-mode">
            {mode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"}{" "}
            <button type="button" onClick={switchMode}>{mode === "login" ? "Đăng ký ngay" : "Đăng nhập"}</button>
          </p>
          <div className="service-status">
            <span className={apiStatus.includes("sẵn sàng") ? "service-indicator online" : "service-indicator"} />
            <span>{apiStatus}</span><span className="status-divider">·</span>
            <span className={databaseReady ? "db-label online-text" : "db-label"}>{databaseReady ? "MongoDB đã kết nối" : "MongoDB chưa kết nối"}</span>
          </div>
        </div>
        <div className="auth-panel-footer">© 2026 NhàTrọ.app <span>·</span> Bài tập nhóm</div>
      </section>
    </main>
  );
}
