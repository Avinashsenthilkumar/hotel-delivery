import { env } from "../env";

/**
 * Sends the login OTP. In India, transactional SMS needs DLT registration
 * (entity + sender ID + approved template) before MSG91 / any provider will deliver.
 */
export async function sendOtpSms(phone: string, code: string): Promise<void> {
  if (env.otpMode === "dev") {
    console.log(`[otp] ${phone} → ${code}`);
    return;
  }
  const res = await fetch("https://control.msg91.com/api/v5/otp?" + new URLSearchParams({
    template_id: env.msg91TemplateId,
    mobile: `91${phone}`,
    otp: code,
  }), { method: "POST", headers: { authkey: env.msg91AuthKey, "Content-Type": "application/json" } });
  if (!res.ok) throw new Error(`SMS failed: ${res.status}`);
}
