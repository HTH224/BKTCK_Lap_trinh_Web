import { useEffect, useState } from "react";

export default function App() {
  const [apiStatus, setApiStatus] = useState("Đang kết nối…");
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((response) => {
        if (!response.ok) throw new Error("API chưa phản hồi.");
        return response.json();
      })
      .then((data) => {
        setApiStatus(data.message);
        setIsConnected(true);
      })
      .catch(() => {
        setApiStatus("Chưa kết nối được API.");
        setIsConnected(false);
      });
  }, []);

  return (
    <main className="page">
      <section className="welcome">
        <div className="mark">NT</div>
        <p className="eyebrow">BÀI TẬP LỚN CUỐI KỲ</p>
        <h1>Quản lý nhà trọ</h1>
        <p className="intro">Nền tảng giúp chủ trọ theo dõi phòng, người thuê, hợp đồng và hóa đơn tại một nơi.</p>
        <div className={"connection " + (isConnected ? "connected" : "waiting")}>
          <span className="dot" />
          <span>{apiStatus}</span>
        </div>
      </section>
      <footer>Giai đoạn 1 · Khởi tạo giao diện và API</footer>
    </main>
  );
}
