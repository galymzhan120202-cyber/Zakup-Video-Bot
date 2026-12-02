# 429 / 503 reliability audit

Compared with [Dara Teacher at e8ce4c0](https://github.com/galymzhan120202-cyber/Dara-Teacher/tree/e8ce4c0e02c993957c4dc8f6337e463f2fb31a72/ustazon), particularly `reliability.mjs`, `gemini.mjs`, `budget.mjs` and reliability tests. Zakup changes are based on commit `5af13f5`. No Dara credentials are used.

## Findings and corrections

| Path | Previous behavior | Current behavior |
|---|---|---|
| Gemini 503 / network interruption | Fixed 30-minute delay for server errors; network errors unclassified | Persisted exponential cooldown with jitter and a six-failure daily ceiling |
| Provider Retry-After | Gemini body delay appeared in logs but did not control resumption | Seconds, HTTP-date and Google RetryInfo are respected; a long delay is never shortened |
| 429 | All quota errors deferred approximately 23 hours | Per-minute overload separated from daily quota; daily resumption uses Pacific midnight plus 3 minutes |
| Generation budget | UTC counters; remote save mainly at job end | Shared Pacific-day ledger, conservative migration, counter checkpoint before every TTS request |
| Completed narration | Cache stored locally before final job checkpoint | Validate first, atomically rename, checkpoint every completed scene; reuse on resume |
| Generation checkpoint | Delete/replace one archive | Upload a uniquely named snapshot, verify receipt, retain two confirmed snapshots; read legacy archive |
| Manual voice workflows | Independent in-memory request caps | Same durable budget and production concurrency group as automation |
| Buffer reads | Failed on first temporary response | At most three safe read attempts; long cooldown returned to the saved retry state |
| Buffer createPost | One attempt plus saved intent | Preserved: no automatic mutation retry, reconcile by saved receipt/content |
| YouTube interrupted upload | Saved session and range | Preserved; additionally keep initiation uncertain after 5xx/408 to prevent a second session |
| Social retry scheduling | Failed run without a saved cooldown | Persisted cooldown and attempt ceiling in encrypted history |

## Boundaries

503 can indicate temporary overload; 429 commonly indicates quota/rate exhaustion. The GitHub log-download response “Egress is over the account limit” seen during the earlier design review was an egress failure, not proof that the Gemini quota had run out.

The local eight-request cap is a project policy, not a claim about your current Google allowance, a monetary cap, or a guarantee of free billing. Other apps sharing the same Google project or Buffer account consume the same provider quota. This implementation does not switch keys/models or bypass limits.

Retries run only on the next authorized invocation after the saved deadline. The existing daily cron is unchanged; a one-minute cooldown does not create a one-minute polling schedule. Both automated workflows remain disabled and the publish flag remains false. No social check, smoke upload, provider generation or account change is performed by this audit.

A provider outage can postpone a video. Expired/uncertain upload initiation and invalid credentials stop for review; they are never “fixed” by blindly posting again. An expired publication slot does not send late video bytes or flood missed posts. The `status` action can reconcile an attention-marked social job without creating posts; renewal of authorization can clear a configuration stop. Generation attention records require operator review of `retries.generate` in the latest checkpoint; preserve pending work, counters, completed IDs and cached audio.

A missing or corrupt latest checkpoint stops work. It is never silently replaced by stale history. Snapshots contain only state and hashed WAV cache files; social snapshots remain separately encrypted. The generation archive is bounded at 300 MB and requires reviewed cache archival if that limit is reached.

## Offline verification

`reliability-review.yml` runs the complete test suite with fake provider responses and synthetic audio. It has read-only repository permission, no provider secrets and no publishing command. The XML report is uploaded as `zakup-reliability-review`.

Coverage includes 429/503, Retry-After seconds/dates/RetryInfo, daylight-saving resets, failed checkpoint before HTTP, partial TTS success and cached resume, failed/lost checkpoint uploads, corrupt latest history, single-attempt Buffer mutations, uncertain YouTube initiation, resumed YouTube completion and a 365-day simulated failure/restart sequence. Existing rendering, captions, crypto, link, hook, collaborator and quality tests run too.

These tests verify application behavior under simulated failures. They do not verify current account permissions, billing, remaining provider quotas or a live end-to-end social publication.

## Provider references

- [Google: retry strategy](https://aistudio.google.com/docs/troubleshooting#retry-strategy)
- [Google: quotas and Pacific reset](https://aistudio.google.com/docs/rate-limits)
- [Buffer: rate limits and Retry-After](https://developers.buffer.com/guides/api-limits.html)
- [YouTube: resumable uploads](https://developers.google.com/youtube/data/guides/using_resumable_upload_protocol)
