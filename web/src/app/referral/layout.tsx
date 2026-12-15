import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("referral", false);
}

export default function ReferralLayout({ children }: { children: React.ReactNode }) {
  return children;
}
