import { Router } from "express";
import mongoose from "mongoose";
import Contract from "../models/Contract.js";
import Notification from "../models/Notification.js";
import Tenant from "../models/Tenant.js";
import UtilityBill from "../models/UtilityBill.js";
import requireAuth from "../middleware/requireAuth.js";
import requireOwner from "../middleware/requireOwner.js";

const router = Router();

function databaseReady(res) {
  if (mongoose.connection.readyState === 1) return true;
  res.status(503).json({ message: "Chưa kết nối MongoDB. Hãy kiểm tra file .env." });
  return false;
}

function datePartsInVietnam(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

function money(value) {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(Number(value) || 0) + " ₫";
}

function monthRange(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) return null;
  const [year, monthNumber] = month.split("-").map(Number);
  return { start: new Date(Date.UTC(year, monthNumber - 1, 1)), end: new Date(Date.UTC(year, monthNumber, 1)) };
}

function notificationKey(type, id, month = "") {
  return `${type}:${id}${month ? `:${month}` : ""}`;
}

async function buildCurrentNotifications(ownerId) {
  const todayParts = datePartsInVietnam();
  const today = `${todayParts.year}-${todayParts.month}-${todayParts.day}`;
  const currentMonth = `${todayParts.year}-${todayParts.month}`;
  const todayDate = new Date(`${today}T00:00:00.000Z`);
  const [tenants, signedContracts, dueBills, pendingContracts] = await Promise.all([
    Tenant.find({ ownerId }).populate("roomId", "roomNumber monthlyRent").sort({ fullName: 1 }),
    Contract.find({ ownerId, status: "signed" }).select("roomId tenant.email terms.startDate terms.endDate terms.paymentDueDay signedAt"),
    UtilityBill.find({ ownerId, dueDate: { $lte: todayDate } }).populate("tenantId", "fullName").populate("roomId", "roomNumber"),
    Contract.find({ ownerId, status: "pending_owner" }).sort({ createdAt: -1 }),
  ]);

  const items = [];
  for (const tenant of tenants) {
    const room = tenant.roomId;
    const recordedPaymentMonth = String(tenant.paymentMonth || "");
    const monthlyRent = Number(room?.monthlyRent) || 0;
    const recordedAmountPaid = Number(tenant.amountPaid) || 0;
    if (!room || !monthRange(recordedPaymentMonth) || recordedPaymentMonth > currentMonth || monthlyRent <= 0) continue;
    // Tenant records keep the latest recorded payment month. Once that month is
    // fully paid, the next calendar month starts a fresh rent cycle automatically.
    const paymentMonth = recordedPaymentMonth < currentMonth && recordedAmountPaid >= monthlyRent
      ? currentMonth
      : recordedPaymentMonth;
    const paymentMonthRange = monthRange(paymentMonth);
    const amountPaid = paymentMonth === recordedPaymentMonth ? recordedAmountPaid : 0;
    const amountDue = Math.max(monthlyRent - amountPaid, 0);
    if (!paymentMonthRange || amountDue <= 0) continue;

    const matchingContracts = signedContracts.filter((contract) => (
      String(contract.roomId) === String(room._id)
      && String(contract.tenant?.email || "").toLowerCase() === tenant.email.toLowerCase()
      && contract.terms?.startDate < paymentMonthRange.end
      && contract.terms?.endDate >= paymentMonthRange.start
    )).sort((left, right) => new Date(right.signedAt || 0) - new Date(left.signedAt || 0));
    const dueDay = Math.min(Math.max(Number(matchingContracts[0]?.terms?.paymentDueDay) || 5, 1), 28);
    const scheduledDueDate = `${paymentMonth}-${String(dueDay).padStart(2, "0")}`;
    const contractStartDate = matchingContracts[0]?.terms?.startDate
      ? new Date(matchingContracts[0].terms.startDate).toISOString().slice(0, 10)
      : scheduledDueDate;
    const dueDateValue = contractStartDate > scheduledDueDate ? contractStartDate : scheduledDueDate;
    if (dueDateValue > today) continue;

    items.push({
      key: notificationKey("rent", tenant._id, paymentMonth),
      type: "rent_due",
      title: dueDateValue === today ? "Đến hạn nộp tiền trọ" : "Tiền trọ đang quá hạn",
      message: `Phòng ${room.roomNumber} · ${tenant.fullName} còn thiếu ${money(amountDue)}.`,
      href: "/owner/tenants",
      dueDate: new Date(`${dueDateValue}T00:00:00.000Z`),
      amount: amountDue,
      eventAt: new Date(`${dueDateValue}T00:00:00.000Z`),
    });
  }

  for (const bill of dueBills) {
    const amountDue = Math.max(Number(bill.totalAmount || 0) - Number(bill.amountPaid || 0), 0);
    if (amountDue <= 0) continue;
    const tenant = bill.tenantId;
    const room = bill.roomId;
    items.push({
      key: notificationKey("bill", bill._id),
      type: "bill_due",
      title: new Date(bill.dueDate).toISOString().slice(0, 10) === today ? "Đến hạn hóa đơn điện nước" : "Hóa đơn điện nước quá hạn",
      message: `Phòng ${room?.roomNumber || "—"} · ${tenant?.fullName || "Người thuê"} còn thiếu ${money(amountDue)}.`,
      href: "/owner/bills",
      dueDate: bill.dueDate,
      amount: amountDue,
      eventAt: bill.dueDate,
    });
  }

  for (const contract of pendingContracts) {
    const isRenewal = Boolean(contract.renewalOf);
    items.push({
      key: notificationKey(isRenewal ? "renewal" : "contract", contract._id),
      type: isRenewal ? "renewal_request" : "contract_request",
      title: isRenewal ? "Có yêu cầu gia hạn hợp đồng" : "Có đề nghị thuê phòng mới",
      message: `${contract.tenant?.fullName || "Người thuê"} · phòng ${contract.roomSnapshot?.roomNumber || "—"}.`,
      href: "/owner/contracts",
      dueDate: null,
      amount: null,
      eventAt: contract.createdAt || new Date(),
    });
  }

  return items;
}

router.use(requireAuth);
router.use(requireOwner);

router.get("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const ownerId = req.auth.sub;
    const items = await buildCurrentNotifications(ownerId);
    // Payment requests are created by the payment flow and stay visible until
    // the owner confirms or rejects them. Rebuild only the scheduled alerts.
    await Notification.updateMany({ ownerId, type: { $ne: "payment_request" } }, { $set: { active: false } });
    await Promise.all(items.map((item) => Notification.findOneAndUpdate(
      { ownerId, key: item.key },
      {
        $set: { ...item, ownerId, active: true },
        $setOnInsert: { isRead: false },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    )));
    const notifications = await Notification.find({ ownerId, active: true }).sort({ isRead: 1, eventAt: -1 });
    return res.json({ notifications, unreadCount: notifications.filter((item) => !item.isRead).length });
  } catch (error) {
    return next(error);
  }
});

router.post("/read-all", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    await Notification.updateMany({ ownerId: req.auth.sub, active: true, isRead: false }, { $set: { isRead: true } });
    return res.json({ message: "Đã đánh dấu các thông báo là đã đọc." });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/read", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Mã thông báo không hợp lệ." });
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.auth.sub, active: true },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!notification) return res.status(404).json({ message: "Không tìm thấy thông báo." });
    return res.json({ notification });
  } catch (error) {
    return next(error);
  }
});

export default router;
