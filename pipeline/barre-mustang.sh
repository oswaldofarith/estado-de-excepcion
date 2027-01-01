#!/bin/bash
# temporal
v() { echo "$1 $2 :: $(MAN="$1" FICHA="$2" node pipeline/vuelca-manejo.mjs m_ford_mustang_gt 2>&1 | tail -1)"; }
export -f v
{
printf '%s\0%s\0' '{}' '{}'
printf '%s\0%s\0' '{"bajo": 0.28}' '{}'
printf '%s\0%s\0' '{"bajo": 0.32}' '{}'
printf '%s\0%s\0' '{"bajo": 0.36}' '{}'
printf '%s\0%s\0' '{"subida": 0.14}' '{}'
printf '%s\0%s\0' '{"subida": 0.17}' '{}'
printf '%s\0%s\0' '{"subida": 0.17, "resorte": 1.2}' '{}'
printf '%s\0%s\0' '{"subida": 0.17, "resorte": 1}' '{}'
printf '%s\0%s\0' '{"subida": 0.17, "bajo": 0.28, "resorte": 1.2}' '{}'
printf '%s\0%s\0' '{"subida": 0.17, "bajo": 0.32, "resorte": 1.2}' '{}'
printf '%s\0%s\0' '{"subida": 0.17, "bajo": 0.32, "resorte": 1, "comprime": 1.2, "rebota": 1.2}' '{}'
printf '%s\0%s\0' '{"subida": 0.2, "bajo": 0.32, "resorte": 1.2}' '{}'
printf '%s\0%s\0' '{"resorte": 1.2}' '{}'
printf '%s\0%s\0' '{"comprime": 1, "rebota": 1}' '{}'
printf '%s\0%s\0' '{"comprime": 1.3, "rebota": 2.2}' '{}'
printf '%s\0%s\0' '{"barra": 0.7}' '{}'
printf '%s\0%s\0' '{"rolido": 1}' '{}'
printf '%s\0%s\0' '{}' '{"cg": 30}'
printf '%s\0%s\0' '{}' '{"agarre": 1.5}'
printf '%s\0%s\0' '{}' '{"agarre": 1.35}'
printf '%s\0%s\0' '{"subida": 0.17, "bajo": 0.3}' '{"cg": 32, "agarre": 1.55}'
printf '%s\0%s\0' '{"subida": 0.17, "bajo": 0.34, "resorte": 1.3}' '{"cg": 32}'
printf '%s\0%s\0' '{"peso": 0}' '{}'
printf '%s\0%s\0' '{"inercia": 1.1}' '{}'
} | xargs -0 -n2 -P4 bash -c 'v "$1" "$2"' _
for id in m_suzuki_forsa_1_tuneado m_hyundai_sonata m_ford_f_150; do node pipeline/vuelca-manejo.mjs $id; done
node pipeline/mide-manejo.mjs m_ford_mustang_gt m_hyundai_sonata m_suzuki_forsa_1_tuneado
