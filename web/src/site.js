// Endereço do site (landing, imagens do catálogo, páginas públicas das histórias).
// Na web a plataforma mora no próprio site, então fica vazio e os caminhos "/images/..." funcionam direto.
// No app (Capacitor) a plataforma roda de dentro do aparelho: as imagens e os links públicos vêm do site.
export const SITE = (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, '')
export const NO_APP = !!import.meta.env.VITE_SITE_URL
export const doSite = (p) => (p && p.startsWith('/') && !p.startsWith('//') ? SITE + p : p)
