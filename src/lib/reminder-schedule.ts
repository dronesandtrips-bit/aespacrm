// Calcula quando enviar os lembretes ao CLIENTE.
// Regra: compromisso marcado com mais de 24h de antecedência ganha um lembrete
// extra na véspera (24h antes), além do lembrete normal (antecedência escolhida).
export const EVE_REMINDER_MINUTES = 24 * 60;

export function clientReminderTimes(start: Date, minutes: number, now: Date = new Date()): Date[] {
  const times: Date[] = [];
  const eve = new Date(start.getTime() - EVE_REMINDER_MINUTES * 60_000);
  if (minutes < EVE_REMINDER_MINUTES && eve.getTime() > now.getTime()) times.push(eve);
  const normal = new Date(start.getTime() - minutes * 60_000);
  if (normal.getTime() > now.getTime()) times.push(normal);
  return times;
}
