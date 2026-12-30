# Vectoria API deployment

The GitHub Pages site is static. PvP rooms, shared solo scores, and analytics use the Node API in `site/server`.

## Deploy with Render

1. Create a Render account and choose **New → Blueprint**.
2. Select the `sy-thepatterns/vectoria` repository. Render will detect `render.yaml`.
3. Set `VECTORIA_ADMIN_TOKEN` to a long random secret. Leave `VECTORIA_DATA_FILE` and `VECTORIA_ALLOWED_ORIGIN` as configured.
4. Deploy the service and copy its HTTPS URL, for example `https://vectoria-api.onrender.com`.
5. In GitHub, open **Settings → Secrets and variables → Actions → Variables** for `sy-thepatterns/vectoria`.
6. Add a repository variable named `VECTORIA_API_BASE` with the value `https://vectoria-api.onrender.com/api`.
7. Run the **Deploy Vectoria to GitHub Pages** workflow again.

Check the backend with:

```text
https://vectoria-api.onrender.com/api/health
```

The persistent disk keeps matches, scores, and event data across service restarts. The Render `starter` plan is used because persistent disks are not available on the free web-service tier.
