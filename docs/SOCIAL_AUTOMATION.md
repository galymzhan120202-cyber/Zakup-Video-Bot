# Zakup social publishing

**Current operating state: paused by the owner.** `auto-produce.yml` and `social-publish.yml` are disabled, and `ZAKUP_PUBLISH_ENABLED=false`. The activation history below records earlier tests, not permission to resume. Caption changes do not reactivate either workflow.

## Shared platform descriptions

Instagram Collab is configured in `config/channels.json` as `instagramCollaborators: ["zakupkz_official"]`, the second account supplied by the owner. New Instagram Reels request this collaborator via Buffer's `InstagramPostMetadataInput.collaborators`; the primary publisher remains `zakup.ai`. The list is frozen in the encrypted job before upload, and existing post receipts are never recreated. Set the list to `[]` to disable collaboration for new jobs. TikTok and YouTube payloads are unaffected.

Collab preparation is code-tested only (40 tests pass); no post or invitation was sent while the bot is paused. Before activation, verify that the Buffer Instagram connection is authorized through the linked Facebook Page, as required for collaborators, and test an automatic draft. The collaborator must accept Instagram's invitation for the post to appear on both profiles; automatic acceptance is not implemented. [Buffer API field](https://developers.buffer.com/types/InstagramPostMetadataInput.html) · [Facebook connection requirements](https://support.buffer.com/en-us/articles/getting-instagram-advanced-analytics-and-locations-facebook-authorization-required-acaC8V633l).

Manage verified profile URLs only in `config/channels.json`. Instagram `zakup.ai` and TikTok `zakupai` were confirmed in the connected Buffer accounts; the YouTube canonical channel URL uses the ID verified through OAuth (`UC71FKcCk0X_i7nfBGZ0IrJQ`). No Dara account URLs or credentials are used.

`src/descriptions.mjs` supplies `buildDescription` to the CLI, content-library generation, production caption exports, Buffer post payloads and YouTube metadata. Instagram/YouTube captions start with «Сілтемелер профильде» / «Ссылки в профиле». TikTok captions explicitly point to the Instagram profile from `config/channels.json` because TikTok has no website field yet. All captions retain the browser fallback to `prozakup.com.kz`. The shared video names the Instagram account on the final card, and all baseline/audience CTA narration names Instagram and the on-screen address. The owner reported adding Instagram profile links; the agent has not independently clicked them. TikTok profile copy is prepared for the owner to paste. Each platform appends the other two networks under `Біз басқа желілерде:` or `Мы также здесь:`. The function preserves the existing website/app/campaign text, removes repeated URLs, replaces its previously appended block and enforces platform limits before publishing. Blank/placeholder profile values are omitted during generation but stop all publication before an external upload or post. Existing saved publication receipts remain unchanged.

See [six complete examples](DESCRIPTION_EXAMPLES.md). Rebuild and verify them without network access using `node scripts/description-examples.mjs`. The automated checks compare all six language/platform examples with outgoing API payloads and cover idempotence, saved legacy captions, source narration, required-link preservation and missing-profile publication blocking.

See [profile-link behavior and remaining account checks](PROFILE_LINKS.md). The website/app/social URL strings are retained as reference text; this does not make Shorts or other captions clickable. Previously published videos and saved receipts are not rewritten.

Daily automation was enabled on December 2, 2026 after the private/draft smoke test and Production OAuth renewal passed. Production servers are not used or changed. Generation continues at 09:17 Asia/Almaty. A separate GitHub Actions worker runs at 10:47, schedules one verified release for `ZAKUP_PUBLISH_TIME` (default 18:00 Asia/Almaty), and runs with concurrency group `zakup-social-publishing`. GitHub schedules may be delayed. If the selected slot is too close, a new job uses the next day. An in-flight upload never silently changes slots.

## Accounts checked in the owner's browser on 2026-12-02

| Platform | Account | Pinned ID | Observed state |
|---|---|---|---|
| YouTube | @ZakupAiYT / Zakup Ai | UC71FKcCk0X_i7nfBGZ0IrJQ | API channel check, forced token refresh, private upload and processing passed |
| Instagram | zakup.ai | 6b0fdd3f8541f09ecb198887 | Connected in Buffer; Reel composer shows Automatic |
| TikTok | zakupai | 6b0fdd708541f09ecb1989c5 | Connected in Buffer; composer shows Automatic |

Buffer email verification was completed by the owner. `BUFFER_API_TOKEN` is now saved in Actions Secrets. The live read-only `buffer-check` passed for both pinned channels: https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/46855612076 . Google Cloud project `gen-lang-client-0961589935` has YouTube Data API v3 enabled, Desktop client `Zakup Video Bot Desktop`, and OAuth publishing status In production. The owner reauthorized in Production; forced refresh and channel verification passed in Actions run 46860235601. The renewed token is saved in Actions Secrets and the separate encrypted checkpoint. Google still shows the unverified-app consent warning; Production status is not Google verification.

Instagram automatic publishing requires a Professional (Business or Creator) account. The observed Automatic Reel option confirms availability in Buffer; the exact Business/Creator subtype was not inspected. Notify Me is never considered a completed integration.

## Credentials

Local client JSON: `.secrets/youtube-client.json`. Local token: `.state/youtube-token.json`. Both directories and `.env.local` are ignored. Use `node --env-file=.env.local scripts/social.mjs auth` for the Desktop OAuth loopback/PKCE flow. Choose Zakup. It requests `youtube.upload`, `youtube.readonly`, offline access, and rejects any channel except the pinned ID before saving tokens.

Create a **Zakup-only** 32-byte random key, base64 encoded, as GitHub Actions Secret `ZAKUP_STATE_KEY`. Keep a separate recovery copy. Do not print it or reuse another project's key. Secrets: `BUFFER_API_TOKEN`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `YOUTUBE_CLIENT_JSON_B64`, `YOUTUBE_TOKEN_JSON_B64` (base64 of the two JSON files). Variables: `CLOUDINARY_CLOUD_NAME`, `ZAKUP_PUBLISH_ENABLED=false`, `ZAKUP_PUBLISH_TIME=18:00`, and optional overrides for the pinned channel IDs in `.env.example`.

Buffer key: `account:read`, `posts:read`, `posts:write`; other scopes are unnecessary for this integration. The actual created key expires January 1, 2027; replace the GitHub secret before expiration. Never include it in screenshots, chat, public commits or Actions output. Cloudinary must belong to Zakup; use standard public `video/upload` delivery, not authenticated/private/signed expiring delivery. The worker uploads under `zakup/<sha256>` with overwrite disabled and anonymously downloads the returned MP4 to verify its hash.

## Google setup and long-term OAuth

Enable YouTube Data API v3 in the Zakup Google Cloud project. Complete the consent screen, add the two YouTube scopes, then create a **Desktop app** client and download its JSON to the ignored path above. During Testing, add the Zakup Google account as a test user. External OAuth apps in Testing issue refresh tokens that expire in seven days for these scopes. For unattended use, move the consent application to Production and complete any verification Google requires for its actual audience/scopes. Reauthorize after changing status as needed, then run the forced refresh/channel check. Revocation and other token expiry conditions can still require reconnecting; a refresh token is not a permanent guarantee. Check the current API project's actual publishing behavior in the private smoke test and subsequent scheduled receipt rather than assuming a public upload is permitted.

## Run and verify

After reauthorizing (for example after moving Google OAuth to Production), update `YOUTUBE_TOKEN_JSON_B64` and explicitly run `renew-auth`. This verifies the renewed token's channel and forced refresh before saving it into the encrypted checkpoint. Normal runs never replace a newer checkpoint token with a bootstrap secret. Existing publication receipts remain intact.

1. Finish secrets and keep `ZAKUP_PUBLISH_ENABLED=false`.
2. Actions → **Zakup social publishing** → run `check` with `initialize=true` once. Subsequent runs use `initialize=false`. This creates a dedicated encrypted state release and verifies refresh, channel ownership and Buffer availability.
3. Run `smoke`, optionally setting `release_tag=auto-5f99f7266d265d83cf2e`. It uploads one private YouTube video and one draft to each Buffer channel. It does not publicly post.
4. Run `status` after YouTube processing finishes. Only successful processing + private privacy + two automatic Buffer drafts mark the encrypted smoke gate verified. Inspect both drafts' previews and links in Buffer before activation. If media is still processing, repeat status later.
5. Set `ZAKUP_PUBLISH_ENABLED=true`. The next new generated video can be scheduled. The smoke video's hash is reserved and will not be uploaded again in live mode.

Stop new publication: set `ZAKUP_PUBLISH_ENABLED=false` or disable the social workflow. **Already scheduled YouTube videos and Buffer posts are not canceled by that flag.** Review/cancel those explicitly in YouTube Studio and Buffer. Generation is independent and remains active.

`node scripts/social.mjs verify-kit` is a local, credential-free media validation command. Other stateful worker commands run only in Actions to share the concurrency lock. The worker downloads the generator's existing `video-kit.zip` contract, extracts only seven allowlisted files, reruns video/audio checks, verifies metadata/quality hashes and preserves each platform's exact generated caption, including website, stores, and audience CTA URLs. No generator format migration or server deploy is required.

## Durability and uncertain outcomes

`automation-state.zip` remains the existing unencrypted generation history and voice cache only. Social receipts, upload-session URLs and OAuth token updates live in a separate `zakup-social-state-v1` release, encrypted with AES-256-GCM, fresh nonce and repository-bound authenticated data. Checkpoints are immutable assets; the newest confirmed snapshot is authoritative. Corruption or missing history stops publication rather than resetting deduplication. Never delete this release or rotate its key without a migration.

Each file SHA-256 owns one job. Target channels are pinned in that job. The worker commits an encrypted intent **before** sending bytes or calling createPost. YouTube resumes the same session and queries its offset/completion before sending more data. Unknown initiation or expired sessions stop for operator inspection; they never cause a fresh upload. Buffer mutations are never retried. Unknown outcomes are searched across the channel's paginated history by saved channel, full caption and due time. Zero/multiple matches stop; a known post ID is read directly. Do not erase a receipt to retry. If manual reconciliation is required, inspect the intended account and preserve its ID in the encrypted history through a reviewed repair. Cloudinary failures can retry the same content-addressed public ID.

## Validation completed

- 29 automated tests passed, including channel mismatch, interrupted upload resume, checkpoint failure before mutation, Buffer uncertainty/no retry, authenticated encryption, URL/hash verification, platform captions and timezone scheduling.
- Actual release `auto-5f99f7266d265d83cf2e` downloaded and re-audited locally; SHA-256 `f834ff7fa0ec56b6061953789c128b4de1a04dd05eb5b632f73584df34367182`; media quality and required links passed.
- On December 2, 2026, the real OAuth forced refresh verified Zakup Ai and the pinned channel. Private video `l9tIwXwwreI` finished processing successfully. [YouTube smoke run](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/46857556124).
- Cloudinary environment `n39njq20` successfully hosted the verified MP4; the worker anonymously downloaded it and matched its hash. Credentials are stored in Actions Secrets. [Full smoke run](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/46859165443).
- Instagram `zakup.ai` draft `6b0fefac52e309830763a533` and TikTok `zakupai` draft `6b0fefaf7118f07589831061` were created. Both composers displayed Automatic, attached video previews, AI disclosure, and the correct platform-specific website/store/partner links. Instagram displayed Reel and Share to Feed.
- Public automation is enabled (`ZAKUP_PUBLISH_ENABLED=true`). The smoke gate was verified by status run 46859455703; Production OAuth renewal passed in run 46860235601. The Google Branding fields use the existing Zakup website/privacy/terms pages; no production website changes were made. Public scheduled delivery has not yet been tested.
- [Activation run](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/46860419272) succeeded and skipped the test-reserved video without duplication. The first new daily release is expected on December 3; if generation and quality checks pass, the worker will schedule it for 18:00 Asia/Almaty. Actual public delivery remains to be observed after that slot.

## Official references

- [Instagram Professional account and automatic publishing](https://support.buffer.com/articles/connecting-your-instagram-account-to-buffer-n9Ad6veXsu)
- [Buffer public, stable media URLs](https://developers.buffer.com/guides/hosting-media.html)
- [Buffer GraphQL API and createPost](https://developers.buffer.com/reference.md)
- [YouTube resumable upload protocol](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol)
- [Google Desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Google refresh token expiration and Testing limit](https://developers.google.com/identity/protocols/oauth2#expiration)
- [YouTube insert and scheduled status](https://developers.google.com/youtube/v3/docs/videos/insert)
