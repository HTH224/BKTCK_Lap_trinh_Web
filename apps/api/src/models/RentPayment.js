import mongoose from "mongoose";

const rentPaymentSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: "Room", required: true },
  utilityBillId: { type: mongoose.Schema.Types.ObjectId, ref: "UtilityBill", default: null },
  billingMonth: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  rentAmount: { type: Number, required: true, min: 0, max: 1000000000, validate: Number.isInteger },
  utilityAmount: { type: Number, required: true, min: 0, max: 3000000000, validate: Number.isInteger },
  totalAmount: { type: Number, required: true, min: 1, max: 4000000000, validate: Number.isInteger },
  method: { type: String, enum: ["bank_transfer", "cash"], required: true },
  transactionReference: { type: String, trim: true, maxlength: 120, default: "" },
  status: { type: String, enum: ["pending", "confirmed", "rejected"], required: true, default: "pending", index: true },
  resolutionNote: { type: String, trim: true, maxlength: 240, default: "" },
  resolvedAt: { type: Date, default: null },
}, { timestamps: true });

rentPaymentSchema.index({ ownerId: 1, tenantId: 1, billingMonth: 1, createdAt: -1 });
rentPaymentSchema.index(
  { ownerId: 1, tenantId: 1, billingMonth: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

export default mongoose.model("RentPayment", rentPaymentSchema);
