"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import toast from "react-hot-toast";
import { EyeIcon, EyeOffIcon, LockIcon } from "@/app/components/ui/icons";
import { MdFingerprint } from "react-icons/md";

import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/utils/errorMessage";
import { appReady } from "@/utils/launchScreen";

import BusyAnimation from "../ui/BusyAnimation";
import { Button, Field, Input } from "../ui/kit";

export default function LoginScreen() {
  const { biometric, justLoggedOut, loginWithPassword, loginWithFingerprint } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanning, setScanning] = useState(false);
  // Form-level message (fingerprint, no internet) and one per box.
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({ email: "", password: "" });
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const showFieldError = (field, message) => {
    setFieldErrors({ email: "", password: "", [field]: message });
    (field === "email" ? emailRef : passwordRef).current?.focus();
  };

  const canUseFingerprint = biometric.available && biometric.enabled;
  const autoPrompted = useRef(false);

  const handleFingerprint = async () => {
    setError("");
    setScanning(true);

    const result = await loginWithFingerprint();

    setScanning(false);

    if (!result.ok && result.message) {
      setError(result.message);
    }
  };

  // Open the fingerprint prompt straight away when it's set up. Only once per
  // visit to this screen, so cancelling it leaves the user on the password form.
  // Not right after pressing Log out: then the fingerprint waits for a tap.
  useEffect(() => {
    if (canUseFingerprint && !justLoggedOut && !autoPrompted.current) {
      autoPrompted.current = true;
      // Wait until the launch logo has faded, so the prompt doesn't cover it.
      appReady().then(() => handleFingerprint());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUseFingerprint]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setFieldErrors({ email: "", password: "" });

    const trimmed = email.trim();

    if (!trimmed) {
      showFieldError("email", "Enter your email.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      showFieldError("email", "This email doesn't look right, e.g. name@gmail.com");
      return;
    }

    if (!password) {
      showFieldError("password", "Enter your password.");
      return;
    }

    setSubmitting(true);

    try {
      await loginWithPassword(trimmed, password);
      toast.success("Welcome back");
    } catch (err) {
      const field = err?.response?.data?.field;
      const message = err?.response
        ? getErrorMessage(err, "Couldn't log in. Try again.")
        : "No internet. Check your connection and try again.";

      if (field === "email" || field === "password") showFieldError(field, message);
      else setError(message);
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-app px-5 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Image src="/logo.svg" alt="" width={64} height={64} priority unoptimized className="size-16" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">CMA Delivery</h1>
          <p className="mt-1 text-[15px] text-muted">Log in with your email and password</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Email" error={fieldErrors.email}>
            <Input
              ref={emailRef}
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (fieldErrors.email) setFieldErrors((current) => ({ ...current, email: "" }));
              }}
              disabled={submitting}
            />
          </Field>

          <Field label="Password" error={fieldErrors.password}>
            <div className="relative">
              <Input
                ref={passwordRef}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) setFieldErrors((current) => ({ ...current, password: "" }));
                }}
                disabled={submitting}
                className="pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 grid w-12 place-items-center text-subtle hover:text-ink"
              >
                {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
              </button>
            </div>
          </Field>

          {error && (
            <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">
              {error}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            block
            icon={LockIcon}
            loading={submitting}
            disabled={scanning}
          >
            Log in
          </Button>
        </form>

        {/* Fingerprint sits below the password form. */}
        {canUseFingerprint && (
          <>
            <div className="my-6 flex items-center gap-3 text-sm text-subtle">
              <span className="h-px flex-1 bg-line" />
              or
              <span className="h-px flex-1 bg-line" />
            </div>

            {/* Just the print, no button background. Tapping fills it in place. */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={handleFingerprint}
                disabled={submitting || scanning}
                aria-label="Log in with fingerprint"
                aria-busy={scanning || undefined}
                className="fingerprint-touch relative grid size-24 place-items-center rounded-full text-brand-text transition active:scale-95 disabled:pointer-events-none"
              >
                {scanning ? (
                  <>
                    <BusyAnimation name="fingerprint" />
                    <span className="sr-only">Checking fingerprint</span>
                  </>
                ) : (
                  <MdFingerprint className="size-16" aria-hidden="true" />
                )}
              </button>
              <p className="mt-1 text-[15px] font-semibold text-ink">Log in with fingerprint</p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
