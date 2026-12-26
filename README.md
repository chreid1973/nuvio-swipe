# Nuvio Swipe by 3 Hole Punch Media

v0.1.1 read-only connection test. A mobile-first movie discovery companion, inspired by a community request. Independent of Nuvio.

## Fastest deployment

This first build serves the static frontend and API from one Cloudflare Worker, avoiding GitHub Pages configuration and cross-origin TMDB proxy requests. Keep it private while validating Nuvio integration. A separate Pages deployment can come later.

1. Create a new private GitHub repository called nuvio-swipe, or unpack the project locally. Do not commit any credentials.
2. In the project directory, run:
   
   ```sh
   npm install
   npm test
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put TMDB_TOKEN
   ```

   Paste your TMDB **API Read Access Token** (v4 Bearer token), not the shorter v3 API key. Wrangler prints the actual Worker URL. Use that URL to test. Configure a custom domain only after validation.

3. Configure Cloudflare Access for the entire Worker hostname before entering Nuvio credentials. Restrict access to your own email while testing.
4. Open the Worker page. Confirm live discovery is shown, and that movie posters load. Guest mode does not contact Nuvio. When no TMDB secret is configured, a small local demo is available instead.

## Isolated Nuvio connection test (v0.1.1)

Use your dedicated test profile. No TMDB token is needed for this test. Open Connect Nuvio, sign in, select an unlocked profile, and choose Read profile data. The view lists library items and watched records with counts, content type, status, and title/ID. Search, page through results, or refresh manually. No Nuvio writes are exposed by the interface in this release; save and watched are disabled while connected. Skip remains local. Disconnect clears the displayed profile data and session from memory.

Credentials go directly to api.nuvio.tv over HTTPS; no passwords or session tokens are sent to the 3HPM Worker. Password and token are not persisted. Close the page or disconnect to clear the local session; this does not revoke upstream tokens. Cloudflare Access or other private-host restriction is recommended for the initial test. Social-only login is not supported.

After the read-only test succeeds, enable and test native Nuvio Sync writes in a separate release using this test profile, not your everyday profile.

## Behavior and limitations

In guest mode, right swipe saves locally, left marks watched locally, down skips locally, and up opens details. When connected, this release only reads Nuvio data; save/watched gestures and buttons are blocked. Buttons and keyboard arrows mirror the gestures. Skip persists on this browser. Guest decisions persist locally and are not uploaded when connecting. Live discovery has release/genre/decade filters and a shuffled discovery mode (not uniformly random across TMDB). Existing saved/watched movies are filtered using IMDb and/or TMDB IDs returned by TMDB. Existing library items are not overwritten. Movies only. No streams, downloads or external tracker writes.

The Nuvio RPC names and data fields are based on the official Android TV project's dev source as inspected in December 2026: SupabaseLibrarySyncRemoteDataSource.kt, WatchedItemsSyncService.kt, SyncClientIdentity.kt, TrackingWrites.kt, ProfileSyncService.kt, and SupabaseModels.kt. Login endpoint and public client key are from 3HPM's Nuvio Library Catalog integration. API calls are not officially documented for third parties and may change. Native library/watch-history interactions, alias deduplication, server CORS, profile lock handling, and synchronization to Nuvio clients need live testing. Concurrent external writes cannot be made atomic with our read-before-write approach. Tokens are not persisted or refreshed; reconnect after expiry. No verification has been performed against a real user account.

Before public launch: confirm Nuvio's permission for the integration, complete security/privacy and mobile browser review, implement the approved TMDB attribution logo per their branding requirements, verify live profile isolation, configure production abuse protection, and decide whether to support external tracking providers and optional personal TMDB keys. The API proxy has limited endpoints, a short cache and a rate limit; not a complete abuse defense.

## References

https://github.com/NuvioMedia/NuvioTV
https://github.com/chreid1973/nuvio-library-catalog
https://developer.themoviedb.org/docs/faq

This product uses the TMDB API but is not endorsed or certified by TMDB.
