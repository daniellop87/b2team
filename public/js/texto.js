// Formato en español. Sin nada del navegador, para poder usarlo también en el servidor.
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const num = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 6 });
