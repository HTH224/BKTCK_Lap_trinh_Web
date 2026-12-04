import { Router } from "express";
import mongoose from "mongoose";
import Room from "../models/Room.js";
import Tenant from "../models/Tenant.js";
import Contract from "../models/Contract.js";
import User from "../models/User.js";
import requireAuth from "../middleware/requireAuth.js";
import requireOwner from "../middleware/requireOwner.js";

const router = Router();
const roomStatuses = ["available", "reserved", "occupied", "maintenance"];

router.use(requireAuth);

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
  const description = String(body.description || "").trim();
  const imageUrl = String(body.imageUrl || "").trim();
  const imageSource = String(body.imageSource || "").trim();
  const propertyAddress = String(body.propertyAddress || "").trim();
  const amenities = Array.isArray(body.amenities)
    ? body.amenities.map((item) => String(item).trim()).filter(Boolean).slice(0, 12)
    : String(body.amenities || "").split(",").map((item) => item.trim()).filter(Boolean).slice(0, 12);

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
  if (description.length > 500) {
    return { error: "Mô tả không được dài quá 500 ký tự." };
  }
  if (propertyAddress.length > 250) {
    return { error: "Địa chỉ nhà trọ không được dài quá 250 ký tự." };
  }
  for (const [label, value] of [["Ảnh phòng", imageUrl], ["Nguồn ảnh", imageSource]]) {
    if (value && (!/^https?:\/\//i.test(value) || value.length > 1000)) {
      return { error: `${label} cần là đường dẫn http hoặc https hợp lệ.` };
    }
  }

  return { room: { roomNumber, floor, area, monthlyRent, status, note, description, imageUrl, imageSource, amenities, propertyAddress } };
}

function isDuplicateRoom(error) {
  return error.code === 11000;
}

router.get("/available", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
    if (!ownerEmail) return res.json({ rooms: [] });
    const owner = await User.findOne({ email: ownerEmail }).select("_id");
    if (!owner) return res.json({ rooms: [] });
    const rooms = await Room.find({ ownerId: owner.id, status: "available" })
      .select("roomNumber floor area monthlyRent status note description imageUrl imageSource amenities propertyAddress")
      .sort({ roomNumber: 1 });
    return res.json({ rooms });
  } catch (error) {
    return next(error);
  }
});

router.use(requireOwner);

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
    if (result.room.status === "reserved") {
      return res.status(400).json({ message: "Trạng thái chờ hợp đồng được hệ thống tự cập nhật khi có đề nghị thuê." });
    }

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

    const currentRoom = await Room.findOne({ _id: req.params.id, ownerId: req.auth.sub }).select("status");
    if (!currentRoom) return res.status(404).json({ message: "Không tìm thấy phòng." });
    if ((currentRoom.status === "reserved") !== (result.room.status === "reserved")) {
      return res.status(409).json({ message: "Trạng thái chờ hợp đồng chỉ được thay đổi khi đề nghị được chấp nhận, từ chối hoặc hủy." });
    }

    if (result.room.status === "available") {
      const [hasTenant, hasContract] = await Promise.all([
        Tenant.exists({ roomId: req.params.id, ownerId: req.auth.sub }),
        Contract.exists({ roomId: req.params.id, ownerId: req.auth.sub, status: { $in: ["pending_owner", "pending_tenant", "signed"] } }),
      ]);
      if (hasTenant || hasContract) {
        return res.status(409).json({ message: "Phòng đang gắn với người thuê hoặc hợp đồng. Hãy kết thúc hồ sơ/hợp đồng trước khi đặt phòng thành còn trống." });
      }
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

    const [hasTenant, hasContract] = await Promise.all([
      Tenant.exists({ roomId: req.params.id, ownerId: req.auth.sub }),
      Contract.exists({ roomId: req.params.id, ownerId: req.auth.sub, status: { $in: ["pending_owner", "pending_tenant", "signed"] } }),
    ]);
    if (hasTenant || hasContract) {
      return res.status(409).json({ message: "Phòng đang được dùng trong hồ sơ người thuê hoặc hợp đồng. Hãy kết thúc hồ sơ trước khi xóa." });
    }

    const room = await Room.findOneAndDelete({ _id: req.params.id, ownerId: req.auth.sub });
    if (!room) return res.status(404).json({ message: "Không tìm thấy phòng." });
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export default router;
