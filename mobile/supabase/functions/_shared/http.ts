import { createClient } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-push-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// Cliente con service role: SOLO dentro de edge functions (las tablas de push no
// tienen políticas para anon/authenticated, así que la app no puede leerlas directo).
export const admin = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

// Categorías que la agente puede activar/desactivar en la app
export const CATEGORIES = ['pagos_proveedor', 'salidas', 'pagos_cliente', 'comisiones', 'recordatorios', 'eventos'] as const;
export type Category = (typeof CATEGORIES)[number];
