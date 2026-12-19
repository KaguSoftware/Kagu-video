# How a Kagu ad looks and sounds

Researched 2026-12-04, after the first padel ad came out with the wrong voice and
the wrong energy. Every self-branding video (`showcase`, `explainer`,
`brand_story`) follows this by default. Where each rule lives is in the last column.

## What was wrong with the first ad (measured)

- Kagu's pitch jumped between 109 and 257 Hz from line to line. The story presets
  push exaggeration to 0.7 on two-word lines, and Chatterbox then loses the speaker.
- The client had the same voice as Kagu.
- 36% of the ad was silence, at about 2 words per second.
- Three unrelated beds (a Halloween parade, a fight, a victory), with a cafeteria under them.
- "Kagu" was first said after 26 seconds, and the preview was drawn 16:9.

## The rules

| Rule | Evidence | Where |
| --- | --- | --- |
| Kagu's voice is low and faster than normal speech | Faster syllables plus low pitch gave better attitudes to the ad and the brand; longer pauses made no difference ([Chattopadhyay et al. 2003](https://agupubs.onlinelibrary.wiley.com/doi/10.1207/S15327663JCP1303_02)). On TikTok, AI voices get less engagement, less so when the pitch is lower ([IJIM 2025](https://dl.acm.org/doi/10.1016/j.ijinfomgt.2025.102962)) | `AD_VOICES`, `config.AD_READ` |
| It talks to one person; energy comes from pace and intention, not from shouting | What casting directors ask for now ([The Voice Realm 2026](https://www.thevoicerealm.com/blog/how-to-get-into-commercial-voice-over/)) | write-story |
| Two voices the ear tells apart | More narrating voices made ads more effective, less so in complex videos ([Berkeley CMR 2023](https://cmr.berkeley.edu/2023/02/boosting-persuasion-the-attention-benefits-of-multiple-narrating-voices)) | `AD_VOICES` |
| About 190 words a minute, hardly any air | VidMob's TikTok analysis ties faster talk tracks to more conversions (the platform's own numbers, read second-hand). A 30 s spot carries [65 to 100 words](https://www.gregeschmeyervoice.com/voice-over-best-practices-for-ad-campaigns-in-2026/) | `AD_WPM`, `track.READS` |
| The brand is said in the first 5 seconds; the last line says what to do next | Google's [ABCDs](https://support.google.com/google-ads/answer/14783551): brand early, reinforce with audio, speak the call to action | `checkAd` |
| One upbeat bed, at full energy from the first second | Same source: start fast, avoid competing sounds. The level is our own choice | mood `upbeat`, `mix.ts` |
| Upright, tight on the product, bright | [TikTok](https://ads.tiktok.com/help/article/creative-best-practices) (9:16) and the ABCDs (tight framing, high contrast) | `renderPreview`, `showcase.tsx` |

The ad studies are mostly correlations or old broadcast spots, so treat the numbers
as a good starting point and Majed's ear as the judge. The voices can be changed per
video on the Voice step; `AD_VOICES` changes the default.
