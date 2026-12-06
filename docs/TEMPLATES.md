# Templates: adding content

Ready-made starting points live in `docs/templates/`. Copy, fill in, delete the
comment lines. After pushing to `main`, GitHub Actions builds and publishes.

| To add | Copy | Put it in | Notes |
|---|---|---|---|
| A writeup | `templates/writeup.md` | `_posts/YYYY-MM-DD-name.md` | Event name: `_data/events.yml`. Images: `assets/images/<event>/<challenge>/` |
| A pentest note | `templates/pentest-note.md` | `_posts/YYYY-MM-DD-name.md` | Needs `pentest` in categories or tags. The Pentest page fills in by itself |
| A project | `templates/project-entry.yml` | end of `_data/projects.yml` | Delete the `[]` line on the first entry |
| A resource | `templates/resource-entry.yml` | `_data/resources.yml` | New entry in a topic, or a whole new topic |

The Projects page, the Pentest page and the Projects section on the home page
are empty until the first entry exists. Your previous projects are saved in
`templates/projects-previous.yml` if you want any of them back.

## Keeping words untranslated

* Site-wide (your handle, event and tool names, exploitation terms):
  the `keep:` list in `_data/translation.yml`.
* For one writeup only: `keep: ["Term one", "term_two"]` in its front matter.
* Code blocks, inline code, hex values, paths, flags and `snake_case` names are
  always kept.
* To protect one spot in a layout, add `translate="no"` to its HTML tag.

## Writing so it translates well

Short sentences, one idea each. Avoid idioms and puns ("rabbit hole",
"smashing the stack"), say the plain thing and put the technical name in code
formatting. Keep headings short and descriptive. Machine translation follows
the English closely, so clear English gives clear results in every language.
