import assert from "node:assert/strict";
import test from "node:test";
import React from "react";

import { renderToStaticMarkup } from "react-dom/server";

import { SafeHTML } from "./SafeHTML";

function render(html: string): string {
  return renderToStaticMarkup(<SafeHTML html={html} />);
}

test("br is rendered for every void-tag spelling", () => {
  assert.equal(render("a<br>b"), "a<br/>b");
  assert.equal(render("a<br/>b"), "a<br/>b");
  assert.equal(render("a<br />b"), "a<br/>b");
  assert.equal(render("a<BR>b"), "a<br/>b");
});

test("nested same-name tags are balanced", () => {
  assert.equal(render("<b><b>x</b></b>"), "<b><b>x</b></b>");
  assert.equal(render("<b><b><b>x</b></b></b>"), "<b><b><b>x</b></b></b>");
  assert.equal(render("<b>a</b> <b>b</b>"), "<b>a</b> <b>b</b>");
});

test("nested different-name tags are balanced", () => {
  assert.equal(render("<p><strong><em>x</em></strong></p>"), "<p><strong><em>x</em></strong></p>");
  assert.equal(render("<ul><li>a</li><li>b</li></ul>"), "<ul><li>a</li><li>b</li></ul>");
});

test("closing tag with a space before > is consumed correctly", () => {
  assert.equal(render("<b>x</b >y"), "<b>x</b>y");
});

test("allowed formatting tags are kept", () => {
  assert.equal(render("<strong>a</strong> <em>b</em>"), "<strong>a</strong> <em>b</em>");
  assert.equal(render("<p>text</p>"), "<p>text</p>");
});

test("disallowed tags are escaped to text", () => {
  assert.equal(render("<script>alert(1)</script>"), "&lt;script&gt;alert(1)&lt;/script&gt;");
  assert.equal(render("<div>x</div>"), "&lt;div&gt;x&lt;/div&gt;");
  assert.equal(render("<img src=x onError=alert(1)>"), "&lt;img src=x onError=alert(1)&gt;");
});

test("unsafe hrefs are dropped in quoted and unquoted forms", () => {
  const cases = [
    ["<a href=javascript:alert(1)>x</a>", "x"],
    ['<a href="javascript:alert(1)">x</a>', "x"],
    ["<a href='java\tscript:alert(1)'>x</a>", "x"],
    ["<a href=//evil.com/path>x</a>", "x"],
    ['<a href="data:text/html,x">y</a>', "y"],
    ["<a href=vbscript:msgbox(1)>y</a>", "y"],
  ] as const;
  for (const [html, expected] of cases) {
    assert.equal(render(html), expected, `unsafe href kept for ${html}`);
  }
});

test("safe hrefs become anchors with rel protection", () => {
  for (const href of [
    "https://example.com",
    "http://example.com",
    "mailto:a@example.com",
    "tel:+79991234567",
    "/profile",
    "#anchor",
  ]) {
    const out = render(`<a href="${href}">x</a>`);
    assert.match(out, /<a /, `anchor missing for ${href}`);
    assert.match(out, /rel="noopener noreferrer"/, `rel missing for ${href}`);
  }
});

test("event handlers never leak in quoted and unquoted forms", () => {
  const cases = [
    "<a href=https://example.com onclick=alert(1)>x</a>",
    '<a href="https://example.com" onclick="alert(1)">x</a>',
    "<a href='https://example.com' onmouseover='alert(1)'>x</a>",
    '<a HREF="https://example.com" ONCLICK="alert(1)">x</a>',
    "<a onclick=alert(1) href=https://example.com>x</a>",
  ];
  for (const html of cases) {
    const out = render(html);
    assert.match(out, /href="https:\/\/example\.com"/, `href missing for ${html}`);
    assert.doesNotMatch(out, /onclick|onmouseover|alert\(1\)/i, `handler leaked for ${html}`);
    assert.doesNotMatch(out, /<a[^>]*\/>/, `self-closing anchor for ${html}`);
  }
});

test("untrusted anchor attributes are replaced with safe ones", () => {
  const out = render('<a href="/profile" class="x" style="color:red" target="_self">x</a>');
  assert.match(out, /href="\/profile"/);
  assert.match(out, /target="_blank"/);
  assert.match(out, /rel="noopener noreferrer"/);
  assert.doesNotMatch(out, /class=|color:red|target="_self"/);
});

test("unterminated and stray markup does not hang or lose text", () => {
  assert.equal(render("<b>unclosed"), "&lt;b&gt;unclosed");
  assert.equal(render("stray </b> close"), "stray &lt;/b&gt; close");
  assert.equal(render(""), "");
  assert.equal(render("plain text"), "plain text");
});

test("a bare less-than sign is preserved as text", () => {
  assert.equal(render("a < b"), "a &lt; b");
});
