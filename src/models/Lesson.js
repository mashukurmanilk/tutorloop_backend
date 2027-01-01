import mongoose from "mongoose";

const lessonSchema = new mongoose.Schema(
  {
    offeringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Offering",
      required: true,
    },
    tutorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    note: { type: String, default: "" },
    priceCents: { type: Number, required: true },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected", "cancelled", "completed"],
      default: "pending",
    },
  },
  { timestamps: true }
);

lessonSchema.index({ tutorId: 1, status: 1, startAt: 1, endAt: 1 });
lessonSchema.index({ studentId: 1, status: 1, startAt: 1, endAt: 1 });

export const Lesson = mongoose.model("Lesson", lessonSchema);
