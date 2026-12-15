import type { PublicLinks } from "./api";
import { Constants } from "./constants";
import { safeHref } from "./safe-next";

export interface ContactLink {
  href: string;
  label: string;
}

export interface ContactLinkLabels {
  support: string;
  bot: string;
  chat: string;
  tiktok: string;
  youtube: string;
}

const CONTACT_PLACEHOLDER = Constants.CONTACT_PLACEHOLDER;
const MARKDOWN_LINK = Constants.MARKDOWN_LINK;

function resolveBotUrl(links: PublicLinks): string | undefined {
  return links.telegram_bot_username
    ? `https://t.me/${links.telegram_bot_username}`
    : links.telegram_url;
}

export function buildContactHrefs(links: PublicLinks): Record<string, string> {
  return {
    support_url: safeHref(links.support_url, ""),
    bot_url: safeHref(resolveBotUrl(links), ""),
    chat_url: safeHref(links.telegram_chat_url, ""),
    tiktok_url: safeHref(links.tiktok_url, ""),
    youtube_url: safeHref(links.youtube_url, ""),
  };
}

export function buildContactLinks(links: PublicLinks, labels: ContactLinkLabels): ContactLink[] {
  const hrefs = buildContactHrefs(links);
  return [
    { href: hrefs.support_url, label: labels.support },
    { href: hrefs.bot_url, label: labels.bot },
    { href: hrefs.chat_url, label: labels.chat },
    { href: hrefs.tiktok_url, label: labels.tiktok },
    { href: hrefs.youtube_url, label: labels.youtube },
  ].filter((link) => link.href.length > 0);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeHref(value: string): string {
  return value
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderLegalContactLinks(
  html: string,
  contactLinks: ContactLink[],
  hrefs: Record<string, string>,
  fallback = "",
): string {
  const contactList = contactLinks
    .map((link) => `<a href="${escapeHref(link.href)}">${escapeHtml(link.label)}</a>`)
    .join(" · ");

  return html
    .replace(CONTACT_PLACEHOLDER, () => contactList || escapeHtml(fallback))
    .replace(MARKDOWN_LINK, (_match, label: string, key: string) => {
      const href = hrefs[key];
      return href ? `<a href="${escapeHref(href)}">${escapeHtml(label)}</a>` : escapeHtml(label);
    });
}
