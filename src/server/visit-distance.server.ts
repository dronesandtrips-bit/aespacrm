// Distância de rota da sede até o endereço do cliente (server only).
// Geocodificação: OpenStreetMap Nominatim; rota: OSRM. Fallback: linha reta × 1,3.
import { HQ, haversineKm } from "@/lib/visit-rules";

const UA = "ZapCRM-Aespa/1.0 (aespa@aespa.com.br)";

export async function geocode(address: string) {
  const q = /caxias|rs\b|rio grande/i.test(address) ? address : `${address}, Caxias do Sul, RS`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "pt-BR" } });
  if (!r.ok) throw new Error(`geocodificação falhou [${r.status}]`);
  const arr = (await r.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  const hit = arr[0];
  if (!hit) return null;
  return { lat: Number(hit.lat), lon: Number(hit.lon), label: hit.display_name };
}

export async function distanceFromHq(address: string) {
  const to = await geocode(address);
  if (!to) return null;
  const straight = haversineKm(HQ, to);
  try {
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${HQ.lon},${HQ.lat};${to.lon},${to.lat}?overview=false`,
      { headers: { "User-Agent": UA } },
    );
    const j = (await r.json()) as { routes?: Array<{ distance: number }> };
    const m = j.routes?.[0]?.distance;
    if (r.ok && typeof m === "number") return { km: m / 1000, method: "rota" as const, label: to.label };
  } catch {
    /* usa a estimativa */
  }
  return { km: straight * 1.3, method: "estimativa" as const, label: to.label };
}
