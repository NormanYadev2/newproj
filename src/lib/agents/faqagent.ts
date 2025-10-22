import { searchFaqTool, type FaqSearchResponse } from "@/lib/tools/searchfaq";
import { genAI } from "@/lib/models/gemini";

/**
 * FAQ Agent — combines OpenAI embeddings + Gemini response, returns usage but does NOT log.
 */
export async function faqAgent(
  query: string
): Promise<{
  message: string;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number; openaiTokens: number };
}> {
  try {
    const searchResult: FaqSearchResponse = await searchFaqTool(query);
    const openaiTokens =
      searchResult.usage?.total_tokens ??
      searchResult.usage?.prompt_tokens ??
      0;

    if (!searchResult.success || !searchResult.results?.length) {
      return {
        message: "I couldn’t find any information related to your question.",
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: openaiTokens, openaiTokens },
      };
    }

    const topResults = searchResult.results.slice(0, 3); // takes top 3 results
    const context = topResults
      .map((r, i) => `FAQ ${i + 1}:\nQuestion: ${r.payload.question}\nAnswer: ${r.payload.answer}`)
      .join("\n\n");

    const prompt = `
You are a helpful and professional assistant.

Here are the top related FAQs for the user's question:
${context}

User's question: "${query}"

Using the most relevant information above, write a clear, human-like response.
Respond in a friendly, professional tone suitable for customer support.
`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });
    const result = await model.generateContent(prompt);
    const geminiResponse = result.response.text().trim();

    const usage = result.response.usageMetadata;
    const promptTokens = usage?.promptTokenCount ?? 0;
    const completionTokens = usage?.candidatesTokenCount ?? 0;
    const totalGeminiTokens = usage?.totalTokenCount ?? promptTokens + completionTokens;

    return {
      message: geminiResponse || topResults[0].payload.answer,
      usage: { promptTokens, completionTokens, totalTokens: openaiTokens + totalGeminiTokens, openaiTokens },
    };
  } catch (err: unknown) {
    console.error(" FAQ Agent Error:", err instanceof Error ? err.message : "Unknown error");
    return {
      message: "Something went wrong while retrieving FAQ data.",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, openaiTokens: 0 },
    };
  }
}
