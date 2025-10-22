import { GoogleGenerativeAI } from "@google/generative-ai";

if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");

export const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export interface GeminiUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface GeminiResult {
  text: string;
  usage: GeminiUsage;
}


export async function generateGeminiResponse(
  prompt: string,
  model = "gemini-2.5-flash-lite"
): Promise<GeminiResult> {
  try {
    const generativeModel = genAI.getGenerativeModel({ model });
    const result = await generativeModel.generateContent(prompt);
    const responseText = result.response.text().trim();

    const usage = result.response.usageMetadata;
    const promptTokens = usage?.promptTokenCount ?? 0;
    const completionTokens = usage?.candidatesTokenCount ?? 0;
    const totalTokens = usage?.totalTokenCount ?? promptTokens + completionTokens;

    return {
      text: responseText,
      usage: { promptTokens, completionTokens, totalTokens },
    };
  } catch (err: unknown) {
    console.error("Gemini Generation Error:", err instanceof Error ? err.message : "Unknown error");
    return {
      text: "I’m having trouble generating a response right now.",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
  }
}
