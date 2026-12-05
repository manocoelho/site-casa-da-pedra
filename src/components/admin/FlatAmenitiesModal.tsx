"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CheckIcon, CopyIcon, PlusIcon, SparklesIcon } from "@/components/ui/icons";
import {
  AMENITIES_MIGRATION_SQL,
  DEFAULT_FLAT_AMENITIES,
  getFlatAmenities,
  SUGGESTED_AMENITIES,
} from "@/lib/amenities";
import { getBrowserFlatsService } from "@/services/flats";
import type { Flat, FlatWithPhotos } from "@/types/entities";

interface FlatAmenitiesModalProps {
  flats: FlatWithPhotos[];
  initialFlatId?: string;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updatedFlat: Flat) => void;
}

export function FlatAmenitiesModal({
  flats,
  initialFlatId,
  isOpen,
  onClose,
  onUpdated,
}: FlatAmenitiesModalProps) {
  const [selectedFlatId, setSelectedFlatId] = useState<string>(
    initialFlatId || flats[0]?.id || "",
  );
  const [amenities, setAmenities] = useState<string[]>([]);
  const [newAmenity, setNewAmenity] = useState<string>("");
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

  useEffect(() => {
    if (!isOpen || !activeFlat) return;
    setAmenities(getFlatAmenities(activeFlat));
    setNewAmenity("");
    setError(null);
    setSuccessMsg(null);
  }, [isOpen, activeFlat]);

  if (!isOpen || !activeFlat) return null;

  const availableSuggestions = SUGGESTED_AMENITIES.filter(
    (s) => !amenities.some((a) => a.toLowerCase() === s.toLowerCase()),
  );

  function handleAddAmenity(textToAdd?: string) {
    const value = (textToAdd ?? newAmenity).trim();
    if (!value) return;
    if (amenities.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setError("Esta comodidade já está na lista deste flat.");
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setAmenities((prev) => [...prev, value]);
    if (textToAdd === undefined) {
      setNewAmenity("");
    }
  }

  function handleRemoveAmenity(index: number) {
    setError(null);
    setSuccessMsg(null);
    setAmenities((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleRestoreDefaults() {
    setError(null);
    setSuccessMsg(null);
    setAmenities([...DEFAULT_FLAT_AMENITIES]);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeFlat) return;

    setIsSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const flatsService = getBrowserFlatsService();
      const result = await flatsService.updateAmenities(activeFlat.id, amenities);

      if (!result.ok || !result.flat) {
        if (result.schemaMissing) {
          setSchemaMissing(true);
        }
        setError(
          result.error || "Não foi possível salvar as comodidades inclusas.",
        );
        return;
      }

      setSchemaMissing(false);
      onUpdated(result.flat);
      setSuccessMsg(
        `Comodidades inclusas do "${activeFlat.titulo}" atualizadas com sucesso!`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar comodidades.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleCopySql() {
    navigator.clipboard.writeText(AMENITIES_MIGRATION_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-amenities-title"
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
                id="modal-amenities-title"
                className="text-xl font-bold text-stone-900 dark:text-stone-50"
              >
                Alterar Comodidades Inclusas
              </h3>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                Personalize os itens exibidos na seção &ldquo;Comodidades inclusas&rdquo; de cada flat.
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
              Escolha o Flat
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {flats.map((f) => {
                const isSelected = f.id === activeFlat.id;
                const count = getFlatAmenities(f).length;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFlatId(f.id)}
                    className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
                      isSelected
                        ? "border-amber-500 bg-amber-50/90 text-stone-950 ring-2 ring-amber-500/30 dark:border-amber-400 dark:bg-amber-950/40 dark:text-stone-50"
                        : "border-stone-200 bg-stone-50/70 text-stone-700 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-950/50 dark:text-stone-300 dark:hover:bg-stone-800"
                    }`}
                  >
                    <span>{f.titulo}</span>
                    <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[10px] font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                      {count} itens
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
                Execute no SQL Editor do Supabase para ativar a coluna de comodidades:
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
              {AMENITIES_MIGRATION_SQL}
            </pre>
          </div>
        )}

        {successMsg && (
          <div className="mt-4">
            <Alert variant="success">{successMsg}</Alert>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-5">
          {/* Adicionar nova comodidade */}
          <div>
            <label
              htmlFor="new-amenity-input"
              className="block text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300"
            >
              Adicionar nova comodidade
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="new-amenity-input"
                type="text"
                value={newAmenity}
                onChange={(e) => setNewAmenity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddAmenity();
                  }
                }}
                placeholder="Ex.: Frigobar, Smart TV, Cafeteira..."
                className="h-10 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
              />
              <Button
                type="button"
                variant="outline"
                leftIcon={<PlusIcon className="size-4" />}
                onClick={() => handleAddAmenity()}
                className="shrink-0 text-xs"
              >
                Adicionar
              </Button>
            </div>
          </div>

          {/* Lista atual de comodidades do flat */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                Comodidades ativas ({amenities.length})
              </span>
              <button
                type="button"
                onClick={handleRestoreDefaults}
                className="text-xs font-medium text-amber-700 hover:underline dark:text-amber-400"
              >
                Restaurar padrão
              </button>
            </div>

            {amenities.length === 0 ? (
              <div className="mt-2 rounded-2xl border border-dashed border-stone-200 p-5 text-center text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
                Nenhuma comodidade cadastrada. Adicione itens acima ou clique nas sugestões abaixo.
              </div>
            ) : (
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {amenities.map((item, idx) => (
                  <div
                    key={`${item}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800 dark:border-stone-800 dark:bg-stone-950/60 dark:text-stone-200"
                  >
                    <span className="flex items-center gap-2 truncate">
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
          </div>

          {/* Sugestões rápidas */}
          {availableSuggestions.length > 0 && (
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Sugestões rápidas (clique para incluir)
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {availableSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => handleAddAmenity(suggestion)}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs text-stone-600 transition hover:border-amber-400 hover:bg-amber-50 hover:text-stone-900 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400 dark:hover:border-amber-600 dark:hover:text-stone-100"
                  >
                    <span>+</span>
                    <span>{suggestion}</span>
                  </button>
                ))}
              </div>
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
              Salvar Comodidades ({activeFlat.titulo})
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
