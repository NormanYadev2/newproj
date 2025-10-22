/**
 * Image Upload Tool — single Gemini pass for image analysis and query integration.
 * It analyzes the image, optionally considers the user's query,
 * and returns a structured automotive summary with usage metrics.
 */

import { genAI } from "@/lib/models/gemini";
import chatbotConfig from "@/config/chatbotprompt.json";

export interface ImageAnalysisResult {
  summary: string;
  keyword: string | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export async function analyzeImageUpload(file: File, query?: string): Promise<ImageAnalysisResult> {
  try {
    // Convert file to Base64
    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    // Initialize Gemini model
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

    //  system prompt 
    const prompt = `
You are a professional automotive assistant for ${chatbotConfig.companyName}, based in ${chatbotConfig.country}.

Task:
Analyze the uploaded image and, if the user provided a query, incorporate it naturally into your response.

Respond strictly in this format:

Brief Description:
(One clear sentence summarizing what the image shows.)

Key Observations:
• Bullet 1 — concise factual detail
• Bullet 2 — concise factual detail
• Bullet 3 — concise factual detail

Rules:
- If the user query asks a question, address it directly in your description.
- Stay relevant to automotive parts or services only.
- Keep tone factual and professional (no emojis or markdown).
- Each bullet starts with "•".
- Total length: under 6 lines.
`;

//Combine Image and Prompt
    const inputParts = [
      { inlineData: { mimeType: file.type, data: base64Data } },
      { text: query ? `User query: "${query}"\n\n${prompt}` : prompt },
    ];

    // Call Gemini
    const result = await model.generateContent(inputParts);
    const text = result.response.text().trim();

    // Extract usage metrics
    const usage = result.response.usageMetadata;
    const promptTokens = usage?.promptTokenCount ?? 0;
    const completionTokens = usage?.candidatesTokenCount ?? 0;
    const totalTokens = usage?.totalTokenCount ?? promptTokens + completionTokens;

    // --- Keyword detection  ---
    const keywordMatch = text.match(
      /(filter|brake pad|belt|hose|radiator|mirror|headlight|battery|sensor|wheel|tire|wiper|bumper|compressor|evaporator|condenser|spark plug)/i
    );
    const keyword = keywordMatch ? keywordMatch[0].toLowerCase() : null;

    return {
      summary: text,
      keyword,
      usage: { promptTokens, completionTokens, totalTokens },
    };
  } catch (err: unknown) {
    console.error(" analyzeImageUpload Error:", err instanceof Error ? err.message : "Unknown error");
    return {
      summary:
        "Brief Description:\nThe image could not be analyzed clearly.\n\nKey Observations:\n• Image unclear\n• Object not detected\n• Try a sharper photo",
      keyword: null,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
  }
}
