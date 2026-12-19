"use client";

import { FcGoogle } from "react-icons/fc";

import { Badge } from "./kit";

// An order's payment state from getOrderStatus. GPay later shows the GPay "G".
export default function StatusBadge({ status, className, children }) {
  if (!status) {
    return null;
  }

  return (
    <Badge tone={status.tone} icon={status.gpay ? FcGoogle : undefined} className={className}>
      {children ?? status.label}
    </Badge>
  );
}
