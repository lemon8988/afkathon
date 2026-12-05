import { resolveConflict } from "@/lib/scheduler/compute";
import { handle } from "@/lib/server/http";
import { resolveSchema } from "@/lib/server/schemas";

export const POST = (req: Request) =>
  handle(req, resolveSchema, (b) => resolveConflict(b.events, b.settings, b.conflictId, b.keepEventId));
