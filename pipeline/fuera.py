# Las láminas de Oswaldo y los recortes que salen de ellas no van en el repositorio: están en la carpeta del proyecto, en
# referencias/fuera-del-repositorio/, con las mismas carpetas de pipeline/. Si las referencias están en otro lado: REFERENCIAS=<carpeta>.
import os
def fuera(ruta,*antes):  # dónde está el archivo: primero en las rutas de `antes` (lo recién hecho en la carpeta de trabajo) y si no, en la copia guardada
    base=os.path.join(os.environ.get('REFERENCIAS','/mnt/project-files/referencias'),'fuera-del-repositorio')
    for p in(*antes,os.path.join(base,ruta)):
        if os.path.exists(p): return p
    raise FileNotFoundError(f'Falta {ruta}: es una lámina o un recorte y no va en el repositorio. Va en {base}; si tus referencias están en otra carpeta, usa REFERENCIAS=<carpeta>.')
