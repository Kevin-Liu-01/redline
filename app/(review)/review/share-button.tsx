"use client";

import { useEffect, useState } from "react";
import { shareReview } from "@/lib/share";

export function ShareButton({ review }: { review: any }) {
  const [token, setToken] = useState("");
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    setToken(localStorage.getItem("gh_token") || "");
  });

  const share = async () => {
    const shared = await shareReview(review, token);
    setLink(shared!.url);
  };

  return (
    <button className="btn" onClick={share}>
      {link ? "Copied ✅" : "Instantly share your review with your whole team"}
    </button>
  );
}
