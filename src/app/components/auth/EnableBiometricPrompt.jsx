"use client";

import { useState } from "react";
import toast from "react-hot-toast";

import { useAuth } from "@/context/AuthContext";

import ConfirmDialog from "../ui/ConfirmDialog";

// Asked once, right after the first password login on a phone with a fingerprint.
export default function EnableBiometricPrompt() {
  const { offerBiometric, setBiometricEnabled, dismissBiometricOffer } = useAuth();
  const [saving, setSaving] = useState(false);

  const handleEnable = async () => {
    setSaving(true);
    const result = await setBiometricEnabled(true);
    setSaving(false);

    if (result.ok) {
      toast.success("Fingerprint login is on");
    } else if (result.message) {
      toast.error(result.message);
    }
  };

  return (
    <ConfirmDialog
      open={offerBiometric}
      tone="success"
      title="Enable fingerprint login?"
      description="Next time you open the app, log in with your fingerprint instead of typing your password. Your password is never saved on the phone. You can turn this off from the account menu."
      confirmLabel="Enable"
      cancelLabel="Not now"
      loading={saving}
      onClose={dismissBiometricOffer}
      onConfirm={handleEnable}
    />
  );
}
