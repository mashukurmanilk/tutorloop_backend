import mongoose from "mongoose";
import { seedDatabase } from "../db/seed.js";

let memoryServer = null;

export async function connectDB({ seed = true } = {}) {
  mongoose.set("strictQuery", true);

  let uri = process.env.MONGODB_URI;

  if (!uri) {
    // No external MongoDB configured: boot a real local mongod instance for development.
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    console.log(`[db] Started local MongoDB at ${uri}`);
  } else {
    console.log("[db] Connecting to configured MongoDB");
  }

  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB || "tutorloop",
    serverSelectionTimeoutMS: 10000,
  });

  if (seed) await seedDatabase();
  return uri;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
