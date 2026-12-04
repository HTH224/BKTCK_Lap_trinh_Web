import mongoose from "mongoose";

const roomSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    roomNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      minlength: 1,
      maxlength: 20,
    },
    floor: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    area: {
      type: Number,
      required: true,
      min: 1,
      max: 1000,
    },
    monthlyRent: {
      type: Number,
      required: true,
      min: 1,
      max: 1000000000,
    },
    status: {
      type: String,
      enum: ["available", "reserved", "occupied", "maintenance"],
      default: "available",
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    imageUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    imageSource: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    amenities: {
      type: [String],
      default: [],
      validate: (items) => items.length <= 12,
    },
    propertyAddress: {
      type: String,
      trim: true,
      maxlength: 250,
      default: "",
    },
  },
  { timestamps: true }
);

roomSchema.index({ ownerId: 1, roomNumber: 1 }, { unique: true });

export default mongoose.model("Room", roomSchema);
