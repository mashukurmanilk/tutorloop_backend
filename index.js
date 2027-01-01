import app from "./src/app.js";
import { connectDB, disconnectDB } from "./src/config/db.js";

const PORT = process.env.PORT || 8000;

try {
  await connectDB();
  const server = app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
} catch (err) {
  console.error("Failed to start server:", err);
  process.exit(1);
}
