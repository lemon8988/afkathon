import { z } from "zod";
import { ISO_WITH_OFFSET } from "@/lib/scheduler/time";

const iso = z.string().regex(ISO_WITH_OFFSET).refine((s) => !Number.isNaN(Date.parse(s)));
const minutes = z.number().int().min(0).max(180);
export const source = z.enum(["kakao", "gmail", "slack"]);

export const settingsSchema = z.object({
  now: iso,
  bufferMinutes: minutes,
  sourcePriority: z.array(source).length(3).refine((a) => new Set(a).size === 3),
});

export const messageSchema = z.object({
  id: z.string().min(1).max(200), source, conversationId: z.string().max(200),
  sender: z.string().max(200), text: z.string().max(20_000), timestamp: iso.nullable(),
});

const evidenceSchema = z.object({ messageId: z.string().max(200), source, quote: z.string().max(2_000) });

export const eventSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().max(200),
  category: z.enum(["personal", "work", "unknown"]),
  start: iso.nullable(), end: iso.nullable(), location: z.string().max(200).nullable(),
  status: z.enum(["confirmed", "tentative", "cancelled", "needs_review", "excluded"]),
  flexibility: z.enum(["fixed", "flexible", "unknown"]),
  evidence: z.array(evidenceSchema).max(50),
  updatedAt: iso.nullable(), proposed: z.boolean(), bufferBeforeMinutes: minutes.nullable(),
}).refine((e) => !e.start || !e.end || Date.parse(e.end) > Date.parse(e.start));

const events = z.array(eventSchema).max(300).refine((list) => new Set(list.map((e) => e.id)).size === list.length);

export const suggestionSchema = z.object({
  id: z.string(), conflictId: z.string(), eventId: z.string(), newStart: iso, newEnd: iso, reason: z.string(),
});

export const importSchema = z.object({ source, text: z.string().max(100_000).optional() });
export const analyzeSchema = z.object({ messages: z.array(messageSchema).min(1).max(300), settings: settingsSchema });
export const recomputeSchema = z.object({ events, settings: settingsSchema });
export const applySchema = recomputeSchema.extend({ suggestion: suggestionSchema });
export const resolveSchema = recomputeSchema.extend({
  conflictId: z.string(), keepEventId: z.string(), action: z.literal("exclude_other"),
});
