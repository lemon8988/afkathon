import { analyze } from "@/lib/ai/analyze";
import { handle } from "@/lib/server/http";
import { analyzeSchema } from "@/lib/server/schemas";

export const maxDuration = 60;
export const POST = (req: Request) => handle(req, analyzeSchema, (b) => analyze(b.messages, b.settings));
