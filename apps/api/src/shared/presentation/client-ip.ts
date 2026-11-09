import type { Request } from 'express';

const CLOUDFLARE_IP_HEADER = 'cf-connecting-ip';

/**
 * IP do cliente. `CF-Connecting-IP` só é confiável quando a origem aceita tráfego
 * exclusivamente da Cloudflare (Seção 7.7); caso contrário o header é falsificável.
 */
export function resolveClientIp(request: Request, trustCloudflareHeader: boolean): string | null {
  if (trustCloudflareHeader) {
    const header = request.headers[CLOUDFLARE_IP_HEADER];
    if (typeof header === 'string' && header.length > 0) {
      return header;
    }
  }
  return request.socket.remoteAddress ?? null;
}
