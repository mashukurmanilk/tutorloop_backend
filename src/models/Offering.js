import mongoose from "mongoose";

const offeringSchema = new mongoose.Schema(
  {
    tutorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true, index: true },
    level: {
      type: String,
      enum: ["beginner", "intermediate", "advanced", "all-levels"],
      default: "all-levels",
    },
    description: { type: String, default: "" },
    hourlyRateCents: { type: Number, required: true, min: 0 },
    mode: { type: String, enum: ["online", "in-person"], default: "online" },
    location: { type: String, default: "" },
    images: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "approved",
    },
    isActive: { type: Boolean, default: true },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

offeringSchema.index({ status: 1, isActive: 1, subject: 1, hourlyRateCents: 1, _id: 1 });
offeringSchema.index({ status: 1, isActive: 1, ratingAvg: -1, _id: -1 });
offeringSchema.index({ status: 1, isActive: 1, createdAt: -1, _id: -1 });
offeringSchema.index({ title: "text", subject: "text" });
offeringSchema.index({ tutorId: 1, isActive: 1, createdAt: 1 });

export const Offering = mongoose.model("Offering", offeringSchema);
