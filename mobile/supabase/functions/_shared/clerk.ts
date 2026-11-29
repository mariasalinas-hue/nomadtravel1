// Verifica la sesión de Clerk que manda la app (Authorization: Bearer <token de sesión>).
// Así solo una agente autenticada puede registrar SU dispositivo; nadie puede hacerlo
// con la anon key de Supabase.
//
// Secretos:
//   CLERK_ISSUER       URL del Frontend API de Clerk (p. ej. https://xxxx.clerk.accounts.dev
//                      en desarrollo, o https://clerk.tudominio.mx en producción)
//   CLERK_SECRET_KEY   llave secreta de Clerk (sk_...). Solo vive en Supabase, nunca en la app.
//   CLERK_AUTHORIZED_PARTIES  (opcional) orígenes permitidos separados por coma,
//                      p. ej. "capacitor://localhost,http://localhost:5174"
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const ISSUER = (Deno.env.get('CLERK_ISSUER') || '').replace(/\/$/, '');
const SECRET = Deno.env.get('CLERK_SECRET_KEY') || '';
const PARTIES = (Deno.env.get('CLERK_AUTHORIZED_PARTIES') || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const jwks = ISSUER ? createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks.json`)) : null;

export class AuthError extends Error {}

export interface ClerkIdentity {
  userId: string;
  email: string;
}

export async function verifyClerkRequest(req: Request): Promise<ClerkIdentity> {
  if (!jwks) throw new AuthError('CLERK_ISSUER no está configurado');
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new AuthError('Falta el token de sesión');

  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(token, jwks, { issuer: ISSUER }));
  } catch {
    throw new AuthError('Sesión inválida o expirada');
  }
  if (PARTIES.length && payload.azp && !PARTIES.includes(String(payload.azp))) {
    throw new AuthError('Origen no autorizado');
  }

  const userId = String(payload.sub || '');
  if (!userId) throw new AuthError('Token sin usuario');

  // Si la plantilla de sesión de Clerk ya incluye el email, se usa; si no, se consulta a Clerk.
  let email = typeof payload.email === 'string' ? payload.email : '';
  if (!email) email = await fetchPrimaryEmail(userId);
  if (!email) throw new AuthError('No se encontró el correo de la agente');
  return { userId, email: email.toLowerCase().trim() };
}

async function fetchPrimaryEmail(userId: string): Promise<string> {
  if (!SECRET) throw new AuthError('CLERK_SECRET_KEY no está configurada');
  const r = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${SECRET}` },
  });
  if (!r.ok) throw new AuthError('No se pudo consultar el usuario en Clerk');
  const u = await r.json();
  const primary = (u.email_addresses || []).find((e: { id: string }) => e.id === u.primary_email_address_id);
  return primary?.email_address || '';
}
