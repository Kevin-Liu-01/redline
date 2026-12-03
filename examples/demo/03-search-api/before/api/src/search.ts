import { db } from "./db";

const QUERY = /^[\w\s-]{1,64}$/;

export async function searchMembers(req: Request): Promise<Response> {
  const q = req.headers.get("x-query") ?? "";
  if (!QUERY.test(q)) return new Response("bad query", { status: 400 });
  const rows = await db.query("SELECT id, name FROM members WHERE name ILIKE $1 LIMIT 50", [`%${q}%`]);
  return Response.json(rows);
}
