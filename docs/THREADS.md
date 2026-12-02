# Threads integration

Target: [@zakup.ai](https://www.threads.net/@zakup.ai), Buffer channel `6b10860d8541f09ecb23167c`.

The connection check confirmed an active, unlocked, unpaused channel, scheduling access, and `threads_basic` / `threads_content_publish` scopes. The existing Instagram, TikTok and YouTube trial remains recorded separately.

## Content and media

Threads gets a compact, UTF-8-byte-limited caption with the hook, one complete fact when it fits, follow CTA, website and both app links, and an AI disclosure. URLs are not cut. The native topic is Zakup. The Instagram collaborator field is not sent to Threads.

The video stream is copied unchanged; only the audio is converted to AAC with a 128 kbps target. The variant is decoded and checked for dimensions, frame rate, duration and loudness before upload.

## Verification and enablement

1. Run `threads-check.yml` to verify the connected identity.
2. Set `BUFFER_THREADS_CHANNEL_ID` to the verified ID.
3. Run `threads-draft.yml`: all prepared hook variants are checked, then one automatic-mode Buffer **draft** is created and reconciled. It does not publish to Threads or send another post to the other platforms.
4. Run `publication-preflight.yml` for all configured accounts.

A verified draft ID is required before future public Threads publication. Daily publishing still depends on the existing global switch and disabled workflow; adding the channel does not turn it on.

New video jobs include Threads when the channel variable is configured. Existing jobs keep their original pinned targets: adding Threads does not backfill old videos or repeat already published posts. Draft creation records durable intent before the Buffer mutation and reconciles uncertain responses instead of creating duplicates.

A Buffer draft verifies preparation and acceptance into Buffer, not a public Threads post. Final platform publishing must be tested in a separately authorized public trial.

[Buffer Threads guide](https://support.buffer.com/en-us/articles/using-threads-with-buffer-HN9ZUFnVZv) · [Meta publishing permissions and media specifications](https://developers.facebook.com/documentation/threads/posts)

## Verified on 2026-12-03 (Asia/Almaty)

- All **80 unit tests passed**.
- All **6,144 hook variants** across 512 templates passed the Threads caption check. Maximum caption size was **498 / 500 UTF-8 bytes**; all official site/app links were retained.
- Buffer draft: `6b1089aa801c4f3cc4123b7d`, status **draft**, automatic scheduling mode. No public Threads post was created.
- The sample variant passed 1080×1920 / 30 FPS, H.264/AAC and loudness checks. Video frames were copied unchanged.
- The combined YouTube / Instagram / TikTok / Threads preflight passed with no blockers.
- Existing published post IDs and original publication targets were preserved.
- Daily generation and publication remain disabled.

[Draft and content verification](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/46971595284) · [Four-account preflight](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/46971891057) · [Saved evidence](checks/threads-review-2026-12-03.json)
