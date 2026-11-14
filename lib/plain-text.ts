/**
 * WhatsApp, Instagram, Messenger y SMS muestran el markdown tal cual: un
 * "**hola**" le llega al cliente con los asteriscos. El prompt ya le pide al
 * modelo texto plano; esto es la última defensa antes de enviar.
 */
export function toPlainText(input: string): string {
  let text = input.replace(/\r\n/g, '\n');

  // Bloques de código: se queda el contenido, sin las comillas ni el lenguaje.
  text = text.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, (_, code: string) => code.trimEnd());
  // Código en línea.
  text = text.replace(/`([^`\n]+)`/g, '$1');
  // Imágenes y links: [texto](url) → "texto (url)"; si el texto es la url, solo la url.
  text = text.replace(/!?\[([^\]]*)\]\(([^)\s]+)\)/g, (_, label: string, url: string) =>
    !label || label === url ? url : `${label} (${url})`,
  );
  // Títulos (#, ##…) al inicio de la línea.
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
  // Citas.
  text = text.replace(/^[ \t]{0,3}>[ \t]?/gm, '');
  // Viñetas con * o + pasan a guion, que se lee bien en cualquier canal.
  text = text.replace(/^([ \t]*)[*+][ \t]+/gm, '$1- ');
  // Negrita y cursiva: **x**, __x__, *x*, _x_.
  text = text.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2');
  text = text.replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?!\w)/g, '$1$2');
  text = text.replace(/(^|[^\w_])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1$2');
  // Tachado.
  text = text.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1');
  // Separadores horizontales.
  text = text.replace(/^[ \t]*([-*_])([ \t]*\1){2,}[ \t]*$/gm, '');

  return text.replace(/\n{3,}/g, '\n\n').trim();
}
