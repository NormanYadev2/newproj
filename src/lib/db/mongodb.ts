
import mongoose from "mongoose";

const uri = process.env.MONGODB_URI as string;
const dbName = process.env.MONGODB_DB_NAME || "ai_chatbot";

if (!uri) {
  throw new Error(" MONGODB_URI is not defined in .env");
}

/**
 * MongoDB Connection (cached for hot reloads)
 */
export async function connectDB() {
  if (mongoose.connection.readyState >= 1) {
    return mongoose.connection;
  }

  try {
    await mongoose.connect(uri, { dbName });
    console.log(` Connected to MongoDB → ${dbName}`);
  } catch (err) {
    console.error(" MongoDB connection error:", err);
    throw err;
  }

  return mongoose.connection;
}
