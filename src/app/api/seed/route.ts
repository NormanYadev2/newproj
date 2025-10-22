import { NextResponse } from "next/server";
import { seedFaq } from "@/lib/qdrant/seedfaq";

export async function GET() {
  try {
    await seedFaq();
    return NextResponse.json({ status: "success", message: "FAQ data seeded successfully" });
  } catch (error: unknown) {
    console.error("Error seeding Qdrant:", error);
    return NextResponse.json({ status: "error", message: (error as Error).message }, { status: 500 });
  }
}
