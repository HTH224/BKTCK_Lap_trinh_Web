import { Router } from "express";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import RentPayment from "../models/RentPayment.js";
import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import UtilityBill from "../models/UtilityBill.js";
import requireAuth from "../middleware/requireAuth.js";
import requireOwner from "../middleware/requireOwner.js";

const router = Router();
const methodLabels = { bank_transfer: "Chuyển khoản", cash: "Tiền mặt" };

function databaseReady(res) {
  if (mongoose.connection.readyState === 1) return true;
  res.status(503).json({ message: "Chưa kết nối MongoDB. Hãy kiểm tra file .env." });
  return false;
}

function currentMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}`;
}

function isMonth(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ""));
}

function paymentView(payment) {
  const value = payment.toObject ? payment.toObject() : payment;
  const tenant = value.tenantId && typeof value.tenantId === "object" ? value.tenantId : null;
  const room = value.roomId && typeof value.roomId === "object" ? value.roomId : null;
  return {
    ...value,
    methodLabel: methodLabels[value.method] || "—",
    tenant: tenant ? { _id: tenant._id, fullName: tenant.fullName, email: tenant.email, phone: tenant.phone } : null,
    room: room ? { _id: room._id, roomNumber: room.roomNumber } : null,
  };
}

async function populatePayment(payment) {
  await payment.populate("tenantId", "fullName email phone");
  await payment.populate("roomId", "roomNumber");
  return paymentView(payment);
}

async function tenantContext(req, res) {
  const account = await User.findById(req.auth.sub).select("email role");
  if (!account) {
    res.status(401).json({ message: "Tài khoản không còn tồn tại." });
    return null;
  }

  const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  if (ownerEmail && account.email.toLowerCase() === ownerEmail) {
    res.status(403).json({ message: "Chức năng thanh toán này dành cho người thuê." });
    return null;
  }

  const owner = ownerEmail ? await User.findOne({ email: ownerEmail }).select("_id") : null;
  if (!owner) return { account, owner: null, tenant: null };

  const tenant = await Tenant.findOne({ ownerId: owner._id, email: account.email })
    .populate("roomId", "roomNumber floor area monthlyRent status");
  return { account, owner, tenant };
}

async function paymentSummary(owner, tenant, month = currentMonth()) {
  if (!owner || !tenant?.roomId) {
    return {
      billingMonth: month,
      tenant: null,
      monthlyRent: 0,
      rentPaid: 0,
      rentDue: 0,
      utilityBill: null,
      utilityPaid: 0,
      utilityDue: 0,
      totalDue: 0,
      latestPayment: null,
    };
  }

  const [bill, latest] = await Promise.all([
    UtilityBill.findOne({ ownerId: owner._id, tenantId: tenant._id, billingMonth: month }),
    RentPayment.findOne({ ownerId: owner._id, tenantId: tenant._id, billingMonth: month }).sort({ createdAt: -1 }),
  ]);
  const monthlyRent = Number(tenant.roomId.monthlyRent) || 0;
  const rentPaid = tenant.paymentMonth === month ? Number(tenant.amountPaid) || 0 : 0;
  const rentDue = Math.max(monthlyRent - rentPaid, 0);
  const utilityPaid = Number(bill?.amountPaid) || 0;
  const utilityDue = Math.max((Number(bill?.totalAmount) || 0) - utilityPaid, 0);

  return {
    billingMonth: month,
    tenant: {
      _id: tenant._id,
      fullName: tenant.fullName,
      email: tenant.email,
      room: { _id: tenant.roomId._id, roomNumber: tenant.roomId.roomNumber },
    },
    monthlyRent,
    rentPaid,
    rentDue,
    utilityBill: bill ? {
      _id: bill._id,
      invoiceNumber: bill.invoiceNumber,
      totalAmount: Number(bill.totalAmount) || 0,
      amountPaid: utilityPaid,
      amountDue: utilityDue,
      dueDate: bill.dueDate,
    } : null,
    utilityPaid,
    utilityDue,
    totalDue: rentDue + utilityDue,
    latestPayment: latest ? paymentView(latest) : null,
  };
}

router.get("/my", requireAuth, async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const context = await tenantContext(req, res);
    if (!context) return;
    return res.json({ summary: await paymentSummary(context.owner, context.tenant) });
  } catch (error) {
    return next(error);
  }
});

router.post("/my", requireAuth, async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const context = await tenantContext(req, res);
    if (!context) return;
    if (!context.owner || !context.tenant?.roomId) {
      return res.status(404).json({ message: "Chưa có hồ sơ thuê được liên kết với tài khoản này." });
    }

    const billingMonth = String(req.body.billingMonth || currentMonth()).trim();
    if (!isMonth(billingMonth) || billingMonth !== currentMonth()) {
      return res.status(400).json({ message: "Bạn chỉ có thể gửi xác nhận cho kỳ thanh toán hiện tại." });
    }
    const method = String(req.body.method || "");
    if (!Object.hasOwn(methodLabels, method)) {
      return res.status(400).json({ message: "Hãy chọn chuyển khoản hoặc tiền mặt." });
    }
    const transactionReference = String(req.body.transactionReference || "").trim();
    if (transactionReference.length > 120) {
      return res.status(400).json({ message: "Mã giao dịch không được dài quá 120 ký tự." });
    }

    const summary = await paymentSummary(context.owner, context.tenant, billingMonth);
    if (summary.totalDue < 1) {
      return res.status(409).json({ message: "Kỳ này đã thanh toán đủ, không cần gửi xác nhận mới." });
    }
    if (summary.latestPayment?.status === "pending") {
      return res.status(409).json({ message: "Bạn đã gửi yêu cầu thanh toán kỳ này. Hãy chờ chủ trọ xác nhận." });
    }

    const payment = await RentPayment.create({
      ownerId: context.owner._id,
      tenantId: context.tenant._id,
      roomId: context.tenant.roomId._id,
      utilityBillId: summary.utilityBill?._id || null,
      billingMonth,
      rentAmount: summary.rentDue,
      utilityAmount: summary.utilityDue,
      totalAmount: summary.totalDue,
      method,
      transactionReference: method === "bank_transfer" ? transactionReference : "",
      status: "pending",
    });

    const notificationMessage = `${context.tenant.fullName} · Phòng ${context.tenant.roomId.roomNumber} · ${methodLabels[method]} · ${new Intl.NumberFormat("vi-VN").format(summary.totalDue)} ₫.`;
    await Notification.findOneAndUpdate(
      { ownerId: context.owner._id, key: `payment_request:${payment._id}` },
      { $set: {
        type: "payment_request",
        title: "Người thuê báo đã thanh toán",
        message: notificationMessage,
        href: "/owner/bills",
        amount: summary.totalDue,
        eventAt: new Date(),
        active: true,
        isRead: false,
      } },
      { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    );

    return res.status(201).json({
      payment: paymentView(payment),
      summary: await paymentSummary(context.owner, context.tenant, billingMonth),
      message: "Đã gửi xác nhận thanh toán. Chủ trọ sẽ kiểm tra và cập nhật trạng thái.",
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Bạn đã có một xác nhận thanh toán đang chờ." });
    return next(error);
  }
});

router.use(requireAuth);
router.use(requireOwner);

router.get("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const billingMonth = String(req.query.month || currentMonth());
    if (!isMonth(billingMonth)) return res.status(400).json({ message: "Kỳ thanh toán chưa hợp lệ." });
    const payments = await RentPayment.find({ ownerId: req.auth.sub, billingMonth })
      .populate("tenantId", "fullName email phone")
      .populate("roomId", "roomNumber")
      .sort({ createdAt: -1 });
    return res.json({ payments: payments.map(paymentView) });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/confirm", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Mã xác nhận thanh toán không hợp lệ." });
    const payment = await RentPayment.findOne({ _id: req.params.id, ownerId: req.auth.sub });
    if (!payment) return res.status(404).json({ message: "Không tìm thấy xác nhận thanh toán." });
    if (payment.status !== "pending") return res.status(409).json({ message: "Yêu cầu này đã được xử lý." });

    const tenant = await Tenant.findOne({ _id: payment.tenantId, ownerId: req.auth.sub }).populate("roomId", "monthlyRent roomNumber");
    if (!tenant?.roomId) return res.status(404).json({ message: "Không tìm thấy hồ sơ người thuê hoặc phòng." });
    const rentPaid = tenant.paymentMonth === payment.billingMonth ? Number(tenant.amountPaid) || 0 : 0;
    const rentDue = Math.max((Number(tenant.roomId.monthlyRent) || 0) - rentPaid, 0);
    const bill = payment.utilityBillId
      ? await UtilityBill.findOne({ _id: payment.utilityBillId, ownerId: req.auth.sub, tenantId: tenant._id, billingMonth: payment.billingMonth })
      : null;
    if (payment.utilityAmount > 0 && !bill) return res.status(409).json({ message: "Hóa đơn điện nước đã thay đổi. Người thuê cần gửi lại xác nhận." });
    const utilityDue = Math.max((Number(bill?.totalAmount) || 0) - (Number(bill?.amountPaid) || 0), 0);
    if (rentDue !== payment.rentAmount || utilityDue !== payment.utilityAmount || payment.totalAmount !== rentDue + utilityDue) {
      return res.status(409).json({ message: "Số phải thu đã thay đổi sau khi gửi xác nhận. Hãy yêu cầu người thuê gửi lại." });
    }

    if (payment.rentAmount > 0) {
      tenant.paymentMonth = payment.billingMonth;
      tenant.amountPaid = rentPaid + payment.rentAmount;
      await tenant.save();
    }
    if (bill && payment.utilityAmount > 0) {
      bill.amountPaid = (Number(bill.amountPaid) || 0) + payment.utilityAmount;
      await bill.save();
    }
    payment.status = "confirmed";
    payment.resolutionNote = "Chủ trọ đã xác nhận đã nhận đủ khoản thanh toán.";
    payment.resolvedAt = new Date();
    await payment.save();
    await Notification.updateOne(
      { ownerId: req.auth.sub, key: `payment_request:${payment._id}` },
      { $set: { active: false, isRead: true } }
    );
    await payment.populate("tenantId", "fullName email phone");
    await payment.populate("roomId", "roomNumber");
    return res.json({ payment: paymentView(payment) });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/reject", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Mã xác nhận thanh toán không hợp lệ." });
    const payment = await RentPayment.findOne({ _id: req.params.id, ownerId: req.auth.sub });
    if (!payment) return res.status(404).json({ message: "Không tìm thấy xác nhận thanh toán." });
    if (payment.status !== "pending") return res.status(409).json({ message: "Yêu cầu này đã được xử lý." });
    const resolutionNote = String(req.body.reason || "").trim();
    if (resolutionNote.length > 240) return res.status(400).json({ message: "Lý do không được dài quá 240 ký tự." });
    payment.status = "rejected";
    payment.resolutionNote = resolutionNote || "Chủ trọ chưa thể xác nhận khoản thanh toán này.";
    payment.resolvedAt = new Date();
    await payment.save();
    await Notification.updateOne(
      { ownerId: req.auth.sub, key: `payment_request:${payment._id}` },
      { $set: { active: false, isRead: true } }
    );
    await payment.populate("tenantId", "fullName email phone");
    await payment.populate("roomId", "roomNumber");
    return res.json({ payment: paymentView(payment) });
  } catch (error) {
    return next(error);
  }
});

export default router;
