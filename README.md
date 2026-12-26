# Nuvio Swipe by 3 Hole Punch Media

Private v0.1.0 proof of concept. A mobile-first movie discovery companion, inspired by a community request. Independent of Nuvio.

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

## Isolated Nuvio test

Use the dedicated test profile you created, not your everyday profile. Use a Nuvio email/password account (social-only login not supported), and ensure the test profile uses native Nuvio Sync rather than an external library/history provider. The prototype lists unlocked profiles only, requests a separate write consent, and keeps tokens in browser memory. Close or disconnect to clear the local session. It does not log out other Nuvio devices or revoke upstream tokens. Password and tokens never travel through the Worker; direct browser requests to api.nuvio.tv require Nuvio to permit cross-origin access. If blocked, stop and review with Nuvio; do not enter credentials on an unrelated site.

Open Connect Nuvio, sign in, select the dedicated test profile and enable experimental writes. Choose a movie not in that profile's library. Swipe right / Plan to Watch. Check the test profile in the official Nuvio app after cloud sync. Then find a different movie, swipe left / Watched, and check its watched marker. Verify your usual profile was not changed. If a write times out or verification fails, do not blindly retry; check the official app first. Skip and guest actions never call the Nuvio write RPC. Undo is local only; remote writes deliberately cannot be undone by this prototype. Remove the test entries inside Nuvio manually.

## Behavior and limitations

Swipe right saves to Plan to Watch, left marks a movie watched, down skips locally, up opens details. Buttons and keyboard arrows mirror the gestures. Skip persists on this browser. Guest decisions persist locally and are not uploaded when connecting. Live discovery has release/genre/decade filters and a shuffled discovery mode (not uniformly random across TMDB). Existing saved/watched movies are filtered using IMDb and/or TMDB IDs returned by TMDB. Existing library items are not overwritten. Movies only. No streams, downloads or external tracker writes.

The Nuvio RPC names and data fields are based on the official Android TV project's dev source as inspected in December 2026: SupabaseLibrarySyncRemoteDataSource.kt, WatchedItemsSyncService.kt, SyncClientIdentity.kt, TrackingWrites.kt, ProfileSyncService.kt, and SupabaseModels.kt. Login endpoint and public client key are from 3HPM's Nuvio Library Catalog integration. API calls are not officially documented for third parties and may change. Native library/watch-history interactions, alias deduplication, server CORS, profile lock handling, and synchronization to Nuvio clients need live testing. Concurrent external writes cannot be made atomic with our read-before-write approach. Tokens are not persisted or refreshed; reconnect after expiry. No verification has been performed against a real user account.

Before public launch: confirm Nuvio's permission for the integration, complete security/privacy and mobile browser review, implement the approved TMDB attribution logo per their branding requirements, verify live profile isolation, configure production abuse protection, and decide whether to support external tracking providers and optional personal TMDB keys. The API proxy has limited endpoints, a short cache and a rate limit; not a complete abuse defense.

## References

https://github.com/NuvioMedia/NuvioTV
https://github.com/chreid1973/nuvio-library-catalog
https://developer.themoviedb.org/docs/faq

This product uses the TMDB API but is not endorsed or certified by TMDB.
