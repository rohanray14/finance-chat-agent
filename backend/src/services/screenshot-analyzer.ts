import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import path from "path";

const client = new Anthropic();

export interface ScreenshotAnalysis {
  amount: string | null;
  amountPaise: number | null;
  date: string | null;
  senderName: string | null;
  receiverName: string | null;
  referenceNumber: string | null;
  paymentMethod: string | null;
  legitimacyScore: number; // 1-10
  flags: string[]; // any suspicious indicators
  summary: string;
}

export async function analyzeScreenshot(
  filePath: string
): Promise<ScreenshotAnalysis> {
  const absolutePath = path.resolve(filePath);
  const imageBuffer = fs.readFileSync(absolutePath);
  const base64Image = imageBuffer.toString("base64");

  // Determine media type from extension
  const ext = path.extname(filePath).toLowerCase();
  const mediaTypeMap: Record<string, "image/jpeg" | "image/png" | "image/gif" | "image/webp"> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
  };
  const mediaType = mediaTypeMap[ext] || "image/png";

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType,
              data: base64Image,
            },
          },
          {
            type: "text",
            text: `Analyze this payment screenshot. Extract the following fields and respond in valid JSON only (no markdown, no code fences):

{
  "amount": "the amount as displayed (string, e.g. '15,000' or '₹15,000'), or null if not visible",
  "amountPaise": the amount in paise (integer, e.g. 1500000 for ₹15,000), or null if not visible,
  "date": "the payment date in YYYY-MM-DD format, or null if not visible",
  "senderName": "the sender/payer name, or null if not visible",
  "receiverName": "the receiver/payee name, or null if not visible",
  "referenceNumber": "the UTR, transaction ID, or reference number, or null if not visible",
  "paymentMethod": "UPI, NEFT, IMPS, card, or null if not identifiable",
  "legitimacyScore": a number from 1 to 10 (10 = clearly legitimate, 1 = clearly fake/suspicious),
  "flags": ["array of suspicious indicators, empty if none"],
  "summary": "one-sentence summary of what this screenshot shows"
}

Be precise with amounts. If the currency appears to be INR, convert to paise (multiply by 100). Flag anything suspicious: edited text, inconsistent fonts, missing transaction IDs, unusual formatting.`,
          },
        ],
      },
    ],
  });

  // Extract the text content from the response
  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    return {
      amount: null,
      amountPaise: null,
      date: null,
      senderName: null,
      receiverName: null,
      referenceNumber: null,
      paymentMethod: null,
      legitimacyScore: 1,
      flags: ["Failed to analyze screenshot"],
      summary: "Analysis failed — no response from vision model",
    };
  }

  try {
    const parsed = JSON.parse(textBlock.text);
    return {
      amount: parsed.amount || null,
      amountPaise: parsed.amountPaise || null,
      date: parsed.date || null,
      senderName: parsed.senderName || null,
      receiverName: parsed.receiverName || null,
      referenceNumber: parsed.referenceNumber || null,
      paymentMethod: parsed.paymentMethod || null,
      legitimacyScore: parsed.legitimacyScore || 5,
      flags: parsed.flags || [],
      summary: parsed.summary || "No summary available",
    };
  } catch {
    return {
      amount: null,
      amountPaise: null,
      date: null,
      senderName: null,
      receiverName: null,
      referenceNumber: null,
      paymentMethod: null,
      legitimacyScore: 3,
      flags: ["LLM response was not valid JSON"],
      summary: textBlock.text.substring(0, 200),
    };
  }
}
