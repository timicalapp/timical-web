# Copia publicable de la versión de prueba (datos inventados) en la carpeta $1.
set -e
cd "$(dirname "$0")"; bash montar.sh; D=$1; rm -rf "$D"; cp -r web "$D"
rm "$D/sw.js" "$D/manifest.webmanifest"
cat escenarios-ausencias.js >> "$D/js/falso-supabase.js"
sed -i "/serviceWorker/,\$d" "$D/js/app.js"; echo "arrancar();" >> "$D/js/app.js.cola"; grep -q "^arrancar();" "$D/js/app.js" || cat "$D/js/app.js.cola" >> "$D/js/app.js"; rm "$D/js/app.js.cola"
sed -i "s#https://[a-z0-9]*\.supabase\.co#https://prueba.invalid#" "$D/js/config.js"
sed -i "s#^export const SUPABASE_KEY = .*#export const SUPABASE_KEY = 'prueba';#" "$D/js/config.js"
# Que no comparta nada guardado con la app de verdad.
grep -rl "timical\.apariencia" "$D" | xargs sed -i "s#timical\.apariencia#prueba.apariencia#g"
sed -i '/rel="manifest"/d; s#</body>#<script type="module" src="js/supuestos.js"></script></body>#' "$D/index.html"
cp supuestos.js "$D/js/"
