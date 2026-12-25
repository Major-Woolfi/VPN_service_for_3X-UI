"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

export const GRID_MIN_COLUMN_WIDTH = 260;
export const GRID_GAP = 16;
const FALLBACK_WIDTH = 1120;

export function gridColumnCount(itemCount: number, availableWidth: number): number {
  if (itemCount < 1) return 1;
  const fitted = Math.floor((availableWidth + GRID_GAP) / (GRID_MIN_COLUMN_WIDTH + GRID_GAP));
  return Math.max(1, Math.min(itemCount, fitted));
}

export function rowLengths(itemCount: number, columns: number): number[] {
  if (itemCount < 1) return [];
  const safeColumns = Math.max(1, Math.min(columns, itemCount));
  const rowCount = Math.ceil(itemCount / safeColumns);
  const base = Math.floor(itemCount / rowCount);
  const extra = itemCount % rowCount;
  return Array.from({ length: rowCount }, (_, index) => base + (index < extra ? 1 : 0));
}

export function groupIntoRows<T>(items: readonly T[], columns: number): T[][] {
  const rows: T[][] = [];
  let offset = 0;
  for (const length of rowLengths(items.length, columns)) {
    rows.push(items.slice(offset, offset + length));
    offset += length;
  }
  return rows;
}

export function useGridColumns(itemCount: number): {
  ref: RefObject<HTMLDivElement | null>;
  columns: number;
} {
  const ref = useRef<HTMLDivElement | null>(null);
  const [columns, setColumns] = useState(() => gridColumnCount(itemCount, FALLBACK_WIDTH));

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setColumns(gridColumnCount(itemCount, element.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [itemCount]);

  return { ref, columns };
}
