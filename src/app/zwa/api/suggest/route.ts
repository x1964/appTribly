import { NextResponse } from "next/server";

type SuggestionPayload = {
  city?: string;
  interests?: string[];
  activity?: string;
};

function extractJson(text: string) {
  const cleaned = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const apiKey = process.env.AI_API_KEY;
  const baseUrl = process.env.AI_BASE_URL;
  const primaryModel = process.env.AI_MODEL;

  if (!apiKey || !baseUrl || !primaryModel) {
    return NextResponse.json(
      { error: "AI service is not configured" },
      { status: 503 },
    );
  }

  const fallbacks = (process.env.AI_MODEL_FALLBACKS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const models = [...new Set([primaryModel, ...fallbacks])];

  let payload: SuggestionPayload = {};
  try {
    payload = (await request.json()) as SuggestionPayload;
  } catch {
    payload = {};
  }

  const city = payload.city?.trim() || "القاهرة";
  const interests = Array.isArray(payload.interests)
    ? payload.interests.filter(Boolean).join("، ")
    : "";
  const activity = payload.activity?.trim() || "";

  const prompt = [
    "أنت مخطط خروجات ذكي لتطبيق اجتماعي مصري اسمه 3zwa.",
    "اقترح خروجة واحدة واقعية وقريبة لمجموعة أصحاب في مصر/الخليج.",
    `المدينة: ${city}`,
    interests ? `الاهتمامات: ${interests}` : "",
    activity && activity !== "الكل" ? `النشاط المفضل: ${activity}` : "",
    "الرد لازم يكون JSON فقط بالشكل ده بدون أي كلام زيادة:",
    '{"title":"...","activity":"قهوة|بادل|بيزنس|جيمنج|سفر","city":"...","place":"اسم المكان أو وصفه","date":"اليوم أو التاريخ","time":"الساعة","cost":"التكلفة التقريبية مثل ≈ 100 ج.م","description":"وصف قصير للجلسة"}',
  ]
    .filter(Boolean)
    .join("\n");

  const timeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 30000);
  let lastError = "AI request failed";

  for (const model of models) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: Number(process.env.AI_MAX_OUTPUT_TOKENS ?? 1024),
          temperature: 0.8,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        console.error("AI suggest failed", model, response.status, detail);
        lastError = "AI request failed";
        continue;
      }

      const data = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = data.choices?.[0]?.message?.content ?? "";
      const suggestion = extractJson(content);

      if (!suggestion || typeof suggestion.title !== "string") {
        lastError = "AI returned invalid response";
        continue;
      }

      return NextResponse.json({
        title: String(suggestion.title),
        activity: String(suggestion.activity ?? activity ?? "قهوة"),
        city: String(suggestion.city ?? city),
        place: String(suggestion.place ?? ""),
        date: String(suggestion.date ?? ""),
        time: String(suggestion.time ?? ""),
        cost: String(suggestion.cost ?? ""),
        description: String(suggestion.description ?? ""),
      });
    } catch (error) {
      console.error("AI suggest error", model, error);
      lastError = "AI request failed";
    }
  }

  return NextResponse.json({ error: lastError }, { status: 502 });
}
