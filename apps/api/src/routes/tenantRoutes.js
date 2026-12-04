import { Router } from "express";
import mongoose from "mongoose";
import Room from "../models/Room.js";
import Tenant from "../models/Tenant.js";
import Contract from "../models/Contract.js";
import UtilityBill from "../models/UtilityBill.js";
import User from "../models/User.js";
import requireAuth from "../middleware/requireAuth.js";
import requireOwner from "../middleware/requireOwner.js";

const router = Router();

function databaseReady(res) {
  if (mongoose.connection.readyState === 1) return true;
  res.status(503).json({ message: "Chưa kết nối MongoDB. Hãy kiểm tra file .env." });
  return false;
}

function currentPaymentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function publicTenant(tenant) {
  const room = tenant.roomId;
  const monthlyRent = Number(room?.monthlyRent) || 0;
  const amountPaid = Number(tenant.amountPaid) || 0;
  const paymentStatus = amountPaid >= monthlyRent && monthlyRent > 0
    ? "paid"
    : amountPaid > 0
      ? "partial"
      : "unpaid";

  return {
    _id: tenant.id,
    fullName: tenant.fullName,
    email: tenant.email,
    phone: tenant.phone,
    paymentMonth: tenant.paymentMonth,
    amountPaid,
    monthlyRent,
    amountDue: Math.max(monthlyRent - amountPaid, 0),
    paymentStatus,
    room: room ? {
      _id: room.id,
      roomNumber: room.roomNumber,
      floor: room.floor,
      area: room.area,
      status: room.status,
    } : null,
  };
}

function readTenantInput(body, room) {
  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const phone = String(body.phone || "").trim();
  const paymentMonth = String(body.paymentMonth || currentPaymentMonth()).trim();
  const amountPaid = Number(body.amountPaid);

  if (fullName.length < 2 || fullName.length > 80) {
    return { error: "Họ tên người thuê cần có từ 2 đến 80 ký tự." };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Email người thuê chưa đúng định dạng." };
  }
  if (!/^[0-9+().\-\s]{8,20}$/.test(phone) || phone.replace(/\D/g, "").length < 8) {
    return { error: "Số điện thoại cần có từ 8 đến 20 ký tự hợp lệ." };
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(paymentMonth)) {
    return { error: "Hãy chọn kỳ thu tiền hợp lệ." };
  }
  if (!Number.isInteger(amountPaid) || amountPaid < 0 || amountPaid > room.monthlyRent) {
    return { error: "Số tiền đã thu cần là số nguyên từ 0 đến bằng tiền thuê tháng." };
  }

  return { tenant: { fullName, email, phone, paymentMonth, amountPaid } };
}

function isDuplicate(error) {
  return error.code === 11000;
}

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;

    const account = await User.findById(req.auth.sub).select("email");
    if (!account) return res.status(401).json({ message: "Tài khoản không còn tồn tại." });

    const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
    const owner = ownerEmail ? await User.findOne({ email: ownerEmail }).select("_id") : null;
    if (!owner) return res.json({ tenant: null });

    const tenant = await Tenant.findOne({ ownerId: owner.id, email: account.email })
      .populate("roomId", "roomNumber floor area monthlyRent status");
    return res.json({ tenant: tenant ? publicTenant(tenant) : null });
  } catch (error) {
    return next(error);
  }
});

router.use(requireAuth);
router.use(requireOwner);

router.get("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const tenants = await Tenant.find({ ownerId: req.auth.sub })
      .populate("roomId", "roomNumber floor area monthlyRent status")
      .sort({ fullName: 1 });
    return res.json({ tenants: tenants.map(publicTenant) });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const roomId = String(req.body.roomId || "");
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ message: "Hãy chọn phòng trọ hợp lệ." });
    }

    const room = await Room.findOne({ _id: roomId, ownerId: req.auth.sub });
    if (!room) return res.status(404).json({ message: "Không tìm thấy phòng trọ." });
    if (room.status === "maintenance") {
      return res.status(400).json({ message: "Không thể xếp người thuê vào phòng đang bảo trì." });
    }
    if (room.status === "reserved") {
      return res.status(409).json({ message: "Phòng đang được giữ cho một đề nghị hợp đồng. Hãy xử lý đề nghị đó trước." });
    }

    const result = readTenantInput(req.body, room);
    if (result.error) return res.status(400).json({ message: result.error });

    const tenant = await Tenant.create({ ...result.tenant, roomId: room.id, ownerId: req.auth.sub });
    if (room.status !== "occupied") {
      room.status = "occupied";
      await room.save();
    }
    await tenant.populate("roomId", "roomNumber floor area monthlyRent status");
    return res.status(201).json({ tenant: publicTenant(tenant) });
  } catch (error) {
    if (isDuplicate(error)) {
      return res.status(409).json({ message: "Email người thuê hoặc phòng này đã được gán." });
    }
    return next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Hồ sơ người thuê không hợp lệ." });
    }

    const tenant = await Tenant.findOne({ _id: req.params.id, ownerId: req.auth.sub });
    if (!tenant) return res.status(404).json({ message: "Không tìm thấy hồ sơ người thuê." });

    const roomId = String(req.body.roomId || "");
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({ message: "Hãy chọn phòng trọ hợp lệ." });
    }
    const room = await Room.findOne({ _id: roomId, ownerId: req.auth.sub });
    if (!room) return res.status(404).json({ message: "Không tìm thấy phòng trọ." });
    const oldRoomId = String(tenant.roomId);
    const movingRooms = oldRoomId !== roomId;
    if (movingRooms && await Contract.exists({
      ownerId: req.auth.sub,
      roomId: oldRoomId,
      status: "signed",
      "terms.endDate": { $gte: new Date() },
    })) {
      return res.status(409).json({ message: "Phòng đang có hợp đồng còn thời hạn. Hãy kết thúc hợp đồng trước khi chuyển người thuê." });
    }
    if (movingRooms && room.status === "maintenance") {
      return res.status(400).json({ message: "Không thể xếp người thuê vào phòng đang bảo trì." });
    }
    if (movingRooms && room.status === "reserved") {
      return res.status(409).json({ message: "Phòng đang được giữ cho một đề nghị hợp đồng. Hãy xử lý đề nghị đó trước." });
    }

    const result = readTenantInput(req.body, room);
    if (result.error) return res.status(400).json({ message: result.error });

    Object.assign(tenant, result.tenant, { roomId: room.id });
    await tenant.save();

    if (movingRooms) {
      await Room.updateOne(
        { _id: oldRoomId, ownerId: req.auth.sub, status: { $ne: "maintenance" } },
        { $set: { status: "available" } }
      );
    }
    if (room.status !== "occupied") {
      room.status = "occupied";
      await room.save();
    }

    await tenant.populate("roomId", "roomNumber floor area monthlyRent status");
    return res.json({ tenant: publicTenant(tenant) });
  } catch (error) {
    if (isDuplicate(error)) {
      return res.status(409).json({ message: "Email người thuê hoặc phòng này đã được gán." });
    }
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Hồ sơ người thuê không hợp lệ." });
    }

    const tenant = await Tenant.findOne({ _id: req.params.id, ownerId: req.auth.sub });
    if (!tenant) return res.status(404).json({ message: "Không tìm thấy hồ sơ người thuê." });
    if (await UtilityBill.exists({ ownerId: req.auth.sub, tenantId: tenant._id })) {
      return res.status(409).json({ message: "Người thuê đã có hóa đơn lưu trữ. Hãy giữ hồ sơ người thuê để bảo toàn lịch sử thanh toán." });
    }
    if (await Contract.exists({
      ownerId: req.auth.sub,
      roomId: tenant.roomId,
      status: "signed",
      "terms.endDate": { $gte: new Date() },
    })) {
      return res.status(409).json({ message: "Phòng đang có hợp đồng còn thời hạn. Hãy kết thúc hợp đồng trước khi xóa hồ sơ người thuê." });
    }
    await tenant.deleteOne();

    await Room.updateOne(
      { _id: tenant.roomId, ownerId: req.auth.sub, status: { $ne: "maintenance" } },
      { $set: { status: "available" } }
    );
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export default router;
