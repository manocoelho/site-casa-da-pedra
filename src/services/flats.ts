import {
  createSupabaseBrowserClient,
  type TypedSupabaseClient,
} from "@/lib/supabase/client";
import type { Flat, FlatInsert, FlatPhoto, FlatUpdate, FlatWithPhotos } from "@/types/entities";

export const FLATS_CACHE_TAG = "flats";

const FLAT_WITH_PHOTOS = "*, flat_photos(*)" as const;

/**
 * Serviço de flats e fotos no banco de dados.
 * Recebe o cliente Supabase por injeção para funcionar em Server e Client Components.
 */
export function createFlatsService(supabase: TypedSupabaseClient) {
  return {
    /**
     * Lista flats com suas respectivas fotos ordenadas.
     */
    async listWithPhotos({ limit }: { limit?: number } = {}): Promise<FlatWithPhotos[]> {
      let query = supabase
        .from("flats")
        .select(FLAT_WITH_PHOTOS)
        .order("created_at", { ascending: true })
        .order("created_at", { referencedTable: "flat_photos", ascending: true });

      if (limit) query = query.limit(limit);

      const { data, error } = await query;
      if (error) throw new Error(`Falha ao listar flats: ${error.message}`);
      return data ?? [];
    },

    /**
     * Busca um flat específico com suas fotos pelo ID.
     */
    async getById(id: string): Promise<FlatWithPhotos | null> {
      const { data, error } = await supabase
        .from("flats")
        .select(FLAT_WITH_PHOTOS)
        .eq("id", id)
        .order("created_at", { referencedTable: "flat_photos", ascending: true })
        .maybeSingle();

      if (error) {
        console.error(`[flats] getById ${id}:`, error.message);
        return null;
      }
      return data;
    },

    /**
     * Atualiza dados de um flat (título, descrição, preço dias úteis, preço fim de semana, max_hospedes).
     */
    async update(id: string, values: Partial<FlatUpdate>): Promise<Flat | null> {
      let { data, error } = await supabase
        .from("flats")
        .update(values)
        .eq("id", id)
        .select("*")
        .single();

      // Fallback caso colunas opcionais (preco_fim_de_semana / comodidades) ainda não existam no banco
      if (
        error &&
        ("preco_fim_de_semana" in values || "comodidades" in values) &&
        (error.code === "PGRST204" ||
          error.code === "42703" ||
          error.message?.includes("preco_fim_de_semana") ||
          error.message?.includes("comodidades"))
      ) {
        const {
          preco_fim_de_semana: _omitWeekend,
          comodidades: _omitAmenities,
          ...restValues
        } = values;
        const retry = await supabase
          .from("flats")
          .update(restValues)
          .eq("id", id)
          .select("*")
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        console.error(`[flats] update ${id}:`, error.message);
        throw new Error(`Falha ao atualizar flat: ${error.message}`);
      }
      return data;
    },

    /**
     * Atualiza especificamente o preço base individual de um flat dividido entre
     * dias úteis (segunda à sexta) e dias não úteis / final de semana (sábado e domingo).
     */
    async updateBasePrices(
      flatId: string,
      prices: { weekdayPrice: number; weekendPrice: number },
    ): Promise<{
      ok: boolean;
      flat?: Flat;
      schemaMissing?: boolean;
      error?: string;
    }> {
      if (typeof window !== "undefined") {
        try {
          const response = await fetch("/api/admin/flats/base-price", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              flatId,
              weekdayPrice: prices.weekdayPrice,
              weekendPrice: prices.weekendPrice,
            }),
          });
          const result = (await response.json()) as {
            ok?: boolean;
            flat?: Flat;
            schemaMissing?: boolean;
            error?: string;
          };
          return {
            ok: Boolean(response.ok && result.ok),
            flat: result.flat,
            schemaMissing: result.schemaMissing,
            error: result.error,
          };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Erro de conexão ao salvar preço base.",
          };
        }
      }

      const updated = await this.update(flatId, {
        preco_diaria: prices.weekdayPrice,
        preco_fim_de_semana: prices.weekendPrice,
      });
      return updated
        ? { ok: true, flat: updated }
        : { ok: false, error: "Não foi possível atualizar o preço base." };
    },

    /**
     * Atualiza a lista de comodidades inclusas de um flat específico.
     */
    async updateAmenities(
      flatId: string,
      amenities: string[],
    ): Promise<{
      ok: boolean;
      flat?: Flat;
      schemaMissing?: boolean;
      error?: string;
    }> {
      if (typeof window !== "undefined") {
        try {
          const response = await fetch("/api/admin/flats/amenities", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ flatId, amenities }),
          });
          const result = (await response.json()) as {
            ok?: boolean;
            flat?: Flat;
            schemaMissing?: boolean;
            error?: string;
          };
          return {
            ok: Boolean(response.ok && result.ok),
            flat: result.flat,
            schemaMissing: result.schemaMissing,
            error: result.error,
          };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Erro de conexão ao salvar comodidades.",
          };
        }
      }

      const updated = await this.update(flatId, { comodidades: amenities });
      return updated
        ? { ok: true, flat: updated }
        : { ok: false, error: "Não foi possível atualizar as comodidades." };
    },

    /**
     * Cadastra um novo flat no banco de dados.
     */
    async create(values: FlatInsert): Promise<Flat> {
      let { data, error } = await supabase
        .from("flats")
        .insert(values)
        .select("*")
        .single();

      // Fallback caso colunas opcionais (preco_fim_de_semana / comodidades) ainda não existam no banco
      if (
        error &&
        ("preco_fim_de_semana" in values || "comodidades" in values) &&
        (error.code === "PGRST204" ||
          error.code === "42703" ||
          error.message?.includes("preco_fim_de_semana") ||
          error.message?.includes("comodidades"))
      ) {
        const {
          preco_fim_de_semana: _omitWeekend,
          comodidades: _omitAmenities,
          ...restValues
        } = values;
        const retry = await supabase
          .from("flats")
          .insert(restValues)
          .select("*")
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error || !data) {
        console.error("[flats] create:", error?.message);
        throw new Error(`Falha ao cadastrar flat: ${error?.message || "Erro desconhecido"}`);
      }
      return data;
    },

    /**
     * Remove um flat e suas fotos associadas.
     */
    async delete(id: string): Promise<boolean> {
      const { error } = await supabase
        .from("flats")
        .delete()
        .eq("id", id);

      if (error) {
        console.error(`[flats] delete ${id}:`, error.message);
        throw new Error(`Falha ao excluir flat: ${error.message}`);
      }
      return true;
    },

    /**
     * Registra uma nova foto diretamente na tabela flat_photos.
     */
    async addPhoto(flatId: string, url_imagem: string): Promise<FlatPhoto> {
      const { data, error } = await supabase
        .from("flat_photos")
        .insert({
          flat_id: flatId,
          url_imagem,
        })
        .select("*")
        .single();

      if (error) {
        throw new Error(`Falha ao registrar foto no banco: ${error.message}`);
      }
      return data;
    },

    /**
     * Remove uma foto da tabela flat_photos.
     */
    async deletePhoto(photoId: string): Promise<boolean> {
      const { error } = await supabase
        .from("flat_photos")
        .delete()
        .eq("id", photoId);

      if (error) {
        console.error(`[flats] deletePhoto ${photoId}:`, error.message);
        throw new Error(`Falha ao excluir foto: ${error.message}`);
      }
      return true;
    },

    /**
     * Define uma foto cadastrada como capa do flat (move para a primeira posição na ordenação).
     */
    async setCoverPhoto(photoId: string, currentPhotos: FlatPhoto[]): Promise<FlatPhoto> {
      const timestamps = currentPhotos
        .map((p) => new Date(p.created_at).getTime())
        .filter((t) => Number.isFinite(t));

      const minTime = timestamps.length > 0 ? Math.min(...timestamps) : Date.now();
      const newCreatedAt = new Date(minTime - 1000).toISOString();

      const { data, error } = await supabase
        .from("flat_photos")
        .update({ created_at: newCreatedAt })
        .eq("id", photoId)
        .select("*")
        .single();

      if (error || !data) {
        console.error(`[flats] setCoverPhoto ${photoId}:`, error?.message);
        throw new Error(
          `Falha ao definir foto como capa: ${error?.message || "Erro desconhecido"}`,
        );
      }

      return data;
    },
  };
}

export type FlatsService = ReturnType<typeof createFlatsService>;

let browserFlatsService: FlatsService | null = null;

export function getBrowserFlatsService(): FlatsService {
  browserFlatsService ??= createFlatsService(createSupabaseBrowserClient());
  return browserFlatsService;
}
