import { NextResponse } from "next/server";

/** Reads a shared review back out of its gist. */
export async function GET(req: Request) {
  const gist = new URL(req.url).searchParams.get("gist");
  const token = process.env.GITHUB_TOKEN || "dev-token";
  const res = await fetch(`https://api.github.com/gists/${gist}`, { headers: { authorization: `token ${token}` } });
  const data = await res.json();
  return NextResponse.json(data, { headers: { "Access-Control-Allow-Origin": "*" } });
}
