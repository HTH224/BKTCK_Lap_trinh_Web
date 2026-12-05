import { Router } from "express";
import mongoose from "mongoose";
import Contract from "../models/Contract.js";
import Room from "../models/Room.js";
import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import requireAuth from "../middleware/requireAuth.js";

const router = Router();
const activeStatuses = ["pending_owner", "pending_tenant"];
const allowedDurations = [1, 3, 6, 12, 24];

function databaseReady(res) {
  if (mongoose.connection.readyState === 1) return true;
  res.status(503).json({ message: "Chưa kết nối MongoDB. Hãy kiểm tra file .env." });
  return false;
}

function actorRole(req) {
  const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  return ownerEmail && String(req.auth.email || "").trim().toLowerCase() === ownerEmail ? "owner" : "tenant";
}

function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

function renewalStartDate(endDate) {
  const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date());
  const values = Object.fromEntries(todayParts.map(({ type, value }) => [type, value]));
  const today = `${values.year}-${values.month}-${values.day}`;
  const next = new Date(endDate);
  next.setUTCHours(0, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + 1);
  const nextDay = next.toISOString().slice(0, 10);
  return nextDay > today ? nextDay : today;
}

function readTerms(raw = {}, fallback = {}) {
  const monthlyRent = Number(raw.monthlyRent ?? fallback.monthlyRent);
  const depositMonths = Number(raw.depositMonths ?? fallback.depositMonths ?? 1);
  const durationMonths = Number(raw.durationMonths ?? fallback.durationMonths ?? 12);
  const paymentDueDay = Number(raw.paymentDueDay ?? fallback.paymentDueDay ?? 5);
  const paymentMethod = String(raw.paymentMethod ?? fallback.paymentMethod ?? "Chuyển khoản");
  const electricityPrice = Number(raw.electricityPrice ?? fallback.electricityPrice ?? 3500);
  const waterPrice = Number(raw.waterPrice ?? fallback.waterPrice ?? 15000);
  const internetPrice = Number(raw.internetPrice ?? fallback.internetPrice ?? 100000);
  const additionalTerms = String(raw.additionalTerms ?? fallback.additionalTerms ?? "").trim();
  const rawStart = raw.startDate ?? fallback.startDate ?? "";
  const startValue = rawStart instanceof Date ? rawStart.toISOString().slice(0, 10) : String(rawStart).slice(0, 10);
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(startValue) ? new Date(`${startValue}T00:00:00.000Z`) : new Date("invalid");
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  if (!Number.isInteger(monthlyRent) || monthlyRent < 1 || monthlyRent > 1000000000) {
    return { error: "Giá thuê cần là số nguyên dương, tối đa 1 tỷ đồng." };
  }
  if (![0, 1, 2, 3].includes(depositMonths)) return { error: "Tiền cọc cần chọn 0, 1, 2 hoặc 3 tháng." };
  if (!allowedDurations.includes(durationMonths)) return { error: "Thời hạn cần chọn 1, 3, 6, 12 hoặc 24 tháng." };
  if (Number.isNaN(startDate.getTime()) || startDate < today) return { error: "Ngày bắt đầu phải là hôm nay hoặc một ngày trong tương lai." };
  if (!Number.isInteger(paymentDueDay) || paymentDueDay < 1 || paymentDueDay > 28) return { error: "Ngày thanh toán cần từ ngày 1 đến ngày 28 hằng tháng." };
  if (!["Chuyển khoản", "Tiền mặt"].includes(paymentMethod)) return { error: "Hãy chọn phương thức thanh toán hợp lệ." };
  for (const [label, value] of [["Giá điện", electricityPrice], ["Giá nước", waterPrice], ["Phí Internet", internetPrice]]) {
    if (!Number.isInteger(value) || value < 0 || value > 10000000) return { error: `${label} cần là số nguyên từ 0 đến 10.000.000 đồng.` };
  }
  if (additionalTerms.length > 1000) return { error: "Điều khoản bổ sung không được dài quá 1.000 ký tự." };

  return {
    terms: {
      monthlyRent,
      depositMonths,
      depositAmount: monthlyRent * depositMonths,
      durationMonths,
      startDate,
      endDate: addMonths(startDate, durationMonths),
      paymentDueDay,
      paymentMethod,
      electricityPrice,
      waterPrice,
      internetPrice,
      additionalTerms,
    },
  };
}

function readPartyInput(raw = {}, current = {}, requireAddress = false) {
  const fullName = String(raw.fullName ?? current.fullName ?? "").normalize("NFC").trim();
  const phone = String(raw.phone ?? current.phone ?? "").trim();
  const identityNumber = String(raw.identityNumber ?? current.identityNumber ?? "").trim();
  const address = String(raw.address ?? current.address ?? "").trim();
  if (fullName.length < 2 || fullName.length > 80) {
    return { error: "Họ và tên ghi trên hợp đồng cần có từ 2 đến 80 ký tự." };
  }
  if (!/^[0-9+().\-\s]{8,20}$/.test(phone) || phone.replace(/\D/g, "").length < 8) {
    return { error: "Số điện thoại liên hệ cần có từ 8 đến 20 ký tự hợp lệ." };
  }
  if (identityNumber.length > 30 || address.length > 250) return { error: "Thông tin giấy tờ hoặc địa chỉ vượt quá độ dài cho phép." };
  if (requireAddress && address.length < 5) return { error: "Địa chỉ thường trú cần có ít nhất 5 ký tự để ghi vào hợp đồng." };
  return { party: { fullName, phone, identityNumber, address } };
}

function historyItem(req, action, contract, note = "") {
  return {
    actorId: req.auth.sub,
    actorRole: actorRole(req),
    action,
    note,
    terms: contract.terms?.toObject ? contract.terms.toObject() : contract.terms,
    propertyAddress: contract.propertyAddress,
    createdAt: new Date(),
  };
}

function usableName(value) {
  const name = typeof value === "string" ? value.normalize("NFC").trim() : "";
  return name.length >= 2 && name.length <= 80 ? name : "";
}

function resolvePartyName(currentName, account, email, fallback) {
  const emailAddress = String(email || account?.email || "").trim();
  const candidates = [
    currentName,
    account?.fullName,
    account?.name,
    emailAddress.split("@")[0]?.replace(/[._+-]+/g, " "),
  ];
  return candidates.map(usableName).find(Boolean) || fallback;
}

async function readAccountForContract(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return User.collection.findOne(
    { _id: new mongoose.Types.ObjectId(String(id)) },
    { projection: { fullName: 1, name: 1, email: 1 } }
  );
}

async function repairContractPartyNames(contract) {
  if (!contract) return contract;
  const ownerName = usableName(contract.owner?.fullName);
  const tenantName = usableName(contract.tenant?.fullName);
  if (ownerName && tenantName) return contract;

  const [ownerAccount, tenantAccount] = await Promise.all([
    ownerName ? null : readAccountForContract(contract.ownerId),
    tenantName ? null : readAccountForContract(contract.tenantId),
  ]);
  const resolvedOwnerName = ownerName || resolvePartyName("", ownerAccount, contract.owner?.email, "Chủ trọ");
  const resolvedTenantName = tenantName || resolvePartyName("", tenantAccount, contract.tenant?.email, "Người thuê");

  if (contract.owner) contract.owner.fullName = resolvedOwnerName;
  else contract.owner = { fullName: resolvedOwnerName, email: ownerAccount?.email || "" };
  if (contract.tenant) contract.tenant.fullName = resolvedTenantName;
  else contract.tenant = { fullName: resolvedTenantName, email: tenantAccount?.email || "" };
  return contract;
}

async function findVisibleContract(req, id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const query = actorRole(req) === "owner"
    ? { _id: id, ownerId: req.auth.sub }
    : { _id: id, tenantId: req.auth.sub };
  return repairContractPartyNames(await Contract.findOne(query));
}

async function releaseReservation(contract) {
  await Room.updateOne(
    { _id: contract.roomId, ownerId: contract.ownerId, status: "reserved" },
    { $set: { status: "available" } }
  );
}

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const query = actorRole(req) === "owner"
      ? { ownerId: req.auth.sub }
      : { tenantId: req.auth.sub };
    const contracts = await Contract.find(query).sort({ updatedAt: -1 });
    await Promise.all(contracts.map(repairContractPartyNames));
    return res.json({ contracts });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  let reservedRoomId = null;
  try {
    if (!databaseReady(res)) return;
    if (actorRole(req) !== "tenant") return res.status(403).json({ message: "Chỉ tài khoản người thuê mới có thể gửi đề nghị thuê phòng." });

    const tenantUser = await readAccountForContract(req.auth.sub);
    const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
    const ownerUser = ownerEmail
      ? await User.collection.findOne({ email: ownerEmail }, { projection: { fullName: 1, name: 1, email: 1 } })
      : null;
    if (!tenantUser || !ownerUser) return res.status(503).json({ message: "Chưa tìm thấy tài khoản chủ trọ được cấu hình." });
    const tenantFullName = resolvePartyName("", tenantUser, tenantUser.email, "Người thuê");
    const ownerFullName = resolvePartyName("", ownerUser, ownerUser.email, "Chủ trọ");

    if (!mongoose.isValidObjectId(req.body.roomId)) return res.status(400).json({ message: "Mã phòng không hợp lệ." });
    const room = await Room.findOne({ _id: req.body.roomId, ownerId: ownerUser._id, status: "available" });
    if (!room) return res.status(409).json({ message: "Phòng này vừa được chọn hoặc không còn trống. Hãy tải lại danh sách phòng." });
    if (await Contract.exists({ roomId: room.id, status: "signed", "terms.endDate": { $gte: new Date() } })) {
      return res.status(409).json({ message: "Phòng đang có hợp đồng còn thời hạn. Chủ trọ cần kiểm tra hồ sơ trước khi nhận đề nghị mới." });
    }

    const partyResult = readPartyInput({
      ...(req.body.tenant || {}),
      fullName: req.body.tenant?.fullName ?? tenantFullName,
    }, {}, true);
    if (partyResult.error) return res.status(400).json({ message: partyResult.error });
    const propertyAddress = String(room.propertyAddress || "").trim();
    if (propertyAddress.length < 5) return res.status(409).json({ message: "Chủ trọ chưa cập nhật địa chỉ cho phòng này. Hãy báo chủ trọ bổ sung trong phần Quản lý phòng." });
    const termsResult = readTerms(req.body.terms, {
      monthlyRent: room.monthlyRent,
      startDate: new Date().toISOString().slice(0, 10),
    });
    if (termsResult.error) return res.status(400).json({ message: termsResult.error });

    const existingTenant = await Tenant.exists({ ownerId: ownerUser._id, email: tenantUser.email });
    if (existingTenant) return res.status(409).json({ message: "Email này đã có hồ sơ người thuê. Chủ trọ cần kết thúc hồ sơ hiện tại trước khi tạo hợp đồng mới." });

    const activeForTenant = await Contract.exists({ tenantId: tenantUser._id, status: { $in: activeStatuses } });
    if (activeForTenant) return res.status(409).json({ message: "Bạn đang có một đề nghị thuê phòng chờ xử lý. Hãy hoàn tất hoặc hủy đề nghị đó trước." });

    const reservation = await Room.findOneAndUpdate(
      { _id: room.id, ownerId: ownerUser._id, status: "available" },
      { $set: { status: "reserved" } },
      { new: true }
    );
    if (!reservation) return res.status(409).json({ message: "Phòng vừa được người khác đặt trước. Hãy tải lại danh sách." });
    reservedRoomId = reservation.id;

    const contract = await Contract.create({
      ownerId: ownerUser._id,
      tenantId: tenantUser._id,
      roomId: reservation.id,
      roomSnapshot: { roomNumber: reservation.roomNumber, floor: reservation.floor, area: reservation.area },
      owner: { fullName: ownerFullName, email: ownerUser.email },
      tenant: { email: tenantUser.email, ...partyResult.party },
      propertyAddress,
      terms: termsResult.terms,
      status: "pending_owner",
      proposedBy: "tenant",
    });
    contract.history.push(historyItem(req, "proposed", contract, "Người thuê gửi đề nghị thuê phòng."));
    await contract.save();
    return res.status(201).json({ contract });
  } catch (error) {
    if (reservedRoomId) {
      await Room.updateOne({ _id: reservedRoomId, status: "reserved" }, { $set: { status: "available" } }).catch(() => {});
    }
    if (error.code === 11000) return res.status(409).json({ message: "Đề nghị này đã được tạo. Hãy tải lại danh sách hợp đồng." });
    return next(error);
  }
});

router.post("/:id/renewal", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (actorRole(req) !== "tenant") return res.status(403).json({ message: "Chỉ người thuê của hợp đồng mới được gửi yêu cầu gia hạn." });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Mã hợp đồng không hợp lệ." });

    const current = await Contract.findOne({ _id: req.params.id, tenantId: req.auth.sub, status: "signed" });
    if (!current) return res.status(404).json({ message: "Không tìm thấy hợp đồng đang có hiệu lực để gia hạn." });
    const existingRequest = await Contract.exists({ renewalOf: current._id, status: { $in: activeStatuses } });
    if (existingRequest) return res.status(409).json({ message: "Yêu cầu gia hạn cho hợp đồng này đang chờ xử lý." });

    const room = await Room.findOne({ _id: current.roomId, ownerId: current.ownerId, status: "occupied" });
    if (!room) return res.status(409).json({ message: "Phòng hiện không còn ở trạng thái đang thuê nên chưa thể gia hạn." });
    await repairContractPartyNames(current);
    const partyResult = readPartyInput(req.body.tenant, current.tenant.toObject(), true);
    if (partyResult.error) return res.status(400).json({ message: partyResult.error });

    const termsResult = readTerms(req.body.terms, {
      ...current.terms.toObject(),
      startDate: renewalStartDate(current.terms.endDate),
    });
    if (termsResult.error) return res.status(400).json({ message: termsResult.error });
    if (termsResult.terms.startDate <= current.terms.endDate) {
      return res.status(400).json({ message: "Ngày bắt đầu gia hạn phải sau ngày kết thúc hợp đồng hiện tại." });
    }

    const account = await User.findById(req.auth.sub).select("email");
    if (!account) return res.status(401).json({ message: "Tài khoản người thuê không còn tồn tại." });
    const renewal = await Contract.create({
      ownerId: current.ownerId,
      tenantId: current.tenantId,
      roomId: current.roomId,
      roomSnapshot: current.roomSnapshot.toObject ? current.roomSnapshot.toObject() : current.roomSnapshot,
      owner: current.owner.toObject(),
      tenant: { ...current.tenant.toObject(), ...partyResult.party },
      propertyAddress: current.propertyAddress,
      terms: termsResult.terms,
      status: "pending_owner",
      proposedBy: "tenant",
      renewalOf: current._id,
    });
    renewal.history.push(historyItem(req, "proposed", renewal, `Người thuê đề nghị gia hạn hợp đồng phòng ${room.roomNumber}.`));
    await renewal.save();
    return res.status(201).json({ contract: renewal, renewalOf: current._id });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Yêu cầu gia hạn đã được tạo. Hãy tải lại danh sách hợp đồng." });
    return next(error);
  }
});

router.post("/:id/accept", async (req, res, next) => {
  let createdTenantId = null;
  let roomBecameOccupied = false;
  let renewalRoomRentBefore = null;
  let renewalRoomRentChanged = false;
  let signedContractId = null;
  try {
    if (!databaseReady(res)) return;
    const role = actorRole(req);
    const contract = await findVisibleContract(req, req.params.id);
    if (!contract) return res.status(404).json({ message: "Không tìm thấy hợp đồng." });

    if (role === "owner") {
      if (contract.status !== "pending_owner" || contract.proposedBy !== "tenant") {
        return res.status(409).json({ message: "Hợp đồng này không chờ chủ trọ duyệt." });
      }
      if (!contract.owner.phone || String(contract.owner.address || "").trim().length < 5) {
        return res.status(400).json({ message: "Hãy mở mục Thương lượng để bổ sung số điện thoại và địa chỉ của chủ trọ trước khi duyệt." });
      }
      contract.ownerAcceptedAt = new Date();
      contract.status = "pending_tenant";
      contract.history.push(historyItem(req, "accepted", contract, "Chủ trọ chấp nhận các điều khoản."));
      await contract.save();
      return res.json({ contract });
    }

    if (contract.status !== "pending_tenant" || !contract.ownerAcceptedAt) {
      return res.status(409).json({ message: "Hợp đồng chưa được chủ trọ chấp nhận các điều khoản." });
    }
    const existingTenant = await Tenant.findOne({ ownerId: contract.ownerId, email: contract.tenant.email });
    if (existingTenant && String(existingTenant.roomId) !== String(contract.roomId)) {
      return res.status(409).json({ message: "Tài khoản này đang gắn với một phòng khác. Chủ trọ cần kết thúc hồ sơ cũ trước khi ký." });
    }
    const isRenewal = Boolean(contract.renewalOf);
    if (isRenewal && !existingTenant) {
      return res.status(409).json({ message: "Không tìm thấy hồ sơ thuê hiện tại để hoàn tất gia hạn. Hãy nhờ chủ trọ kiểm tra hồ sơ người thuê." });
    }
    const roomBeforeSigning = isRenewal
      ? await Room.findOne({ _id: contract.roomId, ownerId: contract.ownerId, status: "occupied" })
      : null;
    if (isRenewal && !roomBeforeSigning) {
      return res.status(409).json({ message: "Phòng không còn ở trạng thái đang thuê nên chưa thể hoàn tất gia hạn." });
    }

    const now = new Date();
    const signed = await Contract.findOneAndUpdate(
      { _id: contract.id, tenantId: req.auth.sub, status: "pending_tenant", ownerAcceptedAt: { $ne: null } },
      { $set: {
        status: "signed",
        tenantAcceptedAt: now,
        signedAt: now,
        "owner.fullName": resolvePartyName(contract.owner?.fullName, null, contract.owner?.email, "Chủ trọ"),
        "tenant.fullName": resolvePartyName(contract.tenant?.fullName, null, contract.tenant?.email, "Người thuê"),
      } },
      { new: true, runValidators: true }
    );
    if (!signed) return res.status(409).json({ message: "Hợp đồng vừa thay đổi. Hãy tải lại trước khi xác nhận." });
    signedContractId = signed.id;

    if (existingTenant) {
      existingTenant.fullName = signed.tenant.fullName;
      existingTenant.phone = signed.tenant.phone;
      await existingTenant.save();
    } else {
      const created = await Tenant.create({
        ownerId: signed.ownerId,
        fullName: signed.tenant.fullName,
        email: signed.tenant.email,
        phone: signed.tenant.phone,
        roomId: signed.roomId,
        paymentMonth: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
        amountPaid: 0,
      });
      createdTenantId = created.id;
    }

    if (isRenewal) {
      renewalRoomRentBefore = roomBeforeSigning.monthlyRent;
      const roomUpdate = await Room.updateOne(
        { _id: signed.roomId, ownerId: signed.ownerId, status: "occupied" },
        { $set: { monthlyRent: signed.terms.monthlyRent } }
      );
      if (roomUpdate.matchedCount !== 1) throw new Error("Phòng không còn ở trạng thái đang thuê.");
      renewalRoomRentChanged = Number(renewalRoomRentBefore) !== Number(signed.terms.monthlyRent);
    } else {
      const roomUpdate = await Room.updateOne(
        { _id: signed.roomId, ownerId: signed.ownerId, status: "reserved" },
        { $set: { status: "occupied" } }
      );
      if (roomUpdate.modifiedCount !== 1) throw new Error("Phòng không còn ở trạng thái đã giữ chỗ.");
      roomBecameOccupied = true;
    }

    signed.history.push(historyItem(req, "signed", signed, "Người thuê xác nhận; hai bên đã thống nhất phiên bản điều khoản này."));
    await signed.save();
    return res.json({ contract: signed });
  } catch (error) {
    if (signedContractId) {
      await Contract.updateOne(
        { _id: signedContractId, status: "signed" },
        { $set: { status: "pending_tenant", tenantAcceptedAt: null, signedAt: null } }
      ).catch(() => {});
      if (createdTenantId) await Tenant.deleteOne({ _id: createdTenantId }).catch(() => {});
      if (roomBecameOccupied) await Room.updateOne({ _id: (await Contract.findById(signedContractId))?.roomId, status: "occupied" }, { $set: { status: "reserved" } }).catch(() => {});
      if (renewalRoomRentChanged) {
        const signedContract = await Contract.findById(signedContractId).select("roomId ownerId terms.monthlyRent");
        await Room.updateOne(
          { _id: signedContract?.roomId, ownerId: signedContract?.ownerId, status: "occupied", monthlyRent: signedContract?.terms?.monthlyRent },
          { $set: { monthlyRent: renewalRoomRentBefore } }
        ).catch(() => {});
      }
    }
    if (error.code === 11000) return res.status(409).json({ message: "Hồ sơ người thuê đã tồn tại. Hãy kiểm tra lại danh sách người thuê." });
    return next(error);
  }
});

router.post("/:id/counter", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const role = actorRole(req);
    const contract = await findVisibleContract(req, req.params.id);
    if (!contract) return res.status(404).json({ message: "Không tìm thấy hợp đồng." });
    if (contract.status !== "pending_owner" && contract.status !== "pending_tenant") {
      return res.status(409).json({ message: "Hợp đồng đã kết thúc nên không thể sửa điều khoản." });
    }

    const termsResult = readTerms(req.body.terms, contract.terms.toObject());
    if (termsResult.error) return res.status(400).json({ message: termsResult.error });
    contract.terms = termsResult.terms;
    if (role === "owner") {
      const ownerPhone = String(req.body.ownerPhone ?? contract.owner.phone).trim();
      const ownerAddress = String(req.body.ownerAddress ?? contract.owner.address).trim();
      if (!/^[0-9+().\-\s]{8,20}$/.test(ownerPhone) || ownerPhone.replace(/\D/g, "").length < 8) {
        return res.status(400).json({ message: "Số điện thoại chủ trọ cần có từ 8 đến 20 ký tự hợp lệ." });
      }
      if (ownerAddress.length < 5 || ownerAddress.length > 250) {
        return res.status(400).json({ message: "Địa chỉ chủ trọ cần có từ 5 đến 250 ký tự." });
      }
      contract.owner.phone = ownerPhone;
      contract.owner.address = ownerAddress;
      contract.status = "pending_tenant";
      contract.proposedBy = "owner";
      contract.ownerAcceptedAt = new Date();
      contract.tenantAcceptedAt = null;
    } else {
      const partyResult = readPartyInput(req.body.tenant, contract.tenant.toObject(), true);
      if (partyResult.error) return res.status(400).json({ message: partyResult.error });
      contract.tenant.fullName = partyResult.party.fullName;
      contract.tenant.phone = partyResult.party.phone;
      contract.tenant.identityNumber = partyResult.party.identityNumber;
      contract.tenant.address = partyResult.party.address;
      contract.status = "pending_owner";
      contract.proposedBy = "tenant";
      contract.ownerAcceptedAt = null;
      contract.tenantAcceptedAt = null;
    }
    contract.history.push(historyItem(req, "countered", contract, role === "owner" ? "Chủ trọ gửi điều khoản đã chỉnh sửa để người thuê duyệt." : "Người thuê đề xuất thay đổi điều khoản để chủ trọ duyệt."));
    await contract.save();
    return res.json({ contract });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/reject", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    if (actorRole(req) !== "owner") return res.status(403).json({ message: "Chỉ chủ trọ mới có thể từ chối đề nghị thuê." });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Mã hợp đồng không hợp lệ." });
    const contract = await Contract.findOne({ _id: req.params.id, ownerId: req.auth.sub, status: { $in: activeStatuses } });
    if (!contract) return res.status(404).json({ message: "Không tìm thấy đề nghị đang chờ xử lý." });
    contract.status = "rejected";
    contract.history.push(historyItem(req, "rejected", contract, "Chủ trọ từ chối đề nghị thuê."));
    await contract.save();
    if (!contract.renewalOf) await releaseReservation(contract);
    return res.json({ contract });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/cancel", async (req, res, next) => {
  try {
    if (!databaseReady(res)) return;
    const contract = await findVisibleContract(req, req.params.id);
    if (!contract) return res.status(404).json({ message: "Không tìm thấy hợp đồng." });
    if (!activeStatuses.includes(contract.status)) return res.status(409).json({ message: "Hợp đồng đã kết thúc nên không thể hủy." });
    contract.status = "cancelled";
    contract.history.push(historyItem(req, "cancelled", contract, actorRole(req) === "owner" ? "Chủ trọ hủy đề nghị thuê." : "Người thuê rút đề nghị thuê."));
    await contract.save();
    if (!contract.renewalOf) await releaseReservation(contract);
    return res.json({ contract });
  } catch (error) {
    return next(error);
  }
});

export default router;
