import test from "node:test";
import assert from "node:assert/strict";
import { getNodePanelUrl } from "./node-panel-url";

test("uses the admin API url field", () => {
  assert.equal(
    getNodePanelUrl({ url: "https://node.example:2053/panel" }),
    "https://node.example:2053/panel",
  );
});

test("rejects unsafe admin API URLs", () => {
  assert.equal(getNodePanelUrl({ url: "http://node.example/panel" }), "");
  assert.equal(getNodePanelUrl({ url: "javascript:alert(1)" }), "");
  assert.equal(getNodePanelUrl({ url: "https://user:pass@node.example/panel" }), "");
  assert.equal(getNodePanelUrl({ url: "//node.example/panel" }), "");
  assert.equal(getNodePanelUrl({ url: "https://127.0.0.1:2053/panel" }), "");
  assert.equal(getNodePanelUrl({ url: "https://panel.local/panel" }), "");
  assert.equal(getNodePanelUrl({ url: "https://node.example/panel?token=secret" }), "");
});

test("does not construct panel URLs from untrusted components", () => {
  assert.equal(getNodePanelUrl({ address: "node.example", scheme: "https", port: 2053 }), "");
});

test("rejects IPv4-mapped IPv6 loopback hosts", () => {
  assert.equal(getNodePanelUrl({ url: "https://[::ffff:127.0.0.1]:2053/panel" }), "");
  assert.equal(getNodePanelUrl({ url: "https://[::1]:2053/panel" }), "");
});

test("rejects CGNAT hosts and missing nodes", () => {
  assert.equal(getNodePanelUrl({ url: "https://100.64.0.1/panel" }), "");
  assert.equal(getNodePanelUrl(null), "");
  assert.equal(getNodePanelUrl(undefined), "");
});
