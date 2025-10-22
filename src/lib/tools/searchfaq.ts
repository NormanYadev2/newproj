import { qdrant } from "@/lib/qdrant/client";
import { generateEmbedding } from "@/lib/models/openai";

export interface FaqSearchItem {
  id: string | number;
  score: number;
  payload: {
    question: string;
    answer: string;
  };
}

export interface FaqSearchResponse {
  success: boolean;
  message?: string;
  count?: number;
  top?: FaqSearchItem["payload"];
  results?: FaqSearchItem[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/**
 * Tool function — wrapper to search FAQs in Qdrant.
 * Returns both search results and OpenAI usage data.
 */
export async function searchFaqTool(query: string): Promise<FaqSearchResponse> {
  const collectionName = process.env.QDRANT_COLLECTION!;
  const vectorName = "vector";

  try {
    // --- Get embeddings + usage metadata ---
    const { embeddings, usage } = await generateEmbedding(query);

    // --- Perform Qdrant search ---
    const results = await qdrant.search(collectionName, {
      vector: { name: vectorName, vector: embeddings as number[] },
      limit: 5,
    });

    // Qdrant types are often dynamic; cast each item safely
    const formatted: FaqSearchItem[] = (results as Array<Record<string, unknown>>).map(
      (r) => ({
        id: r.id as string | number,
        score: (r.score as number) ?? 0,
        payload: {
          question: (r.payload as Record<string, unknown>)?.question as string ?? "",
          answer: (r.payload as Record<string, unknown>)?.answer as string ?? "",
        },
      })
    );

    if (formatted.length === 0) {
      return { success: false, message: "No FAQ entries found." };
    }

    // --- Return results with usage metadata ---
    return {
      success: true,
      count: formatted.length,
      top: formatted[0].payload,
      results: formatted,
      usage, // carries total_tokens etc.
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Unknown search error";
    console.error("searchFaqTool Error:", message);
    return { success: false, message: "Error searching FAQs." };
  }
}
