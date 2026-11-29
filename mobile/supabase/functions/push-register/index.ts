// push-register — la app registra/actualiza el iPhone/iPad de la agente para recibir push.
//
// Seguridad: exige la sesión de Clerk (Bearer). El correo se toma del token verificado,
// NUNCA del cuerpo de la petición, así una agente no puede registrar avisos de otra.
//
// Acciones (POST JSON):
//   { action: "register", token, apns_env?, app_version?, prefs? }
//   { action: "prefs", token, prefs }          → { pagos_proveedor: true, salidas: false, ... }
//   { action: "unregister", token }            → al cerrar sesión
//   { action: "test", token }                  → manda una notificación de prueba a ese dispositivo
//
// Deploy (desde la carpeta mobile/):
//   supabase functions deploy push-register --project-ref <STAGING> --no-verify-jwt
//   (--no-verify-jwt: el token es de Clerk, no de Supabase; se verifica aquí adentro)
import { verifyClerkRequest, AuthError } from '../_shared/clerk.ts';
import { sendApns, apnsConfigured } from '../_shared/apns.ts';
import { admin, json, corsHeaders, CATEGORIES } from '../_shared/http.ts';

const TOKEN_RE = /^[0-9a-f]{64,200}$/i;

function cleanPrefs(input: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (input && typeof input === 'object') {
    for (const c of CATEGORIES) {
      const v = (input as Record<string, unknown>)[c];
      if (typeof v === 'boolean') out[c] = v;
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  let identity;
  try {
    identity = await verifyClerkRequest(req);
  } catch (e) {
    return json({ error: e instanceof AuthError ? e.message : 'No autorizado' }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }
  const action = String(body.action || 'register');
  const token = String(body.token || '').trim();
  if (!TOKEN_RE.test(token)) return json({ error: 'Token de dispositivo inválido' }, 400);

  const db = admin();

  if (action === 'register') {
    const row = {
      token,
      agent_email: identity.email,
      clerk_user_id: identity.userId,
      platform: 'ios',
      apns_env: body.apns_env === 'development' ? 'development' : 'production',
      app_version: body.app_version ? String(body.app_version).slice(0, 40) : null,
      enabled: true,
      last_seen_at: new Date().toISOString(),
    };
    // Si el teléfono cambió de dueña, el token se reasigna a la agente actual.
    const { data: existing } = await db.from('push_devices').select('prefs').eq('token', token).maybeSingle();
    const prefs = { ...(existing?.prefs || {}), ...cleanPrefs(body.prefs) };
    const { error } = await db.from('push_devices').upsert({ ...row, prefs }, { onConflict: 'token' });
    if (error) return json({ error: 'No se pudo registrar el dispositivo' }, 500);
    return json({ ok: true, prefs });
  }

  // Las demás acciones solo aplican al dispositivo de la propia agente
  const { data: device } = await db.from('push_devices').select('*').eq('token', token).maybeSingle();
  if (!device || device.agent_email !== identity.email) return json({ error: 'Dispositivo no encontrado' }, 404);

  if (action === 'prefs') {
    const prefs = { ...(device.prefs || {}), ...cleanPrefs(body.prefs) };
    const { error } = await db.from('push_devices').update({ prefs }).eq('id', device.id);
    if (error) return json({ error: 'No se pudieron guardar las preferencias' }, 500);
    return json({ ok: true, prefs });
  }

  if (action === 'unregister') {
    await db.from('push_devices').update({ enabled: false }).eq('id', device.id);
    return json({ ok: true });
  }

  if (action === 'test') {
    if (!apnsConfigured()) return json({ error: 'APNs no está configurado en el servidor' }, 503);
    const r = await sendApns(token, device.apns_env, {
      title: 'Nomad App',
      body: '¡Listo! Las notificaciones están funcionando en este dispositivo.',
      route: '/mas/ajustes',
    });
    if (r.invalidToken) await db.from('push_devices').update({ enabled: false }).eq('id', device.id);
    return json({ ok: r.ok, status: r.status, reason: r.reason }, r.ok ? 200 : 502);
  }

  return json({ error: 'Acción no válida' }, 400);
});
