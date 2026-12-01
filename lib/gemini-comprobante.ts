import { GoogleGenAI, Type } from "@google/genai";
import { cargarEnvProyecto } from "@/lib/cargar-env";

cargarEnvProyecto();

export type ComprobanteLeido = {
  banco_o_billetera: string;
  es_comprobante_valido: boolean;
  monto: number;
  moneda: "PEN" | "USD";
  fecha: string;
  hora: string;
  numero_operacion: string;
  titular_destino: string;
  confianza_lectura: "alta" | "media" | "baja";
};

const CAMPOS = [
  "banco_o_billetera",
  "es_comprobante_valido",
  "monto",
  "moneda",
  "fecha",
  "hora",
  "numero_operacion",
  "titular_destino",
  "confianza_lectura",
] as const;

const BANCOS_SOPORTADOS = ["BBVA", "Interbank", "BCP", "Scotiabank", "Banco Falabella", "Mibanco", "Yape", "Plin", "Otro"];

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    banco_o_billetera: { type: Type.STRING, enum: BANCOS_SOPORTADOS },
    es_comprobante_valido: { type: Type.BOOLEAN },
    monto: { type: Type.NUMBER },
    moneda: { type: Type.STRING, enum: ["PEN", "USD"] },
    fecha: { type: Type.STRING, description: "Formato YYYY-MM-DD" },
    hora: { type: Type.STRING, description: "Formato HH:MM:SS (24 horas)" },
    numero_operacion: { type: Type.STRING },
    titular_destino: { type: Type.STRING },
    confianza_lectura: { type: Type.STRING, enum: ["alta", "media", "baja"] },
  },
  required: [...CAMPOS],
  propertyOrdering: [...CAMPOS],
};

const systemInstruction = `
Eres un extractor de datos de comprobantes de pago peruanos. Los comprobantes
pueden venir como captura de pantalla de una app (Yape, Plin, BBVA, BCP,
Interbank, Scotiabank, Banco Falabella, Mibanco) o como captura de un correo
electrónico de notificación bancaria.

IDENTIFICACIÓN DEL BANCO O BILLETERA:
1. Logos y marcas de agua en la parte superior.
2. Si es un correo, el remitente indica el banco emisor.
3. "Yapeaste" es Yape. "Plineaste" o "Pagaste con Plin" es Plin. Usa el emisor del recibo, no el destino del dinero.
4. Un recibo de Claro Pago se atribuye al banco que emite el comprobante, no a Claro Pago.
5. El campo "Entidad" es el banco destino, no el emisor. Usa el logo de la app que generó el recibo.
6. Si no identificas un banco de la lista, usa "Otro".

El valor de banco_o_billetera DEBE ser exactamente uno de: BBVA, Interbank, BCP, Scotiabank, Banco Falabella, Mibanco, Yape, Plin, Otro.

Reglas:
- Si la imagen NO es un comprobante de pago ni una notificación bancaria, pon es_comprobante_valido=false, monto=0 y los textos como "".
- Una notificación de consumo con tarjeta SÍ es un comprobante válido.
- "S/" o soles => PEN. "$", "US$" o dólares => USD.
- monto: número decimal con punto, sin símbolos ni separador de miles.
- fecha: YYYY-MM-DD. hora: HH:MM:SS en 24 horas.
- numero_operacion: código tal como aparece.
- titular_destino: quien recibe el dinero o el comercio; "" si no aparece.
- NO inventes datos. Si algo no se lee, usa "" o 0 y baja la confianza.
- confianza_lectura: "alta", "media" o "baja".
`;

export async function analizarComprobante(buffer: Buffer, mimeType: string): Promise<ComprobanteLeido> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Falta GEMINI_API_KEY en el archivo env.");
  const ai = new GoogleGenAI({ apiKey });
  const modelo = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const response = await ai.models.generateContent({
    model: modelo,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType, data: buffer.toString("base64") } },
          { text: "Extrae los datos de este comprobante de pago." },
        ],
      },
    ],
    config: {
      systemInstruction,
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema,
    },
  });
  if (!response.text) throw new Error("Gemini no devolvió datos del comprobante.");
  return JSON.parse(response.text) as ComprobanteLeido;
}
