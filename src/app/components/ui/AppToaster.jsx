"use client";

import { Toaster } from "react-hot-toast";

export default function AppToaster() {
  return (
    <Toaster
      position="top-center"
      containerStyle={{ top: "calc(env(safe-area-inset-top) + 64px)" }}
      toastOptions={{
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
      }}
    />
  );
}
