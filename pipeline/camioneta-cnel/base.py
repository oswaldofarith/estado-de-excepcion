# Medidas comunes de la camioneta de CNEL EP. El modelo de Tripo (Great Wall Poer) viene con la trompa hacia +X y largo ~0,98
# contando la escalera; aquí se dice cuánto mide de verdad y dónde está cada cosa.
import numpy as np
ESC = np.array([5.70, 5.70, 5.50])      # metros por unidad del modelo: 5,41 de largo, 1,87 de alto y 1,94 de ancho
OX, SUELO = .0137, -.1884               # centro del largo sin la escalera, y dónde pisan las llantas
L, W, H = 5.41, 1.94, 1.84
RU_X = ((1125 - 700) / 1350, (376 - 700) / 1350); RU_Y = -.1200; R = .3895   # ejes de las ruedas (unidades) y radio (m)
def metros(p): return (np.asarray(p, float) - [OX, SUELO, 0]) * ESC
def unidades(p): return np.asarray(p, float) / ESC + [OX, SUELO, 0]
RUEDAS = [[float(metros([x, 0, 0])[0]), R, float(s * .1445 * ESC[2])] for x in RU_X for s in (1, -1)]
# la puerta de adelante, medida sobre la vista de costado (2000 × 1400, 4500 puntos por unidad): orilla de atrás y de adelante
vx = lambda q: ((q - 1000) / 4500 + .05 - OX) * ESC[0]
vy = lambda q: ((700 - q) / 4500 - .01 - SUELO) * ESC[1]
_A = [(112, 882), (300, 890), (460, 897), (560, 902), (800, 902), (1000, 897), (1180, 893)]
_D = [(112, 1050), (120, 1180), (140, 1300), (165, 1400), (205, 1480), (265, 1560), (340, 1640), (405, 1700), (455, 1745), (500, 1758), (600, 1768), (700, 1766), (980, 1748), (1180, 1732)]
ATRAS = np.array([(vy(a), vx(b)) for a, b in _A])[::-1]; ADEL = np.array([(vy(a), vx(b)) for a, b in _D])[::-1]
NIV = np.unique(np.round(np.r_[ATRAS[:, 0], ADEL[:, 0]], 5))   # alturas donde cambia el contorno, de abajo hacia arriba
xa = lambda y: np.interp(y, ATRAS[:, 0], ATRAS[:, 1]); xd = lambda y: np.interp(y, ADEL[:, 0], ADEL[:, 1])
def dentro(L, a, b):  # puntos dentro de un polígono
    a, b = np.asarray(a, float), np.asarray(b, float); r = np.zeros(a.shape, bool)
    for (x0, y0), (x1, y1) in zip(L, L[1:] + L[:1]): r ^= ((y0 > b) != (y1 > b)) & (a < (x1 - x0) * (b - y0) / (y1 - y0 + 1e-12) + x0)
    return r
lado = lambda L: [(vx(a), vy(b)) for a, b in L]
# vidrios de costado (el de atrás y el de adelante) y todo lo negro que los rodea
VID_A = lado([(318, 185), (345, 160), (560, 146), (800, 147), (812, 160), (812, 455), (640, 452), (450, 445), (370, 432), (322, 385)])
VID_D = lado([(965, 148), (1080, 153), (1200, 175), (1310, 212), (1420, 265), (1510, 322), (1560, 372), (1640, 470), (1590, 484), (1300, 480), (1000, 468)])
NEGRO = lado([(306, 185), (335, 150), (560, 134), (800, 132), (1080, 141), (1205, 163), (1318, 200), (1428, 254), (1520, 314), (1575, 368), (1650, 478), (1300, 484), (1000, 472), (800, 464), (450, 452), (355, 438), (310, 390)])
fr = lambda L: [(.35 - (a - 500) / 900, .88 + (300 - b) / 900) for a, b in L]                # vista de frente: (z, y)
PARR = fr([(805, 98), (415, 107), (400, 125), (343, 300), (345, 335), (378, 402), (425, 427), (805, 421)]); PARR = PARR + [(-z, y) for z, y in PARR[-2:0:-1]]
def emblema(z, y, m=0.): return (np.hypot(z, y - .952) < .106 + m) | (y < .93) & (y > .822 - m) & (np.abs(z) < (y - .822 + m) * .98 + m)
co = lambda L: [(2.3 + (a - 1500) / 900, .95 + (300 - b) / 900) for a, b in L]               # detalle de costado: (x, y)
FARO = co([(1306, 132), (1480, 134), (1693, 168), (1684, 258), (1600, 270), (1560, 280), (1440, 264), (1370, 215)])
LENTE = co([(1498, 172), (1555, 168), (1568, 190), (1566, 235), (1545, 252), (1505, 246), (1488, 205)]); TIRA = co([(1606, 186), (1672, 188), (1664, 236), (1604, 240)])
fv = lambda L, y0=.95: [((500 - a) / 480, y0 + (350 - b) / 480) for a, b in L]               # de frente, más cerca: (z, y)
MARCO = fv([(268, 248), (732, 248), (754, 295), (784, 400), (784, 447), (746, 500), (250, 500), (206, 447), (206, 400), (238, 295)])
DEFENSA = fv([(-60, 584), (175, 584), (225, 512), (772, 512), (822, 584), (1060, 584), (1060, 900), (-60, 900)]); NEBLA = fv([(90, 502), (195, 510), (185, 540), (105, 540)]); NEBLA_ = [(-z, y) for z, y in NEBLA]
PARAB = [(.737, 1.343), (.66, 1.714), (.50, 1.734), (.25, 1.744), (0, 1.747)]; PARAB = PARAB + [(-z, y) for z, y in PARAB[-2::-1]]     # parabrisas y luneta
LUNETA = [(.68, 1.33), (.625, 1.70), (.55, 1.748), (.35, 1.757), (0, 1.766)]; LUNETA = LUNETA + [(-z, y) for z, y in LUNETA[-2::-1]]
