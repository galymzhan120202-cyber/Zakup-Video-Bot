# Zakup video quality, renderer v3

The shared final card now gives Instagram @zakup.ai a larger line above the app badges. Critical caption text is in the 1404–1580 px region of the 1080×1920 frame, with larger type and a dark background. Platform interfaces can still vary; this is a layout margin, not a guarantee against every overlay.

Every spoken sentence in a production feature scene is displayed as its own advice card. Previously only `scene.body` appeared; subsequent spoken conditions could be missing from the main card. Page changes follow existing phrase timing, including pauses when supplied. This is not speech recognition or forced word alignment. The first hook headline is visible at full opacity immediately.

Website screenshots retain their aspect ratio. SVG covers now ship Inter alongside Manrope for Kazakh characters. The original Zakup logo, palette and product photos remain the source assets.

The encoder keeps 1080×1920, 30 FPS, CRF 16 and H.264/yuv420p. It explicitly converts RGB to limited-range BT.709, uses square pixels, a two-second keyframe interval, the medium preset and stereo 48 kHz AAC. Merely setting BT.709 tags does not perform the color conversion; see the [FFmpeg scale documentation](https://ffmpeg.org/ffmpeg-filters.html#scale).

The production gate requires finite measured FPS/duration, audio between −19 and −13 LUFS, true peak no higher than −1 dBTP, and compatible codecs. It decodes the actual streams, compares duration/FPS/frame count to the planned timeline and rejects mismatches. These are project quality thresholds, not claimed platform requirements.

Renderer v3 skips already-completed v1/v2 source/hook pairs and can resume unchanged pending source. It does not erase generation or publication history. Changed source still requires review.

## Reproducible review

Run `quality-review.yml` manually. It runs tests, checks all 6,144 variants and every feature sentence, and renders a full HD comparison with a previously generated Zakup narration. It has no TTS/provider secrets or social publishing steps. The scheduled generator and publisher remain paused.

The review ZIP is fetched from the existing `auto-5f99f7266d265d83cf2e` release; its MP4 SHA-256 is pinned. Its recording is reused unchanged so image quality can be compared with the same sound. The sample is an older script, not a fresh recording of the current CTA. Review releases use `quality-review-`, which the publisher does not select.

Outputs: `zakup-quality-preview.mp4`, `comparison.png`, `review.json`, `layout-report.json`, and a rebuilt `zakup-content-library.zip`. No live social profile is edited.
