// Borrador local de formularios: si la app se cierra o falla la red a mitad de una
// captura, la agente no pierde lo escrito. Se guarda en el almacenamiento local del
// dispositivo (sandbox de la app) y se elimina al guardar con éxito.
// ⚠️ No usar para contraseñas ni datos de credenciales.
import { useEffect, useRef, useState, useCallback } from 'react';

const PREFIX = 'nomad_draft:';

const readDraft = (k) => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function useDraft(key, initial) {
  const storageKey = PREFIX + key;
  const [value, setValue] = useState(() => {
    const d = readDraft(storageKey);
    return d ? { ...initial, ...d } : initial;
  });
  const [restored] = useState(() => !!readDraft(storageKey));
  const timer = useRef();
  const active = useRef(true);

  useEffect(() => {
    if (!active.current) return undefined;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(value));
      } catch { /* noop */ }
    }, 300);
    return () => clearTimeout(timer.current);
  }, [storageKey, value]);

  const clear = useCallback(() => {
    active.current = false;
    clearTimeout(timer.current);
    try {
      localStorage.setItem(storageKey, '');
      localStorage.removeItem(storageKey);
    } catch { /* noop */ }
  }, [storageKey]);

  const discard = useCallback(() => {
    clear();
    active.current = true;
    setValue(initial);
  }, [clear, initial]);

  return [value, setValue, { clear, discard, restored }];
}
