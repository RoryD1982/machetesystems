# machete.systems website

A fast, static rebuild of [machetesystems.com.au](https://machetesystems.com.au), built with [Astro](https://astro.build).

## Pages

| Route | What it is |
| --- | --- |
| `/` | Home: services, how we work, testimonials |
| `/fba-services/` | Fulfilment by Amazon services, with the enquiry form built in |
| `/contact/` | Contact details and the full enquiry form |
| `/404` | Not found |

## Run it locally

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
npm run preview  # serve the built site
```

Node 20 or newer.

## The enquiry form

`src/components/ContactForm.astro` + `src/scripts/contact-form.ts`

- Three steps (about you, your business, your goals) with a progress bar
- Inline and summary validation (email, Australian phone formats, URLs, required groups, message length), screen-reader friendly
- Draft autosave for the browser tab, and `?service=<id>` deep links to pre-select a service
- Spam protection: hidden honeypot field, minimum fill time, and optional Cloudflare Turnstile
- Sends JSON to any form backend; on failure it keeps the answers and offers an email fallback

### Connecting it

Copy `.env.example` to `.env` (or set the variables in your host) and set:

| Variable | Purpose |
| --- | --- |
| `PUBLIC_FORM_ENDPOINT` | Where submissions are POSTed, e.g. a Formspree form URL or `https://api.web3forms.com/submit` |
| `PUBLIC_FORM_ACCESS_KEY` | Access key, if the service needs one (Web3Forms) |
| `PUBLIC_TURNSTILE_SITE_KEY` | Optional Cloudflare Turnstile site key |
| `PUBLIC_FORM_DEMO` | `true` for preview builds only: submissions are not sent |

If no endpoint is set, the form tells visitors to email hello@machete.systems instead of silently dropping enquiries.

## Editing content

Contact details, navigation, testimonials, process steps and photo choices live in `src/data/site.ts`.

## Images

Photos are free-licence images from [Unsplash](https://unsplash.com/license), served from Unsplash's CDN at responsive sizes. Swap any photo by changing its ID in `src/data/site.ts`.
