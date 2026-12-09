import logoAsset from "@/assets/logo_aespa_recibo.png.asset.json";
import signatureAsset from "@/assets/assinatura_jones.png.asset.json";

async function toDataUrl(url: string): Promise<string | null> {
  try {
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return "data:image/png;base64," + btoa(bin);
  } catch { return null; }
}

// Dados oficiais da Aespa e geração do PDF de recibo (somente no navegador).
export const COMPANY = {
  razao: "AESPA Ind. Eletrônica Ltda - ME",
  fantasia: "Aespa Segurança & Informática",
  cnpj: "72.505.019/0001-09",
  endereco: "R. Antonio José da Rosa, 31 - Bairro Santa Catarina",
  cidade: "CEP 95030-100 - Caxias do Sul - RS",
  telefone: "(54) 99149 59 59",
  email: "aespa@aespa.com.br",
  site: "www.aespa.com.br",
  responsavel: "Jones Hahn",
};

const UN = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CEN = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (c) parts.push(CEN[c]);
  if (r) parts.push(r < 20 ? UN[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? " e " + UN[r % 10] : ""));
  return parts.join(" e ");
}

function inteiro(n: number): string {
  if (n === 0) return "zero";
  const mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), r = n % 1000;
  const parts: string[] = [];
  if (mi) parts.push(mi === 1 ? "um milhão" : ate999(mi) + " milhões");
  if (mil) parts.push(mil === 1 ? "mil" : ate999(mil) + " mil");
  if (r) parts.push(ate999(r));
  if (parts.length > 1 && (r < 100 || r % 100 === 0) && r) return parts.slice(0, -1).join(", ") + " e " + parts[parts.length - 1];
  return parts.join(", ");
}

/** Valor em reais por extenso, ex.: 1250.5 → "mil, duzentos e cinquenta reais e cinquenta centavos". */
export function valorPorExtenso(valor: number): string {
  const cents = Math.round(valor * 100);
  const reais = Math.floor(cents / 100), cent = cents % 100;
  const out: string[] = [];
  if (reais) out.push(inteiro(reais) + (reais === 1 ? " real" : (reais % 1e6 === 0 ? " de reais" : " reais")));
  if (cent) out.push(inteiro(cent) + (cent === 1 ? " centavo" : " centavos"));
  return out.join(" e ") || "zero reais";
}

export function parseValor(v: string): number {
  const n = Number(v.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export type ReceiptData = { valor: number; cliente: string; documento: string; referente: string; data: Date };

const fmtBRL = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export async function buildReceiptPdf(d: ReceiptData): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, M = 18;
  doc.setDrawColor(30, 64, 175); doc.setLineWidth(0.8); doc.rect(M - 6, 12, W - 2 * (M - 6), 150);
  const [logo, sign] = await Promise.all([toDataUrl(logoAsset.url), toDataUrl(signatureAsset.url)]);
  if (logo) doc.addImage(logo, "PNG", M, 16, 32, 30);
  else { doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(30, 64, 175); doc.text("AESPA", M, 26); }
  doc.setFontSize(9); doc.setTextColor(60); doc.setFont("helvetica", "normal");
  const right = [COMPANY.razao, `CNPJ: ${COMPANY.cnpj}`, COMPANY.endereco, COMPANY.cidade, `${COMPANY.telefone} · ${COMPANY.email}`, COMPANY.site];
  right.forEach((t, i) => doc.text(t, W - M, 20 + i * 4.3, { align: "right" }));
  doc.setDrawColor(200); doc.setLineWidth(0.3); doc.line(M, 48, W - M, 48);
  doc.setFont("helvetica", "bold"); doc.setFontSize(22); doc.setTextColor(20);
  doc.text("RECIBO", M, 62);
  doc.setFillColor(239, 246, 255); doc.roundedRect(W - M - 60, 53, 60, 13, 2, 2, "F");
  doc.setFontSize(15); doc.setTextColor(30, 64, 175); doc.text(fmtBRL(d.valor), W - M - 30, 62, { align: "center" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(12); doc.setTextColor(30);
  const corpo = `Recebi(emos) de ${d.cliente || "_____"}${d.documento ? `, CPF/CNPJ ${d.documento}` : ""}, a importância de ${fmtBRL(d.valor)} (${valorPorExtenso(d.valor)}), referente a ${d.referente || "_____"}.`;
  doc.text(doc.splitTextToSize(corpo, W - 2 * M), M, 80, { lineHeightFactor: 1.6 });
  doc.text("Para maior clareza, firmo(amos) o presente recibo.", M, 112);
  doc.text(`Caxias do Sul, ${d.data.getDate()} de ${MESES[d.data.getMonth()]} de ${d.data.getFullYear()}.`, W - M, 126, { align: "right" });
  if (sign) doc.addImage(sign, "PNG", W / 2 - 25, 131, 50, 16.3);
  doc.setDrawColor(80); doc.line(W / 2 - 40, 148, W / 2 + 40, 148);
  doc.setFontSize(10); doc.text(COMPANY.responsavel, W / 2, 153, { align: "center" });
  doc.text(`${COMPANY.razao} · CNPJ ${COMPANY.cnpj}`, W / 2, 158, { align: "center" });
  return doc.output("blob");
}
