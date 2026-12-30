// El dibujo de una camiseta para los mapas: marca el ropero (vestuario.js). c: contexto 2D; (x, y): el centro; h: medio alto
export function camiseta(c, x, y, h) {
  const P = [[-0.35, -1], [-1.15, -0.55], [-0.85, 0.05], [-0.6, -0.1], [-0.6, 1], [0.6, 1], [0.6, -0.1], [0.85, 0.05], [1.15, -0.55], [0.35, -1], [0, -0.7]];
  c.fillStyle = '#fff'; c.beginPath();
  P.forEach(([a, b], i) => (i ? c.lineTo(x + a * h, y + b * h) : c.moveTo(x + a * h, y + b * h)));
  c.closePath(); c.fill();
}
