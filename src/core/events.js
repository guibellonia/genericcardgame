// Barramento de eventos minúsculo.
const map = new Map();

export const bus = {
  on(name, fn) {
    if (!map.has(name)) map.set(name, new Set());
    map.get(name).add(fn);
    return () => map.get(name)?.delete(fn);
  },
  emit(name, payload) {
    map.get(name)?.forEach((fn) => {
      try {
        fn(payload);
      } catch (e) {
        console.error(`[bus] ${name}`, e);
      }
    });
  },
};
