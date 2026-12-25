"""La forma del protagonista: hombre adulto atlético (hoja del personaje), sobre la malla base de MakeHuman."""
from mh import macro

DETAILS = {
    # tronco en V: espalda ancha, pecho trabajado, cintura fina
    'torso/torso-vshape-incr': 0.3, 'measure/measure-shoulder-dist-incr': 0.55, 'measure/measure-upperarm-circ-incr': 0.2, 'torso/torso-muscle-dorsi-incr': 0.3, 'torso/torso-muscle-pectoral-incr': 0.35,
    'torso/torso-scale-horiz-incr': 0.2, 'torso/torso-scale-depth-incr': 0.1, 'stomach/stomach-tone-incr': 0.5, 'hip/hip-scale-horiz-decr': 0.1,
    # manos más chicas, dedos juntos
    'armslegs/X-hand-scale-decr': 0.3, 'armslegs/X-hand-fingers-distance-decr': 0.8, 'armslegs/X-hand-fingers-length-decr': 0.15,
    # cuello ancho
    'neck/neck-scale-horiz-incr': 0.7, 'neck/neck-scale-depth-incr': 0.6,
    # brazos y piernas fuertes
    'armslegs/X-upperarm-muscle-incr': 0.25, 'armslegs/X-upperarm-shoulder-muscle-incr': 0.25,
    'armslegs/X-lowerarm-muscle-incr': 0.3, 'armslegs/X-upperleg-muscle-incr': 0.45, 'armslegs/X-lowerleg-muscle-incr': 0.35,
    # cara: quijada cuadrada y firme, mentón marcado
    'chin/chin-width-incr': 0.35, 'chin/chin-prominent-incr': 0.25, 'chin/chin-bones-incr': 0.35,
    'head/head-square': 0.3, 'head/head-fat-decr': 0.55, 'head/head-scale-vert-incr': 0.15, 'head/head-scale-horiz-decr': 0.08,
    'cheek/l-cheek-bones-incr': 0.35, 'cheek/r-cheek-bones-incr': 0.35, 'cheek/l-cheek-volume-decr': 0.45, 'cheek/r-cheek-volume-decr': 0.45,
    # nariz más angosta y recta, boca un poco más chica: cara seria y definida
    'nose/nose-point-width-decr': 0.15, 'nose/nose-scale-vert-incr': 0.15, 'nose/nose-nostrils-width-incr': 0.35, 'nose/nose-flaring-incr': 0.2,
    'mouth/mouth-scale-horiz-decr': 0.12, 'chin/chin-height-incr': 0.15,
    'eyebrows/eyebrows-trans-down': 0.45, 'eyebrows/eyebrows-angle-down': 0.2, 'eyebrows/eyebrows-trans-forward': 0.4,
    # ojos algo entrecerrados, con bolsas suaves (hoja del rostro)
    'eyes/X-eye-height2-decr': 0.1, 'eyes/X-eye-bag-incr': 0.25, 'eyes/X-eye-scale-incr': 0.55,
    # orejas algo despegadas, como en la hoja
    'ears/X-ear-wing-incr': 0.45, 'ears/X-ear-scale-incr': 0.12,
}

def build_shape(b):
    macro(b, gender=1.0, age=0.6, muscle=0.8, weight=0.6, height=0.62, proportions=0.7,
          race={'african': 0.28, 'asian': 0.12, 'caucasian': 0.6})
    for k, w in DETAILS.items():
        for n in ([k.replace('X-', 'l-'), k.replace('X-', 'r-')] if 'X-' in k else [k]):
            b.add(n + '.target', w)
