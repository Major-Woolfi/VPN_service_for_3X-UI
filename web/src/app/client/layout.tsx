import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("client", false);
}

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return children;
}
