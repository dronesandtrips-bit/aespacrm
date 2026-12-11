import { afterEach, expect, test } from "bun:test";
import { sendOwnerText, updateNotice, AUTOBOOK_NOTICE_PREFIX } from "../src/server/autobook-notice.server";
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
function fakeSb(value: any) {
  let stored = JSON.stringify(value);
  const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { value: stored }, error: null }),
    update: (v: any) => { stored = v.value; return { eq: () => ({ eq: () => ({ eq: () => ({ select: async () => ({ data: [{ name: AUTOBOOK_NOTICE_PREFIX }], error: null }) }) }) }) }; } };
  return { from: () => q, get: () => JSON.parse(stored) };
}
test("falha do WhatsApp devolve o erro em vez de fingir envio", async () => {
  process.env.EVOLUTION_API_URL = "http://evo"; process.env.EVOLUTION_API_KEY = "k";
  globalThis.fetch = (async () => new Response("down", { status: 500 })) as any;
  const r = await sendOwnerText("5554", "oi");
  expect(r.ok).toBe(false);
  expect(r.error).toContain("500");
});
test("reenvio manual com sucesso tira o aviso da lista; com falha mantém e mostra o erro", async () => {
  process.env.EVOLUTION_API_URL = "http://evo"; process.env.EVOLUTION_API_KEY = "k";
  const base = { id: "1", state: "failed", kind: "booked", text: "t", phone: "5554", createdAt: "x" };
  globalThis.fetch = (async () => new Response("err", { status: 503 })) as any;
  const sb1 = fakeSb(base);
  expect((await updateNotice(sb1, "u", "1", "resend")).state).toBe("failed");
  globalThis.fetch = (async () => new Response("{}", { status: 200 })) as any;
  const sb2 = fakeSb(base);
  expect((await updateNotice(sb2, "u", "1", "resend")).state).toBe("sent");
});
