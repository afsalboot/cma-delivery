"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Edit2Icon, EyeIcon, EyeOffIcon, LockIcon, MailIcon, MoreVerticalIcon, UserIcon } from "@/app/components/ui/icons";

import { useAuth } from "@/context/AuthContext";
import { changePassword, displayName, PROFILE_KEY, updateProfileName, useProfile } from "@/service/profileApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatDate, formatSmartDateTime } from "@/utils/format";
import { setQueryData } from "@/utils/queryCache";

import { ActionSheet, Button, Card, Field, IconButton, Input, Page, PageHeader, Sheet, Skeleton } from "../components/ui/kit";

// The one person who uses the app: shown read-only. The ⋮ menu edits the
// name or changes the password.

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <span className="grid size-9 shrink-0 icon-duo place-items-center rounded-xl bg-surface-2 text-muted">
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-subtle">{label}</p>
        <p className="truncate text-[15px] font-semibold text-ink">{value}</p>
      </div>
    </div>
  );
}

function NameSheet({ open, current, onClose }) {
  const [name, setName] = useState(current);
  const [saving, setSaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setName(current);
  }

  const save = async (event) => {
    event?.preventDefault();
    if (!name.trim()) {
      toast.error("Enter your name.");
      return;
    }
    setSaving(true);
    try {
      const profile = await updateProfileName(name);
      setQueryData(PROFILE_KEY, profile);
      toast.success("Name saved");
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save your name. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title="Edit name"
      footer={
        <Button block size="lg" onClick={save} loading={saving} loadingText="Saving" disabled={!name.trim()}>
          Save name
        </Button>
      }
    >
      <form onSubmit={save}>
        <Field label="Your name">
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" autoFocus autoComplete="name" maxLength={60} />
        </Field>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function PasswordInput({ value, onChange, show, autoComplete, autoFocus, placeholder }) {
  return (
    <Input
      type={show ? "text" : "password"}
      value={value}
      onChange={onChange}
      autoComplete={autoComplete}
      autoFocus={autoFocus}
      placeholder={placeholder}
      autoCapitalize="none"
      spellCheck={false}
    />
  );
}

function PasswordSheet({ open, onClose }) {
  const empty = { currentPassword: "", newPassword: "", confirm: "" };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(empty);
      setErrors({});
      setShow(false);
    }
  }

  const set = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const save = async (event) => {
    event?.preventDefault();
    const next = {};
    if (!form.currentPassword) next.currentPassword = "Enter your current password.";
    if (form.newPassword.length < 8) next.newPassword = "Use at least 8 characters.";
    else if (form.confirm !== form.newPassword) next.confirm = "The two new passwords are not the same.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      await changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      toast.success("Password changed. Use the new one next time you log in.");
      onClose();
    } catch (error) {
      const field = error?.response?.data?.field;
      const message = getErrorMessage(error, "Couldn't change the password. Try again.");
      if (field) setErrors({ [field]: message });
      else toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title="Change password"
      footer={
        <Button block size="lg" onClick={save} loading={saving} loadingText="Changing">
          Change password
        </Button>
      }
    >
      <form onSubmit={save} className="space-y-4">
        <Field label="Current password" error={errors.currentPassword}>
          <PasswordInput value={form.currentPassword} onChange={set("currentPassword")} show={show} autoComplete="current-password" autoFocus placeholder="Current password" />
        </Field>
        <Field label="New password" hint="At least 8 characters" error={errors.newPassword}>
          <PasswordInput value={form.newPassword} onChange={set("newPassword")} show={show} autoComplete="new-password" placeholder="New password" />
        </Field>
        <Field label="New password again" error={errors.confirm}>
          <PasswordInput value={form.confirm} onChange={set("confirm")} show={show} autoComplete="new-password" placeholder="Type it again" />
        </Field>
        <button type="button" onClick={() => setShow((value) => !value)} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-text">
          {show ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />} {show ? "Hide passwords" : "Show passwords"}
        </button>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  const { data: profile, loading, error } = useProfile();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(null); // "name" | "password"
  const name = displayName(profile, user);
  const email = profile?.email || user?.email || "";

  return (
    <Page width="max-w-2xl">
      <PageHeader
        title="Profile"
        back
        actions={<IconButton icon={MoreVerticalIcon} label="Profile options" variant="secondary" onClick={() => setMenu(true)} />}
      />

      <Card className="flex flex-col items-center px-4 py-6 text-center">
        <span className="grid size-20 place-items-center rounded-full bg-brand-soft text-3xl font-bold uppercase text-brand-text">
          {name.charAt(0) || "?"}
        </span>
        {loading && !profile ? (
          <Skeleton className="mt-3 h-6 w-40" />
        ) : (
          <p className="mt-3 text-xl font-bold text-ink">{name}</p>
        )}
        <p className="text-sm text-muted">{email}</p>
        {profile && !profile.name && (
          <button type="button" onClick={() => setEditing("name")} className="mt-2 text-sm font-semibold text-brand-text">
            Add your name
          </button>
        )}
      </Card>

      {error && !profile && <Card className="p-4 text-sm text-danger">{getErrorMessage(error, "Couldn't load your profile.")}</Card>}

      <Card className="divide-y divide-line">
        <InfoRow icon={UserIcon} label="Name" value={profile?.name || "Not added"} />
        <InfoRow icon={MailIcon} label="Email (for login)" value={email || "—"} />
        <InfoRow icon={LockIcon} label="Password" value="••••••••" />
      </Card>

      {profile && (
        <p className="px-1 text-sm text-subtle">
          {profile.createdAt && `Account since ${formatDate(profile.createdAt)}`}
          {profile.lastLoginAt && ` · last login ${formatSmartDateTime(profile.lastLoginAt)}`}
        </p>
      )}

      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title="Profile"
        items={[
          { label: "Edit name", icon: Edit2Icon, onClick: () => setEditing("name") },
          { label: "Change password", icon: LockIcon, onClick: () => setEditing("password") },
        ]}
      />
      <NameSheet open={editing === "name"} current={profile?.name || ""} onClose={() => setEditing(null)} />
      <PasswordSheet open={editing === "password"} onClose={() => setEditing(null)} />
    </Page>
  );
}
