import mongoose from "mongoose";

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: "" },
    image: { type: String, required: true },
  },
  { timestamps: true }
);

export const Subject = mongoose.model("Subject", subjectSchema);
