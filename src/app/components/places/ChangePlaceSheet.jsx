"use client";

import { useState } from "react";
import toast from "react-hot-toast";

import { markOrderTotalsStale } from "@/context/DeliveryContext";
import { updateCustomer } from "@/service/customerApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { plural } from "@/utils/format";
import { Button, Sheet } from "../ui/kit";
import PlacePicker, { markPlacesChanged } from "./PlacePicker";

// Change where a customer lives. Their orders at the old place move with them.
export default function ChangePlaceSheet({ customer, onClose, onSaved }) {
  const [place, setPlace] = useState(customer?.place || "");
  const [customerId, setCustomerId] = useState(customer?._id);
  const [saving, setSaving] = useState(false);

  if (customer?._id && customer._id !== customerId) {
    setCustomerId(customer._id);
    setPlace(customer.place || "");
  }

  const unchanged = place.trim().toLowerCase() === String(customer?.place || "").trim().toLowerCase();

  const save = async () => {
    if (!place.trim()) {
      toast.error("Choose the new place.");
      return;
    }

    try {
      setSaving(true);
      const updated = await updateCustomer(customer._id, { place: place.trim() });

      markPlacesChanged();
      markOrderTotalsStale();
      toast.success(
        updated?.movedOrders > 0
          ? `Moved to ${place.trim()} with ${plural(updated.movedOrders, "order")}`
          : `Moved to ${place.trim()}`,
      );
      onSaved?.(updated);
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't change the place. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={Boolean(customer)}
      onClose={() => !saving && onClose()}
      dismissable={!saving}
      title="Change place"
      subtitle={customer?.place ? `${customer?.name} · now ${customer.place}` : customer?.name}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="lg" onClick={save} loading={saving} loadingText="Saving" disabled={unchanged || !place.trim()}>
            Save place
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <PlacePicker value={place} onChange={setPlace} label="New place" />
        <p className="text-sm text-subtle">Their orders at the old place move here too.</p>
      </div>
    </Sheet>
  );
}
