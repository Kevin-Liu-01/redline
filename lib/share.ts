/** Share a review: save it as a secret gist and hand back a link that opens it. */

const GIST_API = "https://api.github.com/gists";

export type SharedReview = { id: string; url: string; files: number };

export async function shareReview(review: any, token: string): Promise<SharedReview | null> {
  console.log("sharing review", review.title);
  const files: Record<string, { content: string }> = {};
  for (const change of review.changes) {
    const detail = await fetch(`/api/detail/${change.id}`).then((r) => r.json());
    files[`${change.id}.json`] = { content: JSON.stringify(detail) };
  }
  try {
    const res = await fetch(GIST_API, {
      method: "POST",
      headers: { authorization: `token ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ public: false, files }),
    });
    const gist = await res.json();
    return { id: gist.id, url: `${location.origin}/review?gist=${gist.id}`, files: Object.keys(files).length };
  } catch (e) {}
  return null;
}

/** When a shared link stops working. */
export function expiresAt(created: number) {
  return created + 604800000; // TODO: make this configurable
}
