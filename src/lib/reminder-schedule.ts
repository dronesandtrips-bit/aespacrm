// Calcula quando enviar os lembretes ao CLIENTE.
// Regra: compromisso marcado com mais de 24h de antecedência ganha um lembrete
// extra na véspera (24h antes), além do lembrete normal (antecedência escolhida).
export const EVE_REMINDER_MINUTES = 24 * 60;

const SP_TZ = "America/Sao_Paulo";

// Dia civil em São Paulo no formato YYYY-MM-DD.
function spDayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SP_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

// Quantos dias civis (fuso de São Paulo) separam "hoje" do dia do compromisso.
// 0 = mesmo dia, 1 = amanhã, 2 = depois de amanhã...
export function daysAhead(startAt: string | Date, now: Date = new Date()): number {
  const start = typeof startAt === "string" ? new Date(startAt) : startAt;
  if (Number.isNaN(start.getTime()) || Number.isNaN(now.getTime())) return 0;
  const [y1, m1, d1] = spDayKey(now).split("-").map(Number);
  const [y2, m2, d2] = spDayKey(start).split("-").map(Number);
  const ms = Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1);
  return Math.round(ms / 86_400_000);
}

// Aviso de antecedência para o topo do lembrete (null quando é no mesmo dia).
export function daysAheadLabel(startAt: string | Date, now: Date = new Date()): string | null {
  const days = daysAhead(startAt, now);
  if (days <= 0) return null;
  if (days === 1) return "É amanhã, hein?!";
  return `Faltam ${days} dias, hein?!`;
}

export function clientReminderTimes(start: Date, minutes: number, now: Date = new Date()): Date[] {
  const times: Date[] = [];
  const eve = new Date(start.getTime() - EVE_REMINDER_MINUTES * 60_000);
  if (minutes < EVE_REMINDER_MINUTES && eve.getTime() > now.getTime()) times.push(eve);
  const normal = new Date(start.getTime() - minutes * 60_000);
  if (normal.getTime() > now.getTime()) times.push(normal);
  return times;
}

// Aviso pessoal adicional de 48h; nunca recuperar um horário já passado.
export function ownerReminderTimes(start: Date, minutes: number, now: Date = new Date()): Date[] {
  // Normal primeiro preserva a antecedência lida pela tela de edição.
  const offsets = [...new Set([minutes, 48 * 60])];
  return offsets
    .map((offset) => new Date(start.getTime() - offset * 60_000))
    .filter((time) => time.getTime() > now.getTime());
}
