"use client";

import { useEffect } from "react";

export default function ScrollAnimations() {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>(".fade-in"));
    const previousStates = elements.map((el) => el.style.animationPlayState);

    elements.forEach((el) => {
      el.style.animationPlayState = "running";
    });

    return () => {
      elements.forEach((el, index) => {
        el.style.animationPlayState = previousStates[index] || "";
      });
    };
  }, []);

  return null;
}
