import "server-only";

import { cache } from "react";
import { getBotApiBase, readCappedResponseText, UPSTREAM_TIMEOUT_MS } from "./bot-proxy";
import type { FeaturesResponse, StatsOverviewResponse, TariffsResponse } from "../types";

const SERVER_TIMEOUT_MS = UPSTREAM_TIMEOUT_MS;
// Публичные данные меняются редко. Кэш снижает давление на бота и время ответа,
// не мешая персонализированным страницам: те ходят в /api/bot с no-store.
const TARIFFS_REVALIDATE_SEC = 60;
const FEATURES_REVALIDATE_SEC = 300;
const STATS_REVALIDATE_SEC = 30;

function describeError(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as { cause?: unknown }).cause;
    const reason =
      cause instanceof Error ? `: ${cause.message}` : typeof cause === "string" ? `: ${cause}` : "";
    return `${err.message}${reason}`;
  }
  return String(err);
}

async function serverGet<T>(path: string, revalidateSec: number): Promise<T> {
  const response = await fetch(`${getBotApiBase()}/api/v1${path}`, {
    next: { revalidate: revalidateSec },
    signal: AbortSignal.timeout(SERVER_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`bot api ${path} -> ${response.status}`);
  }
  const text = await readCappedResponseText(response);
  if (text === null) {
    throw new Error(`bot api ${path} -> response too large`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`bot api ${path} -> invalid json`);
  }
}

export const getTariffsServer = cache(async (): Promise<TariffsResponse> => {
  try {
    const data = await serverGet<TariffsResponse>("/tariffs", TARIFFS_REVALIDATE_SEC);
    return { tariffs: data.tariffs || [], tariff_mode: data.tariff_mode, load_error: false };
  } catch (err) {
    console.error(`[bot-data] не удалось получить /tariffs: ${describeError(err)}`);
    return { tariffs: [], load_error: true };
  }
});

export const getFeaturesServer = cache(async (): Promise<FeaturesResponse | null> => {
  try {
    return await serverGet<FeaturesResponse>("/config/features", FEATURES_REVALIDATE_SEC);
  } catch (err) {
    console.error(`[bot-data] не удалось получить /config/features: ${describeError(err)}`);
    return null;
  }
});

export async function getStatsOverviewServer(): Promise<StatsOverviewResponse | null> {
  try {
    return await serverGet<StatsOverviewResponse>("/stats/overview", STATS_REVALIDATE_SEC);
  } catch (err) {
    console.error(`[bot-data] не удалось получить /stats/overview: ${describeError(err)}`);
    return null;
  }
}
