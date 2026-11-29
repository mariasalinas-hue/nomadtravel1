// Puente a capacidades nativas (Capacitor) con fallback para navegador/preview.
import { Capacitor } from '@capacitor/core';

export const isNative = () => Capacitor.isNativePlatform();
export const platform = () => Capacitor.getPlatform(); // 'ios' | 'web'

export async function haptic(style = 'light') {
  if (!isNative()) return;
  try {
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
    await Haptics.impact({ style: style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  } catch { /* noop */ }
}

// Copia texto al portapapeles. No guarda nada en disco.
export async function copyText(text) {
  try {
    if (isNative()) {
      const { Clipboard } = await import('@capacitor/clipboard');
      await Clipboard.write({ string: String(text ?? '') });
    } else {
      await navigator.clipboard.writeText(String(text ?? ''));
    }
    haptic();
    return true;
  } catch {
    return false;
  }
}

// Limpia el portapapeles solo si todavía contiene `text` (no borra lo que la agente copió después).
export async function clearClipboardIf(text) {
  try {
    if (isNative()) {
      const { Clipboard } = await import('@capacitor/clipboard');
      const { value } = await Clipboard.read();
      if (value === text) await Clipboard.write({ string: '' });
    } else if (navigator.clipboard?.readText) {
      if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('');
    }
  } catch { /* el sistema puede no permitir leer el portapapeles */ }
}

// Abre una URL externa: en iOS usa el navegador in-app (SFSafariViewController).
export async function openExternal(url) {
  if (!url) return;
  const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  if (isNative()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url: href, presentationStyle: 'popover' });
  } else {
    window.open(href, '_blank', 'noopener,noreferrer');
  }
}

export const telHref = (phone) => `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;
export const waHref = (phone) => `https://wa.me/${String(phone || '').replace(/[^\d]/g, '')}`;
export const mailHref = (email) => `mailto:${email}`;

// Configuración inicial de la app nativa (barra de estado, teclado, splash).
export async function initNativeShell() {
  if (!isNative()) return;
  try {
    const [{ StatusBar, Style }, { Keyboard }, { SplashScreen }] = await Promise.all([
      import('@capacitor/status-bar'),
      import('@capacitor/keyboard'),
      import('@capacitor/splash-screen'),
    ]);
    await StatusBar.setStyle({ style: Style.Light });
    await Keyboard.setAccessoryBarVisible({ isVisible: true });
    Keyboard.addListener('keyboardWillShow', (e) => {
      document.documentElement.style.setProperty('--kb', `${e.keyboardHeight}px`);
      document.documentElement.classList.add('kb-open');
    });
    Keyboard.addListener('keyboardWillHide', () => {
      document.documentElement.style.setProperty('--kb', '0px');
      document.documentElement.classList.remove('kb-open');
    });
    await SplashScreen.hide();
  } catch (e) {
    console.warn('initNativeShell', e);
  }
}
