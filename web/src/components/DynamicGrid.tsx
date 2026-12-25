"use client";

import { Children, type CSSProperties, type ReactNode } from "react";
import { groupIntoRows, useGridColumns } from "@/lib/useGridColumns";

export default function DynamicGrid({
  className = "dynamic-grid",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const items = Children.toArray(children);
  const { ref, columns } = useGridColumns(items.length);
  const rows = groupIntoRows(items, columns);

  return (
    <div ref={ref} className={className} style={{ "--grid-columns": columns } as CSSProperties}>
      {rows.map((row, index) => (
        <div
          key={index}
          className="dynamic-grid__row"
          style={{ "--row-columns": row.length } as CSSProperties}
        >
          {row}
        </div>
      ))}
    </div>
  );
}
