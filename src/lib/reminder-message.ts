// Texto dos lembretes de compromisso enviados por WhatsApp (alvo: cliente e dono).
// Função pura: sem banco, sem rede — assim a regra do aviso de antecedência
// pode ser testada sem disparar envio nenhum.
import { daysAheadLabel } from "@/lib/reminder-schedule";

const SP_TZ = "America/Sao_Paulo";

export interface ReminderRow {
  title: string;
  start_at: string;
  location?: string | null;
  target: string;
  phone?: string | null;
  contact_name?: string | null;
}

function formatDate(startAt: string) {
  return new Date(startAt).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: SP_TZ,
  });
}

function formatTime(startAt: string) {
  return new Date(startAt).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: SP_TZ,
  });
}

// WhatsApp não tem cor de fonte: o destaque é negrito + emoji.
function leadLine(startAt: string, now: Date): string[] {
  const label = daysAheadLabel(startAt, now);
  return label ? [`🔔 *${label}*`, ``] : [];
}

export function buildReminderText(r: ReminderRow, now: Date = new Date()): string {
  const data = formatDate(r.start_at);
  const hora = formatTime(r.start_at);
  const lead = leadLine(r.start_at, now);

  if (r.target === "owner") {
    return [
      ...lead,
      `⏰ *Lembrete de compromisso*`,
      ``,
      `📌 ${r.title}`,
      `📅 ${data} às ${hora}`,
      r.contact_name ? `👤 Cliente: ${r.contact_name}` : "",
      r.location ? `📍 Endereço: ${r.location}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    ...lead,
    `Olá${r.contact_name ? ` ${r.contact_name}` : ""}! 👋`,
    ``,
    `Passando para lembrar do nosso compromisso:`,
    ``,
    `📌 *${r.title}*`,
    `📅 ${data}`,
    `🕘 ${hora}`,
    r.location ? `📍 ${r.location}` : "",
    ``,
    `Responda *SIM* para confirmar ou *NÃO* para cancelar.`,
  ]
    .filter(Boolean)
    .join("\n");
}
