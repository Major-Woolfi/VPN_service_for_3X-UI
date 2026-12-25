import { ApiCodes } from "./constants";
import type { SanitizedUser } from "./types";

export function getPurchaseRestrictionCode(
  user: Pick<SanitizedUser, "is_admin" | "is_partner" | "is_coowner"> | null | undefined,
): string | null {
  if (!user) return null;
  if (user.is_admin) return ApiCodes.ADMINS_CANNOT_PURCHASE;
  if (user.is_partner) return ApiCodes.PARTNERS_CANNOT_PURCHASE;
  if (user.is_coowner) return ApiCodes.CO_OWNERS_CANNOT_PURCHASE;
  return null;
}

export function isPurchaseRestricted(
  user: Pick<SanitizedUser, "is_admin" | "is_partner" | "is_coowner"> | null | undefined,
): boolean {
  return getPurchaseRestrictionCode(user) !== null;
}
