import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("profile", false);
}

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
