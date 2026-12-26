# Nuvio Swipe by 3 Hole Punch Media

v0.1.4 Test profile swipe sync. A mobile-first movie discovery companion, inspired by a community request. Independent of Nuvio.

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

## Historical isolated Nuvio write test (v0.1.2–0.1.3)

No TMDB token is needed. Connect to your Nuvio account, choose a non-primary unlocked profile named Test, then open Read profile data. All other profiles are read-only in the UI. The Test profile must be empty or contain only the two expected test records.

Tap the Interstellar (2014) button and confirm to add that one film to Plan to Watch. Tap The Matrix (1999) and confirm to mark that one film watched. Each action checks the selected profile number and freshly returned name and lock state, reads existing records, sends only one fixed movie, and checks the resulting Nuvio record. Existing expected records are not overwritten. Other data in the test profile blocks writes. Confirm both entries in the official app on the same Test profile; if the write cannot be confirmed, check the official app and refresh before trying again. Delete test entries manually if desired. There is no automatic undo or delete operation.

Cards remain read-only while connected. No arbitrary movie or bulk writes are exposed in this release. Credentials travel directly to api.nuvio.tv over HTTPS, never via the Worker. Password and tokens are not persisted; disconnect clears locally held session data. It does not revoke tokens on Nuvio. Restrict the test deployment to your own use.

## Mobile layout (v0.1.3)

The discovery card fills the available dynamic viewport and its action controls stay below the card, rather than below a scrolling page. Discovery settings are grouped in a dialog. Six sample movie poster paths come from the corresponding public TMDB movie pages; live discovery still requires TMDB_TOKEN. Nuvio profile inspection and the guarded v0.1.2 write test are unchanged.

## Test profile swipe sync (v0.1.4)

The maintainer confirmed the original isolated writes in the official Nuvio app. Connect and choose the unlocked non-primary profile named Test, then close the profile data dialog. Watched and Plan to Watch now write the current movie after explicit confirmation and read-back. The old fixed-film buttons have been retired. Skip and guest mode remain local. Other profiles remain read-only. Saved movie records include available poster, background, description, year and genre metadata. Existing saved or watched records are excluded and never intentionally overwritten; simultaneous changes from other clients cannot be made atomic by this prototype. Existing test records are not updated automatically. Undo is only available for local decisions; remove or change synced entries in Nuvio itself.

## Behavior and limitations

In guest mode, right swipe saves locally, left marks watched locally, down skips locally, and up opens details. When connected to Test, discovery cards can sync new movie records after confirmation. Other profiles are read-only. Buttons and keyboard arrows mirror the gestures. Skip persists on this browser. Guest decisions persist locally and are not uploaded when connecting. Live discovery has release/genre/decade filters and a shuffled discovery mode (not uniformly random across TMDB). Existing saved/watched movies are filtered using IMDb and/or TMDB IDs returned by TMDB. Existing library items are not overwritten. Movies only. No streams, downloads or external tracker writes.

The Nuvio RPC names and data fields are based on the official Android TV project's dev source as inspected in December 2026: SupabaseLibrarySyncRemoteDataSource.kt, WatchedItemsSyncService.kt, SyncClientIdentity.kt, TrackingWrites.kt, ProfileSyncService.kt, and SupabaseModels.kt. Login endpoint and public client key are from 3HPM's Nuvio Library Catalog integration. API calls are not officially documented for third parties and may change. Native library/watch-history interactions, alias deduplication, server CORS, profile lock handling, and synchronization to Nuvio clients need live testing. Concurrent external writes cannot be made atomic with our read-before-write approach. Tokens are not persisted or refreshed; reconnect after expiry. v0.1.1 read-only retrieval was successfully tested with a populated and an empty profile by the maintainer. The maintainer confirmed v0.1.2 writes in the official app; v0.1.4 arbitrary movie swipes still need live testing.

Before public launch: confirm Nuvio's permission for the integration, complete security/privacy and mobile browser review, implement the approved TMDB attribution logo per their branding requirements, verify live profile isolation, configure production abuse protection, and decide whether to support external tracking providers and optional personal TMDB keys. The API proxy has limited endpoints, a short cache and a rate limit; not a complete abuse defense.

## References

https://github.com/NuvioMedia/NuvioTV
https://github.com/chreid1973/nuvio-library-catalog
https://developer.themoviedb.org/docs/faq

This product uses the TMDB API but is not endorsed or certified by TMDB.
