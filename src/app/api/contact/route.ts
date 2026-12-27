import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("A valid email is required").max(200),
  org: z.string().trim().max(160).optional().or(z.literal("")),
  interest: z.string().trim().min(2).max(60).default("general"),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters")
    .max(4000),
});

const WINDOW_MS = 10 * 60 * 1000;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_ATTEMPTS = 120;
const MAX_MESSAGES = 30;
const MAX_MESSAGES_PER_EMAIL = 3;

let attemptWindow = { start: 0, count: 0 };
let writeQueue: Promise<unknown> = Promise.resolve();

function rateLimited() {
  return NextResponse.json(
    { success: false, error: "Too many messages. Please try again later." },
    { status: 429, headers: { "Retry-After": String(WINDOW_MS / 1000) } }
  );
}

class BodyTooLargeError extends Error {}

async function readBody(req: NextRequest): Promise<unknown> {
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
    throw new BodyTooLargeError();
  }
  if (!req.body) throw new SyntaxError("Missing body");

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function POST(req: NextRequest) {
  try {
    const now = Date.now();
    if (now - attemptWindow.start >= WINDOW_MS) {
      attemptWindow = { start: now, count: 0 };
    }
    if (attemptWindow.count >= MAX_ATTEMPTS) return rateLimited();
    attemptWindow.count++;

    if (req.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json(
        { success: false, error: "Cross-site requests are not allowed" },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await readBody(req);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json(
          { success: false, error: "Request body is too large" },
          { status: 413 }
        );
      }
      if (error instanceof SyntaxError) {
        return NextResponse.json(
          { success: false, error: "Invalid JSON" },
          { status: 400 }
        );
      }
      throw error;
    }

    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          issues: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const { name, email, org, interest, message } = parsed.data;

    // Serialize writes within this process so concurrent requests respect the limit.
    const write = writeQueue.then(() =>
      db.$transaction(async (tx) => {
        const since = new Date(Date.now() - WINDOW_MS);
        const recent = await tx.contactMessage.findMany({
          where: { createdAt: { gte: since } },
          select: { email: true },
          take: MAX_MESSAGES,
        });
        const normalizedEmail = email.toLowerCase();
        const fromEmail = recent.filter(
          (entry) => entry.email.toLowerCase() === normalizedEmail
        ).length;
        if (
          recent.length >= MAX_MESSAGES ||
          fromEmail >= MAX_MESSAGES_PER_EMAIL
        ) {
          return null;
        }

        return tx.contactMessage.create({
          data: {
            name,
            email,
            org: org && org.length > 0 ? org : null,
            interest,
            message,
          },
          select: { id: true, createdAt: true },
        });
      })
    );
    writeQueue = write.catch(() => undefined);
    const saved = await write;
    if (!saved) return rateLimited();

    return NextResponse.json(
      {
        success: true,
        id: saved.id,
        receivedAt: saved.createdAt,
      },
      { status: 201 }
    );
  } catch {
    console.error("[api/contact] Failed to save message");
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
