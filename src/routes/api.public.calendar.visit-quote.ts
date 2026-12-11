// GET /api/public/calendar/visit-quote?address=...
// Distância aproximada da sede até o cliente e se cabe a taxa de visita técnica.
// Auth: x-api-key (Robô/n8n) OU JWT do CRM. Só leitura.
import { createFileRoute } from "@tanstack/react-router";
import { checkApiKey, requireUserJwt, PUBLIC_CORS, jsonResponse } from "@/integrations/supabase/server";
import { visitFee, visitFeeMessage, VISIT_FREE_RADIUS_KM } from "@/lib/visit-rules";

export const Route = createFileRoute("/api/public/calendar/visit-quote")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: PUBLIC_CORS }),
      GET: async ({ request }) => {
        if (!checkApiKey(request)) {
          const auth = await requireUserJwt(request);
          if ("error" in auth) return jsonResponse({ ok: false, error: auth.error }, auth.status);
        }
        const address = (new URL(request.url).searchParams.get("address") ?? "").trim().slice(0, 300);
        if (address.length < 5) return jsonResponse({ ok: false, error: "informe rua, número e bairro" }, 400);
        try {
          const { distanceFromHq } = await import("@/server/visit-distance.server");
          const d = await distanceFromHq(address);
          if (!d) return jsonResponse({ ok: false, error: "endereço não encontrado; peça rua, número e bairro ou CEP" }, 404);
          const km = Math.round(d.km * 10) / 10;
          const fee = visitFee(km);
          return jsonResponse({
            ok: true,
            distanceKm: km,
            method: d.method,
            resolvedAddress: d.label,
            freeRadiusKm: VISIT_FREE_RADIUS_KM,
            feeRequired: fee.required,
            feeAmount: fee.amount,
            message: visitFeeMessage(km),
          });
        } catch (e: any) {
          return jsonResponse({ ok: false, error: e?.message ?? String(e) }, 502);
        }
      },
    },
  },
});
