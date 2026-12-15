import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("privacy", true);
}

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
