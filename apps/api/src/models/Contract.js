import mongoose from "mongoose";

const partySchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 20, default: "" },
  identityNumber: { type: String, trim: true, maxlength: 30, default: "" },
  address: { type: String, trim: true, maxlength: 250, default: "" },
}, { _id: false });

const termsSchema = new mongoose.Schema({
  monthlyRent: { type: Number, required: true, min: 1, max: 1000000000 },
  depositMonths: { type: Number, required: true, enum: [0, 1, 2, 3] },
  depositAmount: { type: Number, required: true, min: 0, max: 3000000000 },
  durationMonths: { type: Number, required: true, enum: [1, 3, 6, 12, 24] },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  paymentDueDay: { type: Number, required: true, min: 1, max: 28 },
  paymentMethod: { type: String, enum: ["Chuyển khoản", "Tiền mặt"], default: "Chuyển khoản" },
  electricityPrice: { type: Number, required: true, min: 0, max: 10000000 },
  waterPrice: { type: Number, required: true, min: 0, max: 10000000 },
  internetPrice: { type: Number, required: true, min: 0, max: 10000000 },
  additionalTerms: { type: String, trim: true, maxlength: 1000, default: "" },
}, { _id: false });

const historySchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  actorRole: { type: String, enum: ["owner", "tenant"], required: true },
  action: { type: String, enum: ["proposed", "accepted", "countered", "rejected", "cancelled", "signed"], required: true },
  note: { type: String, trim: true, maxlength: 300, default: "" },
  terms: { type: termsSchema, required: true },
  propertyAddress: { type: String, required: true, trim: true, maxlength: 250 },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const contractSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: "Room", required: true, index: true },
  roomSnapshot: {
    roomNumber: { type: String, required: true },
    floor: { type: Number, required: true },
    area: { type: Number, required: true },
  },
  owner: { type: partySchema, required: true },
  tenant: { type: partySchema, required: true },
  propertyAddress: { type: String, required: true, trim: true, maxlength: 250 },
  terms: { type: termsSchema, required: true },
  status: {
    type: String,
    enum: ["pending_owner", "pending_tenant", "signed", "rejected", "cancelled"],
    default: "pending_owner",
    index: true,
  },
  renewalOf: { type: mongoose.Schema.Types.ObjectId, ref: "Contract", default: null, index: true },
  proposedBy: { type: String, enum: ["owner", "tenant"], required: true },
  ownerAcceptedAt: { type: Date, default: null },
  tenantAcceptedAt: { type: Date, default: null },
  signedAt: { type: Date, default: null },
  history: { type: [historySchema], default: [] },
}, { timestamps: true });

contractSchema.index({ roomId: 1, status: 1 });
contractSchema.index({ tenantId: 1, status: 1 });
contractSchema.index({ renewalOf: 1, status: 1 });

export default mongoose.model("Contract", contractSchema);
