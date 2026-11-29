// Conversión de moneda local → USD — COPIA FIEL de ServiceForm.jsx (convertToUSD / handleConvertToUSD, ~L389-437):
//   • tipo de cambio de https://api.exchangerate-api.com/v4/latest/{MONEDA} (servicio público, sin llave)
//   • total USD = monto × tipo de cambio × 1.01 (el +1% del CRM), redondeado a 2 decimales
//   • se guardan quote_exchange_rate y quote_date en el servicio (metadata), igual que el CRM
// Es una consulta de solo lectura a un servicio externo: no escribe nada en la base del CRM.

export const FX_MARKUP = 1.01;

const todayIso = () => new Date().toISOString().split('T')[0];

export async function convertToUSD(amount, fromCurrency) {
  const value = Number(amount) || 0;
  if (value <= 0) throw new Error('Escribe primero el monto en moneda local');
  if (!fromCurrency || fromCurrency === 'USD') {
    return { usdAmount: Math.round(value * 100) / 100, exchangeRate: 1, quoteDate: todayIso() };
  }
  const res = await fetch(`https://api.exchangerate-api.com/v4/latest/${encodeURIComponent(fromCurrency)}`);
  if (!res.ok) throw new Error(`Servicio de tipo de cambio no disponible (${res.status})`);
  const data = await res.json();
  const rate = Number(data?.rates?.USD);
  if (!rate) throw new Error('No llegó el tipo de cambio');
  return { usdAmount: Math.round(value * rate * FX_MARKUP * 100) / 100, exchangeRate: rate, quoteDate: todayIso() };
}
