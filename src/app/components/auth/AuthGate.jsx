"use client";

import { DashboardProvider } from "@/context/DashboardContext";
import { DeliveryProvider } from "@/context/DeliveryContext";
import { PaymentProvider } from "@/context/PaymentContext";
import { useEffect } from "react";

import { useAuth } from "@/context/AuthContext";
import { appReady } from "@/utils/launchScreen";

import AppLayout from "../layout/AppLayout";
import PageLoader from "../ui/Loader";
import EnableBiometricPrompt from "./EnableBiometricPrompt";
import LoginScreen from "./LoginScreen";

// Shows the login screen until there's a session. The data providers mount only
// after login, so they never fire API calls without a token.
export default function AuthGate({ children }) {
  const { status } = useAuth();

  // First real screen (login or the app) is up: let the launch logo fade into it.
  useEffect(() => {
    if (status !== "loading") appReady();
  }, [status]);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-app px-4 pt-[calc(env(safe-area-inset-top)+1rem)]">
        <PageLoader variant="dashboard" label="Starting" />
      </div>
    );
  }

  if (status !== "authenticated") {
    return <LoginScreen />;
  }

  return (
    <DashboardProvider>
      <DeliveryProvider>
        <PaymentProvider>
          <AppLayout>{children}</AppLayout>
          <EnableBiometricPrompt />
        </PaymentProvider>
      </DeliveryProvider>
    </DashboardProvider>
  );
}
