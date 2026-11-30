import express from "express";
import cors from "cors";

const app = express();
const port = process.env.PORT || 4000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "API đã sẵn sàng." });
});

app.listen(port, "0.0.0.0", () => {
  console.log("API đang chạy tại http://localhost:" + port);
});
