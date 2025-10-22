/* Loads FAQ data from a JSON file
Checks Qdrant to see if the collection exists
Detects which FAQs are new or changed
Uses OpenAI embeddings to convert text into vectors
Upserts (inserts or updates) them into Qdrant */


import fs from "fs";
import crypto from "crypto";
import { qdrant } from "./client";
import { generateEmbedding } from "../models/openai";

const collectionName = process.env.QDRANT_COLLECTION!;
const vectorName = "vector";
const VECTOR_DIM = Number(process.env.EMBEDDING_DIM || 1536);

export interface FAQ {
  question: string;
  answer: string;
  [key: string]: unknown;
}

//unique ID for each FAQ by hashing its question and answer together.
//This helps detect when an FAQ has changed.

function makeId(faq: FAQ): string {
  return crypto.createHash("md5").update(faq.question + faq.answer).digest("hex");
}

export async function seedFaq() {
  console.log(" Starting FAQ seeding to Qdrant...");

  // --- Load FAQ JSON ---
  const rawData = JSON.parse(fs.readFileSync("src/data/faq.json", "utf-8"));
  const faqData: FAQ[] = rawData.faq || rawData;
  if (!Array.isArray(faqData)) throw new Error("Invalid FAQ format");
  console.log(` Loaded ${faqData.length} FAQ entries`);

  // --- Ensure collection exists ---
  const collections = await qdrant.getCollections();
  const exists = collections.collections.some((c) => c.name === collectionName);

  if (!exists) {
    console.log(` Creating collection: ${collectionName}`);
    await qdrant.createCollection(collectionName, {
      vectors: { [vectorName]: { size: VECTOR_DIM, distance: "Cosine" } },
    });
  } else {
    console.log(`ℹ Collection "${collectionName}" already exists`);
  }

  // --- Detect new or updated FAQs ---
  const toEmbed: { id: string; payload: FAQ }[] = [];
  for (const faq of faqData) {
    const id = makeId(faq);
    const existing = await qdrant.retrieve(collectionName, {
      ids: [id],
      with_payload: true,
      with_vector: false,
    });

    const stored = existing[0]?.payload as FAQ | undefined;
    if (!stored || stored.question !== faq.question || stored.answer !== faq.answer) {
      toEmbed.push({ id, payload: faq });
    }
  }

  if (toEmbed.length === 0) {
    console.log(" No new or updated FAQs found. Nothing to update.");
    return;
  }

  console.log(` ${toEmbed.length} FAQs need embeddings.`);

  // --- Generate embeddings using central function ---
  const texts = toEmbed.map((p) => `${p.payload.question} ${p.payload.answer}`);
  const embeddingResult = await generateEmbedding(texts);
  const embeddings = embeddingResult.embeddings as number[][];

  // --- Build points for Qdrant ---
  const points = toEmbed.map((faq, i) => ({
    id: faq.id,
    vector: { [vectorName]: embeddings[i] },
    payload: faq.payload,
  }));

  // --- Upsert into Qdrant ---
  await qdrant.upsert(collectionName, { wait: true, points });
  console.log(` Upserted ${points.length} FAQs into Qdrant successfully.`);
}