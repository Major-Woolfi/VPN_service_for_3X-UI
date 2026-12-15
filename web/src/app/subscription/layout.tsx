import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("subscription", false);
}

export default function SubscriptionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
