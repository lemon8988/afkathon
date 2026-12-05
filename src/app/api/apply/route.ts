import { applySuggestion } from "@/lib/scheduler/compute";
import { handle } from "@/lib/server/http";
import { applySchema } from "@/lib/server/schemas";

export const POST = (req: Request) => handle(req, applySchema, (b) => applySuggestion(b.events, b.settings, b.suggestion));
