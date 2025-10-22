import { analyzeImageUpload } from "@/lib/tools/imageupload";

export interface FileAgentResult {
  message: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    openaiTokens: number;
  };
}



export async function fileAgent(query: string, files: File[]): Promise<FileAgentResult> {
  try {
    // Handle empty uploads
    if (!files || files.length === 0) {
      return {
        message: "I didn’t receive any file to review.",
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, openaiTokens: 0 },
      };
    }

    const summaries: string[] = [];
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalTokens = 0;

    // Analyze each file using the unified image upload tool
    for (let i = 0; i < files.length; i++) {
      const result = await analyzeImageUpload(files[i], query);

      // Clean and normalize format (safety fallback)
      const normalized = normalizeFileResponse(result.summary);

      let section = `File ${i + 1}: ${files[i].name}\n${normalized}`;
      if (result.keyword) section += `\nPossible related part: ${result.keyword}`;
      summaries.push(section.trim());

      totalPromptTokens += result.usage.promptTokens;
      totalCompletionTokens += result.usage.completionTokens;
      totalTokens += result.usage.totalTokens;
    }

    return {
      message: summaries.join("\n\n---\n\n"),
      usage: {
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        totalTokens,
        openaiTokens: 0,
      },
    };
  } catch (err: unknown) {
    console.error(" FileAgent Error:", err instanceof Error ? err.message : "Unknown error");
    return {
      message: "Something went wrong while analyzing the uploaded file(s).",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, openaiTokens: 0 },
    };
  }
}



function normalizeFileResponse(text: string): string {
  let clean = text
    .replace(/\*\*/g, "")  // remove markdown (**bold**)
    .replace(/^[-*]\s*/gm, "• ") // convert hyphens to bullets
    .replace(/\n{3,}/g, "\n\n") // collapse extra blank lines
    .trim();

  if (!clean.includes("Brief Description:")) {
    const firstSentence = clean.split(/[.!?]/)[0]?.trim() || "An automotive part image";
    clean = `Brief Description:\n${firstSentence}.\n\nKey Observations:\n• Detail unclear\n• Possibly an automotive component\n• Better clarity may help`;
  }

  if (!clean.includes("Key Observations:")) {
    clean += `\n\nKey Observations:\n• Detail unclear\n• Possibly automotive\n• Better clarity may help`;
  }

  //if fewer than 3 bullets fill with a text.
  const bulletCount = (clean.match(/•/g) || []).length;
  if (bulletCount < 3) {
    const missing = 3 - bulletCount;
    clean += "\n" + Array(missing).fill("• Additional observation not visible").join("\n");
  }

  return clean.trim();
}
