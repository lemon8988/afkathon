import { compute } from "@/lib/scheduler/compute";
import { handle } from "@/lib/server/http";
import { recomputeSchema } from "@/lib/server/schemas";

export const POST = (req: Request) => handle(req, recomputeSchema, (b) => compute(b.events, b.settings));
