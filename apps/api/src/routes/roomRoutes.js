import { Router } from "express";
import mongoose from "mongoose";
import Room from "../models/Room.js";
import Tenant from "../models/Tenant.js";
import requireAuth from "../middleware/requireAuth.js";
import requireOwner from "../middleware/requireOwner.js";

const router = Router();
const roomStatuses = ["available", "occupied", "maintenance"];

router.use(requireAuth);
router.use(requireOwner);

function databaseReady(res) {
  if (mongoose.connection.readyState === 1) return true;
  res.status(503).json({ message: "Chưa kết nối MongoDB. Hãy kiểm tra file .env." });
  return false;
}

function readRoomInput(body) {
  const roomNumber = String(body.roomNumber || "").trim().toUpperCase();
  const floor = Number(body.floor);
  const area = Number(body.area);
  const monthlyRent = Number(body.monthlyRent);
  const status = String(body.status || "available");
  const note = String(body.note || "").trim();

  if (roomNumber.length < 1 || roomNumber.length > 20) {
    return { error: "Mã phòng cần có từ 1 đến 20 ký tự." };
  }
  if (!Number.isInteger(floor) || floor < 0 || floor > 100) {
    return { error: "Tầng cần là số nguyên từ 0 đến 100." };
  }
  if (!Number.isFinite(area) || area < 1 || area > 1000) {
    return { error: "Diện tích cần từ 1 đến 1.000 m²." };
  }
  if (!Number.isInteger(monthlyRent) || monthlyRent < 1 || monthlyRent > 1000000000) {
    return { error: "Giá thuê cần là số nguyên đồng, lớn hơn 0 và không vượt quá 1 tỷ." };
  }
  if (!roomStatuses.includes(status)) {
    return { error: "Tình trạng phòng chưa hợp lệ." };
  }
  if (note.length > 300) {
    return { error: "Ghi chú không được dài quá 300 ký tự." };
  }

  return { room: { roomNumber, floor, area, monthlyRent, status, note } };
}

function isDuplicateRoom(error) {
  return error.code === 11000;
}

router.get("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const rooms = await Room.find({ ownerId: req.auth.sub }).sort({ createdAt: -1 });
    return res.json({ rooms });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const result = readRoomInput(req.body);
    if (result.error) return res.status(400).json({ message: result.error });

    const room = await Room.create({ ...result.room, ownerId: req.auth.sub });
    return res.status(201).json({ room });
  } catch (error) {
    if (isDuplicateRoom(error)) {
      return res.status(409).json({ message: "Mã phòng này đã được dùng trong nhà trọ của bạn." });
    }
    return next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Mã phòng không hợp lệ." });
    }

    const result = readRoomInput(req.body);
    if (result.error) return res.status(400).json({ message: result.error });

    if (result.room.status === "available" && await Tenant.exists({ roomId: req.params.id, ownerId: req.auth.sub })) {
      return res.status(409).json({ message: "Phòng đang có người thuê. Hãy chuyển hoặc xóa hồ sơ trước khi đặt phòng thành còn trống." });
    }

    const room = await Room.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.auth.sub },
      result.room,
      { new: true, runValidators: true }
    );
    if (!room) return res.status(404).json({ message: "Không tìm thấy phòng." });
    return res.json({ room });
  } catch (error) {
    if (isDuplicateRoom(error)) {
      return res.status(409).json({ message: "Mã phòng này đã được dùng trong nhà trọ của bạn." });
    }
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Mã phòng không hợp lệ." });
    }

    const hasTenant = await Tenant.exists({ roomId: req.params.id, ownerId: req.auth.sub });
    if (hasTenant) {
      return res.status(409).json({ message: "Phòng đang được gán cho người thuê. Hãy chuyển hoặc xóa hồ sơ người thuê trước." });
    }

    const room = await Room.findOneAndDelete({ _id: req.params.id, ownerId: req.auth.sub });
    if (!room) return res.status(404).json({ message: "Không tìm thấy phòng." });
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export default router;
