import { Component } from "react";
import Icon from "./Icon";

export default class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("Giao diện gặp lỗi:", error);
  }

  render() {
    if (this.state.failed) {
      return <main className="app-error-screen">
        <span className="app-error-icon"><Icon name="building" size={22} /></span>
        <span className="section-kicker">NHÀ TRỌ.APP</span>
        <h1>Chưa mở được trang này</h1>
        <p>Giao diện gặp trục trặc khi hiển thị. Hãy tải lại trang; nếu vẫn còn lỗi, đăng nhập lại để bắt đầu phiên mới.</p>
        <div><button className="button-secondary" type="button" onClick={() => window.location.reload()}>Tải lại trang</button><button className="button-primary" type="button" onClick={() => window.location.assign("/login")}>Về đăng nhập</button></div>
      </main>;
    }
    return this.props.children;
  }
}
