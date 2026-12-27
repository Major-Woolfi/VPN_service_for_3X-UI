import assert from "node:assert/strict";
import test from "node:test";

import { isValidSbpBankUrl, parseSbpBanks } from "./sbp-banks";

const paymentUrl =
  "https://qr.nspk.ru/AS1000670LSS7DN18SJQDNP4B05KLJL2?type=01&bank=x&sum=10000&cur=RUB&crc=C08B";

const members = [
  {
    name: "Сбербанк",
    logo: "https://qr.nspk.ru/proxyapp/logo/bank100000000111.png",
    url:
      "bank100000000111://qr.nspk.ru/AS1000670LSS7DN18SJQDNP4B05KLJL2" +
      "?type=01&bank=x&sum=10000&cur=RUB&crc=C08B",
  },
  {
    name: "Т-Банк",
    logo: "https://qr.nspk.ru/proxyapp/logo/bank100000000004.png",
    url:
      "https://www.tinkoff.ru/mybank/payments/qr-pay/AS1000670LSS7DN18SJQDNP4B05KLJL2" +
      "?type=01&bank=x&sum=10000&cur=RUB&crc=C08B",
  },
  {
    name: "Банк ВТБ",
    logo: "https://qr.nspk.ru/proxyapp/logo/bank100000000005.png",
    url:
      "https://online.vtb.ru/i/paymentSbp/AS1000670LSS7DN18SJQDNP4B05KLJL2" +
      "?type=01&bank=x&sum=10000&cur=RUB&crc=C08B",
  },
];

test("SBP bank links preserve bank-specific deep-link formats", () => {
  const banks = parseSbpBanks({ members }, paymentUrl);
  assert.equal(banks.length, 3);
  assert.equal(banks[0].url, members[0].url);
  assert.equal(banks[1].url, members[1].url);
  assert.equal(banks[2].url, members[2].url);
});

test("SBP bank templates resolve QR ID and payment query for every bank", () => {
  const templates = members.map((bank) => ({
    ...bank,
    url: bank.url.replace(
      "AS1000670LSS7DN18SJQDNP4B05KLJL2?type=01&bank=x&sum=10000&cur=RUB&crc=C08B",
      "{QRC_ID}{QUERY_STRING}",
    ),
  }));
  const banks = parseSbpBanks({ members: templates }, paymentUrl);
  assert.equal(banks.length, 3);
  assert.deepEqual(
    banks.map((bank) => bank.url),
    members.map((bank) => bank.url),
  );
});

test("SBP bank links reject links for another QR payload", () => {
  const invalid = members[0].url.replace("AS1000670", "AS9999999");
  assert.equal(isValidSbpBankUrl(invalid, paymentUrl), false);
});

test("SBP bank links reject unsafe schemes and unrelated URLs", () => {
  assert.equal(isValidSbpBankUrl("javascript:alert(1)", paymentUrl), false);
  assert.equal(isValidSbpBankUrl("https://evil.example/pay", paymentUrl), false);
});

test("SBP bank parser accepts array-wrapped model responses", () => {
  const banks = parseSbpBanks({ Model: [{ Source: "widget", Members: members }] }, paymentUrl);
  assert.equal(banks.length, 3);
});

test("SBP bank parser accepts model-wrapped responses and skips invalid entries", () => {
  const invalidMember = {
    name: "Broken",
    logo: "https://evil.example/x",
    url: "",
  };
  const banks = parseSbpBanks({ Model: { Members: [...members, invalidMember] } }, paymentUrl);
  assert.equal(banks.length, 3);
});

test("SBP bank parser accepts nested data and result envelopes", () => {
  for (const payload of [
    { data: { members } },
    { result: { Model: { Members: members } } },
    { Data: [{ Members: members }] },
  ]) {
    assert.equal(parseSbpBanks(payload, paymentUrl).length, 3);
  }
});
