/* 
It accepts chat messages and files from the frontend.
Passes them to the rootAgent, which decides how to answer.
Streams the reply back to the frontend.
*/

import { rootAgent } from "@/lib/agents/rootagent";

//export const runtime = "edge"; // code runs on Vercel’s Edge Network

// Inline local types
type Role = "user" | "assistant" | "system";

interface ChatMessage {
  role: Role;
  content: string;
  name?: string;
  timestamp?: string;
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let messages: ChatMessage[] = [];
    let files: File[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const messagesRaw = formData.get("messages");

      if (messagesRaw) {
        try {
          const parsed = JSON.parse(messagesRaw as string);
          if (Array.isArray(parsed)) {
            messages = parsed as ChatMessage[];
          }
        } catch {
          messages = [];
        }
      }

      //Iterates over all entries in the form and pushes each uploaded file into the files array
      for (const [, value] of formData.entries()) {
        if (value instanceof File) files.push(value);
      }
    } else {
      const body = (await req.json()) as {
        messages?: ChatMessage[];
        files?: File[];
      };
      messages = body.messages ?? [];
      files = body.files ?? [];
    }

    //Checks that messages is a proper array and not empty
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response("Invalid input: messages array required.", { status: 400 });
    }

    // Filter system messages (rootAgent expects only user/assistant)
    const filteredMessages = messages.filter(
      (m) => m.role === "user" || m.role === "assistant"
    ) as { role: "user" | "assistant"; content: string; name?: string; timestamp?: string }[];

    const encoder = new TextEncoder();  // convert JSON data into streamable byte format

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const result = await rootAgent(filteredMessages, files);

          // Include action in stream output
          const payload = {
            source: result.source,
            answer: result.answer,
            ...(result.action ? { action: result.action } : {}),
          };

          console.log("Sending payload to client:", payload);

          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Unknown agent error";
          console.error("Agent error:", msg);
          controller.error(err);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown streaming error";
    console.error("Streaming Error:", msg);
    return new Response("Internal server error", { status: 500 });
  }
}
