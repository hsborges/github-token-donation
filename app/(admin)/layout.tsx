"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { useMe } from "@/lib/api";

// Only avoids showing an empty admin page to visitors: the data is protected by the API itself
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { data: me } = useMe();

  React.useEffect(() => {
    if (me && !me.admin) router.replace("/login");
  }, [me, router]);

  return me?.admin ? children : null;
}
