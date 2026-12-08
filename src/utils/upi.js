import { SHOP } from "./shop";

// UPI payment link for the shop's GPay for Business ID. Any UPI app (GPay,
// PhonePe, Paytm, bank apps) opens it with the payee and amount filled in.
// Money can only go to SHOP.upi.

export const upiLink = ({ amount, note } = {}) => {
  const params = new URLSearchParams({ pa: SHOP.upi, pn: SHOP.name, cu: "INR" });
  const value = Number(amount || 0);

  if (value > 0) {
    params.set("am", value.toFixed(2));
  }

  if (note) {
    params.set("tn", String(note).slice(0, 50));
  }

  // UPI apps expect %20 for spaces (not "+") and a plain "@" in the UPI ID.
  return `upi://pay?${params.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
};

/** QR code (PNG data URL) for the UPI link. */
export const upiQrDataUrl = async (options, size = 480) => {
  const { toDataURL } = await import("qrcode");

  return toDataURL(upiLink(options), { width: size, margin: 1, errorCorrectionLevel: "M" });
};
