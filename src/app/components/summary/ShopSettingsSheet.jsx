"use client";

import { useState } from "react";
import toast from "react-hot-toast";

import { isReminderSupported, requestReminderPermission } from "@/utils/duesReminder";
import { getShopSettings, saveShopSettings } from "@/utils/shopSettings";

import { Button, Checkbox, Field, Input, Segmented, Sheet } from "../ui/kit";

/**
 * Shop WhatsApp number for the summary and the evening reminder time.
 * Mount with a key so it reloads the saved values each time it opens.
 */
export default function ShopSettingsSheet({ open, onClose }) {
  const saved = getShopSettings();
  const [shopWhatsapp, setShopWhatsapp] = useState(saved.shopWhatsapp);
  const [reminderEnabled, setReminderEnabled] = useState(saved.reminderEnabled);
  const [reminderTime, setReminderTime] = useState(saved.reminderTime);
  const [messageLanguage, setMessageLanguage] = useState(saved.messageLanguage);
  const [saving, setSaving] = useState(false);
  const canRemind = isReminderSupported();

  const save = async () => {
    setSaving(true);
    try {
      let enabled = reminderEnabled && canRemind;

      if (enabled && !(await requestReminderPermission())) {
        enabled = false;
        toast.error("Allow notifications for CMA Delivery in phone settings to get the reminder.");
      }

      saveShopSettings({
        shopWhatsapp: shopWhatsapp.replace(/[^\d+]/g, ""),
        reminderEnabled: enabled,
        reminderTime: reminderTime || "19:00",
        messageLanguage,
      });
      toast.success(enabled ? `Settings saved. Reminder at ${reminderTime || "19:00"}` : "Settings saved");
      onClose();
    } catch (error) {
      console.error(error);
      toast.error("Couldn't turn on the reminder. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title="Settings"
      footer={
        <Button block size="lg" onClick={save} loading={saving} loadingText="Saving" busyAnimation="save">
          Save
        </Button>
      }
    >
      <div className="space-y-5">
        <Field label="Shop WhatsApp number" hint="Today's summary is sent to this number.">
          <Input
            type="tel"
            inputMode="tel"
            value={shopWhatsapp}
            onChange={(event) => setShopWhatsapp(event.target.value)}
            placeholder="Shop owner's number"
            autoComplete="off"
          />
        </Field>

        <Field label="Messages to customers" hint="WhatsApp bills and due reminders are written in this language.">
          <Segmented
            label="Message language"
            value={messageLanguage}
            onChange={setMessageLanguage}
            options={[
              { value: "en", label: "English" },
              { value: "ml", label: "മലയാളം" },
            ]}
          />
        </Field>

        <div className="space-y-3 rounded-xl bg-surface-2 p-4">
          <div className="flex items-center gap-3">
            <Checkbox
              checked={reminderEnabled && canRemind}
              onChange={setReminderEnabled}
              disabled={!canRemind}
              label="Evening reminder to tell the shop"
            />
            <button
              type="button"
              disabled={!canRemind}
              onClick={() => setReminderEnabled((on) => !on)}
              className="text-left font-semibold text-ink disabled:opacity-50"
            >
              Evening reminder to tell the shop
            </button>
          </div>
          {canRemind ? (
            <Field label="Remind me at">
              <Input
                type="time"
                value={reminderTime}
                onChange={(event) => setReminderTime(event.target.value)}
                disabled={!reminderEnabled}
              />
            </Field>
          ) : (
            <p className="text-sm text-subtle">The reminder works in the Android app (version 1.0.9 or newer).</p>
          )}
        </div>
      </div>
    </Sheet>
  );
}
