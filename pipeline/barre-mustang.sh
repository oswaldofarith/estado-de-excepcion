#!/bin/bash
# temporal
v() { echo "$1 $2 :: $(MAN="$1" FICHA="$2" node pipeline/vuelca-manejo.mjs m_ford_mustang_gt 2>&1 | tail -1)"; }
export -f v
{
printf '%s\0%s\0' '{"subida": 0.15, "rebota": 2.2}' '{"cg": 30, "agarre": 1.5}'
printf '%s\0%s\0' '{"subida": 0.15, "rebota": 2.2}' '{"cg": 30, "agarre": 1.55}'
printf '%s\0%s\0' '{"subida": 0.15, "rebota": 2}' '{"cg": 32, "agarre": 1.5}'
printf '%s\0%s\0' '{"subida": 0.17, "rebota": 2.2, "barra": 0.7}' '{"cg": 30, "agarre": 1.5}'
printf '%s\0%s\0' '{"subida": 0.15, "bajo": 0.28}' '{"cg": 30, "agarre": 1.5}'
printf '%s\0%s\0' '{"subida": 0.17, "bajo": 0.28, "rebota": 2.4}' '{"cg": 30, "agarre": 1.55}'
printf '%s\0%s\0' '{"subida": 0.15, "rebota": 2.2}' '{"cg": 30, "agarre": 1.5, "acel": 120}'
printf '%s\0%s\0' '{"subida": 0.17, "rebota": 2.4, "inercia": 1}' '{"cg": 28, "agarre": 1.55, "acel": 120}'
printf '%s\0%s\0' '{"subida": 0.15, "bajo": 0.28}' '{"cg": 30, "agarre": 1.45}'
} | xargs -0 -n2 -P4 bash -c 'v "$1" "$2"' _
sed -i "s/giro: 4.9, pend: 38/giro: 4.9, acel: 150, pend: 38/;s/giro: 4.9, acel: [0-9]*/giro: 4.9, acel: 150/;" src/fichas.js; node pipeline/mide-manejo.mjs m_ford_mustang_gt
sed -i "s/giro: 4.9, pend: 38/giro: 4.9, acel: 130, pend: 38/;s/giro: 4.9, acel: [0-9]*/giro: 4.9, acel: 130/;" src/fichas.js; node pipeline/mide-manejo.mjs m_ford_mustang_gt
sed -i "s/giro: 4.9, pend: 38/giro: 4.9, acel: 115, pend: 38/;s/giro: 4.9, acel: [0-9]*/giro: 4.9, acel: 115/;" src/fichas.js; node pipeline/mide-manejo.mjs m_ford_mustang_gt
sed -i "s/giro: 4.9, pend: 38/giro: 4.9, acel: 100, pend: 38/;s/giro: 4.9, acel: [0-9]*/giro: 4.9, acel: 100/;" src/fichas.js; node pipeline/mide-manejo.mjs m_ford_mustang_gt
