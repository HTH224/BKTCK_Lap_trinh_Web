import jwt from "jsonwebtoken";

export default function requireAuth(req, res, next) {
  const authorization = req.headers.authorization || "";
  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Vui lòng đăng nhập để tiếp tục." });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "Máy chủ chưa được cấu hình JWT_SECRET." });
  }

  try {
    req.auth = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
  }
}
