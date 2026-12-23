"""Copia semanal de TimiCal: una por cuenta, cifrada, en la carpeta copias/.

El repositorio puede ser público: aquí no se escribe ningún dato en el
registro, y lo que se sube va siempre cifrado con la contraseña de la base de
datos (la misma que está dentro de SUPABASE_DB_URL). Se abre en TimiCal, en
Ajustes > Importar copia.
"""
import json
import os
import re
import subprocess
import sys
from urllib.parse import unquote

REGIONES = ["eu-central-1", "eu-west-1", "eu-west-2", "eu-west-3", "eu-north-1", "eu-south-1", "eu-central-2",
            "us-east-1", "us-east-2", "us-west-1", "us-west-2", "ca-central-1", "sa-east-1", "ap-south-1",
            "ap-southeast-1", "ap-southeast-2", "ap-northeast-1", "ap-northeast-2"]
CIFRADO = ["-aes-256-cbc", "-pbkdf2", "-iter", "600000", "-md", "sha256", "-pass", "env:CLAVE_COPIA"]


def fallo(texto):
    print(f"::error::{texto}")
    sys.exit(1)


def sql(url, consulta):
    # Los errores de psql pueden llevar datos: no se enseñan.
    try:
        r = subprocess.run(["psql", url, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", consulta],
                           capture_output=True, text=True, timeout=120)
    except subprocess.TimeoutExpired:
        return None
    return r.stdout.strip() if r.returncode == 0 else None


url = os.environ.get("SUPABASE_DB_URL", "").strip()
if not url:
    fallo("Falta el secreto SUPABASE_DB_URL: no se ha hecho la copia (mira GUIA.md, paso 5).")
partes = re.match(r"postgres(?:ql)?://([^:]+):(.+)@([^@/]+)/([^?\s]+)", url)
if not partes:
    fallo("SUPABASE_DB_URL no tiene el formato esperado (mira GUIA.md, paso 5).")
clave = partes.group(2)
directa = re.match(r"db\.([a-z0-9]+)\.supabase\.co", partes.group(3))
candidatos = [url]
if directa:
    candidatos += [f"postgresql://postgres.{directa.group(1)}:{clave}@{p}-{r}.pooler.supabase.com:5432/{partes.group(4)}"
                   for p in ("aws-0", "aws-1") for r in REGIONES]
conexion = next((u for u in candidatos if sql(u, "select 1") == "1"), None)
if not conexion:
    fallo("No se pudo conectar con la base de datos. Revisa SUPABASE_DB_URL.")

cuentas = sql(conexion, "select user_id from public.fichajes union select user_id from public.ajustes order by 1")
if cuentas is None:
    fallo("No se pudieron leer las cuentas.")
entorno = {**os.environ, "CLAVE_COPIA": unquote(clave)}
os.makedirs("copias", exist_ok=True)
total = 0
for n, cuenta in enumerate(cuentas.split(), 1):
    if not re.fullmatch(r"[0-9a-f-]{36}", cuenta):
        fallo("Respuesta inesperada de la base de datos.")
    texto = sql(conexion, f"select public.timical_copia('{cuenta}')")
    if not texto:
        fallo("No se pudo leer una copia. ¿Está la base de datos al día? (Actions > Actualizar base de datos)")
    fichajes = len(json.loads(texto)["fichajes"])
    archivo = f"copias/TimiCal-copia-{n}.timical"
    subprocess.run(["openssl", "enc", *CIFRADO, "-salt", "-out", archivo], input=texto.encode(), env=entorno, check=True)
    # Se abre otra vez para comprobar que se puede restaurar.
    vuelta = subprocess.run(["openssl", "enc", "-d", *CIFRADO, "-in", archivo], capture_output=True, env=entorno, check=True).stdout
    if vuelta != texto.encode():
        fallo("La copia cifrada no coincide con los datos.")
    total += fichajes
    print(f"Copia {n}: {fichajes} fichajes, comprobada.")
if not total:
    print("::warning::La copia no tiene ningún fichaje.")
