import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  key: { type: String, required: true, trim: true, maxlength: 180 },
  type: { type: String, enum: ["rent_due", "bill_due", "contract_request", "renewal_request", "payment_request"], required: true },
  title: { type: String, required: true, trim: true, maxlength: 100 },
  message: { type: String, required: true, trim: true, maxlength: 240 },
  href: { type: String, required: true, trim: true, maxlength: 120 },
  dueDate: { type: Date, default: null },
  amount: { type: Number, min: 0, max: 3000000000, default: null },
  eventAt: { type: Date, required: true, default: Date.now },
  active: { type: Boolean, default: true, index: true },
  isRead: { type: Boolean, default: false },
}, { timestamps: true });

notificationSchema.index({ ownerId: 1, key: 1 }, { unique: true });
notificationSchema.index({ ownerId: 1, active: 1, isRead: 1 });

export default mongoose.model("Notification", notificationSchema);
