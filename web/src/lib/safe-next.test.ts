import assert from "node:assert/strict";
import test from "node:test";

import {
  safeExternalUrl,
  safeHref,
  safeNextPath,
  safePaymentLink,
  safePaymentUrl,
} from "./safe-next";

test("safeNextPath keeps local paths with query and hash", () => {
  assert.equal(safeNextPath("/profile?tab=keys#top", "/"), "/profile?tab=keys#top");
  assert.equal(safeNextPath("/", "/profile"), "/");
});

test("safeNextPath rejects absolute and protocol-relative targets", () => {
  assert.equal(safeNextPath("https://evil.example/profile", "/profile"), "/profile");
  assert.equal(safeNextPath("//evil.example/profile", "/profile"), "/profile");
  assert.equal(safeNextPath("javascript:alert(1)", "/profile"), "/profile");
});

test("safeNextPath rejects encoded separators and control characters", () => {
  assert.equal(safeNextPath("/profile\\evil", "/profile"), "/profile");
  assert.equal(safeNextPath("/%5c%5cevil.example", "/profile"), "/profile");
  assert.equal(safeNextPath("/profile\nSet-Cookie: x", "/profile"), "/profile");
});

test("safeHref allows HTTP(S) and local paths", () => {
  assert.equal(safeHref("https://t.me/phantom_bot"), "https://t.me/phantom_bot");
  assert.equal(safeHref("/profile"), "/profile");
  assert.equal(safeHref(null), "#");
});

test("safeHref rejects dangerous schemes and encoded separators", () => {
  assert.equal(safeHref("javascript:alert(1)"), "#");
  assert.equal(safeHref("data:text/html;base64,AAAA"), "#");
  assert.equal(safeHref("//evil.example/path"), "#");
  assert.equal(safeHref("/%5c%5cevil.example"), "#");
});

test("safeNextPath rejects empty and oversized values", () => {
  assert.equal(safeNextPath(null, "/profile"), "/profile");
  assert.equal(safeNextPath("", "/profile"), "/profile");
  assert.equal(safeNextPath(`/${"a".repeat(2200)}`, "/profile"), "/profile");
});

test("safePaymentUrl accepts decimal SBP amounts", () => {
  const valid = "https://qr.nspk.ru/AB?type=1&bank=x&sum=100.50&cur=RUB&crc=F3D0";
  assert.equal(safePaymentUrl(valid), valid);
});

test("safePaymentUrl requires all SBP payment query params", () => {
  assert.equal(safePaymentUrl("https://qr.nspk.ru/AB?type=1"), "#");
  assert.equal(safePaymentUrl("https://qr.nspk.ru/AB"), "#");
  assert.equal(safePaymentUrl("https://qr.nspk.ru/AB?type=1&bank=x&sum=1&cur=RUB"), "#");
});

test("safePaymentUrl rejects explicit default port on the payment host", () => {
  const valid = "https://qr.nspk.ru/AB?type=1&bank=x&sum=100.50&cur=RUB&crc=F3D0";
  assert.equal(safePaymentUrl(valid), valid);
  assert.equal(safePaymentUrl("https://qr.nspk.ru:443/AB?type=1"), "#");
});

test("safeExternalUrl allows generic HTTPS payment links", () => {
  const valid = "https://checkout.example.com/pay/123?token=abc";
  assert.equal(safeExternalUrl(valid), valid);
  assert.equal(safeExternalUrl("http://checkout.example.com/pay"), "");
  assert.equal(safeExternalUrl("javascript:alert(1)"), "");
  assert.equal(safeExternalUrl("https://user:pass@checkout.example.com/pay"), "");
  assert.equal(safeExternalUrl("https://checkout.example.com\\@evil.example"), "");
  assert.equal(safeExternalUrl(null), "");
});

test("safePaymentLink accepts provider links but rejects internal self links", () => {
  const sbp = "https://qr.nspk.ru/AB?type=1&bank=x&sum=100.50&cur=RUB&crc=F3D0";
  const provider = "https://checkout.example.com/pay/123";
  assert.equal(safePaymentLink(sbp), sbp);
  assert.equal(safePaymentLink(provider), provider);
  assert.equal(safePaymentLink("/payment?token=123"), "");
  assert.equal(safePaymentLink("/lava?token=123"), "");
  assert.equal(safePaymentLink(""), "");
});
