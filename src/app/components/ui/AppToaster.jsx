"use client";

import { useEffect, useRef } from "react";
import { Toaster, useToaster } from "react-hot-toast";

const TOAST_OPTIONS = {
  duration: 3500,
  style: {
    background: "var(--surface)",
    border: "1px solid var(--line)",
    borderRadius: "14px",
    color: "var(--ink)",
    boxShadow: "var(--shadow-lg)",
    fontSize: "15px",
    fontWeight: 500,
  },
  success: {
    iconTheme: { primary: "var(--brand)", secondary: "var(--surface)" },
  },
  error: {
    iconTheme: { primary: "var(--danger-solid)", secondary: "var(--surface)" },
  },
};

/**
 * Toasts pause while "hovered". On a phone a tap counts as hover, and if the
 * tapped toast goes away (e.g. its Undo button) the hover never ends, so every
 * toast after it stays on screen forever. Resume the timers after each tap.
 */
function ResumeAfterTap() {
  const { handlers } = useToaster(TOAST_OPTIONS);
  const endPause = useRef(handlers.endPause);

  useEffect(() => {
    endPause.current = handlers.endPause;
  });

  useEffect(() => {
    let timer;
    const onTapEnd = (event) => {
      if (event.pointerType === "mouse") return;
      window.clearTimeout(timer);
      // After the browser's fake mouse events for the tap have fired.
      timer = window.setTimeout(() => endPause.current(), 600);
    };
    window.addEventListener("pointerup", onTapEnd, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerup", onTapEnd, true);
    };
  }, []);

  return null;
}

export default function AppToaster() {
  return (
    <>
      <Toaster
        position="top-center"
        containerStyle={{ top: "calc(env(safe-area-inset-top) + 64px)" }}
        toastOptions={TOAST_OPTIONS}
      />
      <ResumeAfterTap />
    </>
  );
}
