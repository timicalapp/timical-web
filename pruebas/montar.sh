# Monta la web con una base de datos inventada en pruebas/web y la sirve en http://127.0.0.1:8123
set -e
cd "$(dirname "$0")"; R=$(cd .. && pwd); O=$PWD/web
rm -rf "$O"; mkdir -p "$O" cap
cd "$R"; cp -r index.html css js icons manifest.webmanifest sw.js vendor "$O/"
cp pruebas/falso-supabase.js "$O/js/falso-supabase.js"
sed -i "s#https://cdn.jsdelivr.net/npm/@supabase/supabase-js@[0-9.]*/+esm#./falso-supabase.js#" "$O/js/api.js"
sed -i "s#^const recibidos = new Map();#import { diaTurno } from './turnoNoche.js';\nglobalThis.__diaTurno = diaTurno;\nconst recibidos = new Map();#" "$O/js/falso-supabase.js"
grep -q falso-supabase "$O/js/api.js"
curl -s -o /dev/null http://127.0.0.1:8123/ || (cd "$O" && setsid python3 -m http.server 8123 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1
