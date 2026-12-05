"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CheckIcon, CopyIcon, SparklesIcon } from "@/components/ui/icons";
import { formatCurrency } from "@/lib/format";
import {
  BASE_PRICE_MIGRATION_SQL,
  getFlatBasePrices,
  parseCurrencyInput,
} from "@/lib/pricing";
import { getBrowserFlatsService } from "@/services/flats";
import type { Flat, FlatWithPhotos } from "@/types/entities";

interface FlatBasePriceModalProps {
  flats: FlatWithPhotos[];
  initialFlatId?: string;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updatedFlat: Flat) => void;
}

export function FlatBasePriceModal({
  flats,
  initialFlatId,
  isOpen,
  onClose,
  onUpdated,
}: FlatBasePriceModalProps) {
  const [selectedFlatId, setSelectedFlatId] = useState<string>(
    initialFlatId || flats[0]?.id || "",
  );
  const [weekdayInput, setWeekdayInput] = useState<string>("");
  const [weekendInput, setWeekendInput] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [schemaMissing, setSchemaMissing] = useState<boolean>(false);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && initialFlatId) {
      setSelectedFlatId(initialFlatId);
    }
  }, [isOpen, initialFlatId]);

  const activeFlat = useMemo(
    () => flats.find((f) => f.id === selectedFlatId) || flats[0] || null,
    [flats, selectedFlatId],
  );

  // Sincroniza os campos sempre que o modal abre ou o administrador troca de flat
  useEffect(() => {
    if (!isOpen || !activeFlat) return;
    const { weekdayPrice, weekendPrice } = getFlatBasePrices(activeFlat);
    setWeekdayInput(weekdayPrice.toFixed(2).replace(".", ","));
    setWeekendInput(weekendPrice.toFixed(2).replace(".", ","));
    setError(null);
    setSuccessMsg(null);
  }, [isOpen, activeFlat]);

  if (!isOpen || !activeFlat) return null;

  const parsedWeekday = parseCurrencyInput(weekdayInput);
  const parsedWeekend = parseCurrencyInput(weekendInput);
  const previewValid =
    Number.isFinite(parsedWeekday) &&
    parsedWeekday > 0 &&
    Number.isFinite(parsedWeekend) &&
    parsedWeekend > 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeFlat) return;

    setError(null);
    setSuccessMsg(null);

    const weekdayVal = parseCurrencyInput(weekdayInput);
    const weekendVal = parseCurrencyInput(weekendInput);

    if (!Number.isFinite(weekdayVal) || weekdayVal <= 0) {
      setError(
        "Informe um valor válido maior que zero para os dias úteis (segunda à sexta).",
      );
      return;
    }

    if (!Number.isFinite(weekendVal) || weekendVal <= 0) {
      setError(
        "Informe um valor válido maior que zero para os dias não úteis (final de semana).",
      );
      return;
    }

    setIsSaving(true);
    try {
      const flatsService = getBrowserFlatsService();
      const result = await flatsService.updateBasePrices(activeFlat.id, {
        weekdayPrice: weekdayVal,
        weekendPrice: weekendVal,
      });

      if (!result.ok || !result.flat) {
        if (result.schemaMissing) {
          setSchemaMissing(true);
        }
        setError(result.error || "Não foi possível atualizar o preço base.");
        return;
      }

      setSchemaMissing(false);
      onUpdated(result.flat);
      setSuccessMsg(
        `Preço base do "${activeFlat.titulo}" atualizado com sucesso! Dias úteis: ${formatCurrency(
          weekdayVal,
        )} • Final de semana: ${formatCurrency(weekendVal)}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar preço base.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleCopySql() {
    navigator.clipboard.writeText(BASE_PRICE_MIGRATION_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-base-price-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs transition-opacity"
      />

      {/* Modal Card */}
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              <SparklesIcon className="size-5" />
            </div>
            <div>
              <h3
                id="modal-base-price-title"
                className="text-xl font-bold text-stone-900 dark:text-stone-50"
              >
                Alterar Preço Base
              </h3>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                Defina individualmente o valor padrão de cada flat para dias úteis e finais de semana.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-xl p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200"
          >
            ✕
          </button>
        </div>

        {/* Seletor Individual de Flat */}
        {flats.length > 1 && (
          <div className="mt-5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Escolha o Flat para configurar
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {flats.map((f) => {
                const isSelected = f.id === activeFlat.id;
                const prices = getFlatBasePrices(f);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFlatId(f.id)}
                    className={`flex flex-col items-start rounded-2xl border px-3.5 py-2 text-left transition ${
                      isSelected
                        ? "border-amber-500 bg-amber-50/90 ring-2 ring-amber-500/30 dark:border-amber-400 dark:bg-amber-950/40"
                        : "border-stone-200 bg-stone-50/70 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-950/50 dark:hover:bg-stone-800"
                    }`}
                  >
                    <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {f.titulo}
                    </span>
                    <span className="mt-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                      Úteis: {formatCurrency(prices.weekdayPrice)} • Fim de sem.:{" "}
                      {formatCurrency(prices.weekendPrice)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4">
            <Alert variant="error">{error}</Alert>
          </div>
        )}

        {schemaMissing && (
          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">
                Comando SQL para ativar a coluna de fim de semana no Supabase:
              </span>
              <Button
                type="button"
                variant="outline"
                onClick={handleCopySql}
                leftIcon={
                  copiedSql ? (
                    <CheckIcon className="size-3.5" />
                  ) : (
                    <CopyIcon className="size-3.5" />
                  )
                }
                className="h-8 px-2.5 text-xs"
              >
                {copiedSql ? "Copiado!" : "Copiar SQL"}
              </Button>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-stone-950 p-3 font-mono text-[11px] text-amber-300 select-all">
              {BASE_PRICE_MIGRATION_SQL}
            </pre>
          </div>
        )}

        {successMsg && (
          <div className="mt-4">
            <Alert variant="success">{successMsg}</Alert>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Dias Úteis (Segunda à Sexta) */}
            <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-stone-50/70 p-4 dark:border-stone-800 dark:bg-stone-950/50">
              <div>
                <span className="inline-block rounded-full bg-stone-200/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                  Segunda à Sexta
                </span>
                <label
                  htmlFor="base-weekday-price"
                  className="mt-2 block text-sm font-bold text-stone-900 dark:text-stone-100"
                >
                  Dias Úteis
                </label>
                <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                  Diária padrão de segunda, terça, quarta, quinta e sexta-feira.
                </p>
              </div>

              <div className="relative mt-3">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-stone-400">
                  R$
                </span>
                <input
                  id="base-weekday-price"
                  type="text"
                  inputMode="decimal"
                  value={weekdayInput}
                  onChange={(e) => setWeekdayInput(e.target.value)}
                  placeholder="Ex: 350,00"
                  required
                  className="h-11 w-full rounded-xl border border-stone-300 bg-white pl-10 pr-3 text-base font-bold text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-50"
                />
              </div>
            </div>

            {/* Dias Não Úteis (Final de Semana: Sábado e Domingo) */}
            <div className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
              <div>
                <span className="inline-block rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-950 dark:bg-amber-900/60 dark:text-amber-200">
                  Sábado e Domingo
                </span>
                <label
                  htmlFor="base-weekend-price"
                  className="mt-2 block text-sm font-bold text-stone-900 dark:text-stone-100"
                >
                  Dias Não Úteis (Final de Semana)
                </label>
                <p className="mt-0.5 text-[11px] text-stone-600 dark:text-stone-400">
                  Diária padrão aplicada automaticamente aos sábados e domingos.
                </p>
              </div>

              <div className="relative mt-3">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-amber-600 dark:text-amber-400">
                  R$
                </span>
                <input
                  id="base-weekend-price"
                  type="text"
                  inputMode="decimal"
                  value={weekendInput}
                  onChange={(e) => setWeekendInput(e.target.value)}
                  placeholder="Ex: 500,00"
                  required
                  className="h-11 w-full rounded-xl border border-amber-300 bg-white pl-10 pr-3 text-base font-bold text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none dark:border-amber-800 dark:bg-stone-900 dark:text-stone-50"
                />
              </div>
            </div>
          </div>

          {/* Resumo Simulado */}
          {previewValid && (
            <div className="rounded-2xl border border-stone-200/80 bg-stone-50 p-3.5 text-xs text-stone-600 dark:border-stone-800 dark:bg-stone-950/60 dark:text-stone-400">
              <p className="font-semibold text-stone-800 dark:text-stone-200">
                Resumo para {activeFlat.titulo}:
              </p>
              <p className="mt-1">
                • <strong>Seg a Sex:</strong> {formatCurrency(parsedWeekday)} / noite
                {"  "}•{"  "}
                <strong>Sáb e Dom:</strong> {formatCurrency(parsedWeekend)} / noite
              </p>
              <p className="mt-1 text-[11px] text-stone-500">
                Obs.: Datas com tarifa especial cadastrada individualmente no calendário continuam tendo prioridade sobre o preço base.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-stone-100 pt-4 dark:border-stone-800">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={onClose}
            >
              Fechar
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              Salvar Preço Base ({activeFlat.titulo})
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
