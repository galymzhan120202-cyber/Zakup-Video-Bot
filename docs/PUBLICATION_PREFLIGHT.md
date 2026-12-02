# One-video publication check

The trial targets Instagram @zakup.ai with collaborator @zakupkz_official, TikTok @zakupai and the Zakup AI YouTube channel. Daily generation and publishing remain paused; a manual trial requires explicit operator intent.

## Corrected Instagram check — 2026-12-02 UTC

An earlier local guard incorrectly required Facebook Login for collaborators. The current Buffer documentation explicitly supports collaborators with Instagram Login too. A reported `instagram-login` connection is not itself a blocker.

[Buffer: connecting Instagram and supported features](https://support.buffer.com/en-us/articles/connecting-your-instagram-account-to-buffer-n9Ad6veXsu)
[Buffer: collaborators](https://support.buffer.com/en-us/articles/scheduling-instagram-posts-reels-stories-and-notifications-3XA98S9Q5p)
[API collaborators field](https://developers.buffer.com/types/InstagramPostMetadataInput.html)

The corrected guard checks the connected/unlocked/unpaused channel, the actor's scheduling permission, automatic mode, and the actual Instagram content-publishing scope (Instagram Login or Facebook Login). Missing publishing permission still blocks all uploads before an external post is created. TikTok must have `video.publish`.

Facebook remains relevant for features such as locations and music from Instagram's library, which this narrated Reel does not request. Preserve the existing Buffer channel and its history.

## Verified

- Correct YouTube channel and working offline authorization; earlier private video processed successfully.
- TikTok connected with automatic-publishing permission; Cloudinary authenticated ping succeeds.
- Existing smoke: private YouTube video and Instagram/TikTok drafts.
- 6,144 hook variants / 18,432 platform captions checked; hook, feature facts and website/app links retained.

Run `publication-preflight.yml` to obtain current connection evidence. It creates no public posts or collaborator invitations. Final platform processing and invitation acceptance can only be confirmed after submission. @zakupkz_official must accept the Instagram invitation.

[Caption examples](DESCRIPTION_EXAMPLES.md) · [Retry/recovery behavior](RELIABILITY.md)
