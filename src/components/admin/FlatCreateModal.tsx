"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { PlusIcon } from "@/components/ui/icons";
import { getBrowserFlatsService } from "@/services/flats";
import {
  DEFAULT_FLAT_AMENITIES,
  SUGGESTED_AMENITIES,
} from "@/lib/amenities";
import { parseCurrencyInput } from "@/lib/pricing";
import { revalidateFlatsCache } from "@/app/admin/actions";
import type { FlatWithPhotos } from "@/types/entities";

interface FlatCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newFlat: FlatWithPhotos) => void;
}

export function FlatCreateModal({
  isOpen,
  onClose,
  onCreated,
}: FlatCreateModalProps) {
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [weekdayInput, setWeekdayInput] = useState("450,00");
  const [weekendInput, setWeekendInput] = useState("550,00");
  const [maxHospedes, setMaxHospedes] = useState("4");
  const [amenities, setAmenities] = useState<string[]>([
    ...DEFAULT_FLAT_AMENITIES,
  ]);
  const [newAmenity, setNewAmenity] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const preco = parseCurrencyInput(weekdayInput);
    const precoFds = parseCurrencyInput(weekendInput);
    const hospedes = parseInt(maxHospedes, 10);

    if (!titulo.trim()) {
      setError("O título do flat é obrigatório.");
      return;
    }
    if (!Number.isFinite(preco) || preco <= 0) {
      setError("Informe um preço válido para dias úteis (segunda à sexta).");
      return;
    }
    if (!Number.isFinite(precoFds) || precoFds <= 0) {
      setError("Informe um preço válido para dias não úteis (final de semana).");
      return;
    }
    if (isNaN(hospedes) || hospedes <= 0) {
      setError("Informe a capacidade máxima de hóspedes (mínimo 1).");
      return;
    }

    setIsSubmitting(true);
    try {
      const flatsService = getBrowserFlatsService();
      const created = await flatsService.create({
        titulo: titulo.trim(),
        descricao: descricao.trim(),
        preco_diaria: preco,
        preco_fim_de_semana: precoFds,
        comodidades: amenities,
        max_hospedes: hospedes,
      });

      if (!created) {
        throw new Error("Não foi possível cadastrar o flat.");
      }

      await revalidateFlatsCache();

      const createdWithPhotos: FlatWithPhotos = {
        ...created,
        flat_photos: [],
      };

      onCreated(createdWithPhotos);
      setTitulo("");
      setDescricao("");
      setWeekdayInput("450,00");
      setWeekendInput("550,00");
      setMaxHospedes("4");
      setAmenities([...DEFAULT_FLAT_AMENITIES]);
      setNewAmenity("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao cadastrar flat.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-create-title"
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
              id="modal-create-title"
              className="text-xl font-bold text-stone-900 dark:text-stone-50"
            >
              Cadastrar novo flat
            </h3>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              Adicione uma nova acomodação com preço base (dias úteis e final de semana) e comodidades inclusas.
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

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <TextField
                label="Título do flat"
                name="titulo"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Flat C - Vista Jardim"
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
              htmlFor="flat-create-descricao"
              className="text-sm font-medium text-stone-700 dark:text-stone-300"
            >
              Descrição
            </label>
            <textarea
              id="flat-create-descricao"
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white p-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
              placeholder="Descreva a estrutura, comodidades e diferenciais deste flat..."
            />
          </div>

          {/* Preço Base (Dias Úteis vs Final de Semana) */}
          <div className="border-t border-stone-100 pt-5 dark:border-stone-800">
            <h4 className="text-sm font-bold text-stone-900 dark:text-stone-50">
              Preço Base da Diária
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 dark:border-stone-800 dark:bg-stone-950/50">
                <label
                  htmlFor="create-weekday-price"
                  className="block text-xs font-bold text-stone-800 dark:text-stone-200"
                >
                  Dias Úteis (Segunda à Sexta)
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-bold text-stone-400">
                    R$
                  </span>
                  <input
                    id="create-weekday-price"
                    type="text"
                    inputMode="decimal"
                    value={weekdayInput}
                    onChange={(e) => setWeekdayInput(e.target.value)}
                    required
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 text-sm font-bold text-stone-900 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-50"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/20">
                <label
                  htmlFor="create-weekend-price"
                  className="block text-xs font-bold text-amber-950 dark:text-amber-200"
                >
                  Dias Não Úteis — Final de Semana (Sáb/Dom)
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-bold text-amber-600 dark:text-amber-400">
                    R$
                  </span>
                  <input
                    id="create-weekend-price"
                    type="text"
                    inputMode="decimal"
                    value={weekendInput}
                    onChange={(e) => setWeekendInput(e.target.value)}
                    required
                    className="h-10 w-full rounded-xl border border-amber-300 bg-white pl-9 pr-3 text-sm font-bold text-stone-900 focus:border-amber-500 focus:outline-none dark:border-amber-800 dark:bg-stone-900 dark:text-stone-50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Comodidades Inclusas */}
          <div className="border-t border-stone-100 pt-5 dark:border-stone-800">
            <h4 className="text-sm font-bold text-stone-900 dark:text-stone-50">
              Comodidades inclusas ({amenities.length})
            </h4>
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
                placeholder="Digite uma comodidade..."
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
                      className="rounded-md px-1.5 py-0.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            {availableSuggestions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {availableSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => handleAddAmenity(suggestion)}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] text-stone-600 transition hover:border-amber-400 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400"
                  >
                    <span>+</span>
                    <span>{suggestion}</span>
                  </button>
                ))}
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
              Cadastrar flat
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
