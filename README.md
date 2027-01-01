# Tour de Gravois

- `docs/`: the site, served by GitHub Pages at tourdegravois.com
- `worker/`: Cloudflare Worker and D1 database that store check-ins and photos

Push to `main` to update the site. Run `npx wrangler deploy` in `worker/` to update the upload service.
