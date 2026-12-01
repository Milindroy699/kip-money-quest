# Google Play listing: Kip: Money Quest

Graphics are in `design/play/`: `icon-512.png`, `feature-graphic-1024x500.png`, and `screenshots/` (6 phone screenshots, 1206×2412).

## Create app
App name: Kip: Money Quest · Language: English (India) · App or game: Game · Free.

## Main store listing
- **Short description (80):** Learn to invest the fun way: play, quiz and grow your money brain daily.
- **Full description:** the App Store description in `docs/store-listing.md`.
- **Category:** Educational. **Tags:** Education, Simulation, Trivia.
- **Contact email:** milindroy101292@gmail.com
- **Privacy policy:** https://milindroy699.github.io/kip-money-quest-site/privacy.html

## App content (Policy › App content)
| Form | Answer |
|---|---|
| Privacy policy | URL above |
| Ads | No, my app does not contain ads |
| App access | All functionality is available without special access |
| Content rating | Category: Game. No violence, sexuality, language, drugs or gambling. Users interact: **No** (no chat; duels are code-based moves only). Shares location: No. Digital purchases: No. Expect **Teen / 12+**. |
| Target audience | **13–15, 16–17, 18+**. Do not tick any age under 13. Appeals to children: No. |
| News app | No |
| Data safety | See below |
| Government app | No |
| Financial features | My app doesn't provide any financial features |
| Health | No |

## Data safety
- Collects or shares user data: **Yes**. Encrypted in transit: **Yes**. Users can request deletion: **Yes** (in-app: You › Delete account).
- **Personal info → Name, Email address:** collected, not shared, optional (only if the player signs in), purpose: App functionality, Account management.
- **Personal info → User IDs:** collected, not shared, optional, purpose: App functionality, Account management.
- **App activity → Other user-generated content / In-app actions (game progress, league score):** collected, not shared, optional, purpose: App functionality.
- Everything else: not collected. No data is shared with third parties; Firebase is a processor ("service provider"), which Google does not count as sharing.

## Releases
1. **Internal testing:** create a release, upload the `.aab`, add yourself as a tester, roll out.
2. **Closed testing (personal accounts):** at least 12 testers opted in for 14 continuous days.
3. **Production:** apply for production access, then roll out. Countries: India.

## After the first upload
Play Console › Test and release › Setup › App integrity › **App signing key certificate → SHA-1**. Send it to Claude, who adds an Android OAuth client so Google sign-in works on Android.
