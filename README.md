# shailendrasekhar.github.io

Personal site of Shailendra Sekhar, PhD student at the Robotics Research Center, IIIT Hyderabad.
Built with [Astro](https://astro.build), deployed to GitHub Pages by GitHub Actions.

The previous hand-written site lives on the `legacy` branch.

## Run it

```sh
npm install
npm run dev       # http://localhost:4321
npm run check     # type-check the .astro and .ts files
npm run build     # static site in dist/
npm run preview   # serve dist/
```

## Where things live

| What | Where |
| --- | --- |
| News items | `src/data/news.ts` |
| Publications | `src/data/publications.ts` |
| Projects | `src/data/projects.ts` |
| Timeline and LEGO builds | `src/data/timeline.ts` |
| Email, links, analytics code | `src/data/site.ts` |
| Colours, type, spacing | `src/styles/tokens.css` (mirrors the "Shailendra Sekhar" design system in Claude Design) |
| Intro, theme, scroll effects | `src/scripts/ui.ts` |
| The home hero town and "Take the wheel" (three.js) | `src/scripts/drive.ts` |
| About page photos | `src/assets/about/` (resized at build time), listed in `src/data/timeline.ts` |
| CV | `public/cv.pdf` (replace the file to update it; the header links to it) |

**Add a LEGO photo:** put the image in `public/lego/` and add `src: '/lego/your-photo.jpg'` to an entry in `builds` in `src/data/timeline.ts`.

**Turn on the contact form:** go to [web3forms.com](https://web3forms.com), enter the address messages should go to, and put the access key they email you in `contactKey` in `src/data/site.ts`. The form on About and the "Contact" links in the home hero and footer appear once it is set. Your address is never in the page; the key is safe to publish, as it can only send to you.

**Turn on analytics:** create a free site at [goatcounter.com](https://www.goatcounter.com) and put its code in `goatcounter` in `src/data/site.ts`. No cookies, so no consent banner.

## Private workspace

The `/private/` route is intentionally absent from public navigation and the sitemap. It contains only the sign-in interface; private content must live in Supabase, never in the static site or this repository. The frontend uses Supabase's public publishable key, while row-level security in `supabase/migrations/20261202130000_private_workspace.sql` restricts private notes to a user explicitly added to `private_access_allowlist`.

To enable it:

1. In Supabase **Authentication → URL Configuration**, set the Site URL to `https://shailendrasekhar.github.io` and add `https://shailendrasekhar.github.io/private/` to the allowed redirect URLs. Keep the default Magic Link email template using `{{ .ConfirmationURL }}`.
2. In Supabase Auth settings, disable new user sign-ups. Add your account from the Supabase dashboard; do not put your email in this repository.
3. Run the migration in the Supabase SQL Editor. In the Auth users list, copy your account's user ID, then add only that ID to `public.private_access_allowlist` from the SQL Editor:
   ```sql
   insert into public.private_access_allowlist (user_id) values ('<your-auth-user-id>');
   ```
4. Copy the project URL and public publishable key to a local `.env.local` file using `.env.example` as a template. Add the same values as GitHub Actions repository variables named `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

The publishable key is designed for browser use and is safe to publish only with the migration's row-level security policies in place. Never use or publish a secret/service-role key. The login uses a tab-scoped session and a magic link redirected to `/private/`; it does not create accounts. Private routes are excluded from analytics and the sitemap. A `noindex` tag is not an access control; authorization is enforced by Supabase RLS.

## The home hero

On screens 900px and wider, a live 3D town plays behind the home hero: the autopilot drives, a slow drone camera follows it and drifts with the pointer. "Take the wheel" drives it in place: the copy steps aside, the HUD and controls come up, and Esc (or scrolling away) hands it back to the autopilot. three.js loads after the page (and the intro) is on screen, and not at all on phones or with Save-Data on; phones get the line-drawn dashcam in `src/components/HeroDashcam.astro`. The "Take the wheel" button only appears once the town is running, so Save-Data or a browser without WebGL never shows a dead button. Until someone takes the wheel the town renders at 30 fps. Under reduced motion it holds one still frame, and only moves while someone is driving. The old `/drive` page redirects to the home page.

`public/og.jpg`, the link-preview image, is a 1200×630 screenshot of the home page with the town running. Paper pages can pass their own 1200×630 image to `Base` (see `public/research/imitation-bt/og.jpg`).

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`: type-check, build, deploy. Pull requests run the type-check and build only. In the repository settings, Pages must use **GitHub Actions** as its source.
