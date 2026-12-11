// Regras de pré-agendamento de visitas/orçamentos (puras, testáveis).
// Manhã 08:30–11:30 só para orçamentos e visitas técnicas; tarde 13:30–17:30
// fica livre para instalações. 1 hora de folga antes/depois de cada compromisso.

export const VISIT_WINDOW = { startMin: 8 * 60 + 30, endMin: 11 * 60 + 30 };
export const INSTALL_WINDOW = { startMin: 13 * 60 + 30, endMin: 17 * 60 + 30 };
export const VISIT_BUFFER_MINUTES = 60;
export const VISIT_FEE_BRL = 125;
export const VISIT_FREE_RADIUS_KM = 8;
/** Sede da Aespa — R. Antonio José da Rosa, 31 (OpenStreetMap). */
export const HQ = { lat: -29.1544552, lon: -51.2129301 };

const SP_OFFSET_MS = -3 * 3_600_000;
const DAY = 86_400_000;

function spMidnight(ts: number) {
  const d = new Date(ts + SP_OFFSET_MS);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - SP_OFFSET_MS;
}

export type Busy = { start: string; end: string };

/**
 * Horários de visita livres (manhã, dias úteis), com folga de 1h em volta dos
 * compromissos existentes. `earliestTs` = antecedência mínima já aplicada.
 */
export function visitSlots(
  busy: Busy[],
  earliestTs: number,
  days: number,
  opts: { durationMinutes?: number; stepMinutes?: number; limit?: number } = {},
): string[] {
  const dur = opts.durationMinutes ?? 60;
  const step = opts.stepMinutes ?? 60;
  const limit = opts.limit ?? 6;
  const buf = VISIT_BUFFER_MINUTES * 60_000;
  const blocks = busy.map((b) => [new Date(b.start).getTime() - buf, new Date(b.end).getTime() + buf] as const);
  const out: string[] = [];
  const firstDay = spMidnight(earliestTs);
  for (let d = 0; d < days && out.length < limit; d++) {
    const day = firstDay + d * DAY;
    const dow = new Date(day + SP_OFFSET_MS + 12 * 3_600_000).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    for (let m = VISIT_WINDOW.startMin; m + dur <= VISIT_WINDOW.endMin; m += step) {
      const t = day + m * 60_000;
      const end = t + dur * 60_000;
      if (t < earliestTs) continue;
      if (blocks.some(([bs, be]) => t < be && bs < end)) continue;
      out.push(new Date(t).toISOString());
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** true quando o horário cabe na manhã de visitas (dias úteis, SP). */
export function isVisitTime(startISO: string, durationMinutes = 60): boolean {
  const t = new Date(startISO).getTime();
  if (Number.isNaN(t)) return false;
  const local = new Date(t + SP_OFFSET_MS);
  const dow = local.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  const m = local.getUTCHours() * 60 + local.getUTCMinutes();
  return m >= VISIT_WINDOW.startMin && m + durationMinutes <= VISIT_WINDOW.endMin;
}

/** Conflito considerando a folga de 1h em volta dos compromissos. */
export function conflictsWithBuffer(startISO: string, durationMinutes: number, busy: Busy[]): boolean {
  const t = new Date(startISO).getTime();
  const end = t + durationMinutes * 60_000;
  const buf = VISIT_BUFFER_MINUTES * 60_000;
  return busy.some((b) => t < new Date(b.end).getTime() + buf && new Date(b.start).getTime() - buf < end);
}

/** Distância em linha reta (km). */
export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Taxa de visita: só quando a distância é SUPERIOR a 8 km. */
export function visitFee(distanceKm: number) {
  const required = distanceKm > VISIT_FREE_RADIUS_KM;
  return { required, amount: required ? VISIT_FEE_BRL : 0 };
}

export function visitFeeMessage(distanceKm: number): string | null {
  if (!visitFee(distanceKm).required) return null;
  return (
    `Seu endereço fica a aproximadamente ${Math.round(distanceKm)} km da nossa sede. ` +
    `Para essa distância há uma taxa de visita técnica de R$ ${VISIT_FEE_BRL},00, que pode ser ` +
    `abatida eventualmente, dependendo do valor do orçamento. Podemos seguir com o pré-agendamento?`
  );
}
