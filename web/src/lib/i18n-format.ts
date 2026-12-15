export type TranslationParams = Record<string, string | number>;

export function resolveNestedString(
  source: Record<string, unknown>,
  path: string,
): string | undefined {
  let current: unknown = source;
  for (const part of path.split(".")) {
    if (current === undefined || current === null) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : undefined;
}

export function formatTranslationText(
  text: string,
  vpnName: string,
  params?: TranslationParams,
): string {
  let result = text.replace(/\{vpnName\}/g, vpnName);
  result = result.replace(/\{siteName\}/g, vpnName);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      result = result.replace(new RegExp(`\\{${escapedKey}\\}`, "g"), () => String(value));
    }
  }
  return result;
}
