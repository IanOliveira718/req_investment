/**
 * Regras puras sobre o arquivo enviado: o tipo é identificado pelo conteúdo (magic bytes),
 * nunca pela extensão ou pelo Content-Type informado pelo cliente.
 */
export const ALLOWED_CONTENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'application/xml'] as const;
export type AllowedContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const UTF8_BOM = [0xef, 0xbb, 0xbf];
const XML_SNIFF_BYTES = 256;
const FILE_NAME_MAX = 200;
const EXTENSION_BY_TYPE: Record<AllowedContentType, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'application/xml': '.xml',
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return bytes.length >= offset + signature.length && signature.every((byte, index) => bytes[offset + index] === byte);
}

function looksLikeXml(bytes: Uint8Array): boolean {
  const offset = startsWith(bytes, UTF8_BOM) ? UTF8_BOM.length : 0;
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(offset, offset + XML_SNIFF_BYTES));
  const trimmed = head.trimStart();
  // XML de NF-e/NFS-e: declaração XML ou elemento raiz (sem HTML, que poderia executar script no navegador).
  return trimmed.startsWith('<?xml') || /^<(nfeProc|NFe|CompNfse|Nfse|nfse|ConsultarNfse)/.test(trimmed);
}

export function detectContentType(bytes: Uint8Array): AllowedContentType | null {
  if (startsWith(bytes, PDF_SIGNATURE)) {
    return 'application/pdf';
  }
  if (startsWith(bytes, PNG_SIGNATURE)) {
    return 'image/png';
  }
  if (startsWith(bytes, JPEG_SIGNATURE)) {
    return 'image/jpeg';
  }
  if (looksLikeXml(bytes)) {
    return 'application/xml';
  }
  return null;
}

/** Nome exibido: remove caminho e caracteres de controle e garante a extensão do tipo real. */
export function sanitizeFileName(rawName: string, contentType: AllowedContentType): string {
  const baseName = rawName.split(/[\\/]/).at(-1) ?? '';
  // eslint-disable-next-line no-control-regex -- remove caracteres de controle de nomes enviados pelo cliente
  const cleaned = baseName.replace(/[\u0000-\u001f\u007f"<>|*?:]/g, '').trim().slice(0, FILE_NAME_MAX);
  const extension = EXTENSION_BY_TYPE[contentType];
  const name = cleaned === '' ? 'arquivo' : cleaned;
  return name.toLowerCase().endsWith(extension) || (extension === '.jpg' && /\.jpe?g$/i.test(name))
    ? name
    : `${name}${extension}`;
}
