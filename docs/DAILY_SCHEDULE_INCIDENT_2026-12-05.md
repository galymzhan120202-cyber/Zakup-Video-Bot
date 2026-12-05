# 2026-12-05 — scheduled videos were skipped

## Observed failure

Publishing was enabled and the daily workflow was active. All four scheduled runs on 2026-12-04 returned `outside-publication-window`, an empty receipt list and zero videos reserved/published for that local date. They completed successfully because the script treated this as a normal no-op.

| Actions run | UTC check time | Almaty time | Result |
| --- | --- | --- | --- |
| [47284951995](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47284951995) | 06:54:22 | 11:54:22 | outside-publication-window |
| [47285488672](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47285488672) | 06:58:37 | 11:58:37 | outside-publication-window |
| [47387169702](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47387169702) | 17:27:33 | 22:27:33 | outside-publication-window |
| [47393773121](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47393773121) | 18:04:31 | 23:04:31 | outside-publication-window |

The old selector allowed generation only 10–60 minutes before 14:30 or 20:30. No recorded scheduled run entered those windows. These runs did not reach generation or the social publishing APIs; they provide no evidence of a Gemini 503 or account connection failure.

## Fix

- Prepare both local-day language slots in the first eligible run between 08:00 and 23:00; send the completed videos to the platforms' scheduling queues.
- Preserve intended times: 14:30 Kazakh and 20:30 Russian.
- Wake every half hour with UTC cron `17,47 3-18 * * *`, including post-deadline verification.
- If preparation is late and no publishing job has started, use a future time on the same date, no later than 23:00, with at least one hour between videos. Never move an in-flight upload or post.
- Keep the two-video local-day cap, manual-publication counting, fixed languages, saved generation reservations, immutable publication receipts and the existing Gemini/Buffer/YouTube quota controls.
- Report each language's coverage and warn when an intended slot is overdue. Fail the daily run after 23:00 if the day's plan is incomplete and the daily cap has not been reached.
- Do not backfill yesterday's missing videos into today's allowance.

[GitHub documents that scheduled runs can be delayed or dropped](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Exact delivery still depends on the platform queues and provider availability.

## Publisher validation discovered during the live check

The first repaired run generated the Kazakh video successfully, then the publisher rejected its planned time with `Manual trial time must be between two and sixty minutes ahead`. The shared publisher was still applying the manual trial horizon to daily queues. No publishing job or external post had been started for that video.

Daily scheduling now has its own validator: a future time on the same Almaty date, no later than 23:00. Manual trials retain the original two-to-sixty-minute constraint. An explicit manual `review_preparation` option may resume a saved prepared release only when no publishing job exists; it cannot bypass uncertain upload/post receipts. The saved Kazakh release was reused instead of regenerating its narration.

## Validation

[103 tests, caption checks and previews passed](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47498457653) before the fix was promoted to main. Regression coverage includes the four actual wake times, preparing both languages early without duplicates, late scheduling with one-hour separation, the 23:00 cutoff, local-day counting and visible missing language slots.

First production check: [47497844185](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47497844185). Resumed run: [47498508138](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47498508138).

## Confirmed result on December 5

The resumed production run completed successfully with **two scheduled videos and no hold**:

| Language | Almaty publication time | Topic | YouTube ID | Buffer |
| --- | --- | --- | --- | --- |
| Kazakh | 14:30 | Блок дайын. Желім соған арналған ба? | WNbD3aBNV_Q | Instagram, TikTok, Threads: scheduled |
| Russian | 20:30 | Документы для подключения магазина готовы? | DQpt_D7IyQI | Instagram, TikTok, Threads: scheduled |

YouTube accepted both uploads with the correct future `publishAt` and private visibility until publication; processing was still in progress in the immediate post-upload snapshots. All six Buffer posts were `scheduled` with `automatic` publishing, matching captions and no API error. Instagram requests contain collaborator `zakupkz_official`; recipient acceptance is not established by this result.

Today's persisted Gemini counter is **8/8**, generation pending is empty, and no generation retry is recorded. The corrected run reused the already generated Kazakh release.

[Running the daily workflow again](https://github.com/galymzhan120202-cyber/Zakup-Video-Bot/actions/runs/47499153444) kept both slots scheduled and the daily count at two, without entering generation again.

[Machine-readable evidence](checks/daily-schedule-recovery-2026-12-05.json). These are accepted scheduled publications, not a claim that viewers could already watch them. The workflow's later checks verify the public delivery status. No production server files or services were changed.
