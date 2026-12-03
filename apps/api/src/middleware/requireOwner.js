import mongoose from "mongoose";
import User from "../models/User.js";

export default async function requireOwner(req, res, next) {
  const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  if (!ownerEmail) {
    return res.status(503).json({ message: "Máy chủ chưa cấu hình email chủ nhà (OWNER_EMAIL)." });
  }
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ message: "Chưa kết nối MongoDB." });
  }

  try {
    const user = await User.findById(req.auth.sub).select("email");
    if (!user) return res.status(401).json({ message: "Tài khoản không còn tồn tại." });
    if (String(user.email).trim().toLowerCase() !== ownerEmail) {
      return res.status(403).json({ message: "Tài khoản này không có quyền quản lý phòng." });
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
