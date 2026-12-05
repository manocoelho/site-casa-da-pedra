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
          error: "Apenas administradores podem alterar as comodidades dos flats.",
        },
        { status: 403 },
      );
    }

    const body = (await request.json()) as {
      flatId?: string;
      amenities?: unknown;
    };

    const flatId = body.flatId?.trim();
    if (!flatId || !Array.isArray(body.amenities)) {
      return NextResponse.json(
        { ok: false, error: "Dados inválidos para salvar as comodidades." },
        { status: 400 },
      );
    }

    const normalizedAmenities = Array.from(
      new Set(
        body.amenities
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter((item) => item.length > 0 && item.length <= 120),
      ),
    );

    const { data: updated, error: updateError } = await adminSupabase
      .from("flats")
      .update({ comodidades: normalizedAmenities })
      .eq("id", flatId)
      .select("*")
      .single();

    if (updateError) {
      const isMissingColumn =
        updateError.code === "PGRST204" ||
        updateError.code === "42703" ||
        updateError.message?.includes("comodidades");

      if (isMissingColumn) {
        return NextResponse.json(
          {
            ok: false,
            schemaMissing: true,
            error:
              "Para salvar comodidades personalizadas, execute o comando SQL abaixo uma única vez no SQL Editor do Supabase.",
          },
          { status: 400 },
        );
      }

      return NextResponse.json(
        {
          ok: false,
          error: `Falha ao atualizar comodidades: ${updateError.message}`,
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
            : "Erro interno ao salvar comodidades.",
      },
      { status: 500 },
    );
  }
}
