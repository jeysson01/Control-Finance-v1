import { NextResponse } from "next/server";
import { analizarComprobante } from "@/lib/gemini-comprobante";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TIPOS = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Inicia sesión para analizar comprobantes." }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("comprobante");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Envía una imagen en el campo comprobante." }, { status: 400 });
  }
  const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (!TIPOS.has(mime)) {
    return NextResponse.json({ error: "Formato no permitido. Usa JPG, PNG o WEBP." }, { status: 400 });
  }
  if (file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "La imagen supera 8 MB." }, { status: 400 });
  }

  try {
    const data = await analizarComprobante(Buffer.from(await file.arrayBuffer()), mime);
    return NextResponse.json(data);
  } catch (error) {
    const estado = typeof error === "object" && error && "status" in error ? Number(error.status) : 500;
    let mensaje = error instanceof Error ? error.message : "No se pudo analizar el comprobante.";
    if (estado === 429) mensaje = "Límite gratuito de Gemini alcanzado. Intenta en un minuto.";
    if (estado === 402) mensaje = "La clave de Gemini no tiene créditos. Usa una clave de un proyecto gratuito.";
    console.error("Error Gemini:", mensaje);
    return NextResponse.json({ error: mensaje }, { status: estado === 429 || estado === 402 ? estado : 500 });
  }
}
