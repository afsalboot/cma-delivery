"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { BookOpenIcon } from "@/app/components/ui/icons";

import { canPickContact, pickContactPhone } from "@/utils/contactPicker";
import { Input, cn } from "./kit";

/**
 * Phone field with a button that picks a number from the phone's contacts
 * (Android app only; on the web it is a plain field).
 * onPick({ name, phone }) runs after a contact is picked; the phone is
 * already tidied to 10 digits for Indian numbers.
 */
export default function PhoneInput({ value, onChange, onPick, className, ...props }) {
  // Known only in the browser, so decided after the first render.
  const [canPick, setCanPick] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- native check, client only
    setCanPick(canPickContact());
  }, []);

  const pick = async () => {
    setBusy(true);
    try {
      const contact = await pickContactPhone();
      if (contact) onPick(contact);
    } catch {
      toast.error("Couldn't open your contacts. Type the number instead.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="relative block">
      <Input
        type="tel"
        inputMode="tel"
        value={value}
        onChange={onChange}
        className={cn(canPick && "pr-14", className)}
        {...props}
      />
      {canPick && (
        <button
          type="button"
          onClick={pick}
          disabled={busy}
          aria-label="Pick from contacts"
          className="absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-brand-text transition hover:bg-brand-soft active:scale-95 disabled:opacity-50"
        >
          <BookOpenIcon size={18} />
        </button>
      )}
    </span>
  );
}
