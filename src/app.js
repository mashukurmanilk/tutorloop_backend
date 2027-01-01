import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import landingRouter from "./routes/landing.js";
import offeringsRouter from "./routes/offerings.js";

dotenv.config();

const app = express();
const webOrigin = process.env.WEB_ORIGIN || "http://localhost:3000";

app.use(
  cors({
    origin: webOrigin.split(",").map((o) => o.trim()),
    credentials: true,
  })
);
app.use(express.json());

app.use((req, res, next) => {
  req.id = req.headers["x-request-id"] || crypto.randomUUID();
  res.setHeader("x-request-id", req.id);
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", landingRouter);
app.use("/api", offeringsRouter);

app.use((err, _req, res, _next) => {
  console.error(`[${_req.id}] ${err.stack || err.message}`);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong",
      requestId: _req.id,
    },
  });
});

export default app;
