import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("offer", true);
}

export default function OfferLayout({ children }: { children: React.ReactNode }) {
  return children;
}
