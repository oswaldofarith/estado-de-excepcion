# Prueba varios valores del FJ40 contra los vuelcos, de a cuatro. Temporal: no va a main.
uno() {
  r=$(FICHA="{\"cg\":$1,\"agarre\":$2}" MAN="{\"rebota\":$3,\"subida\":$4}" node pipeline/vuelca-manejo.mjs m_toyota_land_cruiser_fj40)
  echo "TANTEO cg $1 agarre $2 rebota $3 subida $4: $r"
}
export -f uno
for cg in 44 47 50; do for ag in 0.9 0.98; do for reb in 0.75 1.5 2.4; do for sub in 0.2 0.32; do echo "$cg $ag $reb $sub"; done; done; done; done |
  xargs -P4 -L1 bash -c 'uno "$@"' _
exit 0
