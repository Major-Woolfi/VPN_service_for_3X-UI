import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("register", false);
}

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
