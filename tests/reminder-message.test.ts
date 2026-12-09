import { describe, it, expect } from "vitest";
import { buildReminderText } from "../src/lib/reminder-message";

// 09/12/2026 18:00 em São Paulo
const NOW = new Date("2026-12-09T21:00:00Z");
// 10/12/2026 09:30 em São Paulo
const START = "2026-12-10T12:30:00.000Z";

const client = {
  title: "Instalar NVR Bella Gulla",
  start_at: START,
  location: "Rua Bento Gonçalves, 1000",
  target: "client",
  phone: "5554999999999",
  contact_name: "Alexandre",
};

describe("buildReminderText", () => {
  it("lembrete da véspera começa com o aviso de que é amanhã, em negrito", () => {
    const text = buildReminderText(client, NOW);
    expect(text.split("\n")[0]).toBe("🔔 *É amanhã, hein?!*");
    expect(text).toContain("📅 10/12/2026");
    expect(text).toContain("Responda *SIM* para confirmar ou *NÃO* para cancelar.");
  });

  it("lembrete do dono também traz o aviso no topo", () => {
    const text = buildReminderText({ ...client, target: "owner" }, NOW);
    expect(text.split("\n")[0]).toBe("🔔 *É amanhã, hein?!*");
    expect(text).toContain("⏰ *Lembrete de compromisso*");
  });

  it("compromisso no mesmo dia não ganha aviso de antecedência", () => {
    const text = buildReminderText({ ...client, start_at: "2026-12-09T15:00:00.000Z" }, NOW);
    expect(text).not.toContain("hein?!");
    expect(text.split("\n")[0]).toBe("Olá Alexandre! 👋");
  });

  it("compromisso daqui a dois dias avisa a quantidade de dias", () => {
    const text = buildReminderText({ ...client, start_at: "2026-12-11T12:30:00.000Z" }, NOW);
    expect(text.split("\n")[0]).toBe("🔔 *Faltam 2 dias, hein?!*");
  });
});
