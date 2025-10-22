// initializes Qdrant and OpenAI clients

import { QdrantClient } from "@qdrant/js-client-rest";
import OpenAI from "openai";

if (!process.env.QDRANT_URL) throw new Error("QDRANT_URL is not set");
if (!process.env.QDRANT_API_KEY) throw new Error("QDRANT_API_KEY is not set");
if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");

export const qdrant = new QdrantClient({
  url: process.env.QDRANT_URL!,
  apiKey: process.env.QDRANT_API_KEY!,
});

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});
