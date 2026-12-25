"use client";

import { AlertTriangleIcon, CheckCircleIcon, InfoIcon } from "@/app/components/ui/icons";

import { Button, Sheet, cn } from "./kit";

const toneStyles = {
  danger: { icon: AlertTriangleIcon, badge: "bg-danger-soft text-danger", button: "danger" },
  warning: { icon: InfoIcon, badge: "bg-warning-soft text-warning", button: "primary" },
  success: { icon: CheckCircleIcon, badge: "bg-brand-soft text-brand-text", button: "primary" },
};

export default function ConfirmDialog({
  open,
  title,
  description,
  children,
  tone = "danger",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  loading = false,
  loadingText,
  busyAnimation,
  confirmDisabled = false,
  onClose,
  onConfirm,
}) {
  const styles = toneStyles[tone] || toneStyles.danger;
  const Icon = styles.icon;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!loading}
      centered
      footer={
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={styles.button}
            size="lg"
            onClick={onConfirm}
            loading={loading}
            loadingText={loadingText}
            busyAnimation={busyAnimation}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center pt-1 text-center">
        <span className={cn("grid size-14 place-items-center rounded-full", styles.badge)}>
          <Icon size={26} />
        </span>
        <h2 className="mt-4 text-xl font-bold text-ink">{title}</h2>
        {description && (
          <p className="mt-2 text-[15px] leading-relaxed text-muted">{description}</p>
        )}
      </div>
      {children && <div className="mt-5 space-y-3">{children}</div>}
    </Sheet>
  );
}
