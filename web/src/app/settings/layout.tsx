import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("settings", false);
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
