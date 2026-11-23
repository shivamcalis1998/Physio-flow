import { toast } from "@/components/ui/sonner";
import { whatsappLink } from "@/lib/contact";

/**
 * Show a success toast that offers a ONE-TAP WhatsApp message to the patient.
 * Free, no API — it just opens WhatsApp with a pre-filled message.
 */
export function offerWhatsApp(
  phone: string | null | undefined,
  message: string,
  successMsg: string
) {
  const link = whatsappLink(phone, message);
  if (!link) {
    toast.success(successMsg);
    return;
  }
  toast.success(successMsg, {
    description: "Tap to also notify the patient on WhatsApp.",
    action: {
      label: "Send WhatsApp",
      onClick: () => window.open(link, "_blank", "noopener,noreferrer"),
    },
    duration: 12000,
  });
}
