// Reemplazo de src/contexts/SpoofContext.jsx en la app móvil.
// La app NO incluye herramientas de suplantación de usuarios: el usuario efectivo
// es siempre el usuario autenticado real. Misma API que el original, para que los
// hooks del CRM (useTripMutations, etc.) funcionen sin cambios.
import React from 'react';
import { useUser } from '@clerk/clerk-react';

const NOT_SPOOFING = Object.freeze({ spoofedUser: null, isSpoofing: false, startSpoof: () => {}, stopSpoof: () => {} });

export function SpoofProvider({ children }) {
  return <>{children}</>;
}

export function useSpoof() {
  return NOT_SPOOFING;
}

export function useSpoofableUser() {
  const { user, isLoaded } = useUser();
  return { user: user || null, isLoaded, isSpoofing: false };
}
