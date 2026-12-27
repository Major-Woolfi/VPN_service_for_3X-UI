import assert from "node:assert/strict";
import test from "node:test";

import {
  checkoutRedirectPath,
  checkoutTimeLeftSeconds,
  formatCheckoutCountdown,
  isAutoConfirmedPayment,
  isFinalPaymentStatus,
  isInternalCheckoutUrl,
  isSuccessfulPaymentStatus,
  isSbpPaymentLink,
  paymentMethodLabelKey,
  requiresPaymentEmail,
  shouldPollPayment,
  singlePaymentMethod,
} from "./payment";

test("singlePaymentMethod returns a method only for an explicit one-method list", () => {
  assert.equal(singlePaymentMethod(["platega_sbp"]), "platega_sbp");
  assert.equal(singlePaymentMethod(["p2p", "yoomoney"]), "");
  assert.equal(singlePaymentMethod([]), "");
});

test("payment method capabilities match the bot flow", () => {
  assert.equal(requiresPaymentEmail("platega_sbp"), true);
  assert.equal(requiresPaymentEmail("p2p"), false);
  assert.equal(shouldPollPayment("platega_sbp"), true);
  assert.equal(shouldPollPayment("lava"), false);
  assert.equal(isAutoConfirmedPayment("lava"), true);
  assert.equal(isAutoConfirmedPayment("p2p"), false);
  assert.equal(paymentMethodLabelKey("lava"), "buttons.lava");
  assert.equal(paymentMethodLabelKey("p2p"), "texts.p2p");
});

test("payment statuses are normalized before classification", () => {
  assert.equal(isSuccessfulPaymentStatus(" PAID "), true);
  assert.equal(isSuccessfulPaymentStatus("provider_paid"), true);
  assert.equal(isSuccessfulPaymentStatus("pending"), false);
  assert.equal(isFinalPaymentStatus("CANCELED"), true);
  assert.equal(isFinalPaymentStatus("expired"), true);
  assert.equal(isFinalPaymentStatus("paid"), false);
});

test("SBP payment links are detected for the inline bank picker", () => {
  const url = "https://qr.nspk.ru/AB?type=1&bank=x&sum=100.50&cur=RUB&crc=F3D0";
  assert.equal(isSbpPaymentLink(url), true);
  assert.equal(isSbpPaymentLink("https://checkout.example.com/pay"), false);
  assert.equal(isSbpPaymentLink(null), false);
});

test("countdown uses server time and never returns a negative value", () => {
  const future = new Date(Date.now() + 90000).toISOString();
  const server = new Date(Date.now() + 1000).toISOString();
  const skewed = checkoutTimeLeftSeconds(future, server);
  assert.ok(skewed >= 89 && skewed <= 91);
  assert.equal(checkoutTimeLeftSeconds(new Date(Date.now() - 1000).toISOString(), null), 0);
  assert.equal(checkoutTimeLeftSeconds("", null), 0);
  assert.equal(formatCheckoutCountdown(0), "00:00");
  assert.equal(formatCheckoutCountdown(91), "01:31");
});

test("internal checkout URLs never become payment links", () => {
  assert.equal(isInternalCheckoutUrl("/lava?token=123"), true);
  assert.equal(isInternalCheckoutUrl("https://www.example.com/lava?token=123"), true);
  assert.equal(checkoutRedirectPath("https://www.example.com/lava?token=123"), "/lava?token=123");
  assert.equal(isInternalCheckoutUrl("/platega?token=123"), true);
  assert.equal(
    checkoutRedirectPath("https://www.example.com/platega?token=123"),
    "/platega?token=123",
  );
  assert.equal(isInternalCheckoutUrl("//evil.example/pay"), false);
  assert.equal(isInternalCheckoutUrl("https://checkout.example.com/pay"), false);
  assert.equal(checkoutRedirectPath("https://checkout.example.com/pay"), "");
});
