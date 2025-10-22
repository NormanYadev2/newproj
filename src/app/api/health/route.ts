// Right now only checks Qdrant connection status later can be extended to include more checks

import { NextResponse } from "next/server";
import { qdrant } from "@/lib/qdrant/client";

export async function GET() {   // retrieve health status
  try {
    // Check Qdrant connection
    await qdrant.getCollections();

    return NextResponse.json({
      status: "ok",
      service: "AI Chatbot Backend",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      {
        status: "error",
        service: "AI Chatbot Backend",
        database: "disconnected",
        message: (error as Error).message,
      },
      { status: 500 }
    );
  }
}
