// La app móvil no usa Base44 (legado). Si algún módulo compartido lo importa,
// recibe este stub: cualquier llamada resuelve vacío en lugar de hacer red.
const handler = {
  get: (_t, prop) => {
    if (prop === 'then') return undefined;
    return new Proxy(() => Promise.resolve(null), handler);
  },
  apply: () => Promise.resolve(null),
};
export const base44 = new Proxy(() => {}, handler);
export default base44;
