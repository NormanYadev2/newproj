import OpenAI from "openai";

if (!process.env.OPENAI_API_KEY) {
  throw new Error("OPENAI_API_KEY is not set");
}

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Generates vector embeddings for text or an array of texts
 * using OpenAI’s "text-embedding-3-small" model.
 * Returns both embeddings and normalized usage metadata.
 */
export async function generateEmbedding(
  text: string | string[]
): Promise<{
  embeddings: number[] | number[][];
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}> {
  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
    });

    // OpenAI Embeddings API provides only prompt_tokens and total_tokens
    const rawUsage = response.usage ?? { prompt_tokens: 0, total_tokens: 0 };
    const prompt_tokens = rawUsage.prompt_tokens ?? 0;
    const completion_tokens = 0; // for unified structure
    const total_tokens = rawUsage.total_tokens ?? prompt_tokens;

    // Flatten embeddings output
    const embeddings = Array.isArray(text)
      ? response.data.map((d) => d.embedding)
      : response.data[0].embedding;

    return { embeddings, usage: { prompt_tokens, completion_tokens, total_tokens } };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("OpenAI Embedding Error:", message);
    throw err;
  }
}
