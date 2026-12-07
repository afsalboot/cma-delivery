"use client";

import { useEffect, useState } from "react";

// Detects the on-screen keyboard: the visible viewport shrinks noticeably while
// a text field has focus. Also mirrors the state to <html data-keyboard="open">
// so CSS can move bottom-pinned UI (see globals.css).
const KEYBOARD_MIN_PX = 150;

const isEditable = (el) =>
  Boolean(el) &&
  (el.isContentEditable ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    (el.tagName === "INPUT" &&
      !["button", "checkbox", "radio", "range", "submit", "reset", "file", "color"].includes(
        el.type,
      )));

export default function useKeyboardOpen() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    const height = () => viewport?.height ?? window.innerHeight;

    // Tallest height seen = height without keyboard. Reset on rotation.
    let fullHeight = height();

    const update = () => {
      const current = height();

      fullHeight = Math.max(fullHeight, current);

      const next =
        fullHeight - current > KEYBOARD_MIN_PX && isEditable(document.activeElement);

      setOpen(next);
      if (next) {
        document.documentElement.dataset.keyboard = "open";
      } else {
        document.documentElement.removeAttribute("data-keyboard");
      }
    };

    const onRotate = () => {
      fullHeight = 0;
      // Let the new layout settle before measuring.
      setTimeout(update, 300);
    };

    const target = viewport ?? window;

    target.addEventListener("resize", update);
    window.addEventListener("orientationchange", onRotate);
    document.addEventListener("focusin", update);
    // Focus moves to the next field after focusout; check once it has.
    const onFocusOut = () => setTimeout(update, 50);
    document.addEventListener("focusout", onFocusOut);

    return () => {
      target.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", onRotate);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", onFocusOut);
      document.documentElement.removeAttribute("data-keyboard");
    };
  }, []);

  return open;
}
