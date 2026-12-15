import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("login", false);
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
