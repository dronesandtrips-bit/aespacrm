// Registro dos avisos de pré-agendamento do Robô ao dono (crm_app_secrets).
// Nunca reenvia sozinho: WhatsApp não é idempotente. Falhas ficam visíveis na
// Agenda com botão de reenvio manual.
export const AUTOBOOK_NOTICE_PREFIX = "AUTOBOOK_NOTICE_";
export type AutobookNotice = {
  id: string; state: "sent" | "failed" | "booking_failed" | "dismissed";
  kind: "booked" | "booking_failed"; text: string; phone: string;
  title?: string | null; start?: string | null; eventId?: string | null;
  error?: string | null; createdAt: string; updatedAt?: string;
};
export async function sendOwnerText(phone: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const apiUrl = process.env.EVOLUTION_API_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY?.trim();
  if (!apiUrl || !apiKey) return { ok: false, error: "Conexão do WhatsApp não configurada no CRM" };
  try {
    const r = await fetch(`${apiUrl}/message/sendText/zapcrm`, {
      method: "POST", headers: { apikey: apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ number: phone, text, linkPreview: false }), signal: AbortSignal.timeout(20_000),
    });
    const body = await r.text();
    if (!r.ok) return { ok: false, error: `WhatsApp recusou o envio [${r.status}]: ${body.slice(0, 200)}` };
    return { ok: true };
  } catch (e: any) { return { ok: false, error: `Sem resposta do WhatsApp: ${e?.message ?? String(e)}` }; }
}
export async function recordNotice(sb: any, userId: string, n: Omit<AutobookNotice, "id" | "createdAt">) {
  const createdAt = new Date().toISOString();
  const id = `${createdAt.replace(/\D/g, "")}_${Math.random().toString(36).slice(2, 8)}`;
  const value: AutobookNotice = { ...n, id, createdAt };
  const { error } = await sb.from("crm_app_secrets").insert({ user_id: userId, name: AUTOBOOK_NOTICE_PREFIX + id, value: JSON.stringify(value) });
  if (error) console.error(`[autobook-notice] registro: ${error.message}`);
  return value;
}
export async function listOpenNotices(sb: any, userId: string): Promise<AutobookNotice[]> {
  const { data, error } = await sb.from("crm_app_secrets").select("value").eq("user_id", userId)
    .like("name", `${AUTOBOOK_NOTICE_PREFIX}%`).order("name", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => JSON.parse(r.value)).filter((n: AutobookNotice) => n.state === "failed" || n.state === "booking_failed");
}
export async function updateNotice(sb: any, userId: string, id: string, action: "resend" | "dismiss") {
  const name = AUTOBOOK_NOTICE_PREFIX + id;
  const { data, error } = await sb.from("crm_app_secrets").select("value").eq("user_id", userId).eq("name", name).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Aviso não encontrado");
  const n: AutobookNotice = JSON.parse(data.value);
  let next: AutobookNotice;
  if (action === "dismiss") next = { ...n, state: "dismissed", updatedAt: new Date().toISOString() };
  else {
    const r = await sendOwnerText(n.phone, n.text);
    next = { ...n, state: r.ok ? (n.kind === "booked" ? "sent" : "dismissed") : n.state, error: r.ok ? null : r.error, updatedAt: new Date().toISOString() };
  }
  const { data: upd, error: e2 } = await sb.from("crm_app_secrets").update({ value: JSON.stringify(next), updated_at: next.updatedAt })
    .eq("user_id", userId).eq("name", name).eq("value", data.value).select("name");
  if (e2 || !upd?.length) throw new Error(e2?.message ?? "O aviso mudou durante a operação; atualize a página.");
  return next;
}
