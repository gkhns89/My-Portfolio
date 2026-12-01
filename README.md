# gokhan.codes

Personal portfolio of **Gökhan Şişman**, full-stack developer. Live at **[gokhan.codes](https://gokhan.codes)**.

![gokhan.codes preview](public/assets/og-card.jpg)

A bilingual (Turkish / English) single-page site with light and dark themes, an animated hero, and a
small admin panel that edits the site content without a redeploy.

## Features

- **Projects, skills and profile** in Turkish and English. The language follows the browser and can be
  switched; the choice is remembered.
- **Light / dark theme** that follows the system setting and remembers a manual choice.
- **Animated hero**: a Lottie animation recoloured to the brand palette, lazy-loaded so it does not
  slow the first paint, and paused for users who prefer reduced motion.
- **Admin panel at `/admin`**:
  - Forms are generated from the content JSON Schema, with side-by-side TR/EN fields.
  - List items can be added, removed and reordered.
  - Images can be uploaded.
  - Content is validated live, and every publish keeps a restorable history.
- **Content API in PHP**, so it runs on ordinary shared hosting:
  - Published content is public and cacheable (ETag).
  - Writes need an admin session, a CSRF token and server-side schema validation.
  - Login attempts are rate-limited.
- **Resilient loading**: the site renders the bundled content immediately when the API is unreachable.
  It shows the last published content from cache on repeat visits.

## Tech stack

| Area | Technology |
| --- | --- |
| Front end | React 19, React Router 7, Vite 8, Tailwind CSS 4 |
| Animation | lottie-react (lottie-web light player) |
| Content | JSON + JSON Schema (2020-12), validated with Ajv in the browser and a PHP validator on the server |
| API | Plain PHP 8 (no framework), file-based storage outside the web root |
| Tests | Vitest, Testing Library, jsdom, and an end-to-end suite against a real PHP server |

## Project structure

```text
index.html                 Vite entry, meta and social preview tags
vite.config.js             dev proxy for /api, build output in build/, test setup
src/
├── content/               site.json (all text, links, images), content.schema.json, content provider
├── Components/            Header, Hero (+ HeroArt), Skills, Profile, Projects, Footer
├── admin/                 /admin: login, schema-driven editor, API client
└── Sources/Animations/    hero animation (generated)
public/
├── api/                   PHP content API (copied into the build)
├── images/projects/       project screenshots (WebP)
└── .htaccess              Apache/LiteSpeed rules (HTTPS, SPA routing, caching)
scripts/admin-password.php generates the admin config with a password hash
tests/                     API end-to-end tests
```

## Getting started

Requires Node.js 22+ (developed on 24).

```bash
npm install
npm run dev        # http://localhost:3000
```

The site works on its own with the bundled `src/content/site.json`. To run the admin panel locally you
also need PHP 8+:

```bash
npm run admin:password   # creates portfolio-data/config.php (git-ignored)
npm run api              # PHP API on 127.0.0.1:8000, proxied by Vite under /api
```

Then open `http://localhost:3000/admin`.

## Tests

```bash
npm test                 # watch mode
npx vitest run           # single run
```

The API suite in `tests/api.integration.test.js` starts `php -S` with a temporary data folder. It is
skipped when PHP is not installed. It can also target another PHP version, for example in Docker:

```bash
API_TEST_URL=http://127.0.0.1:8081 API_TEST_DATA_DIR=<data dir of that server> npx vitest run tests/api.integration.test.js
```

## Deployment

Any host with **PHP 8.0+** and Apache or LiteSpeed works.

1. `npm run build`, then upload the contents of `build/` to the site's web root. Include the hidden
   `.htaccess` files: the one at the root, `api/.htaccess` and `api/lib/.htaccess`.
2. Create a folder named `portfolio-data` **one level above the web root**, so it is not reachable from
   the browser.
   - Put the output of `php scripts/admin-password.php` in it as `config.php`.
   - The API also stores published content, history, uploads and sessions in this folder, so redeploys
     never touch them.
3. Open `/api`. It should return a small JSON document; on PHP 7.x it returns a clear version error
   instead.
4. Open `/admin`, sign in and publish once. From then on the live content comes from the API.

To bring content changes made in `site.json` (e.g. new projects) to the live site, deploy the build. Then
use **"Repodaki sürümü taslağa al"** (load the repository version into the draft) in the admin panel,
review it and publish.

## Content model

All visible text, links and image paths live in `src/content/site.json`. Language-dependent fields are
`{ "tr": "…", "en": "…" }`; interface labels are under `ui.tr` / `ui.en`.

When adding a field or section:

- Update `site.json` and `content.schema.json` together.
- Read the new field in the component through `useContent()`.
- The schema drives both validation and the admin forms.
- If the structure changes incompatibly, bump `version`.

## Credits

The hero animation is adapted from a [LottieFiles](https://lottiefiles.com) animation: recoloured, with
its background removed and the G.Codes logo placed on the laptop.
