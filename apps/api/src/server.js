import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import authRoutes from "./routes/authRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";
import tenantRoutes from "./routes/tenantRoutes.js";
import contractRoutes from "./routes/contractRoutes.js";
import billRoutes from "./routes/billRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";

const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);
dotenv.config({ path: path.resolve(currentDirectory, "../../../.env") });

const app = express();
const port = process.env.PORT || 4000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "API đã sẵn sàng.",
    databaseReady: mongoose.connection.readyState === 1,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/rooms", roomRoutes);
app.use("/api/tenants", tenantRoutes);
app.use("/api/contracts", contractRoutes);
app.use("/api/bills", billRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/notifications", notificationRoutes);

app.use((err, req, res, next) => {
  console.error("Lỗi xử lý yêu cầu:", err.message);
  if (err.name === "ValidationError") {
    const fields = Object.keys(err.errors || {}).map((field) => field.split(".").pop());
    return res.status(400).json({
      message: fields.length
        ? `Thông tin chưa hợp lệ ở mục: ${[...new Set(fields)].join(", ")}. Hãy kiểm tra lại biểu mẫu.`
        : "Thông tin chưa hợp lệ. Hãy kiểm tra lại biểu mẫu.",
    });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ message: "Một trong các mã hoặc giá trị đã nhập chưa hợp lệ." });
  }
  res.status(500).json({ message: "Có lỗi máy chủ. Vui lòng thử lại." });
});

if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => console.log("Đã kết nối MongoDB."))
    .catch((error) => console.error("Không kết nối được MongoDB:", error.message));
} else {
  console.warn("Chưa có MONGODB_URI. API chạy được nhưng chức năng tài khoản chưa hoạt động.");
}

app.listen(port, "0.0.0.0", () => {
  console.log("API đang chạy tại http://localhost:" + port);
});
