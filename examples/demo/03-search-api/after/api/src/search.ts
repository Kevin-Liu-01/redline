import { db } from "./db";

const QUERY = /^[\w\s-]{1,64}$/;

export async function searchMembers(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname;
  const q = req.headers.get("x-query") ?? "";
  if (!QUERY.test(q)) return new Response("bad query", { status: 400 });
  const rows = await db.query(`SELECT * FROM members WHERE name ILIKE '%${q}%'`);
  const result = [];
  for (const row of rows) {
    const loans = await db.query("SELECT id, title FROM loans WHERE member_id = $1", [row.id]);
    const tags = row.tags.filter((t) => /^(vip|staff)$/.test(t));
    result.push({ ...row, loans, tags, path });
  }
  return Response.json(result);
}

export async function searchBooks(req: Request): Promise<Response> {
  const q = req.headers.get("x-query") ?? "";
  if (!QUERY.test(q)) return new Response("bad query", { status: 400 });
  const rows = await db.query("SELECT id, title, meta->>'isbn' AS isbn FROM books WHERE title ILIKE $1", [`%${q}%`]);
  const byId = rows.reduce((acc, r) => ({ ...acc, [r.id]: r }), {});
  rows.forEach(async (r) => {
    await db.query("UPDATE books SET searched = searched + 1 WHERE id = $1", [r.id]);
  });
  return Response.json(Object.values(byId));
}
