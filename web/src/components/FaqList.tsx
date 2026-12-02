"use client";

import { useState, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";

type FaqItem = {
  id: string;
  question: string;
  answer: string;
  category: string;
  categoryKey: string;
};

type FaqCategory = {
  key: string;
  title: string;
  items: FaqItem[];
};

function numericTail(id: string): number {
  const parts = id.split("-");
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (/^\d+$/.test(parts[i])) return Number(parts[i]);
  }
  return 0;
}

export default function FaqList() {
  const { t, tObject, lang } = useLanguage();
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.get("search") || "";
  const [queryOverride, setQueryOverride] = useState<{ urlQuery: string; value: string } | null>(
    null,
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const query = queryOverride?.urlQuery === urlQuery ? queryOverride.value : urlQuery;
  const handleQueryChange = (value: string) => setQueryOverride({ urlQuery, value });

  const allCategories = useMemo((): FaqCategory[] => {
    const qaData = tObject("qa.category", lang) as
      | Record<
          string,
          { title?: string; content?: Record<string, { question: string; answer: string }> }
        >
      | undefined;
    if (!qaData) return [];

    const categories: FaqCategory[] = [];

    for (const [categoryKey, categoryData] of Object.entries(qaData)) {
      if (!categoryData || typeof categoryData !== "object") continue;

      const catData = categoryData as {
        title?: string;
        content?: Record<string, { question: string; answer: string }>;
      };
      if (!catData.content) continue;

      const items: FaqItem[] = [];
      for (const [qId, qData] of Object.entries(catData.content)) {
        if (qData.question && qData.answer) {
          items.push({
            id: `${categoryKey}-${qId}`,
            question: qData.question,
            answer: qData.answer,
            category: catData.title || categoryKey,
            categoryKey,
          });
        }
      }

      if (items.length > 0) {
        // ID включает categoryKey с дефисами, поэтому берём последний числовой сегмент.
        items.sort((a, b) => numericTail(a.id) - numericTail(b.id));
        categories.push({
          key: categoryKey,
          title: catData.title || categoryKey,
          items,
        });
      }
    }

    return categories;
  }, [tObject, lang]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return allCategories;

    return allCategories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter(
          (item) =>
            item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q),
        ),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [query, allCategories]);

  const totalQuestions = useMemo(
    () => allCategories.reduce((sum, cat) => sum + cat.items.length, 0),
    [allCategories],
  );
  const filteredCount = useMemo(
    () => filtered.reduce((sum, cat) => sum + cat.items.length, 0),
    [filtered],
  );

  const toggle = useCallback((id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  }, []);

  return (
    <div className="faq-section">
      <div
        style={{
          marginTop: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <input
          type="text"
          aria-label={t("texts.qa_search_placeholder")}
          value={query}
          onChange={(e) => {
            handleQueryChange(e.target.value);
            setOpenId(null);
          }}
          placeholder={t("texts.qa_search_placeholder")}
          className="faq-search-input"
        />
        <div className="faq-count">
          {t("texts.qa_show_count", {
            count: filteredCount,
            total: totalQuestions,
          })}
        </div>
        {filteredCount === 0 && (
          <div className="faq-no-results">
            <p>{t("texts.qa_no_results")}</p>
          </div>
        )}
      </div>

      <div className="faq-list">
        {filtered.map((category) => (
          <div key={category.key}>
            <h3>{category.title}</h3>
            {category.items.map((item, index) => {
              const isOpen = openId === item.id;
              return (
                <section key={item.id} className={`faq-item${isOpen ? " open" : ""}`}>
                  <button
                    type="button"
                    className="faq-question"
                    aria-expanded={isOpen}
                    aria-controls={`faq-answer-${item.id}`}
                    onClick={() => toggle(item.id)}
                  >
                    <span>
                      {index + 1}. {item.question}
                    </span>
                  </button>
                  <div className="faq-answer-wrapper">
                    <div
                      id={`faq-answer-${item.id}`}
                      className="faq-answer"
                      role="region"
                      aria-hidden={!isOpen}
                    >
                      <div className="faq-answer-inner">
                        <p>{item.answer}</p>
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
