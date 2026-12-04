import mongoose from "mongoose";

const utilityBillSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: "Room", required: true, index: true },
  contractId: { type: mongoose.Schema.Types.ObjectId, ref: "Contract", default: null },
  invoiceNumber: { type: String, required: true, trim: true, maxlength: 40 },
  billingMonth: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  electricityPreviousIndex: { type: Number, required: true, min: 0, validate: Number.isInteger },
  electricityCurrentIndex: { type: Number, required: true, min: 0, validate: Number.isInteger },
  electricityUsage: { type: Number, required: true, min: 0, validate: Number.isInteger },
  electricityUnitPrice: { type: Number, required: true, min: 0, validate: Number.isInteger },
  waterPreviousIndex: { type: Number, required: true, min: 0, validate: Number.isInteger },
  waterCurrentIndex: { type: Number, required: true, min: 0, validate: Number.isInteger },
  waterUsage: { type: Number, required: true, min: 0, validate: Number.isInteger },
  waterUnitPrice: { type: Number, required: true, min: 0, validate: Number.isInteger },
  internetAmount: { type: Number, required: true, min: 0, validate: Number.isInteger, default: 0 },
  otherAmount: { type: Number, required: true, min: 0, validate: Number.isInteger, default: 0 },
  otherDescription: { type: String, trim: true, maxlength: 150, default: "" },
  totalAmount: { type: Number, required: true, min: 0, max: 3000000000, validate: Number.isInteger },
  amountPaid: { type: Number, required: true, min: 0, validate: Number.isInteger, default: 0 },
  dueDate: { type: Date, required: true },
  note: { type: String, trim: true, maxlength: 300, default: "" },
}, { timestamps: true });

utilityBillSchema.index({ ownerId: 1, tenantId: 1, billingMonth: 1 }, { unique: true });
utilityBillSchema.index({ ownerId: 1, invoiceNumber: 1 }, { unique: true });
utilityBillSchema.index({ ownerId: 1, billingMonth: -1 });

export default mongoose.model("UtilityBill", utilityBillSchema);
