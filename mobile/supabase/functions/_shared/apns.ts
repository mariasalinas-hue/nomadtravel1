// Envío directo a Apple Push Notification service (APNs) con autenticación por token (.p8).
// No requiere Firebase ni servicios de terceros. APNs es gratuito.
//
// Secretos (se obtienen en developer.apple.com → Keys, con la capacidad "Apple Push Notifications service"):
//   APNS_TEAM_ID     Team ID de la cuenta de Apple Developer (10 caracteres)
//   APNS_KEY_ID      Key ID de la llave .p8 (10 caracteres)
//   APNS_KEY_P8      contenido completo del archivo AuthKey_XXXX.p8 (incluye BEGIN/END PRIVATE KEY)
//   APNS_BUNDLE_ID   (opcional) default "mx.nomadtravel.app"

const TEAM_ID = Deno.env.get('APNS_TEAM_ID') || '';
const KEY_ID = Deno.env.get('APNS_KEY_ID') || '';
const KEY_P8 = Deno.env.get('APNS_KEY_P8') || '';
const TOPIC = Deno.env.get('APNS_BUNDLE_ID') || 'mx.nomadtravel.app';

const HOSTS: Record<string, string> = {
  production: 'https://api.push.apple.com',
  development: 'https://api.sandbox.push.apple.com',
};

export interface PushMessage {
  title: string;
  body: string;
  route?: string; // pantalla de la app a abrir al tocar la notificación
  threadId?: string; // agrupa notificaciones del mismo viaje
}

export interface PushResult {
  ok: boolean;
  status: number;
  reason?: string;
  /** true cuando Apple dice que el token ya no sirve (app desinstalada, etc.) */
  invalidToken: boolean;
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlJson = (obj: unknown) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

let signingKey: CryptoKey | null = null;
let cached: { token: string; iat: number } | null = null;

async function getSigningKey(): Promise<CryptoKey> {
  if (signingKey) return signingKey;
  const pem = KEY_P8.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  signingKey = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return signingKey;
}

// Apple acepta el mismo token hasta 60 min; se renueva cada 50.
async function providerToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && now - cached.iat < 50 * 60) return cached.token;
  const unsigned = `${b64urlJson({ alg: 'ES256', kid: KEY_ID })}.${b64urlJson({ iss: TEAM_ID, iat: now })}`;
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await getSigningKey(), new TextEncoder().encode(unsigned))
  );
  cached = { token: `${unsigned}.${b64url(sig)}`, iat: now };
  return cached.token;
}

export function apnsConfigured(): boolean {
  return !!(TEAM_ID && KEY_ID && KEY_P8);
}

export async function sendApns(deviceToken: string, env: string, msg: PushMessage): Promise<PushResult> {
  const host = HOSTS[env] || HOSTS.production;
  const res = await fetch(`${host}/3/device/${deviceToken}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${await providerToken()}`,
      'apns-topic': TOPIC,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      aps: {
        alert: { title: msg.title, body: msg.body },
        sound: 'default',
        ...(msg.threadId ? { 'thread-id': msg.threadId } : {}),
      },
      route: msg.route || '/',
    }),
  });
  let reason: string | undefined;
  if (!res.ok) {
    try {
      reason = (await res.json()).reason;
    } catch {
      /* sin cuerpo */
    }
  } else {
    await res.body?.cancel();
  }
  const invalidToken = res.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic';
  return { ok: res.ok, status: res.status, reason, invalidToken };
}
