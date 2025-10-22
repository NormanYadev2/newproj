"use client";

import {
  ArrowLeft,
  X,
  MoreVertical,
  Trash2,
  ChevronDown,
  Paperclip,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import Image from "next/image";



interface Attachment {
  kind: "image" | "pdf" | "other";
  name: string;
  url: string; // object URL for now
}

interface Message {
  role: "user" | "assistant" | "assistant-temp";
  content: string;
  attachments?: Attachment[];
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function cleanVisibleReply(text: string): string {
  return text
    .replace(/\[\[\[MEMORY_JSON_BEGIN\]\]\][\s\S]*?\[\[\[MEMORY_JSON_END\]\]\]/g, "")
    .trim();
}


// --- Helper: make links clickable ---
function linkifyText(text: string): string {
  if (!text) return "";

  // Escape HTML to prevent injection
  const safeText = text.replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // for email
  let html = safeText.replace(
    /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
    `<a href="mailto:$1" class="text-blue-600 underline">$1</a>`
  );

  // Detect full WhatsApp links (already formatted)
  html = html.replace(
    /(https?:\/\/wa\.me\/\d+)/g,
    `<a href="$1" target="_blank" rel="noopener noreferrer" class="text-blue-600 underline">$1</a>`
  );

  // Detect phone numbers and decide: call or WhatsApp
  html = html.replace(
    /(\+?\d[\d\s\-]{6,}\d)/g,
    (match, _, offset) => {
      const before = safeText.slice(Math.max(0, offset - 20), offset).toLowerCase();
      const cleaned = match.replace(/\D+/g, ""); // digits only

      // If the word "whatsapp" appears just before the number then open WhatsApp
      if (before.includes("whatsapp")) {
        return `<a href="https://wa.me/${cleaned}" target="_blank" rel="noopener noreferrer" class="text-blue-600 underline">${match}</a>`;
      }

      // Otherwise open phone dialer
      return `<a href="tel:${cleaned}" class="text-blue-600 underline">${match}</a>`;
    }
  );

    // 5. Basic location detection (for plain text)
html = html.replace(
  /\b(?:in|at|located\s+at)\s+([A-Z][A-Za-z0-9\s,.-]{2,})/g,
  (match, place) => {
    // Avoid false positives like "in stock" or "in progress"
    const lower = place.toLowerCase().trim();
    const blacklist = ["stock", "progress", "price", "store", "warehouse", "product", "status"];

    if (blacklist.some((w) => lower.startsWith(w))) return match;

    if (place.length > 3 && place.length < 80) {
      const mapQuery = encodeURIComponent(place.trim());
      return `${match} <a href="https://www.google.com/maps/search/?api=1&query=${mapQuery}" target="_blank" rel="noopener noreferrer" class="text-blue-600 underline">📍View on Map</a>`;
    }

    return match;
  }
);

  return html;
}


export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showMainMenu, setShowMainMenu] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [showHumanForm, setShowHumanForm] = useState(false);
  const [humanName, setHumanName] = useState("");
  const [humanEmail, setHumanEmail] = useState("");
  const [isMaximized, setIsMaximized] = useState(false);
  const [humanMessage, setHumanMessage] = useState("");
  const [includeConversation, setIncludeConversation] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const chatMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  
  // Close menu when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMainMenu(false);
      }
    }
    if (showMainMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showMainMenu]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (chatMenuRef.current && !chatMenuRef.current.contains(e.target as Node)) {
        setShowChatMenu(false);
      }
    }
    if (showChatMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showChatMenu]);

  // Load saved chats
  useEffect(() => {
    const stored = localStorage.getItem("chat_sessions");
    if (stored) {
      setSessions(JSON.parse(stored));
    }
  }, []);

  // Save chats
  useEffect(() => {
    // Limit sessions to the most recent 10
    const MAX_SESSIONS = 10;
    const limited = sessions.slice(-MAX_SESSIONS);

    // Also trim messages in each session (optional)
    const TRIM_MESSAGE_COUNT = 30; // keep last 30 messages per session
    const trimmed = limited.map((s) => ({
      ...s,
      messages: s.messages.slice(-TRIM_MESSAGE_COUNT),
    }));

    localStorage.setItem("chat_sessions", JSON.stringify(trimmed));
  }, [sessions]);


  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [sessions, currentSessionId, loading]);

  const currentSession = sessions.find((s) => s.id === currentSessionId);

  // --- Send message handler ---
  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if ((!input.trim() && files.length === 0) || !currentSession) return;

    // Build attachments for the outgoing (user) message
    const attachments: Attachment[] = files.map((f) => {
      const ext = f.name.toLowerCase();
      const isImage = f.type.startsWith("image/");
      const isPdf = f.type === "application/pdf" || ext.endsWith(".pdf");
      return {
        kind: isImage ? "image" : isPdf ? "pdf" : "other",
        name: f.name,
        url: URL.createObjectURL(f),
      };
    });

    const userMsg: Message = {
      role: "user",
      content: input.trim(),
      attachments: attachments.length ? attachments : undefined,
    };

    setSessions((prev) =>
      prev.map((s) =>
        s.id === currentSession.id ? { ...s, messages: [...s.messages, userMsg] } : s
      )
    );

    setInput("");
    setLoading(true);

    const memory = JSON.parse(localStorage.getItem("chat_memory") || "{}");

    const formData = new FormData();
    formData.append("messages", JSON.stringify([...currentSession.messages, userMsg]));
    formData.append("memory", JSON.stringify(memory));
    formData.append("isNewChat", String(currentSession.messages.length === 0));
    files.forEach((f) => formData.append("file", f));

    // Clear previews immediately on send
    setFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    const hasFiles = files && files.length > 0;

    const res = await fetch("/api/response", {
      method: "POST",
      body: hasFiles
        ? formData // send FormData when images/files exist
        : JSON.stringify({
            messages: [...currentSession.messages, userMsg],
          }),
      ...(hasFiles ? {} : { headers: { "Content-Type": "application/json" } }),
    });




  

    if (!res.ok || !res.body) {
      setLoading(false);
      return;
    }

   const reader = res.body.getReader();
const decoder = new TextDecoder();
let assistantReply = "";

// Progressive streaming (SSE)
while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  const chunk = decoder.decode(value, { stream: true });
  const lines = chunk.split("\n").filter((line) => line.startsWith("data: "));

  for (const line of lines) {
    const jsonStr = line.replace("data: ", "").trim();
    if (jsonStr === "[DONE]") continue;

    try {
      const parsed = JSON.parse(jsonStr);

    if (parsed.answer) {
      assistantReply += parsed.answer;

      // Progressive streaming update
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentSession.id
            ? {
                ...s,
                messages: [
                  ...s.messages.filter((m) => m.role !== "assistant-temp"),
                  { role: "assistant-temp", content: assistantReply },
                ],
              }
            : s
        )
      );
    }

    // ✅ Detect “open_support_form” action from backend
    if (parsed.action === "open_support_form") {
      setShowHumanForm(true);
    }
    } catch (err) {
      console.error("Stream parse error:", err);
    }
  }
}

// Replace temporary message with the final assistant reply
if (assistantReply.trim()) {
  setSessions((prev) =>
    prev.map((s) =>
      s.id === currentSession.id
        ? {
            ...s,
            messages: [
              ...s.messages.filter((m) => m.role !== "assistant-temp"),
              { role: "assistant", content: assistantReply.trim() },
            ],
          }
        : s
    )
  );
}

setLoading(false);
  }

  // --- Handle human form submit ---
  async function handleHumanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!humanName || !humanEmail || !humanMessage.trim()) return;

    const res = await fetch("/api/send-conversation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: humanName,
        email: humanEmail,
        message: humanMessage,
        conversation: includeConversation ? (currentSession?.messages || []) : null,
      }),
    });

    if (res.ok) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentSession?.id
            ? {
                ...s,
                messages: [
                  ...s.messages,
                  {
                    role: "assistant",
                    content:
                      "✅ Your message has been sent successfully. Our support team will contact you shortly via email.",
                  },
                ],
              }
            : s
        )
      );

      setShowHumanForm(false);
      setHumanName("");
      setHumanEmail("");
      setHumanMessage("");
      setIncludeConversation(false);
    } else {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === currentSession?.id
            ? {
                ...s,
                messages: [
                  ...s.messages,
                  {
                    role: "assistant",
                    content:
                      "❌ There was an issue sending your message. Please try again later.",
                  },
                ],
              }
            : s
        )
      );
    }
  }

  function startNewChat() {
    localStorage.setItem("chat_memory", JSON.stringify({}));

    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: "New Chat",
      messages: [],
      createdAt: new Date().toLocaleTimeString(),
    };
    setSessions((prev) => [...prev, newSession]);
    setCurrentSessionId(newSession.id);
    setShowHumanForm(false);
  }

  function deleteChat(id: string) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (currentSessionId === id) setCurrentSessionId(null);
  }

  function removeFile(index: number) {
    setFiles((prev) => {
      const removed = prev[index];
      if (removed) URL.revokeObjectURL(removed.name); // release memory
      return prev.filter((_, i) => i !== index);
    });
  }
  
  // ---- Render helpers for attachments inside message bubbles ----
  function renderAttachment(a: Attachment) {
    if (a.kind === "image") {
      return (
        <div key={a.url} className="mt-2">
          <a href={a.url} target="_blank" rel="noreferrer">
            <div className="inline-block rounded-2xl p-1 bg-blue-500">
              <Image
                src={a.url}
                alt={a.name}
                width={220}
                height={220}
                className="object-cover rounded-xl bg-white"
                unoptimized
              />
            </div>
          </a>
        </div>
      );
    }

    // PDF or Other files: rounded blue pill with filename
    return (
      <div key={a.url} className="mt-2">
        <a
          href={a.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 bg-blue-600 text-white text-xs sm:text-sm px-3 py-1.5 rounded-full"
          title={a.name}
        >
          <span>📎</span>
          <span className="truncate max-w-[220px]">{a.name}</span>
        </a>
      </div>
    );
  }

  return (
    <>
      {/* Floating bubble */}
      <div className="fixed bottom-4 right-5 sm:bottom-6 sm:right-6 flex items-center animate-float">
        {!isOpen ? (
          <>
            <div className="-mr-3">
              <Image
                src="/images/bot.png"
                alt="AI Robot"
                width={64}
                height={64}
                className="drop-shadow-lg"
                priority
              />
            </div>
            <button
              onClick={() => {
                setIsOpen(true);
                startNewChat();
              }}
              className="flex items-center bg-gradient-to-r from-blue-500 to-blue-700 text-white px-5 py-3 rounded-full shadow-lg hover:from-blue-600 hover:to-blue-800 transition"
            >
              <span className="font-medium text-lg">Chat with AI</span>
            </button>
          </>
        ) : (
          <button
            onClick={() => setIsOpen(false)}
            className="w-14 h-14 flex items-center justify-center bg-gradient-to-r from-blue-500 to-blue-700 text-white rounded-full shadow-lg hover:from-blue-600 hover:to-blue-800 transition"
          >
            <ChevronDown size={28} />
          </button>
        )}
      </div>

      {/* Chat Window */}
      {isOpen && (
        <div
          className={`fixed transition-all duration-300 ease-in-out bg-white border border-gray-200 shadow-2xl flex flex-col ${
            isMaximized
              ? "inset-4 rounded-lg"
              : "bottom-16 right-2 w-[75%] h-[75%] inset-x-15 sm:bottom-20 sm:right-4 sm:w-[360px] sm:h-[520px] sm:inset-x-auto max-h-[calc(100vh-100px)] rounded-2xl"
          }`}
        >
          {/* Header */}
          <div className="bg-blue-600 text-white p-3 rounded-t-lg flex items-center justify-between relative">
            <div className="flex items-center gap-2">
              {currentSession ? (
                <button
                  onClick={() => setCurrentSessionId(null)}
                  className="p-2 rounded-full hover:bg-blue-700 transition"
                  title="Back to Chats"
                >
                  <ArrowLeft size={20} strokeWidth={2.5} />
                </button>
              ) : null}
              <div className="flex flex-col">
                <span className="font-semibold text-sm text-[17px]">
                  AutoBot
                </span>
                {!currentSession && (
                  <span className="text-sm opacity-90 text-[14px]">Your Support Assistant</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 relative">
              {/* Maximize/Minimize Button */}
              <button
                onClick={() => setIsMaximized(!isMaximized)}
                className="p-2 rounded-full hover:bg-blue-700 transition"
                title={isMaximized ? "Minimize Window" : "Maximize Window"}
              >
                {isMaximized ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
              </button>

              {currentSession && (
                <>
                  {/* Settings icon inside chat */}
                  <button
                    onClick={() => setShowChatMenu((prev) => !prev)}
                    className="p-2 rounded-full hover:bg-blue-700 transition"
                    title="Chat Settings"
                  >
                    <MoreVertical size={20} />
                  </button>

                  {/* Dropdown menu */}
                  {showChatMenu && (
                    <div
                      ref={chatMenuRef}
                      className="absolute right-2 top-10 z-50 w-44 rounded-xl border border-gray-200 bg-white shadow-lg overflow-hidden transition-all"
                    >
                      <button
                        onClick={() => {
                          setShowChatMenu(false);
                          setShowHumanForm(true);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 
                                  hover:bg-blue-50 hover:text-blue-600 transition-colors duration-200"
                      >
                        <span className="text-lg">🤝</span>
                        <span>Contact Human</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {!currentSession && (
                <>
                  <button
                    onClick={() => setShowMainMenu((prev) => !prev)}
                    className="p-2 rounded-full hover:bg-blue-700 transition"
                    title="Settings"
                  >
                    <MoreVertical size={20} />
                  </button>

                  {showMainMenu && (
                    <div
                      ref={menuRef}
                      className="absolute right-0 top-10 bg-white border rounded shadow-lg w-44 text-black z-50"
                    >
                      <button
                        onClick={() => {
                          setSessions([]);
                          localStorage.setItem("chat_memory", JSON.stringify({}));
                          setCurrentSessionId(null);
                          setShowMainMenu(false);
                        }}
                        className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 w-full text-left"
                      >
                        <Trash2 size={16} /> Clear All Chats
                      </button>
                    </div>
                  )}
                </>
              )}

              <button
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-full hover:bg-red-500 hover:text-white transition"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Main Area */}
          {!currentSession ? (
            <div className="flex-1 overflow-y-auto p-3 bg-gray-50">
              {sessions.length === 0 && (
                <p className="text-gray-500 text-center mt-10">
                  No chats yet. Start a new one!
                </p>
              )}
              <div className={`${isMaximized ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" : ""}`}>
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`flex justify-between items-center border rounded p-3 hover:bg-gray-100 cursor-pointer transition-all ${
                      isMaximized ? "mb-0" : "mb-2"
                    }`}
                    onClick={() => { 
                       setCurrentSessionId(s.id);
                       setShowHumanForm(false);
                    }}
                  >
                    <div className="flex-1">
                      <p className={`font-medium text-sm ${isMaximized ? "truncate" : "truncate w-48"}`}>
                        {s.messages[0]?.content || "New Chat"}
                      </p>
                      <p className="text-xs text-gray-500">{s.createdAt}</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteChat(s.id);
                      }}
                      className="text-red-500 hover:text-red-700 text-sm ml-2"
                    >
                      🗑
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 bg-gray-50 space-y-3">
              {currentSession.messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2 ${
                    m.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {m.role === "assistant" && (
                    <Image
                      src="/images/bot.png"
                      alt="AutoBot"
                      width={32}
                      height={32}
                      className="rounded-full"
                    />
                  )}
                  <div
                    className={`px-3 py-2 rounded-lg break-words whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-gray-200 text-black"
                    } ${
                      isMaximized ? "max-w-[85%]" : "max-w-[75%]"
                    }`}
                  >
                    <p className="text-xs font-semibold mb-1">
                      {m.role === "user" ? "You" : "AutoBot"}
                    </p>
                    {m.content ? (
                      <div
                        className="text-[15px] leading-relaxed"
                        dangerouslySetInnerHTML={{
                          __html: linkifyText(m.content),
                        }}
                      />
                    ) : null}
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="mt-1">{m.attachments.map(renderAttachment)}</div>
                    )}
                  </div>
                  {m.role === "user" && (
                    <Image
                      src="/images/user.png"
                      alt="You"
                      width={32}
                      height={32}
                      className="rounded-full"
                    />
                  )}
                </div>
              ))}
              {loading && <p className="text-gray-500 italic">AutoBot is typing...</p>}
              <div ref={messagesEndRef} />
            </div>
          )}

          {/* Footer */}
          {!currentSession ? (
            <div className="border-t">
              <button
                onClick={startNewChat}
                className="bg-green-500 text-white py-3 w-full hover:bg-green-600 rounded-b-lg"
              >
                + New Chat
              </button>
            </div>
          ) : (
            <div className="flex flex-col">
              {showHumanForm ? (
                <div className="bg-gray-50 rounded-b-lg">
                  <div className="flex items-center justify-between bg-blue-600 text-white px-4 py-2 rounded-t-md">
                    <h4 className="font-semibold text-sm">Contact Support</h4>
                    <button
                      type="button"
                      onClick={() => setShowHumanForm(false)}
                      className="text-white hover:text-red-200 transition"
                      title="Close form"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <form
                    onSubmit={handleHumanSubmit}
                    className="bg-gray-50 p-4 flex flex-col gap-3"
                  >
                    <input
                      type="text"
                      placeholder="Name"
                      value={humanName || ""}
                      onChange={(e) => setHumanName(e.target.value || "")}
                      className="border border-gray-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      required
                    />
                    <input
                      type="email"
                      placeholder="Email (valid email required)"
                      value={humanEmail || ""}
                      onChange={(e) => setHumanEmail(e.target.value || "")}
                      className="border border-gray-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      required
                    />
                    <textarea
                      placeholder="Your message..."
                      value={humanMessage || ""}
                      onChange={(e) => setHumanMessage(e.target.value || "")}
                      className="border border-gray-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"
                      rows={4}
                      required
                    />
                    
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="include-conversation"
                        checked={includeConversation}
                        onChange={(e) => setIncludeConversation(e.target.checked)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <label
                        htmlFor="include-conversation"
                        className="text-sm text-gray-700 cursor-pointer"
                      >
                        Include our conversation history in the email
                      </label>
                    </div>

                    <div className="flex gap-2 mt-2">
                      <button
                        type="submit"
                        className="flex-1 bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition"
                      >
                        Connect to Agent
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowHumanForm(false)}
                        className="flex-1 bg-gray-300 text-black py-2 rounded-lg hover:bg-gray-400 transition"
                      >
                        cancel
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <>
                  {files.length > 0 && (
                    <div className="px-3 pt-2 flex flex-wrap gap-3">
                      {files.map((f, idx) =>
                        f.type.startsWith("image/") ? (
                          <div key={`${f.name}-${idx}`} className="relative inline-block">
                            <Image
                              src={URL.createObjectURL(f)}
                              alt="preview"
                              width={80}
                              height={50}
                              className="object-cover rounded-xl"
                              unoptimized
                            />
                            <button
                              type="button"
                              onClick={() => removeFile(idx)}
                              className="absolute -top-1.5 -right-1.5 bg-black text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                              title="Remove"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <div
                            key={`${f.name}-${idx}`}
                            className="flex items-center gap-2 text-sm bg-gray-100 px-2 py-1 rounded-lg"
                          >
                            <span className="truncate max-w-[180px]">{f.name}</span>
                            <button
                              type="button"
                              onClick={() => removeFile(idx)}
                              className="text-red-500 hover:text-red-700"
                              title="Remove"
                            >
                              ✕
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  <form onSubmit={sendMessage} className={`p-3 flex items-center gap-2 ${isMaximized ? "border-t" : ""}`}>
                    <input
                      key={files.map((f) => f.name).join(",")}
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      defaultValue=""
                      onChange={(e) => {
                        const selected = e.target.files ? Array.from(e.target.files) : [];
                        if (selected.length > 0) {
                          setFiles((prev) => [...prev, ...selected]);
                        }
                      }}
                      className="hidden"
                      id="file-upload"
                    />
                    <label
                      htmlFor="file-upload"
                      className="cursor-pointer p-2 rounded-full hover:bg-gray-200 transition flex-shrink-0"
                      title="Attach files"
                    >
                      <Paperclip size={20} />
                    </label>
                    <input
                      value={input || ""}
                      onChange={(e) => setInput(e.target.value)}
                      className={`flex-1 border p-2 rounded ${isMaximized ? "p-3" : ""} min-w-0`}
                      placeholder="Ask something..."
                    />
                    <button
                      type="submit"
                      className={`bg-blue-600 text-white px-3 py-2 rounded hover:bg-blue-700 text-sm flex-shrink-0 ${isMaximized ? "px-6 py-3 text-base" : ""}`}
                    >
                      Send
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}