import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";
import requireAuth from "../middleware/requireAuth.js";

const router = Router();
const passwordRounds = 10;

function configuredOwnerEmail() {
  return String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
}

function roleForEmail(email) {
  const ownerEmail = configuredOwnerEmail();
  return ownerEmail && String(email).trim().toLowerCase() === ownerEmail ? "owner" : "member";
}

function checkServiceConfig(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: "Chưa kết nối MongoDB. Hãy kiểm tra MONGODB_URI trong file .env." });
    return false;
  }

  if (!process.env.JWT_SECRET) {
    res.status(503).json({ message: "Máy chủ chưa được cấu hình JWT_SECRET." });
    return false;
  }

  return true;
}

function createToken(user) {
  const email = String(user.email || "").trim().toLowerCase();
  return jwt.sign(
    { sub: user.id, email, role: roleForEmail(email) },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

function publicUser(user) {
  const email = user.email || "";
  const fullName = typeof user.fullName === "string" && user.fullName.trim()
    ? user.fullName.trim()
    : email.split("@")[0] || "Người dùng";

  return { id: user.id, fullName, email, role: roleForEmail(email) };
}

router.post("/register", async (req, res, next) => {
  try {
    if (!checkServiceConfig(res)) return;

    const fullName = String(req.body.fullName || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (fullName.length < 2 || fullName.length > 80) {
      return res.status(400).json({ message: "Họ tên cần có từ 2 đến 80 ký tự." });
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Email chưa đúng định dạng." });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: "Mật khẩu cần có ít nhất 8 ký tự." });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "Email này đã được đăng ký." });
    }

    const passwordHash = await bcrypt.hash(password, passwordRounds);
    const user = await User.create({ fullName, email, passwordHash, role: roleForEmail(email) });

    return res.status(201).json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Email này đã được đăng ký." });
    }
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    if (!checkServiceConfig(res)) return;

    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Email hoặc mật khẩu chưa chính xác." });
    }

    return res.json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: "Chưa kết nối MongoDB." });
    }

    const user = await User.findById(req.auth.sub);
    if (!user) return res.status(401).json({ message: "Tài khoản không còn tồn tại." });

    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

export default router;
