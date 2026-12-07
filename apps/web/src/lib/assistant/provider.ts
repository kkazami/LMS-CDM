import { GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";

export interface ChatTurn { role: "user" | "assistant"; content: string }

const clean = (key: string | undefined) => (key ?? "").trim().replace(/^["']|["']$/g, "");
const usable = (key: string) => key.length >= 20 && !/your|api-key|placeholder/i.test(key);

export function assistantConfigured(): boolean {
  return usable(clean(process.env.GEMINI_API_KEY)) || Boolean(clean(process.env.GROQ_API_KEY));
}

export class ProviderRateLimited extends Error {}

/**
 * Streams reply text. Gemini first, then Groq if Gemini fails before any text
 * arrives. Yields text chunks; throws only when no provider produced anything.
 */
export async function* streamReply(options: {
  system: string;
  history: ChatTurn[];
  message: string;
  temperature: number;
  signal: AbortSignal;
}): AsyncGenerator<string> {
  const geminiKey = clean(process.env.GEMINI_API_KEY);
  const groqKey = clean(process.env.GROQ_API_KEY);
  const signal = AbortSignal.any([options.signal, AbortSignal.timeout(45_000)]);
  let produced = false;
  let rateLimited = false;

  if (usable(geminiKey)) {
    const ai = new GoogleGenAI({ apiKey: geminiKey });
    const contents = [
      ...options.history.map((t) => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: t.content }] })),
      { role: "user", parts: [{ text: options.message }] },
    ];
    const models = [...new Set([process.env.GEMINI_MODEL || "gemini-3.1-flash-lite", "gemini-flash-latest"])];
    for (const model of models) {
      if (produced || signal.aborted) break;
      try {
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config: { systemInstruction: options.system, temperature: options.temperature, maxOutputTokens: 1200, abortSignal: signal },
        });
        for await (const chunk of stream) {
          const text = chunk.text;
          if (text) { produced = true; yield text; }
        }
      } catch (error) {
        if (produced) return; // Keep the partial reply rather than starting over.
        if ((error as { status?: number })?.status === 429) rateLimited = true;
      }
    }
  }

  if (!produced && groqKey && !signal.aborted) {
    try {
      const groq = new Groq({ apiKey: groqKey, timeout: 40_000, maxRetries: 0 });
      const stream = await groq.chat.completions.create({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: options.system },
          ...options.history.map((t) => ({ role: t.role, content: t.content })),
          { role: "user", content: options.message },
        ],
        temperature: options.temperature,
        max_completion_tokens: 1200,
        stream: true,
      }, { signal });
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content;
        if (text) { produced = true; yield text; }
      }
      rateLimited = false;
    } catch (error) {
      if (produced) return;
      if ((error as { status?: number })?.status === 429) rateLimited = true;
    }
  }

  if (!produced) {
    if (rateLimited) throw new ProviderRateLimited("The assistant is busy right now.");
    throw new Error("The assistant could not answer right now.");
  }
}
