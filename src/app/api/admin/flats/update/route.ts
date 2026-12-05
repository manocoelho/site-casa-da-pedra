import { NextResponse } from "next/server";
import { revalidatePath, updateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { FLATS_CACHE_TAG } from "@/services/flats";

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { ok: false, error: "Você precisa estar autenticado." },
        { status: 401 },
      );
    }

    const adminSupabase = createSupabaseAdminClient();

    const { data: callerProfile } = await adminSupabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (callerProfile?.role !== "admin") {
      return NextResponse.json(
        {
          ok: false,
          error: "Apenas administradores podem editar informações dos flats.",
        },
        { status: 403 },
      );
    }

    const body = (await request.json()) as {
      flatId?: string;
      onlyBasePrices?: boolean;
      titulo?: string;
      descricao?: string;
      maxHospedes?: number;
      weekdayPrice?: number;
      weekendPrice?: number;
      amenities?: unknown;
    };

    const flatId = body.flatId?.trim();
    const onlyBasePrices = Boolean(body.onlyBasePrices);
    const titulo = body.titulo?.trim();
    const descricao = (body.descricao ?? "").trim();
    const maxHospedes = Number(body.maxHospedes);
    const weekdayPrice = Number(body.weekdayPrice);
    const weekendPrice = Number(body.weekendPrice);

    if (!flatId) {
      return NextResponse.json(
        { ok: false, error: "Selecione um flat válido." },
        { status: 400 },
      );
    }

    if (!onlyBasePrices && !titulo) {
      return NextResponse.json(
        { ok: false, error: "O título do flat é obrigatório." },
        { status: 400 },
      );
    }

    if (!onlyBasePrices && (!Number.isInteger(maxHospedes) || maxHospedes < 1)) {
      return NextResponse.json(
        { ok: false, error: "Informe a capacidade máxima de hóspedes (mínimo 1)." },
        { status: 400 },
      );
    }

    if (!Number.isFinite(weekdayPrice) || weekdayPrice <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Informe um valor válido maior que zero para dias úteis (segunda à sexta).",
        },
        { status: 400 },
      );
    }

    if (!Number.isFinite(weekendPrice) || weekendPrice <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Informe um valor válido maior que zero para dias não úteis (final de semana).",
        },
        { status: 400 },
      );
    }

    const normalizedWeekday = Math.round(weekdayPrice * 100) / 100;
    const normalizedWeekend = Math.round(weekendPrice * 100) / 100;
    const normalizedAmenities = Array.isArray(body.amenities)
      ? Array.from(
          new Set(
            body.amenities
              .filter((item): item is string => typeof item === "string")
              .map((item) => item.trim())
              .filter((item) => item.length > 0 && item.length <= 120),
          ),
        )
      : undefined;

    const fullPayload = onlyBasePrices
      ? {
          preco_diaria: normalizedWeekday,
          preco_fim_de_semana: normalizedWeekend,
        }
      : {
          titulo: titulo!,
          descricao,
          max_hospedes: maxHospedes,
          preco_diaria: normalizedWeekday,
          preco_fim_de_semana: normalizedWeekend,
          ...(normalizedAmenities !== undefined
            ? { comodidades: normalizedAmenities }
            : {}),
        };

    const { data: updated, error: updateError } = await adminSupabase
      .from("flats")
      .update(fullPayload)
      .eq("id", flatId)
      .select("*")
      .single();

    if (updateError) {
      const isMissingNewColumns =
        updateError.code === "PGRST204" ||
        updateError.code === "42703" ||
        updateError.message?.includes("preco_fim_de_semana") ||
        updateError.message?.includes("comodidades");

      if (isMissingNewColumns) {
        // Salva os campos básicos que já existem e avisa sobre a migração das novas colunas
        await adminSupabase
          .from("flats")
          .update(
            onlyBasePrices
              ? { preco_diaria: normalizedWeekday }
              : {
                  titulo: titulo!,
                  descricao,
                  max_hospedes: maxHospedes,
                  preco_diaria: normalizedWeekday,
                },
          )
          .eq("id", flatId);

        try {
          updateTag(FLATS_CACHE_TAG);
          revalidatePath("/");
          revalidatePath("/admin");
          revalidatePath(`/flats/${flatId}`);
        } catch {
          // Ignora falha de revalidação
        }

        return NextResponse.json(
          {
            ok: false,
            schemaMissing: true,
            error:
              "Título, descrição e diária de dias úteis foram salvos! Para ativar o preço de final de semana e as comodidades personalizadas no banco, execute o comando SQL abaixo uma única vez no SQL Editor do Supabase.",
          },
          { status: 400 },
        );
      }

      return NextResponse.json(
        {
          ok: false,
          error: `Falha ao atualizar flat: ${updateError.message}`,
        },
        { status: 500 },
      );
    }

    try {
      updateTag(FLATS_CACHE_TAG);
      revalidatePath("/");
      revalidatePath("/admin");
      revalidatePath(`/flats/${flatId}`);
    } catch {
      // Ignora erro de revalidação
    }

    return NextResponse.json({
      ok: true,
      flat: updated,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao salvar informações do flat.",
      },
      { status: 500 },
    );
  }
}
