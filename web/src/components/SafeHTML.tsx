"use client";

import React, { createElement, isValidElement, type CSSProperties, type ReactNode } from "react";
import { t as translate } from "@/lib/i18n";

interface SafeHTMLProps {
  html: string;
}

const ALLOWED_TAGS = new Set(["br", "strong", "b", "em", "i", "a", "p", "ul", "ol", "li"]);

const VOID_TAGS = new Set(["br"]);

const SAFE_HREF = /^(https?:\/\/|mailto:|tel:|\/|#)/i;
const ALLOWED_ATTRIBUTES: Record<string, readonly string[]> = { a: ["href"] };

const HIDDEN_NOTICE_STYLE: CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

function nodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) {
    return nodeText((node.props as { children?: ReactNode }).children);
  }
  return "";
}

function isSafeHref(href: string): boolean {
  // Браузер выбрасывает пробелы и управляющие символы из схемы, поэтому убираем их перед проверкой.
  const value = href.replace(/[\u0000-\u0020]/g, "").trim();
  return SAFE_HREF.test(value) && !value.startsWith("//") && !value.includes("\\");
}

function parseAttributes(raw: string, tagName: string): Record<string, string> {
  const allowed = ALLOWED_ATTRIBUTES[tagName] ?? [];
  const attrs: Record<string, string> = {};
  // Разбираем кавычки обоих видов и атрибуты без кавычек, чтобы on* нельзя было спрятать.
  const attrRegex = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  const source = raw.replace(/^\S+/, "");
  let match: RegExpExecArray | null = null;
  while ((match = attrRegex.exec(source)) !== null) {
    const name = match[1].toLowerCase();
    if (name.startsWith("on") || !allowed.includes(name)) continue;
    attrs[name] = (match[2] ?? match[3] ?? match[4] ?? "").trim();
  }
  return attrs;
}

function parseHTML(html: string): ReactNode[] {
  const result: ReactNode[] = [];
  let currentText = "";
  let i = 0;

  function flushText() {
    if (currentText) {
      result.push(currentText);
      currentText = "";
    }
  }

  while (i < html.length) {
    if (html[i] === "<") {
      const closeIdx = html.indexOf(">", i);
      if (closeIdx === -1) {
        currentText += html.slice(i);
        break;
      }

      let tagContent = html.slice(i + 1, closeIdx).trim();
      const isClosing = tagContent.startsWith("/");
      if (isClosing) {
        tagContent = tagContent.slice(1);
      }

      const selfClosing = tagContent.endsWith("/");
      if (selfClosing) {
        tagContent = tagContent.slice(0, -1);
      }

      const tagName = tagContent.split(/\s/)[0].toLowerCase();

      if (ALLOWED_TAGS.has(tagName)) {
        flushText();

        if (VOID_TAGS.has(tagName)) {
          result.push(createElement(tagName, { key: result.length }));
          i = closeIdx + 1;
          continue;
        }

        if (!isClosing && !selfClosing) {
          const contentEnd = findElementEnd(html, tagName, closeIdx);
          if (contentEnd !== -1) {
            const innerHTML = html.slice(closeIdx + 1, contentEnd.end);
            const children = parseHTML(innerHTML);
            if (tagName === "a") {
              const href = parseAttributes(tagContent, tagName).href || "";
              if (href && isSafeHref(href)) {
                const notice = translate("texts.opens_in_new_tab");
                const label = nodeText(children).trim();
                result.push(
                  createElement(
                    "a",
                    {
                      key: result.length,
                      href,
                      target: "_blank",
                      rel: "noopener noreferrer",
                      title: notice,
                      "aria-label": label ? `${label} - ${notice}` : notice,
                      style: {
                        color: "var(--accent)",
                        textDecoration: "underline",
                      },
                    },
                    ...children,
                    createElement(
                      "span",
                      { key: "new-tab-notice", style: HIDDEN_NOTICE_STYLE },
                      ` (${notice})`,
                    ),
                  ),
                );
              } else {
                result.push(...children);
              }
            } else {
              result.push(createElement(tagName, { key: result.length }, ...children));
            }
            i = contentEnd.next;
            continue;
          }
        }
      }

      currentText += html.slice(i, closeIdx + 1);
      i = closeIdx + 1;
    } else {
      currentText += html[i];
      i++;
    }
  }

  flushText();
  return result;
}

interface ElementEnd {
  end: number;
  next: number;
}

function findElementEnd(html: string, tagName: string, from: number): ElementEnd | -1 {
  const openRe = new RegExp(`<${tagName}(?=[\\s/>])`, "gi");
  const closeRe = new RegExp(`</${tagName}\\s*>`, "gi");

  let depth = 1;
  let pos = from;
  while (pos <= html.length) {
    closeRe.lastIndex = pos;
    const close = closeRe.exec(html);
    if (!close) return -1;

    let opens = 0;
    openRe.lastIndex = pos;
    let open: RegExpExecArray | null = null;
    while ((open = openRe.exec(html)) !== null) {
      if (open.index >= close.index) break;
      opens++;
    }
    depth += opens;

    depth--;
    if (depth === 0) {
      return { end: close.index, next: close.index + close[0].length };
    }
    pos = close.index + close[0].length;
  }
  return -1;
}

export function SafeHTML({ html }: SafeHTMLProps) {
  return <>{parseHTML(html)}</>;
}
