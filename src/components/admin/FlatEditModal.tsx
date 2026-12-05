"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { CheckIcon, CopyIcon, PlusIcon } from "@/components/ui/icons";
import {
  DEFAULT_FLAT_AMENITIES,
  getFlatAmenities,
  SUGGESTED_AMENITIES,
} from "@/lib/amenities";
import { getFlatBasePrices, parseCurrencyInput } from "@/lib/pricing";
import type { Flat, FlatWithPhotos } from "@/types/entities";

interface FlatEditModalProps {
  flat: FlatWithPhotos;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updatedFlat: Flat) => void;
}

const COMBINED_MIGRATION_SQL = `alter table public.flats
  add column if not exists preco_fim_de_semana numeric(10, 2) check (preco_fim_de_semana >= 0),
  add column if not exists comodidades text[] default array[
    'Wi-Fi de alta velocidade',
    'Cozinha equipada',
    'Ar-condicionado',
    'Estacionamento gratuito',
    'Chuveiro com aquecimento',
    'Vista para as serras'
  ]::text[];

update public.flats
set
  preco_fim_de_semana = coalesce(preco_fim_de_semana, preco_diaria),
  comodidades = coalesce(comodidades, array[
    'Wi-Fi de alta velocidade',
    'Cozinha equipada',
    'Ar-condicionado',
    'Estacionamento gratuito',
    'Chuveiro com aquecimento',
    'Vista para as serras'
  ]::text[]);`;

export function FlatEditModal({
  flat,
  isOpen,
  onClose,
  onUpdated,
}: FlatEditModalProps) {
  const [titulo, setTitulo] = useState(flat.titulo);
  const [descricao, setDescricao] = useState(flat.descricao);
  const [maxHospedes, setMaxHospedes] = useState(String(flat.max_hospedes));
  const [weekdayInput, setWeekdayInput] = useState("");
  const [weekendInput, setWeekendInput] = useState("");
  const [amenities, setAmenities] = useState<string[]>([]);
  const [newAmenity, setNewAmenity] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const prices = getFlatBasePrices(flat);
    setTitulo(flat.titulo);
    setDescricao(flat.descricao);
    setMaxHospedes(String(flat.max_hospedes));
    setWeekdayInput(prices.weekdayPrice.toFixed(2).replace(".", ","));
    setWeekendInput(prices.weekendPrice.toFixed(2).replace(".", ","));
    setAmenities(getFlatAmenities(flat));
    setNewAmenity("");
    setError(null);
    setSchemaMissing(false);
  }, [flat, isOpen]);

  if (!isOpen) return null;

  const availableSuggestions = SUGGESTED_AMENITIES.filter(
    (s) => !amenities.some((a) => a.toLowerCase() === s.toLowerCase()),
  );

  function handleAddAmenity(textToAdd?: string) {
    const value = (textToAdd ?? newAmenity).trim();
    if (!value) return;
    if (amenities.some((item) => item.toLowerCase() === value.toLowerCase())) {
      return;
    }
    setAmenities((prev) => [...prev, value]);
    if (textToAdd === undefined) {
      setNewAmenity("");
    }
  }

  function handleRemoveAmenity(index: number) {
    setAmenities((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleCopySql() {
    navigator.clipboard.writeText(COMBINED_MIGRATION_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const weekdayPrice = parseCurrencyInput(weekdayInput);
    const weekendPrice = parseCurrencyInput(weekendInput);
    const hospedes = parseInt(maxHospedes, 10);

    if (!titulo.trim()) {
      setError("O título do flat é obrigatório.");
      return;
    }
    if (!Number.isFinite(weekdayPrice) || weekdayPrice <= 0) {
      setError("Informe um preço base válido para dias úteis (segunda à sexta).");
      return;
    }
    if (!Number.isFinite(weekendPrice) || weekendPrice <= 0) {
      setError("Informe um preço base válido para dias não úteis (final de semana).");
      return;
    }
    if (isNaN(hospedes) || hospedes <= 0) {
      setError("Informe a capacidade máxima de hóspedes (mínimo 1).");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/admin/flats/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flatId: flat.id,
          titulo: titulo.trim(),
          descricao: descricao.trim(),
          maxHospedes: hospedes,
          weekdayPrice,
          weekendPrice,
          amenities,
        }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        flat?: Flat;
        schemaMissing?: boolean;
        error?: string;
      };

      if (!response.ok || !result.ok || !result.flat) {
        if (result.schemaMissing) {
          setSchemaMissing(true);
        }
        setError(result.error || "Não foi possível salvar as alterações.");
        return;
      }

      onUpdated(result.flat);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar alterações.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs transition-opacity"
      />

      {/* Modal card */}
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="modal-title"
              className="text-xl font-bold text-stone-900 dark:text-stone-50"
            >
              Editar informações — {flat.titulo}
            </h3>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              Altere título, descrição, capacidade, preço base (dias úteis e final de semana) e comodidades inclusas.
            </p>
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

        {error && (
          <div className="mt-4">
            <Alert variant="error">{error}</Alert>
          </div>
        )}

        {schemaMissing && (
          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">
                Execute uma única vez no SQL Editor do Supabase:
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
              {COMBINED_MIGRATION_SQL}
            </pre>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-6">
          {/* 1. Dados Gerais */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <TextField
                label="Título do flat"
                name="titulo"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
              />
            </div>
            <TextField
              label="Máx. de hóspedes"
              name="max_hospedes"
              type="number"
              min="1"
              value={maxHospedes}
              onChange={(e) => setMaxHospedes(e.target.value)}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="flat-descricao"
              className="text-sm font-medium text-stone-700 dark:text-stone-300"
            >
              Descrição
            </label>
            <textarea
              id="flat-descricao"
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white p-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
              placeholder="Descreva o flat e seus diferenciais..."
            />
          </div>

          {/* 2. Alterar Preço Base (Dias Úteis vs Final de Semana) */}
          <div className="border-t border-stone-100 pt-5 dark:border-stone-800">
            <h4 className="text-sm font-bold text-stone-900 dark:text-stone-50">
              Preço Base da Diária
            </h4>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Defina o valor base para dias úteis (segunda à sexta) e dias não úteis (sábado e domingo).
            </p>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 dark:border-stone-800 dark:bg-stone-950/50">
                <label
                  htmlFor="edit-weekday-price"
                  className="block text-xs font-bold text-stone-800 dark:text-stone-200"
                >
                  Dias Úteis (Segunda à Sexta)
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-bold text-stone-400">
                    R$
                  </span>
                  <input
                    id="edit-weekday-price"
                    type="text"
                    inputMode="decimal"
                    value={weekdayInput}
                    onChange={(e) => setWeekdayInput(e.target.value)}
                    placeholder="Ex: 270,00"
                    required
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 text-sm font-bold text-stone-900 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-50"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/20">
                <label
                  htmlFor="edit-weekend-price"
                  className="block text-xs font-bold text-amber-950 dark:text-amber-200"
                >
                  Dias Não Úteis — Final de Semana (Sáb/Dom)
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-bold text-amber-600 dark:text-amber-400">
                    R$
                  </span>
                  <input
                    id="edit-weekend-price"
                    type="text"
                    inputMode="decimal"
                    value={weekendInput}
                    onChange={(e) => setWeekendInput(e.target.value)}
                    placeholder="Ex: 350,00"
                    required
                    className="h-10 w-full rounded-xl border border-amber-300 bg-white pl-9 pr-3 text-sm font-bold text-stone-900 focus:border-amber-500 focus:outline-none dark:border-amber-800 dark:bg-stone-900 dark:text-stone-50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. Comodidades Inclusas */}
          <div className="border-t border-stone-100 pt-5 dark:border-stone-800">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-stone-900 dark:text-stone-50">
                  Comodidades inclusas ({amenities.length})
                </h4>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                  Adicione ou remova os itens exibidos na página deste flat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAmenities([...DEFAULT_FLAT_AMENITIES])}
                className="text-xs font-medium text-amber-700 hover:underline dark:text-amber-400"
              >
                Restaurar padrão
              </button>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={newAmenity}
                onChange={(e) => setNewAmenity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddAmenity();
                  }
                }}
                placeholder="Digite uma comodidade (ex.: Frigobar, Smart TV...)"
                className="h-10 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
              />
              <Button
                type="button"
                variant="outline"
                leftIcon={<PlusIcon className="size-3.5" />}
                onClick={() => handleAddAmenity()}
                className="shrink-0 text-xs"
              >
                Adicionar
              </Button>
            </div>

            {amenities.length > 0 && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {amenities.map((item, idx) => (
                  <div
                    key={`${item}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-800 dark:border-stone-800 dark:bg-stone-950/60 dark:text-stone-200"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        ✓
                      </span>
                      <span className="truncate">{item}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveAmenity(idx)}
                      title={`Remover "${item}"`}
                      className="rounded-md px-1.5 py-0.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            {availableSuggestions.length > 0 && (
              <div className="mt-3">
                <span className="block text-[11px] font-medium text-stone-500 dark:text-stone-400">
                  Sugestões rápidas:
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {availableSuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => handleAddAmenity(suggestion)}
                      className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] text-stone-600 transition hover:border-amber-400 hover:bg-amber-50 hover:text-stone-900 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400 dark:hover:border-amber-600 dark:hover:text-stone-100"
                    >
                      <span>+</span>
                      <span>{suggestion}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-stone-100 pt-4 dark:border-stone-800">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
            >
              Salvar alterações
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
