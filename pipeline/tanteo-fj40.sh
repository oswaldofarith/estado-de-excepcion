# Prueba varios valores del FJ40 contra los vuelcos, de a cuatro. Temporal: no va a main.
uno() {
  export FICHA="{\"cg\":$1,\"agarre\":$2}" MAN="{\"rebota\":$3,\"subida\":$4,\"resorte\":$5}"
  v=$(node pipeline/vuelca-manejo.mjs m_toyota_land_cruiser_fj40 | cut -c29-110); g=$(node pipeline/golpes-manejo.mjs m_toyota_land_cruiser_fj40 | sed 's/ (\([^)]*\))//g' | tail -2 | tr '\n' ' ' | cut -c29-)
  echo "TANTEO cg $1 agarre $2 rebota $3 subida $4 resorte $5: $v ## $g"
}
export -f uno
for cg in 42 45 47; do for reb in 1.5 2.4; do for sub in 0.2 0.3; do for res in 0.6 0.8; do echo "$cg 0.95 $reb $sub $res"; done; done; done; done |
  xargs -P4 -L1 bash -c 'uno "$@"' _
exit 0
