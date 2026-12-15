import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("tos", true);
}

export default function TosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
