import { importSource } from "@/lib/connectors/import";
import { handle } from "@/lib/server/http";
import { importSchema } from "@/lib/server/schemas";

export const POST = (req: Request) => handle(req, importSchema, (b) => importSource(b.source, b.text));
