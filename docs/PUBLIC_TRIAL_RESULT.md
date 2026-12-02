# First public trial — 2026-12-03 Asia/Almaty

One previously reviewed video was published to the three requested accounts. The MP4 and recorded narration were reused unchanged; no Gemini request was made.

- Video: **Құрылыс дүкеніңіз бар ма? Zakup-қа қосылыңыз.**
- Format: 1080×1920, 30 FPS, 28.43 seconds, H.264/AAC.
- SHA-256: `96a9ce12a1873cdd1e36b24eec977a8240a378fe9a748c5603cf4bea5f005e36`.
- [Prepared release](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/releases/tag/auto-reviewed-96a9ce12a1873cdd1e36).

## Confirmed platform results

| Platform | Result | Link |
| --- | --- | --- |
| YouTube — Zakup AI | Public, processing succeeded | [Watch](https://www.youtube.com/watch?v=BSkMeMbikQ4) |
| Instagram — @zakup.ai | Sent automatically as a Reel; no publishing error | [Watch](https://www.instagram.com/reel/DgddLrTBScK/) |
| TikTok — @zakupai | Sent automatically; no publishing error | [Watch](https://tiktok.com/@zakupai/video/7714811755494690054) |

Instagram metadata contains collaborator `zakupkz_official` and share-to-feed is enabled. The recipient must accept the invitation. API metadata confirms the requested collaborator, not invitation acceptance.

The planned YouTube time was 01:47:32 Almaty. After a scheduling precision fix, the existing YouTube upload was retained and Buffer was given 01:52:09 for processing. No second YouTube upload or duplicate Buffer post was created.

## Fixes and validation

- Removed an incorrect Facebook-only collaborator restriction. Buffer supports collaborators with Instagram Login and Facebook Login; actual content-publishing scopes are now checked.
- Compare scheduled times at second precision, matching YouTube's response.
- The manual trial pins one video checksum and reuses saved receipts. A resumed trial can provide Buffer a new processing window only before any Buffer publication intent exists.
- All **75 tests passed** at commit `440f4aa3f8f08901d0afa97aa446cabaf5b971d0`.
- [Final status workflow](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/46968447618) verified the URLs above; [sanitized report](checks/public-trial-2026-12-03.json).

Daily generation and publishing remain disabled; `ZAKUP_PUBLISH_ENABLED=false`. Server files and services were not changed.

## Threads next

Threads @zakup.ai is now connected and integrated for future video jobs. A Buffer draft and all-channel preflight passed; no public Threads post has been sent. [Threads verification](THREADS.md). Daily publishing remains disabled.
