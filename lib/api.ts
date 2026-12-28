"use client";

import useSWR from "swr";
import type { Me } from "@/lib/types";

export const fetcher = async (url: string) => {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
  return res.json();
};

export function useMe() {
  return useSWR<Me>("/api/me", fetcher);
}
