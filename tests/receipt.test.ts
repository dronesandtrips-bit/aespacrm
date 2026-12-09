import { describe, it, expect } from "vitest";
import { valorPorExtenso, parseValor } from "../src/lib/receipt";
describe("recibo", () => {
  it("valor por extenso", () => {
    expect(valorPorExtenso(1250.5)).toBe("mil, duzentos e cinquenta reais e cinquenta centavos");
    expect(valorPorExtenso(100)).toBe("cem reais");
    expect(valorPorExtenso(1)).toBe("um real");
  });
  it("lê valor brasileiro", () => { expect(parseValor("1.250,50")).toBe(1250.5); });
});
