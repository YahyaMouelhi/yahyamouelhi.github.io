# Translation proxy (optional)

The site translates with Google's website translator by default. It needs no
key, but Google no longer signs up new sites for it and may retire it. This
folder holds the alternative: a Cloudflare Worker that keeps a DeepL key on
the server and answers the small API the site's `endpoint` provider speaks.

Nothing here is built or deployed with the site (`tools/` is excluded in
`_config.yml`).

## Deploy

```sh
cd tools/translate-worker
npx wrangler login
npx wrangler secret put DEEPL_KEY      # paste the DeepL key (free keys end in :fx)
npx wrangler deploy                    # prints https://ym-translate.<you>.workers.dev
```

Check `ALLOW_ORIGIN` in `wrangler.toml` matches the site's origin.

## Switch the site to it

In `_data/translation.yml`:

```yaml
provider: endpoint
endpoint:
  url: "https://ym-translate.<you>.workers.dev"
```

Rebuild. The picker then lists DeepL's target languages (about 30, fewer than
Google's 248), translations are cached per language in the visitor's browser,
and code, commands and addresses are still never sent for translation.

A self-hosted LibreTranslate server works the same way: point `endpoint.url`
at it.
