import { Router } from "express";
import mongoose from "mongoose";
import Contract from "../models/Contract.js";
import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import UtilityBill from "../models/UtilityBill.js";
import requireAuth from "../middleware/requireAuth.js";
import requireOwner from "../middleware/requireOwner.js";

const router = Router();
const defaultRates = { electricityUnitPrice: 3500, waterUnitPrice: 15000, internetAmount: 100000 };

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

function monthRange(value) {
  const month = String(value || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [year, monthNumber] = month.split("-").map(Number);
  return {
    month,
    start: new Date(Date.UTC(year, monthNumber - 1, 1)),
    end: new Date(Date.UTC(year, monthNumber, 1)),
  };
}

function dueDateForMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 5));
}

function findApplicableContract(ownerId, tenant, room, month) {
  const range = monthRange(month);
  if (!range) return null;
  return Contract.findOne({
    ownerId,
    roomId: room._id,
    status: "signed",
    "tenant.email": tenant.email,
    "terms.startDate": { $lt: range.end },
    "terms.endDate": { $gte: range.start },
  }).sort({ signedAt: -1 });
}

function readBillValues(raw = {}, current = null, contract = null) {
  const value = (key, fallback = 0) => Number(raw[key] ?? current?.[key] ?? fallback);
  const electricityPreviousIndex = value("electricityPreviousIndex");
  const electricityCurrentIndex = value("electricityCurrentIndex", electricityPreviousIndex);
  const waterPreviousIndex = value("waterPreviousIndex");
  const waterCurrentIndex = value("waterCurrentIndex", waterPreviousIndex);
  const lockedContractRates = Boolean(current?.contractId);
  const electricityUnitPrice = lockedContractRates
    ? current.electricityUnitPrice
    : Number(contract?.terms?.electricityPrice ?? raw.electricityUnitPrice ?? current?.electricityUnitPrice ?? defaultRates.electricityUnitPrice);
  const waterUnitPrice = lockedContractRates
    ? current.waterUnitPrice
    : Number(contract?.terms?.waterPrice ?? raw.waterUnitPrice ?? current?.waterUnitPrice ?? defaultRates.waterUnitPrice);
  const internetAmount = lockedContractRates
    ? current.internetAmount
    : Number(contract?.terms?.internetPrice ?? raw.internetAmount ?? current?.internetAmount ?? defaultRates.internetAmount);
  const otherAmount = value("otherAmount");
  const amountPaid = value("amountPaid");
  const otherDescription = String(raw.otherDescription ?? current?.otherDescription ?? "").trim();
  const note = String(raw.note ?? current?.note ?? "").trim();
  const dueDateValue = String(raw.dueDate ?? current?.dueDate?.toISOString?.().slice(0, 10) ?? "").slice(0, 10);
  const parsedDueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDateValue)
    ? new Date(`${dueDateValue}T00:00:00.000Z`)
    : new Date("invalid");
  const dueDate = Number.isFinite(parsedDueDate.getTime()) && parsedDueDate.toISOString().slice(0, 10) === dueDateValue
    ? parsedDueDate
    : new Date("invalid");

  for (const [label, reading] of [
    ["Chỉ số điện đầu kỳ", electricityPreviousIndex],
    ["Chỉ số điện cuối kỳ", electricityCurrentIndex],
    ["Chỉ số nước đầu kỳ", waterPreviousIndex],
    ["Chỉ số nước cuối kỳ", waterCurrentIndex],
  ]) {
    if (!Number.isInteger(reading) || reading < 0 || reading > 100000000) {
      return { error: `${label} cần là số nguyên không âm.` };
    }
  }
  if (electricityCurrentIndex < electricityPreviousIndex) {
    return { error: "Chỉ số điện cuối kỳ phải lớn hơn hoặc bằng chỉ số đầu kỳ." };
  }
  if (waterCurrentIndex < waterPreviousIndex) {
    return { error: "Chỉ số nước cuối kỳ phải lớn hơn hoặc bằng chỉ số đầu kỳ." };
  }
  for (const [label, rate] of [["Đơn giá điện", electricityUnitPrice], ["Đơn giá nước", waterUnitPrice]]) {
    if (!Number.isInteger(rate) || rate < 0 || rate > 10000000) {
      return { error: `${label} cần là số nguyên từ 0 đến 10.000.000 đồng.` };
    }
  }
  for (const [label, amount] of [["Internet", internetAmount], ["Khoản thu khác", otherAmount], ["Tiền đã thu", amountPaid]]) {
    if (!Number.isInteger(amount) || amount < 0 || amount > 3000000000) {
      return { error: `${label} cần là số nguyên không âm, tối đa 3 tỷ đồng.` };
    }
  }
  if (!Number.isFinite(dueDate.getTime())) return { error: "Hạn thanh toán chưa hợp lệ." };
  if (otherDescription.length > 150 || note.length > 300) {
    return { error: "Mô tả khoản thu hoặc ghi chú vượt quá độ dài cho phép." };
  }

  const electricityUsage = electricityCurrentIndex - electricityPreviousIndex;
  const waterUsage = waterCurrentIndex - waterPreviousIndex;
  const totalAmount = electricityUsage * electricityUnitPrice
    + waterUsage * waterUnitPrice
    + internetAmount
    + otherAmount;
  if (!Number.isSafeInteger(totalAmount) || totalAmount > 3000000000) {
    return { error: "Tổng hóa đơn vượt quá giới hạn cho phép. Hãy kiểm tra lại chỉ số và đơn giá." };
  }
  if (amountPaid > totalAmount) return { error: "Số tiền đã thu không thể lớn hơn tổng hóa đơn." };

  return {
    values: {
      electricityPreviousIndex,
      electricityCurrentIndex,
      electricityUsage,
      electricityUnitPrice,
      waterPreviousIndex,
      waterCurrentIndex,
      waterUsage,
      waterUnitPrice,
      internetAmount,
      otherAmount,
      otherDescription,
      totalAmount,
      amountPaid,
      dueDate,
      note,
      contractId: current?.contractId || contract?._id || null,
    },
  };
}

function publicBill(bill) {
  const value = bill.toObject ? bill.toObject() : bill;
  const tenant = value.tenantId && typeof value.tenantId === "object" ? value.tenantId : null;
  const room = value.roomId && typeof value.roomId === "object" ? value.roomId : null;
  const totalAmount = Number(value.totalAmount) || 0;
  const amountPaid = Number(value.amountPaid) || 0;
  const paymentStatus = amountPaid >= totalAmount
    ? "paid"
    : amountPaid > 0
      ? "partial"
      : "unpaid";
  return {
    ...value,
    tenant: tenant ? { _id: tenant._id, fullName: tenant.fullName, email: tenant.email, phone: tenant.phone } : null,
    room: room ? { _id: room._id, roomNumber: room.roomNumber, floor: room.floor, area: room.area } : null,
    amountDue: Math.max(totalAmount - amountPaid, 0),
    paymentStatus,
  };
}

async function populateBill(bill) {
  await bill.populate("tenantId", "fullName email phone");
  await bill.populate("roomId", "roomNumber floor area");
  return publicBill(bill);
}

router.get("/my", requireAuth, async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const account = await User.findById(req.auth.sub).select("email");
    if (!account) return res.status(401).json({ message: "Tài khoản không còn tồn tại." });
    const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
    if (ownerEmail && account.email.toLowerCase() === ownerEmail) {
      return res.status(403).json({ message: "Mục hóa đơn của người thuê chỉ dành cho tài khoản người thuê." });
    }
    const owner = ownerEmail ? await User.findOne({ email: ownerEmail }).select("_id") : null;
    if (!owner) return res.json({ bills: [] });
    const tenant = await Tenant.findOne({ ownerId: owner.id, email: account.email }).select("_id");
    if (!tenant) return res.json({ bills: [] });
    const bills = await UtilityBill.find({ ownerId: owner.id, tenantId: tenant.id })
      .populate("tenantId", "fullName email phone")
      .populate("roomId", "roomNumber floor area")
      .sort({ billingMonth: -1, createdAt: -1 });
    return res.json({ bills: bills.map(publicBill) });
  } catch (error) {
    return next(error);
  }
});

router.use(requireAuth);
router.use(requireOwner);

router.get("/options", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const range = monthRange(req.query.month || currentMonth());
    if (!range) return res.status(400).json({ message: "Hãy chọn kỳ hóa đơn hợp lệ." });
    const tenants = await Tenant.find({ ownerId: req.auth.sub })
      .populate("roomId", "roomNumber floor area monthlyRent status")
      .sort({ fullName: 1 });
    if (!tenants.length) return res.json({ tenants: [] });

    const tenantIds = tenants.map((tenant) => tenant._id);
    const roomIds = tenants.map((tenant) => tenant.roomId?._id).filter(Boolean);
    const [contracts, previousBills] = await Promise.all([
      Contract.find({
        ownerId: req.auth.sub,
        roomId: { $in: roomIds },
        status: "signed",
        "terms.startDate": { $lt: range.end },
        "terms.endDate": { $gte: range.start },
      }).sort({ signedAt: -1 }),
      UtilityBill.find({ ownerId: req.auth.sub, tenantId: { $in: tenantIds }, billingMonth: { $lt: range.month } })
        .sort({ billingMonth: -1, createdAt: -1 }),
    ]);

    const contractByTenant = new Map();
    for (const contract of contracts) {
      const key = `${contract.roomId}:${String(contract.tenant.email).toLowerCase()}`;
      if (!contractByTenant.has(key)) contractByTenant.set(key, contract);
    }
    const previousBillByTenant = new Map();
    for (const bill of previousBills) {
      if (!previousBillByTenant.has(String(bill.tenantId))) previousBillByTenant.set(String(bill.tenantId), bill);
    }

    const options = tenants.filter((tenant) => tenant.roomId).map((tenant) => {
      const key = `${tenant.roomId._id}:${tenant.email.toLowerCase()}`;
      const contract = contractByTenant.get(key);
      const previousBill = previousBillByTenant.get(String(tenant._id));
      return {
        _id: tenant._id,
        fullName: tenant.fullName,
        email: tenant.email,
        phone: tenant.phone,
        room: {
          _id: tenant.roomId._id,
          roomNumber: tenant.roomId.roomNumber,
          floor: tenant.roomId.floor,
          area: tenant.roomId.area,
          monthlyRent: tenant.roomId.monthlyRent,
        },
        contractId: contract?._id || null,
        rateSource: contract ? "contract" : "reference",
        electricityUnitPrice: contract?.terms?.electricityPrice ?? defaultRates.electricityUnitPrice,
        waterUnitPrice: contract?.terms?.waterPrice ?? defaultRates.waterUnitPrice,
        internetAmount: contract?.terms?.internetPrice ?? defaultRates.internetAmount,
        electricityPreviousIndex: previousBill?.electricityCurrentIndex ?? 0,
        waterPreviousIndex: previousBill?.waterCurrentIndex ?? 0,
      };
    });
    return res.json({ tenants: options });
  } catch (error) {
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const query = { ownerId: req.auth.sub };
    if (req.query.month && req.query.month !== "all") {
      if (!monthRange(req.query.month)) return res.status(400).json({ message: "Hãy chọn kỳ hóa đơn hợp lệ." });
      query.billingMonth = req.query.month;
    }
    if (req.query.tenantId) {
      if (!mongoose.isValidObjectId(req.query.tenantId)) return res.status(400).json({ message: "Mã người thuê không hợp lệ." });
      query.tenantId = req.query.tenantId;
    }
    const bills = await UtilityBill.find(query)
      .populate("tenantId", "fullName email phone")
      .populate("roomId", "roomNumber floor area")
      .sort({ billingMonth: -1, createdAt: -1 });
    let visibleBills = bills.map(publicBill);
    if (req.query.status && req.query.status !== "all") {
      visibleBills = visibleBills.filter((bill) => bill.paymentStatus === req.query.status);
    }
    return res.json({ bills: visibleBills });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const tenantId = String(req.body.tenantId || "");
    const billingMonth = String(req.body.billingMonth || "");
    if (!mongoose.isValidObjectId(tenantId)) return res.status(400).json({ message: "Hãy chọn người thuê hợp lệ." });
    if (!monthRange(billingMonth)) return res.status(400).json({ message: "Hãy chọn kỳ hóa đơn hợp lệ." });
    const tenant = await Tenant.findOne({ _id: tenantId, ownerId: req.auth.sub }).populate("roomId", "roomNumber monthlyRent");
    if (!tenant?.roomId) return res.status(404).json({ message: "Không tìm thấy người thuê hoặc phòng đang gắn với hồ sơ." });
    const contract = await findApplicableContract(req.auth.sub, tenant, tenant.roomId, billingMonth);
    const result = readBillValues({
      ...req.body,
      dueDate: req.body.dueDate || dueDateForMonth(billingMonth).toISOString().slice(0, 10),
    }, null, contract);
    if (result.error) return res.status(400).json({ message: result.error });
    const invoiceNumber = `HD-${billingMonth.replace("-", "")}-${tenant.roomId.roomNumber}`;
    const bill = await UtilityBill.create({
      ownerId: req.auth.sub,
      tenantId: tenant._id,
      roomId: tenant.roomId._id,
      contractId: result.values.contractId,
      invoiceNumber,
      billingMonth,
      ...result.values,
    });
    return res.status(201).json({ bill: await populateBill(bill) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Hóa đơn cho người thuê này trong kỳ đã tồn tại." });
    return next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Mã hóa đơn không hợp lệ." });
    const bill = await UtilityBill.findOne({ _id: req.params.id, ownerId: req.auth.sub });
    if (!bill) return res.status(404).json({ message: "Không tìm thấy hóa đơn." });
    const result = readBillValues(req.body, bill, null);
    if (result.error) return res.status(400).json({ message: result.error });
    Object.assign(bill, result.values);
    await bill.save();
    return res.json({ bill: await populateBill(bill) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Mã hóa đơn không hợp lệ." });
    const bill = await UtilityBill.findOne({ _id: req.params.id, ownerId: req.auth.sub });
    if (!bill) return res.status(404).json({ message: "Không tìm thấy hóa đơn." });
    if (bill.amountPaid > 0) return res.status(409).json({ message: "Hóa đơn đã ghi nhận tiền thu nên không thể xóa. Hãy chỉnh sửa để lưu lại lịch sử." });
    await bill.deleteOne();
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export default router;
