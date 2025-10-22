import { connectDB } from "@/lib/db/mongodb";
import { ApiUsage } from "@/lib/schemas/ApiUsage";

interface CombinedUsageProps {
  model: string;
  openaiTokens?: number;         // OpenAI embedding tokens
  promptTokens?: number;         // Gemini input tokens
  completionTokens?: number;     // Gemini output tokens
  totalTokens: number;           // Combined total
  userType?: string;
  userMessage?: string;
}

export async function logCombinedUsage({
  model,
  openaiTokens = 0,
  promptTokens = 0,
  completionTokens = 0,
  totalTokens,
  userType = "client",
  userMessage = "",
}: CombinedUsageProps) {
  try {
    await connectDB();
    await ApiUsage.create({
      model,
      openaiTokens,
      promptTokens,
      completionTokens,
      totalTokens,
      userType,
      userMessage,
    });

    console.log(
      ` Combined log → total=${totalTokens} | openai=${openaiTokens} | prompt=${promptTokens} | completion=${completionTokens}`
    );
  } catch (err) {
    console.error(" Failed to log combined usage:", err);
  }
}
