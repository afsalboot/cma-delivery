"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Capacitor } from "@capacitor/core";
import { FiBell, FiGlobe, FiInfo, FiLogOut, FiMonitor, FiMoon, FiSun, FiSmartphone } from "react-icons/fi";
import { MdFingerprint, MdOutlineWhatsapp } from "react-icons/md";

import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { getNumbering } from "@/service/settingsApi";
import { isReminderSupported, requestReminderPermission } from "@/utils/duesReminder";
import { getErrorMessage } from "@/utils/errorMessage";
import { setQueryData, useQuery } from "@/utils/queryCache";
import { saveShopSettings, useShopSettings } from "@/utils/shopSettings";

import NumberingCard from "../components/settings/NumberingCard";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { Card, Input, Page, PageHeader, SectionTitle, Segmented, Skeleton, Switch, cn, timeLabel } from "../components/ui/kit";

// Every setting of the app in one place, grouped. Changes save straight away.

// One line of a settings card: icon, title (+ hint), and the control on the right.
function SettingRow({ icon: Icon, title, hint, children, className }) {
  return (
    <div className={cn("flex items-center gap-3 px-4 py-3.5", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-ink">{title}</p>
        {hint && <p className="text-sm leading-snug text-subtle">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

const themeOptions = [
  { value: "light", label: "Light", icon: FiSun },
  { value: "dark", label: "Dark", icon: FiMoon },
  { value: "system", label: "Phone", icon: FiMonitor },
];

export default function SettingsPage() {
  const { user, biometric, setBiometricEnabled, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const settings = useShopSettings();
  const canRemind = isReminderSupported();

  const [shopNumber, setShopNumber] = useState(settings.shopWhatsapp);
  const [togglingPrint, setTogglingPrint] = useState(false);
  const [togglingReminder, setTogglingReminder] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [version, setVersion] = useState("");
  const { data: numbering, error: numberingError } = useQuery("settings:numbering", getNumbering, { staleTime: 60000 });
  const numberingSaved = (kind) => (state) =>
    setQueryData("settings:numbering", (current) => ({ ...(current || {}), [kind]: state }));

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    import("@capacitor/app")
      .then(({ App }) => App.getInfo())
      .then((info) => setVersion(info.version))
      .catch(() => {});
  }, []);

  const toggleFingerprint = async (on) => {
    setTogglingPrint(true);
    const result = await setBiometricEnabled(on);
    setTogglingPrint(false);
    if (result.ok) toast.success(on ? "Fingerprint login is on" : "Fingerprint login is off");
    else if (result.message) toast.error(result.message);
  };

  const saveShopNumber = () => {
    const cleaned = shopNumber.replace(/[^\d+]/g, "");
    setShopNumber(cleaned);
    if (cleaned === settings.shopWhatsapp) return;
    saveShopSettings({ shopWhatsapp: cleaned });
    toast.success(cleaned ? "Shop number saved" : "Shop number removed");
  };

  const toggleReminder = async (on) => {
    if (!on) {
      saveShopSettings({ reminderEnabled: false });
      return;
    }
    setTogglingReminder(true);
    try {
      if (await requestReminderPermission()) {
        saveShopSettings({ reminderEnabled: true });
        toast.success(`Reminder at ${timeLabel(settings.reminderTime)}`);
      } else {
        toast.error("Allow notifications for CMA Delivery in phone settings to get the reminder.");
      }
    } catch {
      toast.error("Couldn't turn on the reminder. Try again.");
    } finally {
      setTogglingReminder(false);
    }
  };

  return (
    <Page width="max-w-2xl">
      <PageHeader title="Settings" back />

      {/* Who is logged in */}
      <Card className="flex items-center gap-3 p-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-soft text-lg font-bold uppercase text-brand-text">
          {(user?.email || "?").charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="text-sm text-subtle">Logged in as</p>
          <p className="truncate text-[15px] font-semibold text-ink">{user?.email || "Unknown user"}</p>
        </div>
      </Card>

      {biometric.supported && (
        <section className="space-y-2">
          <SectionTitle>Login</SectionTitle>
          <Card>
            <SettingRow
              icon={MdFingerprint}
              title="Fingerprint login"
              hint={biometric.available ? "Open the app with your fingerprint" : "Add a fingerprint in phone settings first"}
            >
              <Switch
                label="Fingerprint login"
                checked={biometric.enabled}
                disabled={!biometric.available}
                busy={togglingPrint}
                onChange={toggleFingerprint}
              />
            </SettingRow>
          </Card>
        </section>
      )}

      <section className="space-y-2">
        <SectionTitle>Look</SectionTitle>
        <Card className="space-y-2.5 p-4">
          <p className="text-[15px] font-medium text-ink">Theme</p>
          <Segmented label="Theme" value={preference} onChange={setPreference} options={themeOptions} />
        </Card>
      </section>

      <section className="space-y-2">
        <SectionTitle>Shop and messages</SectionTitle>
        <Card className="divide-y divide-line">
          <div className="space-y-2.5 p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
                <MdOutlineWhatsapp size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-ink">Shop WhatsApp number</p>
                <p className="text-sm leading-snug text-subtle">Tell the shop sends today&apos;s summary here</p>
              </div>
            </div>
            <Input
              type="tel"
              inputMode="tel"
              aria-label="Shop WhatsApp number"
              value={shopNumber}
              onChange={(event) => setShopNumber(event.target.value)}
              onBlur={saveShopNumber}
              onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
              placeholder="Shop owner's number"
              autoComplete="off"
            />
          </div>
          <div className="space-y-2.5 p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
                <FiGlobe size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-ink">Messages to customers</p>
                <p className="text-sm leading-snug text-subtle">Language of WhatsApp bills and due reminders</p>
              </div>
            </div>
            <Segmented
              label="Message language"
              value={settings.messageLanguage}
              onChange={(value) => saveShopSettings({ messageLanguage: value })}
              options={[
                { value: "en", label: "English" },
                { value: "ml", label: "മലയാളം" },
              ]}
            />
          </div>
        </Card>
      </section>

      <section className="space-y-2">
        <SectionTitle>Bill numbers</SectionTitle>
        {numbering ? (
          <div className="space-y-3">
            <NumberingCard
              key={`order:${JSON.stringify(numbering.order)}`}
              kind="order"
              title="Order bills"
              hint="Every delivery order's bill number"
              saved={numbering.order}
              onSaved={numberingSaved("order")}
            />
            <NumberingCard
              key={`hotel:${JSON.stringify(numbering.hotel)}`}
              kind="hotel"
              title="Hotel bills"
              hint="Separate numbers for hotel supply bills"
              saved={numbering.hotel}
              onSaved={numberingSaved("hotel")}
            />
          </div>
        ) : numberingError ? (
          <Card className="p-4 text-sm text-danger">{getErrorMessage(numberingError, "Couldn't load bill number settings.")}</Card>
        ) : (
          <Skeleton className="h-48 rounded-2xl" />
        )}
      </section>

      <section className="space-y-2">
        <SectionTitle>Reminder</SectionTitle>
        <Card className="divide-y divide-line">
          <SettingRow
            icon={FiBell}
            title="Evening reminder"
            hint={canRemind ? "A notification to tell the shop about unpaid orders" : "Works in the Android app"}
          >
            <Switch
              label="Evening reminder"
              checked={settings.reminderEnabled && canRemind}
              disabled={!canRemind}
              busy={togglingReminder}
              onChange={toggleReminder}
            />
          </SettingRow>
          {canRemind && settings.reminderEnabled && (
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="pl-12 text-[15px] text-ink">Remind me at</p>
              <Input
                type="time"
                aria-label="Reminder time"
                title="Remind me at"
                quickPicks={["18:00", "19:00", "20:00", "21:00"]}
                value={settings.reminderTime}
                onChange={(event) => {
                  if (!event.target.value) return;
                  saveShopSettings({ reminderTime: event.target.value });
                  toast.success(`Reminder at ${timeLabel(event.target.value)}`);
                }}
                className="w-40"
              />
            </div>
          )}
        </Card>
      </section>

      <section className="space-y-2">
        <SectionTitle>App</SectionTitle>
        <Card className="divide-y divide-line">
          <SettingRow icon={Capacitor.isNativePlatform() ? FiSmartphone : FiInfo} title="CMA Delivery" hint={version ? `Version ${version}` : "Web version"} />
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px] font-semibold text-danger transition hover:bg-danger-soft"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-danger-soft">
              <FiLogOut size={18} />
            </span>
            Log out
          </button>
        </Card>
      </section>

      <ConfirmDialog
        open={confirmLogout}
        tone="warning"
        title="Log out?"
        description={
          biometric.enabled
            ? "You can log back in with your fingerprint. To stop that, turn off fingerprint login first."
            : "You'll need your email and password to log in again."
        }
        confirmLabel="Log out"
        onClose={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          logout();
        }}
      />
    </Page>
  );
}
