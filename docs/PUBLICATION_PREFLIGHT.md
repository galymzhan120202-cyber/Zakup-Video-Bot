# One-video publication check

The requested trial targets Instagram @zakup.ai with collaborator @zakupkz_official, TikTok @zakupai and the Zakup AI YouTube channel. Public posting stays paused while the checks below are incomplete.

## Verified on 2026-12-02 UTC

- YouTube: correct channel, refresh token works, earlier private video processed successfully.
- TikTok: connected, automatic publishing scope present.
- Cloudinary: authenticated ping succeeded.
- Existing smoke test: private YouTube video plus Instagram/TikTok drafts verified.
- Caption/layout review: all 6,144 hook variants / 18,432 platform captions passed. The hook precedes the notice; every feature fact and the website/app links are retained.

## Current blocker

Instagram is connected to Buffer using Instagram Login. Buffer requires a Professional Instagram account connected through a linked Facebook Page to invite collaborators.

Use **Link Account to Facebook** on the existing Instagram channel in Buffer. The Instagram account must be linked to its own Facebook Page and the connecting person must have full control of that Page. Complete the Facebook authorization with the required permissions.

Keep the existing Buffer channel; removing and re-adding it can change its ID and disrupt saved receipts. Buffer states that drafts and scheduled posts stay in place when using Link Account to Facebook.

[Official connection instructions](https://support.buffer.com/en-us/articles/getting-instagram-advanced-analytics-and-locations-facebook-authorization-required-acaC8V633l)

After linking, rerun `publication-preflight.yml`. The publisher itself also checks the Instagram connection before any YouTube upload or Buffer post, so this known blocker cannot cause a partial cross-platform trial.

A successful preflight does not promise acceptance of the collaborator invitation: @zakupkz_official must accept it, and the platforms can still report processing/rate errors at submission. The latest check created no public post and sent no collaborator invitation.

[Caption examples](DESCRIPTION_EXAMPLES.md) · [Retry/recovery behavior](RELIABILITY.md)
