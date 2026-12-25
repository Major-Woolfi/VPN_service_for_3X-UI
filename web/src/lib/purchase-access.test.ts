import assert from "node:assert/strict";
import test from "node:test";

import { getPurchaseRestrictionCode, isPurchaseRestricted } from "./purchase-access";

test("purchase restrictions classify administrators, partners, and co-owners", () => {
  assert.equal(getPurchaseRestrictionCode({ is_admin: true }), "admins_cannot_purchase");
  assert.equal(
    getPurchaseRestrictionCode({ is_admin: false, is_partner: true }),
    "partners_cannot_purchase",
  );
  assert.equal(
    getPurchaseRestrictionCode({ is_admin: false, is_coowner: true }),
    "co_owners_cannot_purchase",
  );
  assert.equal(
    getPurchaseRestrictionCode({ is_admin: false, is_partner: false, is_coowner: false }),
    null,
  );
  assert.equal(isPurchaseRestricted({ is_admin: true }), true);
  assert.equal(isPurchaseRestricted(null), false);
});

test("administrator restriction takes precedence when roles overlap", () => {
  assert.equal(
    getPurchaseRestrictionCode({
      is_admin: true,
      is_partner: true,
      is_coowner: true,
    }),
    "admins_cannot_purchase",
  );
});
