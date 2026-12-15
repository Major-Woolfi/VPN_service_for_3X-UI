import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("partner", true);
}

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
