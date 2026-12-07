"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { FiCheck, FiMonitor, FiMoon, FiSun } from "react-icons/fi";

import { useTheme } from "@/context/ThemeContext";
import AccountMenu from "../auth/AccountMenu";
import { cn } from "../ui/kit";

const themeOptions = [
  { value: "light", label: "Light", icon: FiSun },
  { value: "dark", label: "Dark", icon: FiMoon },
  { value: "system", label: "Same as phone", icon: FiMonitor },
];

function ThemeMenu() {
  const { preference, resolved, setPreference } = useTheme();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const TriggerIcon =
    preference === "system" ? FiMonitor : resolved === "dark" ? FiMoon : FiSun;

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const close = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event) => event.key === "Escape" && setOpen(false);

    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Change theme"
        className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-muted transition hover:bg-surface-2 hover:text-ink"
      >
        <TriggerIcon size={18} />
      </button>

      {open && (
        <div
          role="menu"
          className="animate-fade absolute right-0 top-12 z-50 w-52 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-pop"
        >
          <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-subtle">
            Theme
          </p>
          {themeOptions.map((option) => {
            const Icon = option.icon;
            const active = preference === option.value;

            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setPreference(option.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] transition",
                  active
                    ? "bg-brand-soft font-semibold text-brand-text"
                    : "text-ink hover:bg-surface-2",
                )}
              >
                <Icon size={17} className="shrink-0" />
                <span className="flex-1">{option.label}</span>
                {active && <FiCheck size={16} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur-lg">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <span className="relative size-9 shrink-0 overflow-hidden rounded-xl border border-line bg-black">
            <Image
              src="/Logo.png"
              alt=""
              fill
              priority
              sizes="36px"
              className="object-contain p-0.5"
            />
          </span>
          <span className="truncate text-[17px] font-bold tracking-tight text-ink">
            CMA Delivery
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <ThemeMenu />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
