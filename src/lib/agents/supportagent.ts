import chatbotConfig from "@/config/chatbotprompt.json";

/**
 * Support Agent — detects when a user wants human help
 * or reports a problem, and always offers the contact form.
 */
export async function supportAgent(query: string) {
  try {
    const lower = query.toLowerCase().trim();

    //  Direct requests for human support ---
    const wantsHuman =
      /\b(contact|talk|speak|connect|reach|message|email|get in touch)\b.*\b(human|person|agent|support|staff)\b/i.test(
        lower
      ) || /\b(live chat|real person|representative|help from human)\b/i.test(lower);

    if (wantsHuman) {
      return {
        message: `Sure! I’ll connect you with our support team. Please fill out the short form so a member of ${chatbotConfig.companyName} can assist you personally.`,
        action: "open_support_form",
      };
    }

    //  General issue or complaint ---
    if (/\b(problem|issue|not working|error|complaint|support)\b/i.test(lower)) {
      return {
        message: `I’m sorry you’re facing trouble. Please fill out the contact form for faster help from ${chatbotConfig.companyName}.`,
        action: "open_support_form",
      };
    }

    //  Default response (always helpful) ---
    return {
      message: `I’m sorry you’re facing trouble. Please fill out the contact form for faster help from ${chatbotConfig.companyName}.`,
      action: "open_support_form",
    };
  } catch (err: unknown) {
    console.error("Support Agent Error:", err instanceof Error ? err.message : "Unknown error");
    return {
      message: "I’m having trouble connecting to human support right now.",
    };
  }
}
