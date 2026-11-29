// Reemplazo de "@/Layout" en la app móvil. Algunas páginas del CRM (p. ej. AskCrm)
// solo necesitan ViewModeContext. En móvil siempre es vista personal de agente:
// incluso las administradoras ven aquí solo SU información.
import { createContext } from 'react';

export const ViewModeContext = createContext({ viewMode: 'user', isActualAdmin: false });

export default function LayoutShim({ children }) {
  return children;
}
