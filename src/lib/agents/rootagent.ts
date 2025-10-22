import { faqAgent } from "./faqagent";
import { generalAgent } from "./generalagent";
import { supportAgent } from "./supportagent";
import { fileAgent } from "./fileagent";
import { generateGeminiResponse } from "@/lib/models/gemini";
import { connectDB } from "@/lib/db/mongodb";
import { ApiUsage } from "@/lib/schemas/ApiUsage";
import chatbotConfig from "@/config/chatbotprompt.json";

export interface Message {
  role: "user" | "assistant";
  content: string;
  attachments?: { kind: string; name: string; file?: File }[];
}

export interface RootAgentResponse {
  source: "faq" | "general" | "support" | "file" | "unknown";
  answer: string;
  action?: string;
}

export async function rootAgent(
  messages: Message[],
  files?: File[]
): Promise<RootAgentResponse> {
  try {
    const latest = messages[messages.length - 1];
    const query = latest?.content?.trim() || "";

    const allFiles: File[] = [];
    if (files?.length) allFiles.push(...files);
    if (latest?.attachments?.length) {
      for (const a of latest.attachments) {
        if (a.file instanceof File) allFiles.push(a.file);
      }
    }

    // If files are present — go to FileAgent
    if (allFiles.length > 0) {
      const fileReply = await fileAgent(
        query || "Uploaded file(s) for review.",
        allFiles
      );

      // Log fileAgent usage
      await connectDB();
      await ApiUsage.create({
        model: "gemini-2.5-flash-lite (image-analysis)",
        openaiTokens: 0,
        promptTokens: fileReply.usage.promptTokens,
        completionTokens: fileReply.usage.completionTokens,
        totalTokens: fileReply.usage.totalTokens,
        userType: "client",
        userMessage: query || "file upload",
      });

      console.log(
        `File Log → total=${fileReply.usage.totalTokens} | input=${fileReply.usage.promptTokens}, output=${fileReply.usage.completionTokens}`
      );

      return { source: "file", answer: fileReply.message };
    }

    if (!query) {
      return {
        source: "unknown",
        answer: "I didn’t receive any question or file to process.",
      };
    }

    // Intent Classification
    const intentPrompt = `
You are an intent classifier for ${chatbotConfig.companyName} chatbot.

Classify the user's message into one of these categories:
- faq: factual company info (e.g., hours, prices, contact)
- general: greetings, small talk, or non-factual queries
- support: issues, complaints, or requests for human help

User message: "${query}"
Return only one word: faq, general, or support.
`;

    const classifier = await generateGeminiResponse(intentPrompt);
    const intent = classifier.text.toLowerCase().trim() || "faq";
    console.log("Detected intent:", intent);

    let finalText = "";
    let agentUsage = {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      openaiTokens: 0,
    };
    let source: RootAgentResponse["source"] = "unknown";

    if (intent.includes("support")) {
      const reply = await supportAgent(query);
      finalText = reply.message;
      source = "support";
    } else if (intent.includes("general")) {
      const reply = await generalAgent(query);
      finalText = reply.message;
      agentUsage = reply.usage;
      source = "general";
    } else {
      const reply = await faqAgent(query);
      finalText = reply.message;
      agentUsage = reply.usage;
      source = "faq";
    }

    const promptTokens =
      (classifier.usage?.promptTokens || 0) + agentUsage.promptTokens;
    const completionTokens =
      (classifier.usage?.completionTokens || 0) +
      agentUsage.completionTokens;
    const openaiTokens = agentUsage.openaiTokens || 0;
    const totalTokens = promptTokens + completionTokens + openaiTokens;

    const modelName =
      source === "faq"
        ? "gemini-2.5-flash-lite + openai-embedding"
        : "gemini-2.5-flash-lite";

    await connectDB();
    await ApiUsage.create({
      model: modelName,
      openaiTokens,
      promptTokens,
      completionTokens,
      totalTokens,
      userType: "client",
      userMessage: query,
    });

    console.log(
      `Log : total=${totalTokens} | input=${promptTokens}, output=${completionTokens}, openai=${openaiTokens} | "${query}"`
    );

    return { source, answer: finalText };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Unknown error occurred";
    console.error("Root Agent Error:", message);
    return {
      source: "unknown",
      answer: "I ran into an issue while processing your request.",
    };
  }
}
