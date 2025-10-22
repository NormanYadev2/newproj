import { generateGeminiResponse } from "@/lib/models/gemini";
import chatbotConfig from "@/config/chatbotprompt.json";

/**
 * General Agent — handles greetings, polite remarks, and casual questions.
 * Returns both message and token usage (for unified rootAgent logging).
 */
export async function generalAgent(
  query: string
): Promise<{
  message: string;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number; openaiTokens: number };
}> {
  try {
    const lowerQuery = query.toLowerCase();

    // --- Step 1: Direct responses for greetings ---
    if (/\b(h+e*y+|hi+|hello+|hey+|good\s*(morning|afternoon|evening))\b/i.test(lowerQuery)) {
      return {
        message: `Hello there! 👋 How can I assist you today with ${chatbotConfig.shortName}?`,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, openaiTokens: 0 },
      };
    }

    // --- Step 2: Direct responses for thanks ---
    if (/\b(thank+(\s*you)?|thanks+|appreciate)\b/i.test(lowerQuery)) {
      return {
        message: `You're most welcome! 🙏 It’s my pleasure to help you.`,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, openaiTokens: 0 },
      };
    }

    // --- Step 3: Gemini response for general chat ---
    const systemPrompt = `
You are a polite and helpful assistant for ${chatbotConfig.companyName}, based in ${chatbotConfig.country}.
${chatbotConfig.responseStyle}

Rules:
- Keep answers to one or two sentences.
- Stay relevant to ${chatbotConfig.companyName}'s products or services.
- Maintain a warm, professional tone.
- Do not answer questions unrelated to the company (like politics or personal topics).
- Use emojis sparingly to enhance friendliness.
`;

    const prompt = `
User message: "${query}"

Now respond briefly, then end your answer with:
"Do you have any question about ${chatbotConfig.companyName}?"
`;

    const modelResponse = await generateGeminiResponse(`${systemPrompt}\n${prompt}`, "gemini-2.5-flash-lite");

    const usage = {
      promptTokens: modelResponse.usage?.promptTokens || 0,
      completionTokens: modelResponse.usage?.completionTokens || 0,
      totalTokens: modelResponse.usage?.totalTokens || 0,
      openaiTokens: 0 // General agent doesn't use OpenAI
    };

    return {
      message: modelResponse.text || `I'm here to help. Do you have any question about ${chatbotConfig.companyName}?`,
      usage,
    };
  } catch (err: unknown) {
    console.error(" General Agent Error:", err instanceof Error ? err.message : "Unknown error");
    return {
      message: "I'm sorry, I couldn’t process that right now.",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, openaiTokens: 0 },
    };
  }
}
