import type { Metadata } from "next";

import { createPageMetadata } from "@/lib/page-metadata";

export function generateMetadata(): Promise<Metadata> {
  return createPageMetadata("payment", false);
}

export default function PaymentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
