# Zakup video quality, renderer v4

Production scenes now display one main message. The hook has a large headline and an original product photograph (or a role illustration for stores/carriers). The repeated small body text is removed. Feature headings are smaller and the current complete spoken sentence is larger, up to 68 px.

The sentence itself is the feature subtitle; a second duplicate caption strip is no longer drawn. Every spoken sentence is retained and advances on existing phrase timings. A small progress line shows time within each sentence. Downloadable SRT captions remain complete. Timing is based on phrases and local audio pauses when available, not speech recognition or forced word alignment.

The final card separates the Instagram label from a large account handle taken from the existing channel configuration. The action, profile-link notice, website and app names are visible on this card. Feature and final-card critical text is above 1568 px in a 1080×1920 frame; hook captions are above 1546 px. Platform interfaces and expanded descriptions can still cover the video. These margins are design choices, not a guarantee against every overlay. URL text inside the video is not itself a clickable link; viewers follow the profile links.

The original Zakup logo, black/mint/gold palette and actual product photos are retained. Product photographs are contained without stretching and have a gentle zoom with a bounded upscale. No images of a different product are substituted.

The encoder keeps 1080×1920, 30 FPS, CRF 16 and H.264/yuv420p. It converts RGB to limited-range BT.709, uses square pixels, a two-second keyframe interval, the medium preset and stereo 48 kHz AAC. The quality gate checks measured FPS, duration, decoded frame count, codecs, audio loudness (−19 to −13 LUFS) and true peak (≤ −1 dBTP). These are project thresholds.

Renderer v4 skips completed v1/v2/v3 source/hook pairs and can resume unchanged pending work. It preserves generation and publication history. Changed source still requires review.

## Reproducible review

Run `quality-review.yml` manually. It runs tests, checks all 6,144 variants and every feature sentence, and renders a full HD comparison against the v3 review (`quality-review-46947036465`). The earlier MP4 is SHA-256 pinned. Both videos use the same existing narration from `auto-5f99f7266d265d83cf2e`; no new TTS is requested.

The recorded sample has an older script and is not a fresh recording of today's Instagram CTA. The material PNGs use current content and configuration. Review releases use the `quality-review-` prefix, which the publisher does not select. The workflow has no provider secrets or social publishing steps and does not enable schedules.

Outputs: voiced `zakup-quality-preview.mp4`, before/after `comparison.png`, full-size `material-hook.png`, `material-advice.png`, `instagram-end-card.png`, `review.json`, `layout-report.json` and rebuilt `zakup-content-library.zip`. Preview images show the exported layout; they are not screenshots of a live social post.
