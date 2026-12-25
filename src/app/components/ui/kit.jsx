"use client";

import { Children, createContext, isValidElement, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowLeftIcon, CalendarIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, InboxIcon, MoonIcon, SunIcon, XIcon } from "@/app/components/ui/icons";

import { istDateKey } from "@/lib/ist";

import BusyAnimation from "./BusyAnimation";


export const cn = (...classes) => clsx(classes);

// Buttons ----------------------------------------------------------------------

const buttonVariants = {
  primary: "bg-brand text-on-brand shadow-card hover:bg-brand-hover",
  secondary: "icon-duo border border-line bg-surface text-ink hover:bg-surface-2",
  soft: "bg-brand-soft text-brand-text hover:brightness-95",
  ghost: "text-muted hover:bg-surface-2 hover:text-ink",
  danger: "bg-danger-solid text-white hover:brightness-110",
  success: "bg-success text-surface shadow-card hover:brightness-110",
  "ghost-danger": "text-danger hover:bg-danger-soft",
  "danger-soft": "bg-danger-soft text-danger hover:brightness-95",
  "warning-soft": "bg-warning-soft text-warning hover:brightness-95",
  "accent-soft": "bg-accent-soft text-accent hover:brightness-95",
};

const buttonSizes = {
  sm: "h-9 gap-1.5 rounded-lg px-3 text-sm",
  md: "h-11 gap-2 rounded-xl px-4 text-[15px]",
  lg: "h-13 gap-2 rounded-xl px-5 text-base",
};

// loading: busy state, purely visual. The label fades out (the button keeps
// its size), a light band fills across the button and drains out the other
// side, and the button gently breathes. No text, icon or dots.
// busyAnimation: instead of the fill, play a picture for the action:
//   "deliver" (truck), "receive" (coin into wallet), "giveBack" (coin out),
//   "save" (tick draws), "delete" (bin), "fingerprint" (print fills),
//   "more" (list rows drop in).
//   See BusyAnimation.jsx.
// loadingText: announced to screen readers only (e.g. "Receiving ₹500").
export function Button({
  variant = "primary",
  size = "md",
  href,
  loading = false,
  loadingText,
  busyAnimation,
  disabled = false,
  icon: Icon,
  block = false,
  className,
  children,
  type = "button",
  ...props
}) {
  const iconSize = size === "sm" ? 15 : 18;
  const classes = cn(
    "inline-flex max-w-full shrink-0 items-center justify-center font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:pointer-events-none",
    // Busy buttons stay at full colour; only truly disabled ones fade.
    loading
      ? cn("relative overflow-hidden", !busyAnimation && "btn-busy")
      : "disabled:opacity-50",
    buttonVariants[variant],
    buttonSizes[size],
    block && "w-full",
    className,
  );
  const label = (
    <>
      {Icon && <Icon className="shrink-0" size={iconSize} />}
      {children != null && children !== false && <span className="min-w-0 truncate">{children}</span>}
    </>
  );
  const content = loading ? (
    <>
      {/* Invisible label keeps the button's width while busy. */}
      <span className="btn-busy-label inline-flex min-w-0 items-center gap-[inherit]" aria-hidden="true">
        {label}
      </span>
      {busyAnimation ? (
        <span aria-hidden="true">
          <BusyAnimation name={busyAnimation} />
        </span>
      ) : (
        <span className="btn-fill" aria-hidden="true" />
      )}
      <span className="sr-only">{loadingText || "Working"}</span>
    </>
  ) : (
    label
  );

  if (href) {
    return (
      <Link href={href} className={classes} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes}
      {...props}
    >
      {content}
    </button>
  );
}

const iconButtonSizes = {
  sm: "size-9 rounded-lg",
  md: "size-11 rounded-xl",
};

export function IconButton({
  icon: Icon,
  label,
  variant = "secondary",
  size = "md",
  href,
  className,
  ...props
}) {
  const classes = cn(
    "inline-flex shrink-0 items-center justify-center transition active:scale-95 disabled:pointer-events-none disabled:opacity-50",
    buttonVariants[variant],
    iconButtonSizes[size],
    className,
  );

  if (href) {
    return (
      <Link href={href} aria-label={label} title={label} className={classes} {...props}>
        <Icon size={18} />
      </Link>
    );
  }

  return (
    <button type="button" aria-label={label} title={label} className={classes} {...props}>
      <Icon size={18} />
    </button>
  );
}

// Surfaces -----------------------------------------------------------------------

export function Card({ as: Tag = "section", className, children, ...props }) {
  return (
    <Tag
      className={cn(
        "rounded-2xl border border-line bg-surface shadow-card",
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, icon: Icon, action, className }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-b border-line px-4 py-3.5",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className="grid size-9 shrink-0 icon-duo place-items-center rounded-xl bg-surface-2 text-muted">
            <Icon size={17} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-ink">{title}</h2>
          {subtitle && <p className="truncate text-sm text-subtle">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

const badgeTones = {
  neutral: "bg-surface-3 text-muted",
  brand: "bg-brand-soft text-brand-text",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  accent: "bg-accent-soft text-accent",
};

export function Badge({ tone = "neutral", icon: Icon, className, children }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        badgeTones[tone],
        className,
      )}
    >
      {Icon && <Icon size={12} />}
      {children}
    </span>
  );
}

const toneText = {
  neutral: "text-ink",
  brand: "text-brand-text",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
  accent: "text-accent",
  muted: "text-muted",
};

export const toneTextClass = (tone) => toneText[tone] || toneText.neutral;

const toneIcon = {
  neutral: "bg-surface-2 text-muted",
  brand: "bg-brand-soft text-brand-text",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  accent: "bg-accent-soft text-accent",
};

export function StatTile({ label, value, hint, icon: Icon, tone = "neutral", className, style }) {
  return (
    <Card className={cn("p-4", className)} style={style}>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium text-muted">{label}</p>
        {Icon && (
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", toneIcon[tone])}>
            <Icon size={15} />
          </span>
        )}
      </div>
      <p className={cn("tabular mt-2 min-w-0 break-words text-xl font-bold leading-tight", toneText[tone] && tone !== "neutral" ? toneText[tone] : "text-ink")}>
        {value}
      </p>
      {hint && <p className="mt-1 min-w-0 break-words text-sm text-subtle">{hint}</p>}
    </Card>
  );
}

export function Row({ label, value, tone, strong = false, className }) {
  return (
    <div className={cn("flex items-center justify-between gap-4 py-2", className)}>
      <span className={cn("min-w-0 text-muted", strong && "font-semibold text-ink")}>
        {label}
      </span>
      <span
        className={cn(
          "tabular shrink-0 text-right font-semibold",
          tone ? toneText[tone] : "text-ink",
          strong && "text-lg font-bold",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function Avatar({ name, tone = "brand", className }) {
  const initials = String(name || "?")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold",
        toneIcon[tone],
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
}

// Page structure --------------------------------------------------------------------

export function Page({ className, children, width = "max-w-3xl" }) {
  return (
    <div className={cn("mx-auto w-full space-y-4 pb-6", width, className)}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, back = false, backHref, actions }) {
  const router = useRouter();

  return (
    <header className="flex items-start gap-3 pt-1">
      {/* Desktop only: on the phone, the system back button / gesture does this. */}
      {(back || backHref) && (
        <div className="hidden lg:block">
          <IconButton
            icon={ArrowLeftIcon}
            label="Go back"
            variant="secondary"
            onClick={backHref ? undefined : () => router.back()}
            href={backHref}
          />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-0.5 truncate text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, action, className }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-1", className)}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-subtle">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon = InboxIcon, title, text, action, className }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <span className="grid size-12 icon-duo place-items-center rounded-full bg-surface-2 text-subtle">
        <Icon size={22} />
      </span>
      <p className="mt-3 font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// Forms -------------------------------------------------------------------------------

export const inputClass =
  "h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3.5 text-[15px] text-ink outline-none transition placeholder:text-subtle focus:border-ink focus:ring-4 focus:ring-ink/10 disabled:opacity-60";

// Field gives its Input / Select an id, so the label is tied to it with
// htmlFor (and the hint with aria-describedby), even when the input sits
// inside other markup.
const FieldContext = createContext(null);

const useFieldProps = (props) => {
  const field = useContext(FieldContext);

  if (!field) {
    return props;
  }

  return {
    ...props,
    id: props.id || field.id,
    "aria-describedby": [props["aria-describedby"], field.errorId, field.hintId].filter(Boolean).join(" ") || undefined,
    ...(field.errorId ? { "aria-invalid": true } : {}),
  };
};

export function Field({ label, hint, error, optional = false, className, children, id: idProp }) {
  const autoId = useId();
  const id = idProp || `field-${autoId}`;
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;

  return (
    <div className={cn("block", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
        {optional && <span className="ml-1 font-normal text-subtle">(optional)</span>}
      </label>
      <FieldContext.Provider value={{ id, hintId, errorId }}>{children}</FieldContext.Provider>
      {error && (
        <span id={errorId} role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger">
          {error}
        </span>
      )}
      {hint && !error && (
        <span id={hintId} className="mt-1.5 block text-sm text-subtle">
          {hint}
        </span>
      )}
    </div>
  );
}

export function Input(props) {
  if (props.type === "date") return <DateInput {...props} />;
  if (props.type === "time") return <TimeInput {...props} />;
  return <TextInput {...props} />;
}

function TextInput({ className, ...props }) {
  return <input className={cn(inputClass, "aria-invalid:border-danger aria-invalid:ring-4 aria-invalid:ring-danger/10 aria-invalid:focus:border-danger aria-invalid:focus:ring-danger/15", className)} {...useFieldProps(props)} />;
}

// Text of an <option>: its children joined ("Bill H-1 · ₹500").
const optionText = (children) =>
  Children.toArray(children)
    .map((child) => (typeof child === "string" || typeof child === "number" ? String(child) : ""))
    .join("");

// Title for a picker sheet: its Field's label ("From", "Date"), else a fallback.
const fieldLabel = (id) => (id && typeof document !== "undefined" ? document.querySelector(`label[for="${id}"]`)?.textContent?.replace("(optional)", "").trim() : "") || "";

const pickerTrigger =
  "flex items-center gap-2 text-left aria-invalid:border-danger aria-invalid:ring-4 aria-invalid:ring-danger/10";

/**
 * Dropdown in the app's own style: a field-like button that opens a list as a
 * bottom sheet (the phone's built-in picker looks out of place). Same props as
 * a <select> with <option> children; onChange gets { target: { value } }.
 */
export function Select({ className, children, value, onChange, disabled, title, ...props }) {
  const [open, setOpen] = useState(false);
  const fieldProps = useFieldProps(props);
  const options = useMemo(
    () =>
      Children.toArray(children)
        .filter((child) => isValidElement(child) && child.type === "option")
        .map((child) => ({
          value: String(child.props.value ?? optionText(child.props.children)),
          label: optionText(child.props.children),
          disabled: Boolean(child.props.disabled),
        })),
    [children],
  );
  const current = options.find((option) => option.value === String(value ?? "")) || options[0];

  const choose = (next) => {
    setOpen(false);
    if (next !== String(value ?? "")) onChange?.({ target: { value: next, name: props.name } });
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(inputClass, pickerTrigger, className)}
        {...fieldProps}
      >
        <span className="min-w-0 flex-1 truncate">{current?.label || ""}</span>
        <ChevronDownIcon size={18} className="shrink-0 text-subtle" aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title || props["aria-label"] || fieldLabel(fieldProps.id) || "Choose one"}>
        <div role="listbox" className="-mx-2 space-y-1">
          {options.map((option) => {
            const selected = option.value === current?.value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={option.disabled}
                onClick={() => choose(option.value)}
                className={cn(
                  "flex min-h-13 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] transition disabled:opacity-40",
                  selected ? "bg-brand-soft font-semibold text-brand-text" : "font-medium text-ink hover:bg-surface-2",
                )}
              >
                <span className="min-w-0 flex-1">{option.label}</span>
                {selected && <CheckIcon size={18} className="shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

// Calendar ---------------------------------------------------------------------------

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const pad = (number) => String(number).padStart(2, "0");
const keyOf = (year, month, day) => `${year}-${pad(month + 1)}-${pad(day)}`;
const isDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));

/** "11 Dec 2026" from "2026-12-11". */
const dateLabel = (key) => {
  const [year, month, day] = key.split("-").map(Number);
  return `${day} ${MONTHS[month - 1].slice(0, 3)} ${year}`;
};

function Calendar({ value, min, max, onPick }) {
  const today = istDateKey();
  const start = isDateKey(value) ? value : max && today > max ? max : today;
  const [view, setView] = useState(() => ({ year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) - 1 }));

  const firstWeekday = new Date(Date.UTC(view.year, view.month, 1)).getUTCDay();
  const days = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];
  const shift = (step) =>
    setView(({ year, month }) => {
      const next = new Date(Date.UTC(year, month + step, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  const monthStart = keyOf(view.year, view.month, 1);
  const monthEnd = keyOf(view.year, view.month, days);
  const canBack = !min || monthStart > min;
  const canForward = !max || monthEnd < max;
  const allowed = (key) => (!min || key >= min) && (!max || key <= max);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <IconButton icon={ChevronLeftIcon} label="Previous month" variant="secondary" disabled={!canBack} onClick={() => shift(-1)} />
        <p className="text-base font-bold text-ink" aria-live="polite">
          {MONTHS[view.month]} {view.year}
        </p>
        <IconButton icon={ChevronRightIcon} label="Next month" variant="secondary" disabled={!canForward} onClick={() => shift(1)} />
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((day, index) => (
          <span key={index} className="pb-1 text-xs font-semibold text-subtle">
            {day}
          </span>
        ))}
        {cells.map((day, index) => {
          if (!day) return <span key={`blank-${index}`} />;
          const key = keyOf(view.year, view.month, day);
          const selected = key === value;
          const isToday = key === today;

          return (
            <span key={key} className="grid place-items-center">
              <button
                type="button"
                disabled={!allowed(key)}
                aria-label={dateLabel(key)}
                aria-pressed={selected}
                onClick={() => onPick(key)}
                className={cn(
                  "tabular grid size-11 place-items-center rounded-full text-[15px] font-medium transition disabled:opacity-30",
                  selected
                    ? "bg-brand font-bold text-on-brand shadow-card"
                    : isToday
                      ? "border-2 border-brand text-brand-text"
                      : "text-ink hover:bg-surface-2",
                )}
              >
                {day}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Date box in the app's own style: shows "11 Dec 2026" and opens a calendar
 * sheet. Value is "YYYY-MM-DD" (or ""), like <input type="date">; onChange gets
 * { target: { value } }. `clearable` adds a Clear button (filters).
 */
export function DateInput({ className, value, onChange, min, max, disabled, placeholder = "Choose a date", clearable = false, title, type: _type, ...props }) {
  const [open, setOpen] = useState(false);
  const fieldProps = useFieldProps(props);
  const today = istDateKey();
  const todayAllowed = (!min || today >= min) && (!max || today <= max);

  const pick = (next) => {
    setOpen(false);
    if (next !== value) onChange?.({ target: { value: next, name: props.name } });
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(inputClass, pickerTrigger, className)}
        {...fieldProps}
      >
        <CalendarIcon size={17} className="shrink-0 text-subtle" aria-hidden="true" />
        <span className={cn("tabular min-w-0 flex-1 truncate", !isDateKey(value) && "text-subtle")}>
          {isDateKey(value) ? dateLabel(value) : placeholder}
        </span>
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={title || props["aria-label"] || fieldLabel(fieldProps.id) || "Choose a date"}
        footer={
          <div className="flex gap-2">
            {clearable && isDateKey(value) && (
              <Button variant="secondary" block onClick={() => pick("")}>
                Clear
              </Button>
            )}
            <Button variant="soft" block disabled={!todayAllowed} onClick={() => pick(today)}>
              Today
            </Button>
          </div>
        }
      >
        <Calendar key={open ? "open" : "closed"} value={isDateKey(value) ? value : ""} min={min} max={max} onPick={pick} />
      </Sheet>
    </>
  );
}

// Time ----------------------------------------------------------------------------
// "HH:MM" (24 h) <-> { hour 1-12, minute, pm }.

const parseTime = (value) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ""));
  if (!match) return null;
  const hours = Math.min(23, Number(match[1]));
  return { hour: hours % 12 || 12, minute: Math.min(59, Number(match[2])), pm: hours >= 12 };
};

const toTimeValue = ({ hour, minute, pm }) => `${String((hour % 12) + (pm ? 12 : 0)).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

export const timeLabel = (value) => {
  const time = parseTime(value);
  return time ? `${time.hour}:${String(time.minute).padStart(2, "0")} ${time.pm ? "PM" : "AM"}` : "";
};

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function TimePicker({ value, quickPicks = [], onPick }) {
  const [time, setTime] = useState(() => parseTime(value) || { hour: 7, minute: 0, pm: true });
  const set = (patch) => setTime((current) => ({ ...current, ...patch }));
  const cell = (active) =>
    cn(
      "tabular grid h-11 place-items-center rounded-xl text-[15px] font-semibold transition active:scale-95",
      active ? "bg-brand text-on-brand shadow-card" : "bg-surface-2 text-ink hover:bg-surface-3",
    );

  return (
    <div className="space-y-5">
      {/* Big clock face of the chosen time */}
      <div className="flex items-center justify-center gap-3 rounded-2xl bg-brand-soft py-5">
        <span className="grid size-12 place-items-center rounded-full bg-surface text-brand-text shadow-card">
          {time.pm ? <MoonIcon size={22} /> : <SunIcon size={22} />}
        </span>
        <p className="tabular text-5xl font-bold tracking-tight text-ink">
          {time.hour}:{String(time.minute).padStart(2, "0")}
          <span className="ml-2 text-2xl font-semibold text-brand-text">{time.pm ? "PM" : "AM"}</span>
        </p>
      </div>

      {quickPicks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quickPicks.map((pick) => (
            <button
              key={pick}
              type="button"
              onClick={() => onPick(pick)}
              className={cn(
                "tabular h-10 rounded-full border px-4 text-sm font-semibold transition active:scale-95",
                toTimeValue(time) === pick ? "border-brand bg-brand-soft text-brand-text" : "border-line bg-surface text-ink hover:bg-surface-2",
              )}
            >
              {timeLabel(pick)}
            </button>
          ))}
        </div>
      )}

      <Segmented
        label="Morning or evening"
        size="lg"
        value={time.pm ? "pm" : "am"}
        onChange={(next) => set({ pm: next === "pm" })}
        options={[
          { value: "am", label: "AM", icon: SunIcon },
          { value: "pm", label: "PM", icon: MoonIcon },
        ]}
      />

      <div>
        <p className="mb-2 text-sm font-semibold text-muted">Hour</p>
        <div className="grid grid-cols-6 gap-2">
          {HOURS.map((hour) => (
            <button key={hour} type="button" aria-pressed={time.hour === hour} onClick={() => set({ hour })} className={cell(time.hour === hour)}>
              {hour}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-muted">Minute</p>
        <div className="grid grid-cols-6 gap-2">
          {MINUTES.map((minute) => (
            <button key={minute} type="button" aria-pressed={time.minute === minute} onClick={() => set({ minute })} className={cell(time.minute === minute)}>
              :{String(minute).padStart(2, "0")}
            </button>
          ))}
        </div>
      </div>

      <Button block size="lg" icon={CheckIcon} onClick={() => onPick(toTimeValue(time))}>
        Set {timeLabel(toTimeValue(time))}
      </Button>
    </div>
  );
}

/**
 * Time box in the app's own style: shows "7:00 PM", opens a picker sheet.
 * Value and onChange work like <input type="time"> ("HH:MM", 24 h).
 * quickPicks: optional one-tap times, e.g. ["18:00", "19:00"].
 */
export function TimeInput({ className, value, onChange, disabled, placeholder = "Choose a time", title, quickPicks, type: _type, ...props }) {
  const [open, setOpen] = useState(false);
  const fieldProps = useFieldProps(props);

  const pick = (next) => {
    setOpen(false);
    if (next !== value) onChange?.({ target: { value: next, name: props.name } });
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(inputClass, pickerTrigger, className)}
        {...fieldProps}
      >
        <ClockIcon size={17} className="shrink-0 text-subtle" aria-hidden="true" />
        <span className={cn("tabular min-w-0 flex-1 truncate font-semibold", !parseTime(value) && "font-normal text-subtle")}>
          {timeLabel(value) || placeholder}
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title || props["aria-label"] || fieldLabel(fieldProps.id) || "Choose a time"}>
        <TimePicker key={open ? "open" : "closed"} value={value} quickPicks={quickPicks} onPick={pick} />
      </Sheet>
    </>
  );
}

export function Segmented({ options, value, onChange, className, size = "md", label }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "grid gap-1 rounded-xl bg-surface-2 p-1",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;

        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={option.ariaLabel || (typeof option.label === "string" ? option.label : undefined)}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 font-semibold transition",
              size === "sm" ? "h-9 text-sm" : size === "lg" ? "h-11 text-[15px]" : "h-10 text-[15px]",
              active
                ? "bg-surface text-ink shadow-card"
                : "text-muted hover:text-ink",
            )}
          >
            {Icon && <Icon size={16} className="shrink-0" />}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// On/off switch. `busy` shows a spinner in the knob while a change is saving.
export function Switch({ checked, disabled = false, busy = false, label, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || busy}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50",
        checked ? "bg-brand" : "bg-surface-3 ring-1 ring-line",
      )}
    >
      <span
        className={cn(
          "grid size-5 place-items-center rounded-full bg-white shadow transition",
          checked ? "translate-x-6" : "translate-x-1",
        )}
      >
        {busy && <span className="size-3 animate-spin rounded-full border-2 border-brand border-t-transparent" />}
      </span>
    </button>
  );
}

// Round-cornered tick box. checked: true | false | "mixed" (some selected).
export function Checkbox({ checked, onChange, label, className, disabled = false }) {
  const mixed = checked === "mixed";
  const on = checked === true || mixed;

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onChange?.(!on);
      }}
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-md border-2 transition active:scale-90 disabled:opacity-40",
        on ? "border-brand bg-brand text-on-brand" : "border-line-strong bg-surface",
        className,
      )}
    >
      {on && (
        <svg viewBox="0 0 16 16" className="check-pop size-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          {mixed ? <path d="M4 8h8" /> : <path d="M3.5 8.5l3 3 6-7" className="check-draw" />}
        </svg>
      )}
    </button>
  );
}

// Overlays ------------------------------------------------------------------------------

// Shared page scroll lock. Each open overlay takes one lock; the page scrolls
// again only when the last one is released. (Saving/restoring the previous
// `overflow` value per overlay breaks when two overlays overlap and close in a
// different order: the last one restores "hidden" and the page stays frozen.)
let scrollLocks = 0;

export function lockPageScroll() {
  scrollLocks += 1;
  document.body.style.overflow = "hidden";
  let released = false;

  return () => {
    if (released) {
      return;
    }
    released = true;
    scrollLocks = Math.max(0, scrollLocks - 1);
    if (scrollLocks === 0) {
      document.body.style.overflow = "";
    }
  };
}

// Safety net, called on every page change: if no overlay is open, nothing may
// keep the page locked.
export function clearStaleScrollLock() {
  if (!document.querySelector('[aria-modal="true"]')) {
    scrollLocks = 0;
    document.body.style.overflow = "";
  }
}

// Bottom sheet on phones, centred dialog on larger screens.
// centered: a centred card on phones too (used for confirmations).
// Rendered into <body> via a portal: an ancestor with backdrop-filter or
// transform (e.g. the sticky navbar) would otherwise trap `position: fixed`.
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  kicker,
  children,
  footer,
  size = "md",
  dismissable = true,
  centered = false,
}) {
  const dialogRef = useRef(null);
  const dragRef = useRef(null); // { startY, dy }

  // Swipe down on the handle / header to close (bottom sheets on the phone).
  const swipeable = !centered && dismissable && Boolean(onClose);
  const dragStart = (event) => {
    if (!swipeable) return;
    dragRef.current = { startY: event.touches[0].clientY, dy: 0 };
  };
  const dragMove = (event) => {
    const drag = dragRef.current;
    const node = dialogRef.current;
    if (!drag || !node) return;
    drag.dy = Math.max(0, event.touches[0].clientY - drag.startY);
    node.style.transition = "none";
    node.style.transform = `translateY(${drag.dy}px)`;
  };
  const dragEnd = () => {
    const drag = dragRef.current;
    const node = dialogRef.current;
    dragRef.current = null;
    if (!drag || !node) return;
    node.style.transition = "transform 200ms ease-out";
    if (drag.dy > 90) {
      node.style.transform = "translateY(100%)";
      window.setTimeout(() => onClose?.(), 180);
    } else {
      node.style.transform = "";
    }
  };
  const dragHandlers = swipeable ? { onTouchStart: dragStart, onTouchMove: dragMove, onTouchEnd: dragEnd, onTouchCancel: dragEnd } : {};

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    // Only the sheet on top closes (a place list opened from an edit sheet
    // must not close the edit sheet too on Esc / the back button).
    const onKey = (event) => {
      const modals = document.querySelectorAll('[aria-modal="true"]');
      const onTop = modals[modals.length - 1] === dialogRef.current;

      if (event.key === "Escape" && dismissable && onTop) {
        onClose?.();
      }
    };

    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, dismissable]);

  // Separate effect keyed on `open` only: an inline onClose would otherwise
  // release and re-take the lock on every parent render.
  useEffect(() => (open ? lockPageScroll() : undefined), [open]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[100] flex justify-center sm:items-center sm:p-4",
        centered ? "items-center p-4" : "items-end",
      )}
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={dismissable ? onClose : undefined}
        className="animate-fade absolute inset-0 bg-overlay backdrop-blur-[2px]"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        className={cn(
          "animate-sheet relative flex max-h-[92dvh] w-full flex-col overflow-hidden border border-line bg-surface shadow-pop sm:rounded-3xl",
          centered ? "max-w-sm rounded-3xl" : "rounded-t-3xl",
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md",
        )}
      >
        <div {...dragHandlers} className={cn("shrink-0", swipeable && "touch-none")}>
        {!centered && <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" />}
        {(title || onClose) && (
          <div
            className={cn(
              "flex shrink-0 items-start justify-between gap-3 px-5 pb-3 sm:pt-5",
              centered ? "pt-5" : "pt-3",
            )}
          >
            <div className="min-w-0 flex-1">
              {kicker && <p className="truncate text-sm text-muted">{kicker}</p>}
              {title && <h2 className="truncate text-lg font-bold text-ink">{title}</h2>}
              {subtitle && <p className="mt-0.5 truncate text-sm text-muted">{subtitle}</p>}
            </div>
            {onClose && dismissable && (
              <IconButton icon={XIcon} label="Close" variant="ghost" onClick={onClose} className="-mr-2 -mt-1" />
            )}
          </div>
        )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && (
          <div
            className={cn(
              "shrink-0 border-t border-line bg-surface px-5 pt-4 sm:pb-5",
              centered ? "pb-5" : "pb-[calc(env(safe-area-inset-bottom)+1rem)]",
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

// A list of actions shown as a bottom sheet (never clipped by cards, easy to tap).
// items: [{ label, icon, onClick, tone: "danger" | undefined, hint }]
export function ActionSheet({ open, onClose, title, subtitle, items = [] }) {
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="-mx-2 space-y-1">
        {items.filter(Boolean).map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                onClose?.();
                item.onClick?.();
              }}
              className={cn(
                "flex min-h-13 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium transition hover:bg-surface-2",
                item.tone === "danger" ? "text-danger" : "text-ink",
              )}
            >
              {Icon && (
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg",
                    item.tone === "danger" ? "bg-danger-soft" : "bg-surface-2",
                  )}
                >
                  <Icon size={17} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                {item.label}
                {item.hint && <span className="block text-sm font-normal text-subtle">{item.hint}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

// Horizontal, scrollable filter chips.
export function ChipGroup({ options, value, onChange, className, size = "md" }) {
  const rowRef = useRef(null);

  // Keep the selected chip in view (e.g. "This year" at the end of the row).
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector('[aria-pressed="true"]');

    if (row && chip) {
      const left = chip.offsetLeft - row.offsetLeft;
      if (left < row.scrollLeft || left + chip.offsetWidth > row.scrollLeft + row.clientWidth) {
        row.scrollTo({ left: Math.max(0, left - 16), behavior: "smooth" });
      }
    }
  }, [value]);

  return (
    <div ref={rowRef} className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]", className)}>
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition",
              size === "lg" ? "h-11" : "h-9",
              active
                ? "border-ink bg-ink text-surface"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn("tabular text-xs", active ? "opacity-70" : "text-subtle")}>
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// Skeletons ---------------------------------------------------------------------------------

export function Skeleton({ className }) {
  return <span className={cn("skeleton block rounded-lg", className)} />;
}

export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <Card key={index} className="flex items-center gap-3 p-4">
          <Skeleton className="size-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-5 w-16" />
        </Card>
      ))}
    </div>
  );
}
