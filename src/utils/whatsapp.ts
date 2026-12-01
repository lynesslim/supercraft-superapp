/**
 * Lightweight Evolution API v2 WhatsApp sender for internal team notifications.
 */

export async function sendWhatsAppMessage(to: string, text: string): Promise<boolean> {
  const baseUrl = process.env.EVOLUTION_API_URL?.trim().replace(/\/$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY?.trim();
  const instanceName = process.env.EVOLUTION_INSTANCE_NAME?.trim() || "org_8550fdc2a4a642d8";

  if (!baseUrl || !apiKey || !to.trim()) {
    console.warn("[whatsapp] Missing EVOLUTION_API_URL, EVOLUTION_API_KEY, or recipient.");
    return false;
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: apiKey,
  };

  const payload = {
    number: to.trim(),
    text,
    delay: 1000,
  };

  const res = await fetch(`${baseUrl}/message/sendText/${instanceName}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (res.ok) {
    return true;
  }

  const errText = await res.text();
  console.warn(`[whatsapp] sendText failed (${res.status}): ${errText}`);

  if (errText.includes("Connection Closed") || res.status === 500) {
    try {
      await fetch(`${baseUrl}/instance/restart/${instanceName}`, {
        method: "POST",
        headers,
      });
      await new Promise((r) => setTimeout(r, 3000));
      const retryRes = await fetch(`${baseUrl}/message/sendText/${instanceName}`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      return retryRes.ok;
    } catch (retryErr) {
      console.error("[whatsapp] Retry after instance restart failed:", retryErr);
    }
  }

  return false;
}

export async function notifySupercraftWebTeamSprint(options: {
  companyName: string;
  websiteType: string;
  siteUrl: string;
}): Promise<boolean> {
  const groupJid = process.env.WHATSAPP_WEB_TEAM_GROUP_JID?.trim();
  if (!groupJid) return false;

  const message = [
    "🚀 New Sprint Onboarding Submitted!",
    `Business: ${options.companyName}`,
    `Website Type: ${options.websiteType}`,
    "",
    `🔗 ${options.siteUrl}`,
  ].join("\n");

  return sendWhatsAppMessage(groupJid, message);
}
