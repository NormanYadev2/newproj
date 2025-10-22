
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { connectDB } from "@/lib/db/mongodb";
import { Lead } from "@/lib/schemas/lead";

const resend = new Resend(process.env.RESEND_API_KEY);

// Interfaces for type safety
interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
}

interface SupportRequestBody {
  name: string;
  email: string;
  message: string;
  conversation?: ConversationMessage[];
}

export async function POST(req: Request) {
  try {
    const body: SupportRequestBody = await req.json();
    const { name, email, message, conversation } = body;

    // Validate required fields
    if (!name || !email || !message) {
      return NextResponse.json(
        { error: "Name, email, and message are required." },
        { status: 400 }
      );
    }

    //  Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    //  Clean and validate conversation array
    const safeConversation =
      conversation
        ?.filter((m) => m && m.role && m.content?.trim())
        .map((m) => ({
          role: m.role,
          content: m.content.trim(),
          timestamp: m.timestamp || new Date().toISOString(),
        })) || [];

    console.log(" Cleaned conversation:", safeConversation);

    //  Save to MongoDB
    await connectDB();
    await Lead.create({ name, email, message, conversation: safeConversation });

    //  Format conversation for email body
    let conversationSection = "";
    if (safeConversation.length > 0) {
      const formattedChat = safeConversation
        .map(
          (m) =>
            `${m.role === "user" ? "👤 Customer" : "🤖 AutoBot"}: ${m.content}`
        )
        .join("\n\n");

      conversationSection = `

--- CONVERSATION HISTORY ---
${formattedChat}
--- END CONVERSATION ---`;
    }

    //  Build email text
    const emailContent = `
New Support Request from AutoBot

Customer Details:
📧 Email: ${email}
👤 Name: ${name}

Message:
${message}${conversationSection}

Please respond to the customer directly at: ${email}
    `.trim();

    //  Send email via Resend
    const emailResult = await resend.emails.send({
      from: "onboarding@resend.dev", // Replace with verified sender
      to: "yadevrv@gmail.com", 
      subject: `Support Request from ${name}`,
      text: emailContent,
      replyTo: email,
    });

    console.log(" Email sent successfully:", emailResult.data?.id);

    return NextResponse.json({
      success: true,
      emailId: emailResult.data?.id,
    });
  } catch (error) {
    console.error("send-conversation error:", error);

    const message =
      error instanceof Error ? error.message : "Unknown server error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
