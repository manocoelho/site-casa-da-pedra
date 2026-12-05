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
          error: "Apenas administradores podem alterar o preço base dos flats.",
        },
        { status: 403 },
      );
    }

    const body = (await request.json()) as {
      flatId?: string;
      weekdayPrice?: number;
      weekendPrice?: number;
    };

    const flatId = body.flatId?.trim();
    const weekdayPrice = Number(body.weekdayPrice);
    const weekendPrice = Number(body.weekendPrice);

    if (!flatId) {
      return NextResponse.json(
        { ok: false, error: "Selecione um flat válido." },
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

    const { data: updated, error: updateError } = await adminSupabase
      .from("flats")
      .update({
        preco_diaria: normalizedWeekday,
        preco_fim_de_semana: normalizedWeekend,
      })
      .eq("id", flatId)
      .select("*")
      .single();

    if (updateError) {
      const isMissingColumn =
        updateError.code === "PGRST204" ||
        updateError.code === "42703" ||
        updateError.message?.includes("preco_fim_de_semana");

      if (isMissingColumn) {
        // Salva ao menos o preco_diaria e avisa caso os valores sejam diferentes
        const fallbackRes = await adminSupabase
          .from("flats")
          .update({ preco_diaria: normalizedWeekday })
          .eq("id", flatId)
          .select("*")
          .single();

        try {
          updateTag(FLATS_CACHE_TAG);
          revalidatePath("/");
          revalidatePath("/admin");
          revalidatePath(`/flats/${flatId}`);
        } catch {
          // Ignora falha de revalidação em dev
        }

        if (Math.abs(normalizedWeekday - normalizedWeekend) < 0.01 && fallbackRes.data) {
          return NextResponse.json({
            ok: true,
            flat: {
              ...fallbackRes.data,
              preco_fim_de_semana: normalizedWeekend,
            },
          });
        }

        return NextResponse.json(
          {
            ok: false,
            schemaMissing: true,
            error:
              "Para salvar tarifas diferentes entre dias úteis e final de semana, execute o comando SQL abaixo uma única vez no SQL Editor do Supabase.",
          },
          { status: 400 },
        );
      }

      return NextResponse.json(
        {
          ok: false,
          error: `Falha ao atualizar preço base: ${updateError.message}`,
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
            : "Erro interno ao salvar preço base do flat.",
      },
      { status: 500 },
    );
  }
}
