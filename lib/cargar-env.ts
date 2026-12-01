import fs from "fs";
import path from "path";

/** El proyecto guarda secretos en `env`, no en `.env`. Next no lo carga solo. */
export function cargarEnvProyecto() {
  const archivo = path.join(process.cwd(), "env");
  if (!fs.existsSync(archivo)) return;
  for (const linea of fs.readFileSync(archivo, "utf8").split("\n")) {
    const texto = linea.trim();
    if (!texto || texto.startsWith("#") || !texto.includes("=")) continue;
    const corte = texto.indexOf("=");
    const clave = texto.slice(0, corte).trim();
    let valor = texto.slice(corte + 1).trim();
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
      valor = valor.slice(1, -1);
    }
    if (!process.env[clave]) process.env[clave] = valor;
  }
}
