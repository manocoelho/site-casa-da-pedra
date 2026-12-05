import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createFlatsService, FLATS_CACHE_TAG } from "@/services/flats";
import { getBrazilTodayIso, getTodayFlatPrice } from "@/lib/pricing";
import type { FlatWithPhotos } from "@/types/entities";

/**
 * Flats em destaque para a landing page (leitura pública com cache no servidor).
 * Calcula também o preço vigente do dia atual (incluindo tarifas personalizadas de hoje ou fim de semana/dias úteis).
 */
export async function getFeaturedFlats(limit = 2): Promise<FlatWithPhotos[]> {
  "use cache";
  cacheTag(FLATS_CACHE_TAG);

  try {
    const supabase = createSupabasePublicClient();
    const flats = await createFlatsService(supabase).listWithPhotos({ limit });
    const todayIso = getBrazilTodayIso();

    // Consulta tarifas personalizadas cadastradas para a data de hoje
    const todayCustomByFlat = new Map<string, number>();
    if (flats.length > 0) {
      try {
        const untyped = supabase as unknown as {
          from: (table: string) => {
            select: (cols: string) => {
              eq: (
                col: string,
                val: string,
              ) => Promise<{
                data: Array<{ flat_id: string; preco: number }> | null;
              }>;
            };
          };
        };
        const { data: todayRows } = await untyped
          .from("flat_date_prices")
          .select("flat_id, preco")
          .eq("data", todayIso);

        for (const row of todayRows || []) {
          if (row.flat_id && Number.isFinite(Number(row.preco))) {
            todayCustomByFlat.set(row.flat_id, Number(row.preco));
          }
        }
      } catch {
        // Ignora caso tabela flat_date_prices ainda não exista
      }
    }

    const enriched = flats.map((flat) => {
      const customPrice = todayCustomByFlat.get(flat.id);
      const customMap =
        customPrice !== undefined ? { [todayIso]: customPrice } : undefined;
      return {
        ...flat,
        today_price: getTodayFlatPrice(flat, customMap),
      };
    });

    cacheLife("hours");
    return enriched;
  } catch (error) {
    console.error("[flats.server] getFeaturedFlats:", error instanceof Error ? error.message : error);
    cacheLife("minutes");
    return [];
  }
}
