import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    image: { type: String, default: "" },
    headline: { type: String, default: "" },
    bio: { type: String, default: "" },
    role: {
      type: String,
      enum: ["student", "tutor", "admin"],
      default: "student",
    },
    isBlocked: { type: Boolean, default: false },
    plan: { type: String, enum: ["free", "premium"], default: "free" },
    stripeCustomerId: { type: String, default: null },
    currentPeriodEnd: { type: Date, default: null },
  },
  { timestamps: true }
);

export const User = mongoose.model("User", userSchema);
