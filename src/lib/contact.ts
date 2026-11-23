/**
 * Tap-to-contact helpers. No external API — these just build links that open
 * the user's WhatsApp / phone / email app.
 */

// Default country code for local numbers entered without one (India = 91).
const DEFAULT_COUNTRY_CODE = "91";

/**
 * Normalise a phone number to digits only, WITH a country code (WhatsApp wants
 * the full international number and no "+"). A bare 10-digit number is assumed
 * to be Indian and gets 91 prepended; numbers that already include a country
 * code (e.g. +91…, 91…) are kept as-is.
 */
export function normalisePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^\d]/g, "");
  if (!digits) return null;
  // Drop a national trunk "0" prefix (e.g. 08890440709 → 8890440709).
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  // A bare local 10-digit number → prepend the default country code.
  if (digits.length === 10) digits = DEFAULT_COUNTRY_CODE + digits;
  return digits.length >= 10 ? digits : null;
}

/** wa.me click-to-chat link with an optional prefilled message. */
export function whatsappLink(
  phone: string | null | undefined,
  message?: string
): string | null {
  const digits = normalisePhone(phone);
  if (!digits) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${text}`;
}

export function telLink(phone: string | null | undefined): string | null {
  return phone ? `tel:${phone}` : null;
}

/**
 * Google Maps link. Prefers precise GPS coordinates; falls back to an address
 * search. Returns null if there's nothing to locate.
 */
export function mapsLink(
  lat: number | null | undefined,
  lng: number | null | undefined,
  address?: string | null
): string | null {
  if (lat != null && lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  if (address && address.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
  }
  return null;
}

export function mailtoLink(
  email: string | null | undefined,
  subject?: string,
  body?: string
): string | null {
  if (!email) return null;
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (body) params.set("body", body);
  const q = params.toString();
  return `mailto:${email}${q ? `?${q}` : ""}`;
}
