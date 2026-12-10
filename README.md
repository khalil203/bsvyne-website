# BS VYNE

Static marketing site for BS VYNE, deployed to Cloudflare Pages.

- Live: https://bsvyne.pages.dev
- Deploy: push to `main` (GitHub Actions -> Cloudflare Pages)

## Pages

`index`, `services`, `solutions`, `portfolio`, `about`, `contact`, `privacy`, `terms`, plus a branded `404`.

## Languages

English (default), Thai, Arabic (RTL), French. Client-side switcher in `assets/i18n.js`
(localStorage key `bsvyne_lang`, `?lang=xx`, `data-i18n*` attributes).

## Local preview

```sh
python3 -m http.server 8080
```

## Structure

- `styles.css` — single stylesheet (design system + page styles)
- `assets/main.js` — nav, drawer, language, reveal, carousel, filters, form
- `assets/i18n.js` — four-language dictionary
- `assets/ref/` — imagery (hero, CTA, portfolio concepts, phoenix, logo badge)
- `manifest.webmanifest`, `_headers`, `sitemap.xml`, `robots.txt`

## Placeholders to replace

WhatsApp number, contact email, social links, testimonial and real client projects.
