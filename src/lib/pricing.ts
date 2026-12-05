import { format } from "date-fns";
import type { DatePriceMap } from "@/types/pricing";

export const BASE_PRICE_MIGRATION_SQL = `alter table public.flats
  add column if not exists preco_fim_de_semana numeric(10, 2) check (preco_fim_de_semana >= 0);

update public.flats
set preco_fim_de_semana = preco_diaria
where preco_fim_de_semana is null;`;

/**
 * Verifica se uma data ISO ('YYYY-MM-DD') ou objeto Date cai em dia não útil / final de semana
 * (Sábado = 6, Domingo = 0). Dias úteis são Segunda (1) à Sexta (5).
 *
 * Usa cálculo UTC puro para strings 'YYYY-MM-DD' a fim de evitar deslocamento de fuso horário
 * entre servidor (UTC) e navegador (America/Sao_Paulo).
 */
export function isWeekendDay(dateOrIso: Date | string): boolean {
  if (typeof dateOrIso === "string") {
    const parts = dateOrIso.split("-").map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      const utcDay = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay();
      return utcDay === 0 || utcDay === 6;
    }
  }
  const dateObj = typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso;
  const day = dateObj.getDay();
  return day === 0 || day === 6;
}

/**
 * Extrai os preços base normalizados de um flat:
 * - weekdayPrice: Dias úteis (segunda à sexta) -> preco_diaria
 * - weekendPrice: Dias não úteis / final de semana (sábado e domingo) -> preco_fim_de_semana (ou preco_diaria se nulo)
 */
export function getFlatBasePrices(flat: {
  preco_diaria?: number | string | null;
  preco_fim_de_semana?: number | string | null;
}): {
  weekdayPrice: number;
  weekendPrice: number;
  hasDifferentWeekendPrice: boolean;
} {
  const weekdayPrice = Number(flat.preco_diaria) || 0;
  const rawWeekend = flat.preco_fim_de_semana;
  const parsedWeekend =
    rawWeekend !== null && rawWeekend !== undefined && rawWeekend !== ""
      ? Number(rawWeekend)
      : NaN;

  const weekendPrice =
    Number.isFinite(parsedWeekend) && parsedWeekend >= 0
      ? parsedWeekend
      : weekdayPrice;

  return {
    weekdayPrice,
    weekendPrice,
    hasDifferentWeekendPrice: Math.abs(weekendPrice - weekdayPrice) >= 0.01,
  };
}

/**
 * Retorna o preço base aplicável para uma determinada data (sem considerar datas personalizadas),
 * diferenciando dias úteis (segunda à sexta) e final de semana (sábado e domingo).
 */
export function getBasePriceForDate(
  dateOrIso: Date | string,
  weekdayPrice: number,
  weekendPrice?: number | null,
): number {
  const effectiveWeekend =
    typeof weekendPrice === "number" && Number.isFinite(weekendPrice) && weekendPrice >= 0
      ? weekendPrice
      : weekdayPrice;

  return isWeekendDay(dateOrIso) ? effectiveWeekend : weekdayPrice;
}

/**
 * Calcula o preço efetivo de uma diária levando em conta:
 * 1. Tarifa personalizada da data unitária (flat_date_prices), se houver;
 * 2. Caso contrário, preço base de final de semana (Sáb/Dom) ou de dias úteis (Seg–Sex).
 */
export function resolveNightPrice(
  dateOrIso: Date | string,
  weekdayPrice: number,
  weekendPrice: number | null | undefined,
  datePricesMap?: DatePriceMap,
): {
  price: number;
  isCustom: boolean;
  isWeekend: boolean;
  baseForDay: number;
} {
  const dateKey =
    typeof dateOrIso === "string" ? dateOrIso : format(dateOrIso, "yyyy-MM-dd");
  const isWeekend = isWeekendDay(dateKey);
  const baseForDay = getBasePriceForDate(dateKey, weekdayPrice, weekendPrice);
  const custom = datePricesMap?.[dateKey];
  const isCustom = typeof custom === "number" && Number.isFinite(custom);

  return {
    price: isCustom ? custom : baseForDay,
    isCustom,
    isWeekend,
    baseForDay,
  };
}

/**
 * Retorna a data atual no fuso horário do Brasil (America/Sao_Paulo) no formato 'YYYY-MM-DD'.
 */
export function getBrazilTodayIso(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback abaixo
  }
  return format(now, "yyyy-MM-dd");
}

/**
 * Retorna o preço vigente do dia de hoje para um flat (considerando tarifa especial da data de hoje,
 * ou preço de fim de semana / dia útil conforme o dia atual).
 */
export function getTodayFlatPrice(
  flat: {
    preco_diaria?: number | string | null;
    preco_fim_de_semana?: number | string | null;
  },
  datePricesMap?: DatePriceMap,
  now: Date = new Date(),
): number {
  const { weekdayPrice, weekendPrice } = getFlatBasePrices(flat);
  const todayIso = getBrazilTodayIso(now);
  return resolveNightPrice(todayIso, weekdayPrice, weekendPrice, datePricesMap)
    .price;
}

/**
 * Faz o parse de um valor monetário digitado em português (ex.: "450,00" ou "1.200,50" ou "450").
 */
export function parseCurrencyInput(raw: string): number {
  const cleaned = raw.trim().replace(/[R$\s]/g, "");
  if (!cleaned) return NaN;
  if (cleaned.includes(",")) {
    const normalized = cleaned.replace(/\./g, "").replace(",", ".");
    return Number(normalized);
  }
  return Number(cleaned);
}
