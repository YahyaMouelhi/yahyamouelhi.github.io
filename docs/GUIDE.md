# 4N7H4R4X: site handoff

Everything needed to run, edit and publish **yahyamouelhi.github.io**: the full
site, every picture and video it uses, and the original art those files were
made from.

```
4N7H4R4X-final/
├── README.md        ← this guide (also in site/docs/GUIDE.md)
├── site/            ← the website itself: a Jekyll project, ready to push to GitHub
├── source-art/      ← the original, full-size pictures and videos (pfp, artwork, clips)
└── extras/          ← files no page uses any more, kept just in case
```

---

## 1. Run it on your computer

The site is built with **Jekyll** and the **Chirpy** theme (installed as a Ruby gem;
the theme's own files are *not* in this folder, only the overrides).

**Option A: Ruby installed (Windows: RubyInstaller 3.3 with DevKit)**

```bash
cd site
bundle install              # first time only
bundle exec jekyll serve    # then open http://127.0.0.1:4000
```

**Option B: Docker (no Ruby needed)**

```bash
cd site
docker run --rm -it -p 4000:4000 -v "${PWD}:/site" -w /site ruby:3.3 \
  bash -c "bundle install && bundle exec jekyll serve -H 0.0.0.0 --force_polling"
```

(On Windows `cmd`, replace `${PWD}` with `%cd%`.) VS Code users can also use
**Reopen in Container**: the `.devcontainer/` folder sets it up.

Jekyll rebuilds by itself when a file changes (a few seconds). Changes to
`_config.yml` need a restart. The built site goes into `site/_site/`. Never
edit that folder, because it is overwritten on every build.

## 2. Publish it

`site/` is the GitHub repository (the `.git` folder is included, linked to
`github.com/YahyaMouelhi/yahyamouelhi.github.io`). To publish:

```bash
cd site
git add -A
git commit -m "New theme"
git push
```

GitHub Actions (`.github/workflows/pages-deploy.yml`) builds and deploys on
every push to `main`. In the repository: **Settings → Pages → Source: GitHub
Actions**. The workflow also checks internal links. If it fails, the Actions
tab shows the broken link.

---

## 3. Where everything is

All paths below are inside `site/`.

### Settings and navigation

| What | File |
|---|---|
| Site title, description, URL, avatar, GitHub/LinkedIn, timezone | `_config.yml` |
| Navbar items and their order (Home, Writeups, Categories, Projects, Pentest, Resources, Whoami) | `_data/gate.yml` |
| Navbar markup (links, search, language, theme button) | `_includes/topbar.html` |
| Phone menu | `_includes/sidebar.html` |
| Footer (brand, Explore and Elsewhere links, copyright, "made by Xav" signature) | `_includes/footer.html`, styles in `_sass/ym/_footer.scss` |
| Favicons (round pfp) | `assets/img/favicons/` + `_includes/favicons.html` |
| Contact icons used by Chirpy | `_data/contact.yml` |

### Pages

| Page | Layout / content | Data it reads |
|---|---|---|
| Home | `_layouts/home.html` (loader, hero, 01 Latest writeups, 02 Projects, 03 About) | `_data/projects.yml` |
| Writeups list | `_layouts/writeups.html`, tab file `_tabs/writeups.md` | `_data/difficulty.yml`, `_data/events.yml` |
| One writeup | `_layouts/post.html` | `_data/archive.yml` (art by difficulty) |
| Projects | `_layouts/projects.html`, card: `_includes/ym/project.html` | `_data/projects.yml` |
| Pentest | `_layouts/pentest.html` | `_data/pentest.yml` |
| Whoami | `_tabs/whoami.md` (the terminal) | script: `assets/js/ym/term.js` |
| Resources | `_layouts/resources.html` | `_data/resources.yml` |
| Categories / Tags | `_tabs/categories.md`, `_tabs/tags.md` (Chirpy) | n/a |

The order and icon of each tab page is in the front matter of its `_tabs/*.md`
file. The navbar itself follows `_data/gate.yml`.

### Writeups

* One Markdown file per writeup in `_posts/`, named `YYYY-MM-DD-name.md`.
* Front matter used by the theme:

  ```yaml
  ---
  title: "Ramadan CTF 2026 - Zakat"
  date: 2026-03-16 08:50:00 +0100
  categories: [ramadan_ctf_2026]          # the event (display name in _data/events.yml)
  tags: [pwn, heap, writeup, medium-hard]
  difficulty: medium-hard                 # easy | easy-medium | medium | medium-hard | hard ...
  ---
  ```

* `difficulty` picks the colour/ring (`_data/difficulty.yml`) **and** the
  background art behind the writeup (`_data/archive.yml` → `tiers`). Each
  writeup always gets the same picture from its tier's list. Add files to a
  list to vary them more.
* Writeup screenshots: `assets/images/<event>/<challenge>/`.

### The look (CSS)

`assets/css/ym.scss` compiles every file in `_sass/ym/`, in this order:

| File | What it styles |
|---|---|
| `_tokens.scss` | **Colours and fonts.** Dark = mixin `abyss`, light = `vellum`. Also forces Whoami to stay dark. Change a colour here and the whole site follows. |
| `_base.scss` | page basics, type, links |
| `_chrome.scss` | navbar, phone menu, footer layout |
| `_sigil.scss` | the difficulty rings next to writeups |
| `_content.scss` | text inside writeups (code blocks, tables, quotes) |
| `_lists.scss` | lists of writeups |
| `_front.scss` | **home page**: loader, hero, eclipse fallback, stats, sections, and at the bottom the **background pictures** of the hero and each section |
| `_writeup.scss` | a writeup's header and layout |
| `_sections.scss` | Writeups / Projects / Pentest / Resources pages and **the Whoami terminal** |
| `_footer.scss` | the footer |
| `_translate.scss` | the language picker, and layout rules for translated pages |
| `_power.scss` | cursor, writeup art, footer signature, hover effects |
| `_motion.scss` | reduced-motion rules |

`_sass/custom/variables-override.scss` adjusts Chirpy's own variables.

### Scripts

| File | What it does |
|---|---|
| `assets/js/ym/power.js` | animations (GSAP): loader, title reveals, scroll reveals, custom cursor, projects side-scroll, nav and footer scramble effects, video loops |
| `assets/js/ym/eclipse.js` | the **eclipse** on the home page (WebGL shader: corona, rays, flares, bright spot following the mouse). The plain CSS version (`.hero__sun` in `_front.scss`) shows when WebGL is off |
| `assets/js/ym/term.js` | the **Whoami terminal**: typing intro, commands, history, Tab completion, the `flag.txt` puzzle (`FLAG` constant near the top) |
| `assets/js/ym/site.js` | dark/light switch (saved in the browser), small helpers |
| `assets/js/ym/translate.js` + `languages.json` | translation picker (settings in `_data/translation.yml`, optional worker in `tools/translate-worker/`) |
| `assets/js/vendor/` | GSAP 3 + ScrollTrigger, SplitText, ScrambleText (local copies, no CDN) |

Scripts are loaded in `_includes/metadata-hook.html` (and `_includes/ym/boot.html`
sets things up before the page paints). `term.js` only loads on Whoami.

### Fonts

`assets/fonts/`: Archivo (text and big titles), JetBrains Mono (code,
terminal, small labels), Road Rage (the 4N7H4R4X wordmark on the loader;
only those letters are included). Licences are next to each font.

---

## 4. Pictures and videos

Everything the pages show is in **`site/assets/img/plates/`**. They are grayscale,
web-sized copies. The originals are in **`source-art/`**.

| Site file | Used for | Made from (`source-art/`) |
|---|---|---|
| `home-hero.webp` | home, behind "Breaking Binaries" | `132f21d3bb0988beb33d9d907646d3a5.jpg` (white gutter between the 2 panels removed) |
| `home-writeups.webp` | home, 01 Latest writeups | `ww.png` |
| `home-projects.webp` | home, 02 Projects | `1000.png` |
| `home-about.webp` | home, 03 About | `Manga_E77_True_You.webp` (top with speech bubbles cropped off) |
| `loop-whoami.mp4` + `-poster.webp` | Whoami background | `The_Honored1_ssspin.io_….mp4` (rotated to landscape, no sound, 30 fps) |
| `plate-*.webp`, `loop-easy.mp4`, `loop-hard.mp4` | writeup backgrounds by difficulty (`_data/archive.yml`) and page headers | the other images and clips in `source-art/` (list in `tools/media/process_media.py`) |
| `assets/images/avatar-4n7h4r4x.webp` | profile picture (loader, the dotted portrait in About, sidebar) | `pfp.jpg` |
| `assets/img/favicons/*` | browser tab icon (round) | `pfp.jpg` |

`source-art/` also has `100w0.png` and `1w000.png`, which aren't used yet.

**Swapping a picture:** replace the file in `assets/img/plates/` with one of the
**same name** and you're done. To use a new name, change it in
`_layouts/home.html` (home backgrounds) or `_data/archive.yml` (writeup art).
How strong a picture shows (opacity, grayscale, fade) is set in CSS:
`_front.scss` (home: `.hero__bg`, `.front-art`), `_power.scss` (writeups:
`.folio-art`), `_sections.scss` (Whoami: `.whoami-bg`).

Converting a new image (keeps it light): any editor, or
`python -c "from PIL import Image; Image.open('in.png').convert('L').save('out.webp', quality=72)"`.
A new background video (needs ffmpeg):

```bash
ffmpeg -i in.mp4 -an -vf "fps=30,scale=1280:-2,format=yuv420p" -c:v libx264 -crf 30 -movflags +faststart out.mp4
```

---

## 5. Quick recipes

| I want to… | Do this |
|---|---|
| Add a writeup | new file in `_posts/` (front matter above), images in `assets/images/…` |
| Add an event name | `_data/events.yml` |
| Add a project | `_data/projects.yml` (empty for now; delete the `[]` line and paste `docs/templates/project-entry.yml`) |
| Change the about text on Whoami | `_tabs/whoami.md`, inside the `data-out="about"` block |
| Change skills / links / Discord on Whoami | same file, blocks `skills`, `links`, `discord` |
| Add a terminal command | `assets/js/ym/term.js` → `COMMANDS` (and `resolve` for aliases) |
| Change the hidden flag | `term.js` → `var FLAG = '…'` |
| Change the home hero text | `_layouts/home.html` (hero section) |
| Change the "About" text on the home page | `_layouts/home.html`, section `front-about` |
| Change colours | `_sass/ym/_tokens.scss` |
| Add a resource, project, writeup or pentest note from a template | `docs/TEMPLATES.md` |
| Keep a word untranslated | `keep:` list in `_data/translation.yml`, or `keep:` in one post's front matter |
| Change the footer signature | `_includes/footer.html` (`xav-sig`) + styles in `_power.scss` |

## 6. Not in use

* `_includes/ym/atelier.html`, `_includes/ym/glyph.html` and `_data/atelier.yml`
  belong to an earlier design and no page includes them. They're safe to delete.
* `extras/unused-assets/` holds files removed from the site because nothing
  loads them any more: the old sword cursor, `lenis.min.js` (smooth scrolling,
  replaced by native scroll) and old shader notes.
* `extras/old-notes/DESIGN.md` is the first design write-up. It's outdated; this
  guide replaces it.

## 7. Credits and licences

* Theme base: **Chirpy** by Cotes Chung (MIT), `site/LICENSE`.
* Animations: **GSAP** (free under GreenSock's standard licence).
* Fonts: SIL Open Font Licence (Archivo, JetBrains Mono), Road Rage licence in its folder.
* The artwork in `source-art/` and its copies in `assets/img/plates/` come
  from the Berserk manga and from fan art, supplied by the site owner. That
  art belongs to its creators. Keep that in mind before using it anywhere
  else.
* Design and build: **Xav** (github.com/misindexedxavr).
