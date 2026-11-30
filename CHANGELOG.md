# Changelog

## 0.52.12 — 2026-11-30

### Fixed
- Safari (and Chrome on iOS, which shares its engine) has a non-standard `AudioContext` state, `'interrupted'`, for a phone call, Siri, or another app briefly taking the speaker. `unlockAudio()` and the visibility recovery only ever checked for `'suspended'`, so an interrupted context was left stuck forever, never asked to resume - matching a report of sound working during a multiplayer session and then going silent. Both now treat anything other than `'running'` as needing a resume attempt, and the visibility handler resumes proactively (not just dropping a fully closed context) the moment the tab is visible again, instead of waiting for the next tap. Extended `tools/reload-audio-check.mjs` to cover a merely-suspended context recovering via the visibility handler alone.

## 0.52.11 — 2026-11-30

### Fixed
- Sound could stay completely silent on iPhone (reported with Chrome on iOS) while working fine on desktop, even though `unlockAudio()` reported the `AudioContext` as `running`. WebKit's own autoplay-unlock sometimes claims success without actually opening the audio output until a sound has been started inside the gesture itself. `unlockAudio()` now plays a silent, one-sample buffer on every tap to force that open, and falls back to `webkitAudioContext` if the unprefixed constructor isn't available.

## 0.52.10 — 2026-11-30

### Fixed
- The booth could go permanently silent after the tab sat backgrounded or hidden for a while (phone locked, app switched away from), since the browser can close the `AudioContext` outright and `resume()` can never revive a closed one. `unlockAudio()` now notices a closed context, drops it and the audio nodes built on it, and builds a fresh one; a `visibilitychange` listener does the same the moment the tab becomes visible again, so the very next tap works without needing a page reload. Added `tools/reload-audio-check.mjs`, which simulates the close and confirms sound recovers on its own.

## 0.52.9 — 2026-11-30

### Added
- 67 new clips: 12 tall tales (25-36), 8 stories (17-24), 10 jokes (31-40), 9 ads (32-40), and 28 Rachel `re_<take>` replies to them. No code changes — new numbers fall into the existing pools and reply convention. 1,317 clips.

## 0.52.8 — 2026-11-30

### Added
- 51 more clips: second takes for dynasty lines, Rachel's season lines, formations, field goals, weather, occasions. No code changes. 1,250 clips.

## 0.52.7 — 2026-11-30

### Fixed
- `squib` and `hurry` flags added to `PlayFlags` (core) and threaded through `game.ts`'s kickoff and snap handling;
  `main.ts` now calls the recorded `squib`/`hurry` lines, which had no code path to play from before.

### Added
- 51 more clips: a second take for every `dy_*`/`rach_season_*` line, more formation/field-goal/weather/occasion
  takes. No other code changes. 1,250 clips.

## 0.52.6 — 2026-11-30

### Added
- 37 more Rachel clips: `re_<take>` answers for every remaining story/joke/ad, 3 more `rach_ad` takes, one more `rach_open`/`rach_half`/`rach_close` take each. No code changes. 1,199 clips.

## 0.52.5 — 2026-11-30

### Added
- 80 more clips: extra takes for penalties, turnovers, down-and-distance, completions, timeouts, the toss, lead changes. No code changes; picked up by the existing take rotation. 1,162 clips.

## 0.52.4 — 2026-11-30

### Added
- 66 more clips: `bantr_19..38`/`bantd_19..38`, `rach_run/pass/stop/bad/td_4..7`, `rach_season_*`. 1,082 clips.
- `main.ts`: `rachelSeason`; banter pool widened to 38 pairs.

## 0.52.3 — 2026-11-29

### Added
- 62 `re_<take>` clips (Rachel's replies), cut and verified; a reply always follows the take it answers. 1,016 clips.

## 0.52.2 — 2026-11-29

### Changed
- Rachel's rates raised: play reactions, banter (cap 3/5/8 a game), replies after stories and advertisements, opening and sign-offs.

## 0.52.1 — 2026-11-29

### Changed
- `scene.ts`: the 5×3 ball texture restored; the ball is not drawn while `held`.

## 0.52.0 — 2026-11-29

Client and site only. 250 new clips (954 in all).

### Added
- Booth recordings cut by `tools/announcer/match5.py` (numbers spelt out for matching), `seg.py` (letters and numbers by
  Whisper's pauses) and verified by `check5.py`. Scripts: `booth.py`, `replies.py` (Rachel's answers, not yet recorded).
- `audio.ts`: `sequence` (several clips in a row), `onPaEnd`, `chant` (letter clips layered into the crowd bus),
  `resumeStory`/`storyWaiting` (a cut story continues from the last pause after a `resume` line), crowd ducking.
- `main.ts`: `sayScore`, `sayJersey`, `dynastyLine`, `rachelAfter`, banter pairs (`bantr_N` then `bantd_N`), `feud` and
  `bet` told in order, touchdown call sized to the moment (`td_routine`, `td_strong`, `td_wow`, `td_unreal`, `td_epic`),
  `sorePlays`. A reply clip `re_<take>` is played after the take it answers when it exists.
- `tools/booth-check.mjs`, `tools/resume-check.mjs`.

## 0.51.2 — 2026-11-29

### Changed
- Goal post sprite replaced with `art/source/goalpost-side.png` (supplied 29 November), cut by `tools/cut-goalpost.py` with a redrawn one-pixel outline. `tools/post-shot.mjs`.

## 0.51.1 — 2026-11-29

### Changed
- Goal posts are the three-quarter-view sprite from `art/source/sheets2/03_field_assets_spritesheet.png` (`tools/cut-goalpost.py`, `assets/goalpost.png`), one per end zone, depth-sorted with the players.

## 0.51.0 — 2026-11-29

Client only.

### Fixed
- `tickClock`: the scoreboard clock runs between snaps (to the least the next snap can take off) and during a play
  (four seconds at most), and is replaced by the true time at each `updateBug`. `tools/clock-check.mjs`.
- Replays (slow and fast) continue into the return (`replayReturn`).

### Changed
- The ball is drawn when held (`ball.held`), larger with a white edge, spinning in flight; a lost fumble bounces out
  with a FUMBLE! tag. `tools/ball-shot.mjs`.

## 0.50.1 — 2026-11-29

### Added
- 53 clips: `raquel_11..16`, `fill_31..55`, `ad_17..26`, `joke_19..30`. 704 clips in all.

## 0.50.0 — 2026-11-29

Client and site only.

### Added
- 100 clips from the stories script (`snap*`, `form_*`, `color_*`, `back`, `story`, `raquel_1..10`); 651 clips in all.
- A line at the snap (`snapLine`) or on the formation; colour after a play; stories and the Raquel saga in `fillAir`
  (`fnd.raquel.v1` keeps the place); `storyWasCut`, `callTake`, `hasTake` in `audio.ts`.

## 0.49.1 — 2026-11-29

### Added
- 24 tall-tale clips (`tale_*`, `tools/announcer/talltales.py`); 551 clips in all. `fillAir` tells one when a call is being thought over for a while, capped per game.

## 0.49.0 — 2026-11-29

Client and site only.

### Added
- 99 filler clips (`fill*`, `ad`, `joke`) cut from one recording by Whisper phrase matching (`tools/announcer/filler.py`,
  `cutm.py`); 527 clips in all. Takes may now be numbered past 9.
- `fillAir` in `main.ts`: filler while a call is being chosen and the announcer is idle; ads and jokes capped per game.
  `callFresh`, `paIdleFor`, `resetPaGame` in `audio.ts`. `tools/fill-check.mjs`.
- How much he talks (`fnd.talk.v1`): scales every chance and the filler caps.

### Changed
- Higher call rates in `paAfterPlay`; routine post-play hold 1700 → 1300 ms, pre-snap 900 → 650 ms.

## 0.48.4 — 2026-11-28

Site only.

- All `site/assets/shot_*.webp` regenerated; new `shot_boosters`, `shot_rafters`, `shot_broadcast` and their feature cards.
- Roadmap subtitle updated.

## 0.48.3 — 2026-11-28

### Added
- Announcer check in the game menu (`paStatus`, `testAnnouncer`, `#paTest`, `#paInfo`), with the build version (`__FND_VERSION__`).

### Fixed
- `pa/index.json` is fetched with `cache: 'no-cache'`; a failed fetch is reported and retried by the test.

## 0.48.2 — 2026-11-28

### Fixed
- Announcer clips are fetched, decoded and played through Web Audio (`clip`, `say`, a `pa` gain node) and no longer as
  `<audio>` elements, which mobile browsers only start inside a user gesture. `recordedPlays()` counts clips started;
  `tools/pa-check.mjs` runs without the autoplay flag and checks it.
- The 428-clip set is restored. 0.48.1 removed it on a wrong diagnosis; `tools/announcer/asr4.py`, `match4.py` and
  `check_clips.py` (Whisper) confirm every clip.

### Changed
- The Menu button shows the watch speed when it is not normal.

## 0.48.1 — 2026-11-28

- Restored the 0.47.0 clip set (reverted in 0.48.2).

## 0.48.0 — 2026-11-28

Client and site only: no function redeploy.

### Added
- 428 announcer clips in one v4 voice (`site/play/pa`), cut by forced alignment from three recordings
  (`tools/announcer/align4.py`, `cut4.py`, `verify4.py`), each levelled to -19 dBFS RMS.
- `follow(line)` in `audio.ts`: a queue of up to two lines said after the current one.
- New calls in `paAfterPlay`: yardage, catches, losses, down and distance, three-and-out, fourth-down conversion, goal line
  stand, returns, onside result, kneel, spike, lead changes, first points, red zone for the visitors, star players,
  stadium announcements. Elsewhere: weather, last timeout, field goal try, two-minute warning, quarter starts, the score
  at the half, overtime, comeback, shutout and rivalry endings.

### Changed
- A clip that fails to load is skipped; the toss follows the welcome and the weather instead of running on a timer.

## 0.47.0 — 2026-11-28

League package changed: the Edge Function is redeployed (shared leagues have no extra games and play as before).

### Added
- `packages/league/src/national.ts`: `ExtraGame`, `showcaseOf`, `nationalOf`, `extraMatch`, `recordExtra`, `simulateExtra`,
  `nationalPoll`, `banners`, `cleanExtras`. `Dynasty.extras`; `SeasonRecord.showcase` and `.national`.
- `playWeek` plays an unplayed showcase at week 0 of a solo dynasty; `nextSeason` plays an untaken national invitation
  and writes both into the season's line.
- Client: showcase and national championship cards on the season page (`DynastyGame.extra`), the rafters and the top 25
  on the News tab. `tests/national.test.ts`.

## 0.46.0 — 2026-11-28

League package changed: the Edge Function is redeployed (shared leagues have no office and play as before).

### Added
- `packages/league/src/office.ts`: `Office` (money, facilities, staff, support, heat, fired, next), `boosterIncome`,
  `supportAfter`, `settle`, `candidates`, `upgradeFacility`, `hire`, `officeTeam`, `officeHome`, `filmBonus`.
- `Dynasty.office`; `settleOffice`, `buyFacility`, `hireAssistant`, `staffCandidates`, `seasonLine`, `officeOf`;
  `firedOffers`; `takeJob` accepts them and starts a new office. Purchases sit in `office.next` until `nextSeason`.
- `teamFor` and `matchTeams` apply the coach's office to his own school in a solo dynasty.
- Off-season step The boosters; support meter on the season page and at the banquet; a fired coach must take a job.
- `tools/office.ts` (win rate with and without a full office), `tests/office.test.ts`.

### Changed
- Space snaps the ball at the line; S is the sideline only.

## 0.45.0 — 2026-11-28

Client only: no function redeploy.

### Added
- `apps/client/src/broadcast.ts`: `lowerThird`, `statLine`, `driveOf`, `driveText`, read from the play-by-play.
- Slow-motion replay after the result of a big run or pass at normal speed (`startSlowReplay`), skippable with a tap.
- Broadcast setting (`fnd.broadcast.v1`). `tools/broadcast-shot.mjs`, `tests/broadcast.test.ts`.

## 0.44.0 — 2026-11-28

Online code changed: the Edge Function is redeployed.

### Added
- `claimSchool` after the season has started: a coach without a school takes over an AI school that is not in a game.
- `leaveLeague`, `removeCoach`, `handOverLeague` (actions `leagueLeave`, `leagueRemove`, `leagueHandOver`). A vacated
  school loses its open room, its coach's choices for next year and his call-ups.
- League office on the league page, with a second press to confirm; a Join this league panel for a coach without a school.

## 0.43.0 — 2026-11-28

Client only: no function redeploy.

### Added
- Ambience (`ambience` in `audio.ts`): a looped, filtered noise bed with a slow swell, on the crowd bus, during a game.
- Mixer: `setLevel`/`levelOf` for four buses (crowd, fx, music, pa), saved in `fnd.mix.v1`; sliders in the game menu and
  on the settings page. Crowd and band sounds are routed to the crowd bus.
- A star over a ball carrier graded A- or better (`ViewPlayer.star`). `tools/star-shot.mjs`.

### Fixed
- `#top` (score bug and bar) is sticky; landscape phones get a one-line top and six play cards across.
- The game menu covers the whole screen (`position: fixed`).

## 0.42.0 — 2026-11-28

Playtest fixes. Sim and AI changed: the Edge Function is redeployed.

### Added
- Two-minute warning (`RULES.warningSeconds`): the clock stops once at 2:00 of the second and fourth quarters, on the run-off
  between snaps or at the end of the play that crosses it. `Game.warning` reports it for the most recent `begin`.
- Game menu (`#pause`): speed, sound, announcer, field view and call-sheet position. Pauses the play and the play clock
  against the computer. Escape opens and closes it.
- `tools/clock.ts` (timeouts and warnings over many AI games), `tools/sheet-shot.mjs`, `tests/clock.test.ts`.

### Changed
- Call sheet over the field: while a call sheet is up, `#game.sheet` takes the stage out of the flow and the panel takes its
  place at the same height. Show field / Show plays toggles it for one call; the menu moves it below the field for good.
  The bar sits above the field and holds Menu, Sideline and the prompt.
- AI clock management (`wantsTimeout`, `lastKick`): a trailing offense hurries from 4:00 and uses timeouts from 1:40; a
  trailing defense uses them from 3:20 (two scores or fewer); defense before the half on third and long inside the 40;
  no timeout within 15 seconds of the warning; timeout and field goal on the last snap of a half; `canKneelOut` counts
  the warning as a stop.
- One large penalty flag instead of three.
- Realism bound for plays per team raised from 66 to 67: the warning adds about one play a team.

### Fixed
- Players without the ball face it: defenders the runner has passed turn and chase.
- A flag before the snap is shown with the teams lined up at the old spot, then the flag.

## 0.41.1 — 2026-11-28

### Added
- The remaining 36 announcer clips (12 lines): 198 clips in `site/play/pa/`. These three batches came with no usable pauses,
  so they were cut by aligning the audio to the script text (`tools/announcer/align.py`, `cut2.py`).

## 0.41.0 — 2026-11-28

Recorded announcer. Client and site only: no function redeploy.

### Added
- `site/play/pa/`: 162 clips (54 lines, three takes) and `index.json`. Twelve lines of the script are not recorded yet.
- audio.ts `loadRecordedPa`, `call(line, fallback, urgent)`, `hasRecording`, `recordedLines`, `hushRecordedPa`; main.ts `paAfterPlay`.
  A line with no clip falls back to the speech-synthesis `announce` when a fallback text is given, else is silent.
- `tools/pa-check.mjs`. Service worker cache `fnd-v2` keeps `play/pa/index.json`.

## 0.40.0 — 2026-11-28

Storylines, practice week, music, play counts, accessibility, website screenshots. League and online change, and a new table: apply migration 0005 and redeploy the `fnd` function with the merge.

### Added
- league `practice.ts` (`PRACTICES`, `seededPractice`, `practised`), `practiceOf`, `setPractice`, `Dynasty.practice`; `matchTeams` applies each side's week of practice.
- league `stories.ts` (`storylines`).
- online: `count` action, `COUNTED`, `Store.count`; `supabase/migrations/0005_fnd_counts.sql` (`fnd.counts`).
- client: `music` (audio.ts), settings rows Music, Reduce motion, Play counts (`fnd.music.v1`, `fnd.calm.v1`, `fnd.tally.v1`), `html.calm`, `tally`.
- `tests/practice.test.ts` (4 tests), `tests/counts.test.ts`. `tools/v40-shot.mjs`, `tools/site-shots2.mjs`.

## 0.39.0 — 2026-11-28

Goals, milestones, settings, help, weather, invite links. Simulation change (weather): redeploy the `fnd` function with the merge.

### Added
- league `goals.ts`: `seasonGoals`, `goalsMet`, `preseasonRank`, `milestones`, `newMilestones`, `careerGoals`. `SeasonRecord.rival`, `SeasonRecord.goals`.
- `WeatherEffect.advice`, `WeatherEffect.lean`; `AutoCoach` adds the weather lean to its plan.
- Client: setup pages `settings` and `help`, `renderSettings`, `setSound`, `setClock`, `setCloseView`, `setAnnouncer`; `fnd.mute.v1`, `fnd.cutins.v1`, `fnd.buzz.v1`.
  `inviteUrl`, `followInvite` (`?join=` five digits, `?league=` five letters or digits), `#lobbyInvite`, `SharedHost.invite`.
- `tests/goals.test.ts` (4 tests). `tools/weather.ts`, `tools/v39-shot.mjs`.

### Changed
- Weather numbers in `WEATHER` (rain, wind, snow, heat) are stronger.

## 0.38.0 — 2026-11-28

Recruiting and team needs. League and online change: redeploy the `fnd` function with the merge.

### Added
- `RECRUIT_GROUPS`, `RECRUIT_PICKS` (2), `RECRUIT_BONUS` (3), `cleanRecruitPicks`, `seededRecruits`, `ProgramTune.recruits`, `ProgramPlayer.recruited` (program).
  Classes that enrolled in season 2 or later get the bonus at the recruited groups, for every school.
- `Dynasty.recruits`, `SchoolPlan.recruits`, `setRecruits`, `recruitsFor`, `teamNeeds`, `TeamNeed`; `nextSeason(d, focus, focuses, recruiting)` keeps choices for four classes.
- Online: `leagueRecruit`, `setLeagueRecruits`, `SharedLeague.nextRecruits`, `LeagueView.needs`, `LeagueView.plan.recruits`.
- Client: `recruiting.ts`; off-season step 4 "Recruiting"; recruiting on the league page.
- `tests/recruit.test.ts` (5 tests), one in `tests/shared.test.ts`.
- Designer `field(svg, top, bottom, hooks)`: nearest-within-reach picking (`REACH`), tap wobble (`WOBBLE`), grab offset, draggable path points and zone centres, drag guides, larger symbols under 520 px. `tools/designer-touch.mjs` (9 checks).

## 0.37.0 — 2026-11-28

Scouting, coach levels, two-minute drill, rematch, offline, share, vibration. Simulation and online change: redeploy the `fnd` function with the merge.

### Added
- core `scout.ts`: `starters`, `unitRatings`, `teamPlan`, `scoutTeam`, `UNITS`. League simulations pass `teamPlan` for both teams.
- `OffDecision` `hurry` on a play and `{ kind: 'spike' }`; `PlayFlags.spike`; `RULES.hurrySeconds`, `spikeSeconds`, `hurryFalseStart`. `wantsHurry` (AI).
- `CoachSkill`, `COACH_SKILLS`, `EASY_READ`, `passTendency`; `AutoCoach(seed, plans, skill)`; `simulateGame` takes `skill`. Normal is unchanged.
  `aiDefense(…, lean, trust)`, `aiAudible(…, rate)`.
- Online: `rematch` action, `rematchRoom`, `Room.again`, `RoomView.again`; `cleanOffense` accepts `hurry` and `spike`.
- Client: `scouting.ts`, `#dyLevel`, `#levelPick` (`fnd.level.v1`), sideline Scouting tab, `#rematch`, `#shareBtn`, `buzz`, grade chips carry `data-n`.
- `site/sw.js` (network first, cache fallback, same-origin GET only); the game page links the manifest and registers it on github.io.
- `tests/drill.test.ts` (7 tests). `tools/skill.ts`, `tools/v37-shot.mjs`.

### Fixed
- `manifest.webmanifest` used absolute paths that do not exist under the project path; now relative, with `scope` and `orientation: any`.

## 0.36.0 — 2026-11-28

News tab, quarter length change. Client and league only; friends' leagues are untouched, no function redeploy.

### Added
- `setQuarterMinutes(d, minutes)` (league): week 0 only, never a shared league. `#dyLength` under Manage this dynasty.
- Dynasty `news` view and `#dyNews` tab; `#dyMore` on the season page. The trophy case shows twelve years.

### Changed
- New dynasties preselect 8-minute quarters (`#dyQuarter`).

## 0.35.0 — 2026-11-28

Dynasty navigation, quarter length, kept games in the save. Client only: no function redeploy.

### Added
- `DynastyScreen.renderTabs` (`.dy-tabs`: `#dyHome`, `#dyProgram`, `#dyPaper`, `#dyStats`, `#dyRecords`, `#dyAwards`, `#dyBack`). `#pgBack` and `#npBack` are gone.
- `details.dy-manage` holds `#dyEdit` and `#dyQuit`. `#dyQuarter` on the new-dynasty page; `DynastyHost.quarterOptions`.
- `SaveFile.games`, `KeptGame`, `cleanGames`, `MAX_KEPT_GAMES`; `fnd.mybooks.v1` is a saved key. One new test in `tests/saves.test.ts`.
- `tools/length.ts` (points and plays by quarter length), `tools/pace.mjs` (how fast plays run on screen).

## 0.34.0 — 2026-11-27

League job offers. Online change: redeploy the `fnd` function with the merge.

### Added
- `jobOffersFor(d, school, open)` (league). `leagueJobs`, `takeLeagueJob`, `LeagueView.jobs`, API action `leagueJob` (online).
  The old school's coach becomes null, both schools' call-ups are cleared, the mover's `nextFocus` is dropped.
- Client: offers on the league page when the season is over. One new test in `tests/shared.test.ts`.

## 0.33.0 — 2026-11-27

Close view, tips toggle, league banquet. Client only: no function redeploy.

### Added
- `FieldScene.setClose`: camera zoom 1.5 with vertical follow (`camY`, `focusY`); `carrierAt` accounts for it. `#zoomBtn`, `fnd.close.v1`.
- `setTips`, `#tipsToggle`, a tips switch on the sideline Game plan tab.
- League book: `renderOff` shows the banquet and signing day when the host is a league (`host.callUp`).
- `tools/parity.ts`. The 30-season test now allows at most 12 titles for one school.

## 0.32.0 — 2026-11-27

Kicker accuracy, tips, hold to read, online toss choice, own game books. Simulation and online change: redeploy the `fnd` function with the merge.

### Added
- `kickAccuracy(p)` (core): awareness + 28, so no roster roll changes. `overall` of a K or P averages power and accuracy.
  Field goal and extra point chance use accuracy; range and distance use `ratings.kicking`; a punter's short rolls scale with accuracy.
- Online `toss` action, `Room.tossUntil`, `Room.receiver`, `RoomView.toss`, `RoomView.receiver`, `TOSS_MS`. A kickoff called first ends the toss.
- Client: first-game tips (`fnd.tips.v1`, `fnd.tipson.v1`; off in automated browsers unless `__fnd.tips(true)`), press and hold on play cards (`#cardTip`),
  `DynastyHost.keepBook/keptBook` and `KeptBook` (`fnd.mybooks.v1`, twelve games, not in the cloud save).
- Tests: kickers (grades.test.ts), online toss (picks.test.ts). `tools/tips-shot.mjs`.

## 0.31.0 — 2026-11-27

Letter grades. Display only: no simulation or online change, no function redeploy needed.

### Added
- `GRADES`, `gradeOf`, `gradeStep`, `GRADE_ATTRS`, `reportCard` (core/grades.ts). A+ at 80 and up, four rating points a step.
- Client `grades.ts` (`gradeChip`, `gradeLine`, `gradeKey`); used by the sideline depth chart and the dynasty program,
  signing-day and job pages. `tests/grades.test.ts` (2 tests). `tools/grades-shot.mjs`.

## 0.30.0 — 2026-11-27

School choice, coin toss, Play Online page, the line of scrimmage. Online change: redeploy the `fnd` function with the merge.

### Added
- `TeamPick`, `pickableSchools`, `cleanPick`, `matchupTeams` (league). A pick changes name, mascot, abbreviation and
  colours only; rosters come from the game seed at the stock strength. Two identical picks: the second is stock.
- Online: `host` and `join` take `school`; `Room.picks`, `RoomView.picks`. League rooms ignore it.
- `tossWinner(seed)` and `GameOptions.receiver` (match-sim). Offline the toss winner may kick; online the winner receives.
- Client: school pickers on the exhibition and online pages (`fnd.expicks.v1`, `fnd.pick.v1`); coin toss before kickoff
  (skipped in automated browsers unless `__fnd.toss(true)`).
- `tests/picks.test.ts` (7 tests). `tools/menus-shot.mjs`.

### Changed
- Play Online page markup: header, "Play a friend" card, "Dynasty with friends" card. One Host button (`#oHost`).
- At the line: Snap plus a "Change the play" button; audible cards render only after it is pressed (`[A]`).

## 0.29.0 — 2026-11-27

Phone play calling; injuries during games. Simulation change: redeploy the `fnd` function with the merge.

### Added
- `Team.hurt` and `PlayEvent.injured` (core). `Game.helpOff`: on the first run or pass at or after his play the
  player comes off the game's depth chart for good, unless the position would fall below `MIN_ON_CHART`.
- `matchTeams` sets `hurt` from `incidentsOf` for that week (play 30 to 109 by hash), so solo sims, the coach's
  own game, replays and league rooms all get it without each caller passing anything.
- Cut-in `n-injury`. `tests/hurt.test.ts` (3 tests).

### Changed
- Phone layout (600 px and under): `#panel` three columns of compact cards; `.fronts` and the control bar one row;
  prompt and play clock first. `tools/phone-play.mjs` plays by tapping and reports what is on screen: every call
  screen now shows all its buttons within one 844 px screen, none under 40 px.
- The 30-season test allows one school up to 16 titles (was 12). The result swings between about 10 and 15 with
  any change to rosters; the bound now says what the wider strength gap actually produces.

## 0.28.0 — 2026-11-27

Each coach's own program in a shared league. Server change: redeploy the `fnd` function with the merge.

### Added
- `Dynasty.plans` (shared leagues): per school, `SchoolPlan { focus, callUps, dev }`. `tuneOf` and `callUpsOf` read
  it; `setPlanCallUp`; `nextSeason(d, focus, focuses)` carries every plan forward with the same call-up cost.
- `RoomLeague.plans` so a game room, both browsers and the server build the same two rosters.
- `setLeagueCallUp`, `setLeagueFocus`, `SharedLeague.nextFocus`, `LeagueView.plan`; API actions `leagueCallUp`
  (answers with the league book) and `leagueFocus`.
- Client: call-up buttons work in the league book (`DynastyHost.callUp`); a spring practice picker on the league
  page once the season is over.

## 0.27.0 — 2026-11-27

Leagues with friends keep what a solo dynasty keeps. Server change: redeploy the `fnd` function with the merge.

### Added
- `recordLeagueGame`, `settleSeason` in the league package: one game at a time with its box score, and the
  end-of-season settlement. `Dynasty.shared` so no school in a shared league is treated as the coach's.
- `packages/online/src/shared.ts`: every game (simulated, or played in a room and replayed for its box score by
  `takeResult`) goes through `recordLeagueGame`; `stepLeague` settles the season before closing its last week;
  `leagueTeams` passes the week so sidelined players do not dress in a coach's game either.
- Shared leagues use the bracket (`lastWeek`, `seasonOver`); a league stored without the field finishes its year
  the old way. `LeagueView.bracket`.
- API action `leagueBook`: the league as a `Dynasty` with `user` set to the caller's school and results trimmed to
  finished weeks. Client: a second, read-only `DynastyScreen` (`#dynasty.ro`) opened from the league page.

## 0.26.0 — 2026-11-27

A four-team bracket for solo dynasties. League change: redeploy the `fnd` function with the merge.

### Added
- `Dynasty.bracket`: true for a new dynasty and from `nextSeason` on. `FINAL_WEEK`, `lastWeek(d)`, `seasonOver(d)`.
  With a bracket, week 8 is the semifinals (1 v 4, 2 v 3) and week 9 the final; a season has 31 games.
- No migration: a save without the field keeps the two-team ending for the season in progress (`lastWeek` is the
  old title week) and gets a bracket at its next season. `bracket: false` is kept by `nextSeason`; leagues with
  friends set it, so nothing changes on the server for them.
- `recordOf` counts every playoff game; `loadDynasty` checks the result count for whichever ending the save has.
- Dynasty page: bracket block, playoff line in the standings, semifinal result text. Paper: semifinals edition.
- `tests/playoffs.test.ts` (3 tests) including old saves loaded at four points of a season.

### Changed
- `incidentsOf`: about 2.0 injuries a program a season (was 4.3); season-ending 5.75% of injuries (was 13.5%),
  career-ending 0.25% (was 0.5%).
- `nextSeason`: a win is worth 0.1 prestige (was 0.15) and a title 0.2 (was 0.5). A four-point rating edge wins
  about three games in four, so the old rewards let one school stay on top for most of 30 seasons.

## 0.25.1 — 2026-11-27

Client only.

### Changed
- Game book tables tighten at phone width; the drive chart drops its time column there.
- `tools/phone-sweep.mjs`: opens 18 pages at 390 px and reports any that scroll sideways.

## 0.25.0 — 2026-11-27

The off-season. League change (rosters carry a spring focus): redeploy the `fnd` function with the merge.

### Added
- `FOCUSES`, `seededFocus`, `ProgramTune` in `program.ts`: +1 on the focus's ratings for returning players. The
  coach's school uses `Dynasty.focus`; every other school's focus comes from the seed (from season 2 on).
- `nextSeason(d, focus)`; `Dynasty.dev` (per-player rating points, -1 a season for a player still on the call-up
  list at season's end, at most `CALL_UP_COST_MAX`); both cleaned by `loadDynasty` and absent in old saves.
- `packages/league/src/offseason.ts`: `teamHonors`, `signings` (made-up colleges, deterministic), `jobOffers`,
  `takeJob`, `campNews`. `SeasonRecord.school` so a title won at a former school still counts in `career`.
- Dynasty page: the off-season in five stops in place of the single Start-next-year button.
- `tests/offseason.test.ts` (4 tests); six more checks in `tools/dynasty-check.mjs`.

## 0.24.0 — 2026-11-27

Rivalries and the weekly paper. League change (`nextSeason`): redeploy the `fnd` function with the merge.

### Added
- `rivalries(d)`, `rivalOf`, `isRivalryGame`, `RIVALRY_WEEK`: rivals are the last-week opponents in the schedule.
  The trophy name and the series before the coach arrived come from the league seed; `Dynasty.rivals` logs what the
  dynasty adds (cleaned by `loadDynasty`; absent in old saves, which start their logs at zero).
- `nextSeason`: +0.15 prestige for beating your rival.
- `packages/league/src/paper.ts`: `weeklyPaper(d)` builds the week's page from results, standings, news and (for
  other schools' games) a replay for the night's best player.
- Dynasty page: rival line, rivalry-week notice, Read the paper. Cut-ins `n-rivalry`, `n-rivalry-win`.
- `tests/paper.test.ts` (4 tests), `tools/paper-shot.mjs`.

## 0.23.0 — 2026-11-27

The game book. Client and league package; no change to how a game plays, so no server redeploy for this one alone.

### Added
- `packages/league/src/gamebook.ts`: `periodScores`, `scoringPlays`, `gameTotals` (third and fourth downs, penalties,
  punts, time of possession from the game clock), `driveChart`, `situation`, `elapsed`.
- `replayResult(d, game)`: a finished league game between two other schools played again from its seed and rosters
  for its play-by-play; null for the coach's own games or if the replay does not end on the recorded score.
- Client `gamebook.ts`: `renderGamebook(root, events, teams)` with Summary, Box score, Drives and Play-by-play tabs.
  On the final screen in place of the old totals table and scoring log; in a dynasty from last week's results.
- `tests/gamebook.test.ts` (6 tests over 40 games), `tools/book-shot.mjs`.

## 0.22.0 — 2026-11-27

Injuries and roster events. Simulation change (rosters): redeploy the `fnd` function with the merge.

### Added
- `packages/league/src/program.ts`: `incidentsOf` (injuries, grades, suspensions, a family moving), `departuresOf`
  (summer), walk-ons and transfers at fall camp, and a phenom in about one class in eight. Like the classes, none of
  it is stored: everything comes from the league seed, the school and the season, so saves do not change shape.
- `programFor(..., week)`: a player who is out keeps his place on the list but does not dress; players who are gone
  are not in the program. `squadTeam` moves the weakest man of the deepest group out of position if a squad is short
  (`MIN_DRESSED`), so no formation puts one player in two places.
- `teamFor`, `jvTeamFor`, `matchTeams` take the week; `leagueNews(d)` and `programNews` put it all in words;
  `programNames` keeps a name on the statistics of a player who has left.
- Dynasty page: Team news, Around the league, "Not dressing" before a game; program page tags for out, walk-on,
  transfer and phenom.
- Main menu on screens 900 px and wider: `menu-wide.webp` with the live rows laid over the painted ones.
- `tests/events.test.ts` (9 tests), `tools/events-shot.mjs`, `tools/menu-wide-shot.mjs`.

## 0.21.0 — 2026-11-27

Realism retune (softened) against the Ohio results archive. Simulation change: the `fnd` function must be redeployed
with the merge, and a game replays differently from 0.20.0.

### Changed
- `RULES.runoffSeconds` 32 to 29 (the coach AI's kneel arithmetic reads the same constant). Even teams: 19.7 points and
  64 plays a team (was 18.8 and 59).
- `LEAGUE_TUNING` in `packages/league/src/program.ts`: `gap` 2 (rating points per point of prestige, was 1),
  `homeEdge` 1 for every second man on the home roster (`matchTeams`, used by solo and shared leagues).
  Over 348 league games: 21.1 points a team (was 17.7), home side wins 55% (real 54 to 55), decided by 21 or more 40%
  (was 16; real 55 to 58), shutouts 10% (real 8 to 9), within 8 points 32%.
- `nextSeason`: drift toward the middle 0.5 (was 0.4; 0.6 from 0.24.0) and luck plus or minus 2.5 (was 2), so the wider gap does not
  let one school run a league for 30 years.
- `tools/league-realism.ts` measures the above and takes the tuning values as arguments.

### Added
- Player frames `truck`, `juke`, `pylon` (running back sheet), `dive`, `spike` (receiver sheet), `field` (special
  teams sheet). Moves set `moveUntil`; an incomplete pass lays the nearest receiver out; the scorer spikes it; the
  returner settles under a kick.
- Handoffs: the client knows the call was a run (`viewRun`), so the quarterback faces his backfield (`ViewPlayer.back`)
  and shows the handing-off arm for a third of a second after the ball changes hands, in place of the throwing pose.
  `tools/handoff-check.mjs` samples every drawn frame of live runs.
- Player frames `handoff` (quarterback sheet) and `crouch`, `tackle`, `swat`, `pick` (linebacker and safety sheet),
  both new in `art/source/sheets3`.
- Eleven panels `a-*.webp` from `17_action_cutscenes.png`; `cutinFor` now also answers runs and completions of 20
  yards or more.
- `flagDrop(event)`: three drawn penalty flags tumble in and land, placed from the play's number. `tools/flag-shot.mjs`.

## 0.20.0 — 2026-11-27

Permanent saves. Needs migration `0004_fnd_saves.sql` and a redeploy of the `fnd` function.

### Added
- `fnd.saves`: one save per coach (`rev`, `label`, `bytes`, `data`), row level security on, written only by the function.
- API actions `saveInfo`, `saveLoad`, `saveStore` (`packages/online/src/save.ts`, `Store.getSave` / `putSave`). A write
  names the revision the browser last saw; if the server holds another, nothing is written and `conflict` comes back
  with the save that is there. `force` overwrites. Saves are capped at 1.5 MB; a 30-season dynasty is about 160 KB.
- Client `saves.ts` (`makeSave`, `readSave`, `saveLabel`): one shape for the server copy and the downloadable file,
  holding the dynasty, designed plays and defenses, and the playbook. Everything read back goes through `loadDynasty`,
  `validateOffPlay`, `validateDefPlay` and `validateBook` again.
- Saves page on the main menu: sign in, save now, load, choose between two differing saves, download and load a file.
  Changes are sent up automatically a moment after they are made; on opening the game signed in, a newer server save
  is fetched when this browser has nothing unsaved.
- `DynastyScreen.reload()`.
- Player frames `line` and `drive` from the linemen pack (`LINE_FRAMES` in `tools/cut-sprites.py`). Offensive and
  defensive linemen show `line` before the snap (line panel, lined-up view, first ticks of a play) and `drive` while
  engaged or set after it; the scene draws both a little back from the spot so hands, not hips, are at the ball.
- `crowdFeels(event)`: emoji out of the stands for the home crowd, placed from the play's own number.
  `tools/crowd-shot.mjs`.
- `tests/saves.test.ts` (7 tests) and `tools/saves-check.mjs` (19 browser checks across five devices).

## 0.19.0 — 2026-11-27

Weather overlays and the homecoming court. Client only.

### Added
- `wx-rain.png`, `wx-snow.png`, `wx-fog.png`, `wx-leaves.png` cut by `cut_weather()` in `tools/cut-sprites.py`;
  `showWeather()` tiles them over the stage (`#wx`), with the fog sheet as a mist layer behind rain and snow.
  Loops move by whole tiles so they do not jump; they stop under `prefers-reduced-motion`.
- Homecoming court (king, queen, four attendants, banner) in the sideline atlas; `FieldScene.showBand(on, court)`
  shows it with the halftime band when the occasion is homecoming.
- Nine panels from the new cutscene sheets (`art/source/sheets3`, cut by `tools/cut-art.py` as `n-*.webp`):
  run-through, bus, homecoming banner (`cutinFor(null, 'opening', …)` at the opening kickoff), fourth-quarter and
  overtime banners, coin toss, locker room, chalk talk, handshake. `CutinPeriod` replaces the `'half' | 'final'` union.
- `tools/opening-shot.mjs`.

## 0.18.0 — 2026-11-27

A field that wears. Client only.

### Added
- `turf.png` (mud, puddles, snow, frost) cut by `tools/cut-sprites.py` from the weather sheet.
- `FieldScene.resetTurf` and `addWear`: two render textures over the grass, one for lying snow or frost (erased where
  players have been) and one for mud, scuffs and puddles. `wearFrom(event)` in the client places marks from the
  play's own number, so the field is the same after a reload or a rejoin.
- `tools/turf-shot.mjs`.

## 0.17.0 — 2026-11-27

Look-and-feel polish from the supplied art. Client only.

### Added
- Ten moment panels cut from `art/source/sheets2/22_moment_panels_spritesheet.png` (`assets/cutins/m-*.webp`);
  `cutinFor` takes a `CutinContext` (won, title game, homecoming) to pick the celebration, trophy and crowning panels.
- School names painted in the end zones and the home team's letters at midfield.

## 0.16.0 — 2026-11-27

Players and stadium from the supplied sheets (`art/source/sheets2`).

### Added
- `tools/cut-sprites.py` cuts the sheets into `players-base.png`, `players-mask.png` (which pixels are jersey,
  helmet or pants, and how light) and `stadium.png`, and writes `apps/client/src/art-atlas.ts`.
- `FieldScene` draws at two screen pixels per world unit (960 x 620), repaints the player frames per school from
  the mask, and adds stands and sponsors' boards above the field. Client only; the simulation is untouched.
- `tools/field-shot.mjs`.
- Sideline and chain crew (`sideline-base.png`, `sideline-mask.png`, `SIDELINE`), repainted per school; the box shows the down.
- `ViewPlayer.pose`: throw, stiff arm, kick and celebration frames chosen by the client from the simulation's state.

## 0.15.0 — 2026-11-27

Season awards.

### Added
- `packages/league/src/awards.ts`: `voteAwards` picks a player of the year, defensive player of the year, newcomer
  of the year, a sixteen-man all-league team and the coach of the year (wins against wins expected from prestige).
  `seasonAwards(d, stats)`, `cleanAwards`. `Dynasty.awards` holds every season's, written by `playWeek` after the
  title game.
- Client: awards on the season-over screen, an Awards page, and honors by school in the record book.

## 0.14.0 — 2026-11-26

Statistics, school records and the UI pass.

### Added
- `packages/league/src/stats.ts`: `boxScore(events)` gives a `StatLine` per player and team totals, counted the
  way a high school scorer does. It reads the play-by-play only, so game results and fingerprints are unchanged.
- `packages/league/src/records.ts`: `historicBook` (a school's records as fifty years left them, scaled to the
  quarter length), `recordGame`, `closeSeason`, `newsText`, `cleanStatBook`.
- `Dynasty.stats` (`StatBook`): season lines for every player in the league, career lines for returning players,
  a record book per school and the records that have fallen. `playWeek` takes the coach's own box score;
  `simulateWithBox`, `statsOf`, `schoolOfPlayer`.
- Client: Statistics and Record book pages, record watch during a dynasty game (`DynastyScreen.watch`), leaders
  and broken records on the final screen.
- `tests/stats.test.ts`.

### Changed
- One visual style across every screen (the block marked "UI pass" in `apps/client/index.html`): Press Start 2P
  for display, Jersey 15 for text (both OFL, carried in the page), gold and blue frames from the HUD sheet.

## 0.13.0 — 2026-11-26

Main menu, coaching jobs, and atmosphere changes after the first listen.

### Added
- Main menu (`#mainMenu`) with pages for Exhibition and Play online (`setupGo`). Keys 1 to 5 and Esc. Styled from
  `art/source/png/friday_night_dynasty_start_screen.png`; the stadium header is cropped from it. Press Start 2P (OFL)
  is carried in the page.
- `openings(league)`: five of a league's eight schools are hiring, with last season's record, a reason and an
  expectation. The dynasty start screen lists them as job postings.

- Both teams are drawn in a huddle between plays (`scrimmageLineup`); trying a front on the call sheet still shows it lined up.

### Changed
- The announcer picks the most natural English voice available and speaks at normal pitch.
- Quarter length and weather pickers move between the Exhibition and Play online pages.

### Fixed
- Kick to return: during the flight every drawn player moves to his starting place in the `ReturnSim` that follows, so nothing jumps when the return begins. `tools/kick-jump.mjs` measures it (0 yards).

### Removed
- The crowd noise bed, cheers and groans, and `crowdLevel`. The chants, band and announcer remain.

## 0.12.0 — 2026-11-26

Friday night atmosphere. Client only: no simulation or server change.

### Added
- `apps/client/src/atmosphere.ts` (pure, tested): `chantFor`, `fightSong` (a four-bar tune from the
  school's seed), `halftimeShow`.
- `apps/client/src/audio.ts`: "de-fense" and clap chants,
  a brass section and drum line, and `announce` (browser speech synthesis). No audio files.
- `occasionFor(week, home)` in the league package: home opener, homecoming, senior night, championship.
- Half-time show card in the result banner; an Announcer button; the occasion on the dynasty screen.
- `tests/atmosphere.test.ts`, `tools/halftime-shot.mjs`.

### Fixed
- A call sheet left on screen when the clock ran out before the snap is cleared.

## 0.11.0 — 2026-11-26

Freshmen, JV and varsity.

### Added
- `packages/league/src/program.ts`: a school's program is four classes of 22 generated from the league seed, the
  school and the year the class enrolled. Nothing is stored: a player's ratings are his senior ratings less his
  growth for each year still to come, lifted or dragged by the school's prestige. `programFor` sorts everyone into
  a 39-man varsity (best at each position, upperclassmen favoured) and a 49-man junior varsity.
- `teamFor` now returns that varsity; `jvTeamFor`, `programOf`, `incomingOf`, `setCallUp`, `simulateJv`.
- `Dynasty.callUps` (at most `MAX_CALL_UPS`, checked on load and at each new season) and `Dynasty.jv` (JV scores,
  played by `playWeek` through the regular season).
- `Player.year`; `rollRatings`, `rollName`, `numberRange` in core.
- Client: the program page in a solo dynasty (varsity, JV, call up, send down, graduating seniors, incoming
  freshmen), class tags on the sideline depth chart.
- `tests/program.test.ts`; the dynasty browser check covers the program page.

### Changed
- Varsity strength is calibrated to the old generated teams (starters average 63.6 before and after).

## 0.10.0 — 2026-11-26

Audibles and ball-carrier moves.

### Added
- `OffDecision` play calls take `audible`: the play changed to at the line. It must be in the book and share the
  formation of the play called. The engine runs the audible, marks the event `flags.audible`, and adds
  `RULES.audibleFalseStart` to the false-start chance. The log keeps both the call and the check, so replays match.
- `aiAudible` and `AutoCoach.audible`: the AI checks out of a run into a 5-2 or 4-4 and into a run against the
  nickel, at `AUDIBLE_RATE`. It draws from its own `line:` stream, so play calling is undisturbed.
- Online: a call sent with `look: true` opens a line phase once both calls are in (`Room.line`, `LINE_MS` 8 s).
  The offense's view carries the front id only; the defense's carries nothing and its call is locked. The offense
  answers with `{kind:'snap'}` or `{kind:'audible', playId}` through the same `call` action. A browser that never
  sends `look` plays exactly as before.
- Client: the line panel (snap, or audible cards for the formation), both sides drawn as they line up, an AUDIBLE
  tag in the calls box.
- Ball-carrier moves: `PlaySim.moves` and `ReturnSim.moves` record a stiff arm, truck, juke or spin on each missed
  tackle (`moveFor`, from power against agility, no random draw) and a dive on a long fall forward. The client
  shows a callout. Results are unchanged by the moves code.
- `tests/audible.test.ts`, `tests/moves.test.ts`, `tools/line-shot.mjs`.

### Changed
- Browser check scripts snap or audible when the line panel is up.

## 0.9.0 — 2026-11-26

Returns played out on the field.

### Added
- `packages/match-sim/src/returns.ts`: `ReturnSim`, a 60 Hz simulation of one ball carrier, his blockers and the
  pursuit. Blocks hold for a time set by the two players' ratings; missed tackles slow the runner and can take out
  the men behind. `kickoffReturnSetup` and `puntReturnSetup` place the coverage and the return team.
- The game uses it for kickoffs, punts that are not fair-caught, interceptions and fumble recoveries.
  `Game.lastReturn` gives a fresh copy to draw. Its random stream is keyed to the snap.
- `PlayFlags.defensiveTouchdown`; punt-return touchdowns.
- Client: mode `return` draws the real return after the kick or the play; a Special teams tab on the call sheet
  that opens on fourth down, with a Fake it card.
- `tests/returns.test.ts`; `tools/probe-returns.ts`.

### Fixed
- A return drawn after the ball had been re-spotted would have been built from the new spot. Positions are now
  copied when the play happens, and a test checks that the return shown is the return that counted.

### Changed
- Kickoff and punt return yards now come from the simulation, not a formula. Game results differ from 0.8.0.

### Known gaps
- Kickoff returns cluster between 12 and 20 yards; real ones spread wider.
- No fumbles on returns, no penalties on returns, no return by the kicking team after a blocked kick.
- Instant replay does not include the return.

## 0.8.0 — 2026-11-26

Penalties, a run-first retune held by a realism scorecard, and school renaming.

### Added
- Penalties (`PenaltyKind`, play type `penalty`, `PlayFlags.foul`): false start and offside before the snap,
  holding on a play the offense gained on, pass interference on an incompletion. Half the distance near a goal
  line. The officials' random stream is keyed to the snap, separate from the play's.
- `tests/realism.test.ts`: 16 measures over 150 AI games, each with a target range. `tools/realism.ts` prints them.
- `PlayEvent.returnYards` for kickoffs and punts; the client plays the return out on the field. The return
  itself is still decided by the kick formula; the players shown are an illustration of that result.
- `editSchool` / `checkIdentity` in `@fnd/league`; `leagueEdit` API action (commissioner only); rename form in
  the shared-league and solo dynasty screens. League game rooms carry the two schools' names and colours.

### Changed
- AI play calling is run first (about 58 percent runs); more fourth-down tries.
- Kicking: range `22 + 0.25 x kicking`, steeper accuracy fall-off, extra points about 85 percent.
- Pass rush: the quarterback reacts to a free rusher at 1.5 yards instead of 1.9 (sacks about 1.3 a team).
- Fumble chance per tackle 0.03 (was 0.012). Open-field tackle base 0.535 (was 0.6). Run blocks hold longer.
- Back Swing: the deep route is now a hook; the play was gaining 1.75 times the playbook average in games.
- A call for a play outside the book is refused before the officials are consulted.
- Game results differ from 0.7.x for the same seed and calls.

### Known gaps
- Scoring between two even teams is 17 points a team, at the low end of the target range.
- The balance ceiling for one play is now 1.6 times the playbook average (was 1.5); Flood sits at 1.51.
- Returns are animated from the result, not simulated player by player: no blocks or tackles are decided on them.
- No penalties on kicks or after the play, no declined-penalty choice for the coach, no player discipline rating.
- The scorecard's ranges come from general knowledge of the high school game, not from a data set.

## 0.7.1 — 2026-11-26

### Added
- Overtime (`RULES.overtimeFrom`, `RULES.overtimePeriods`, `Game.overtime`). A game level after regulation gives
  each team a series from the ten, first and goal, with no clock, kickoffs or punts by the AI. Up to four periods.
- A call made as regulation runs out is discarded when that run-off starts overtime.

### Changed
- Games that end level in regulation now continue, so their results differ from 0.7.0. Games decided in
  regulation are unchanged (fingerprints checked in `overtime.test.ts`).

### Known gaps
- With short quarters about one overtime game in five uses all four periods; a few still end level.

## 0.7.0 — 2026-11-26

Dynasty with friends.

### Added
- `packages/online/src/shared.ts`: a shared league as pure state transitions. Coaches claim schools, the
  commissioner starts the season, AI-only games are simulated one per check-in, the week closes when every game
  is in, the commissioner can force a week, and a title is credited to its coach exactly once.
- League game rooms: the two schools are rebuilt from league details carried in the room; the home school is
  team 0; quarter length and weather come from the league. A game between two coaches starts only when both
  have checked in within eight seconds of each other. A game against an AI school seats `AI_COACH`.
- API actions `leagueCreate`, `league`, `leagueClaim`, `leagueStart`, `leagueForce`, `leagueNext`, `leaguePlay`.
- Store methods `createLeague`, `withLeague`, `addChampionship`; migration `0003_fnd_leagues.sql`.
- `@fnd/league`: `addResult`, `closeWeek`, `weekComplete`, `recordOf`.
- Client: shared-league screen, league row in the online box, `check:league` (two browsers).

### Fixed
- The ball carrier jumped up to six yards forward at the tackle. The fall is now played out over a few ticks.
  Results, yardage and game fingerprints are unchanged.
- An online test assumed the turn after a rejoin was never a kickoff; it failed about one run in five.

### Known gaps
- A league has one season history but no per-coach history across seasons beyond the career record.
- A coach cannot join a league after its season has started, or hand over a school.
- Leagues are found only by code; there is no list of the leagues a coach is in beyond the last one opened.
- Not tested against the live server.

## 0.6.0 — 2026-11-26

Dynasty, special teams, game setup and cut-ins.

### Added
- `packages/league`: state league generator (50 states, eight invented schools each), round-robin schedule,
  standings, a championship between first and second, prestige that moves with results, per-game weather by
  region and week, and a validated save format. Pure and deterministic.
- Solo dynasty screen (`apps/client/src/dynasty.ts`), saved in the browser under `fnd.dynasty.v1`.
- Kickoff decision `{ kind: 'kickoff', style }` with deep, squib and onside kicks. A `null` kickoff decision still
  means deep, so older game logs replay unchanged.
- `DefDecision.block`: on fourth down, a chance to block a punt or field goal, a risk of a flag, and a defense
  caught out of position by a real play.
- Online: the kickoff is a turn for the kicking coach (`need.phase` "kickoff", 20 seconds).
- `GameSetup`: quarter length (4 to 12 minutes) and weather (clear, rain, wind, snow, heat). Chosen by the host
  online and carried in the room.
- Cut-in panels cut from the creative director's sheets by `tools/cut-art.py`; weather overlay on the field.
- Tests: `special.test.ts`, `setup.test.ts`, `league.test.ts` (including 30 simulated seasons). `check:dynasty`.

### Known gaps
- Dynasty is solo only. Dynasty with friends is not built.
- No overtime: league games can end tied; a tied championship goes to the home team.
- Dynasty rosters are regenerated each year from the school's prestige; individual players do not carry over.
- Weather does not change player speed or footing, only catching, throwing, fumbles, kicking and fatigue.
- Cut-in art shows generic red and blue teams, not the two schools playing. Player sprites, the scoreboard
  restyle and the broadcast overlays from the sheets are not used yet.
- The field-tile sheet is not used: it carries a real league's logo.
- Everything listed under 0.4.0 and 0.5.0 still stands.

## 0.5.0 — 2026-11-25

The big playbook.

### Added
- 16 offensive plays (40 in the library, eight per formation). The starter book is the whole library.
- `BOOK_MIN` (8) and `BOOK_SIZE` (52): a book is 8 to 52 plays, so designed plays add to the 40.
- 4-4 front; Man Free, Cover 2, Zone Blitz and Prevent calls. Five fronts by eight calls is 40 defenses.
- Offense panel grouped by formation tabs. `tools/probe-all.ts` and `tools/probe-def.ts` for measuring every
  play and every defense.
- `art/source`: artwork sheets from the creative director, not yet used.

### Changed
- The AI's defensive lean is shared among the calls of a kind, so a longer call sheet does not change its mix.
  Prevent is reserved for protecting a late lead.
- The home-win balance test samples 400 games; at 200 the 45-55 band was narrower than chance.
- Playbook storage key is now `fnd.book.v2`.

### Known gaps
- New plays were tuned by measurement against the AI, not by human play. Spread Counter is weak (about 3 yards);
  Tight End Pop completes about three in four.
- Special teams are still automatic apart from punt, field goal and the extra point.
- Everything listed under 0.4.0 still stands.

## 0.4.0 — 2026-11-25

Play designer, coach careers and the Hall of Fame.

### Added
- Play designer for offense and defense (`apps/client/src/designer.ts`): drag players, assign jobs, draw paths,
  live legality messages, and a practice field that runs a design against any front and call (or any library play)
  and can show a run on the real field.
- Designed plays and defenses are plain validated data (`packages/core/src/designer.ts`). They are checked when
  loaded from the browser, again by the engine, and again by the server when a coach sits down. Up to 12 plays
  and 6 defenses per coach.
- Online games carry both coaches' designs; each browser replays them from the room and still matches the
  server's game fingerprint.
- Coach careers: games, wins, losses, ties, points, current and best winning streak, championships (always 0
  until dynasty seasons exist). A finished online game is recorded exactly once.
- Hall of Fame: `hall` API action and screen, top ten by wins, then win rate, then point margin.
- `profile` API action; record shown in the sign-in box and on the final screen.
- Migration `0002_fnd_careers.sql` (adds columns to `fnd.coaches`).
- `npm run check:designer` and an extended `check:online`. 195 automated tests.

### Changed
- Man coverage is assigned from the formation actually on the field; corners take the widest receivers.
- Handoffs and pitches need the carrier within reach of the quarterback.

### Known gaps
- Designer balance target not met: the best design found by random search gains about 2.8 times the library
  average against the AI; the target is 2 times or less.
- The live server function has still not been called from a real browser by us; the sandbox cannot reach it.
- No human playtest yet for any milestone.

## 0.3.1 — 2026-11-25

### Added
- Voice chat between the two coaches of an online game, built like the Typlympics one: audio flows directly
  between the browsers (WebRTC); the server only passes the short connection messages through a mailbox on the room.
- `voice` API action with caps on message size and count, and a presence timeout. 3 new tests (146 in all).
- `npm run check:voice`: two headless browsers with fake microphones connect, audio is confirmed arriving,
  mute works, voice carries from lobby into game, and hanging up releases the microphone.

### Known gaps
- Only free public address helpers (STUN) are used, no relay. Two coaches on strict networks may fail to connect;
  the status line says so and keeps retrying.

## 0.3.0 — 2026-11-25

Milestone 2b release candidate: online head-to-head exhibition.

### Added
- `online` package: room rules as pure state transitions (lobby, hidden calls, play clock, AI cover for an absent
  coach, sideline changes), an API router behind a storage interface, and in-memory storage for tests.
- `supabase/`: the `fnd` schema (coaches, sessions, rooms; not exposed through the public API, row level security on
  with no policies) and the `fnd` Edge Function, which is the only way in. `npm run bundle:function` bundles it.
- `client`: coach sign-in (name plus four-digit PIN), host and join by five-digit game PIN, lobby, hidden calls with
  the server's play clock, rejoin, and a sync check of the local replay against the server's fingerprint.
- Tests: 23 online tests (sign-in, lobby, hidden calls, a whole game agreeing between two browsers and the server,
  clock expiry, disconnect and rejoin, tamper resistance). 143 tests in all.
- Tools: `npm run mock:online` (the real API with in-memory storage), `npm run check:online` (two headless browsers
  play a whole game, one of them dropping out and rejoining).
- `.github/workflows/pages.yml`: typecheck, test, build and publish `site/` on every push to main.

### How results stay honest
- The server picks the seed, holds both calls until the snap, runs the play and stores the log. A browser can only
  submit a call for its own sideline and the current turn, from its own playbook.
- Each browser redraws the game from the seed and the public log and compares fingerprints with the server.

### Known gaps
- No rematch button: host a new game from the menu.
- Coach names are not filtered for offensive words.
- An absent coach is covered by the AI immediately, rather than after the 90-second pause in the original design.
- The Supabase storage adapter is exercised by the same API tests only through its in-memory twin; the deployed
  function has not been called from the build machine, which cannot reach it.

## 0.2.0 — 2026-11-25

Milestone 2 release candidate: playbooks, fronts and smarter football.

### Added
- `core`: slot-based formations (5), a 24-play library, 4 defensive fronts combined with 4 calls, 39-player rosters
  with depth charts, playbook validation. Plays, formations and fronts are all data, in the shape a play designer will write.
- `match-sim`: man coverage matched to the offensive formation at the snap, lead blockers, quarterback runs,
  fatigue (energy drains with distance and contact, tired players are slower), automatic substitution with a
  threshold and a return margin, depth chart and threshold changes as logged decisions, kneel-downs, per-team playbooks.
- `football-ai`: game plans (run-pass lean, fourth-down aggression), situational play weights by tag, front selection,
  kneel-out arithmetic, prevent defense, a two-point chart.
- `client`: playbook builder, front picker, 20-second play clock with AI fallback, sideline menu (depth chart with
  energy, game plan, substitution threshold), kneel button.
- Tests: 119 in all, including a 42-case coach suite, a 40-case on-field suite and the 200-game balance criteria.
- Tools: `npm run probe -- <playId>` (one play against every front and call), `npm run check:ui`.

### Changed
- `DefDecision` is now a front plus a call. `Team` holds a roster and depth chart instead of fixed starters.
- Retuned tackling, blocking, catching and pass rush for the larger library.

### Balance baseline (300 AI-versus-AI games rotating through all 24 plays)
- 18.7 points and 55.8 plays per team; 4.3 yards per carry; 60% completions; 0.6 sacks and 0.9 turnovers per team.
- Highest-averaging play is 1.35 times the playbook average. Home side won 51.9% of decided games.

### Known gaps
- Sacks are lower than intended (target about 2 per team). Quarterback Draw and Quick Slants are the weakest plays.
- Featured players in the game plan, and penalties, are not implemented.

## 0.1.1 — 2026-11-25

### Added
- Start screen artwork and the Friday Night Dynasty logo; the title screen shows the current version.
- `site/`: a deployable website with features, roadmap and dev notes, all driven by `site/devnotes.json`.
  The game reads the same file for its version label. `npm run build:site` rebuilds the game into `site/play/`.
- Tools: `tools/site-shots.mjs` (recaptures the website screenshots), `tools/site-check.mjs` (loads the site in Chrome).

### Changed
- Home placeholder team is now the Wildcats in navy, white and red.
- Build order revised: online head-to-head follows Milestone 2, and the league is built online-first.

## 0.1.0-m1-rc1 — 2026-11-25

Milestone 1 release candidate: coach-only exhibition football. Awaiting creative director sign-off and playtest.

### Added
- `core`: seeded random streams, integer field geometry, shared types, rules constants, starter playbook as data
  (8 offensive plays, 4 defensive calls), deterministic team generation with stable player IDs.
- `football-ai`: quarterback read, ball-carrier steering, and an AI coach (play calls, fourth downs, tries, timeouts).
- `match-sim`: 60 Hz integer play simulation with AI controlling all 22 players; game rules for downs, clock,
  scoring, kickoffs, punts, field goals, tries, safeties, turnovers and timeouts; one play event per snap or kick;
  decision log and replay; instant replay of the last play.
- `client`: Phaser field renderer with generated placeholder pixel art, title screen, play-call cards with diagrams,
  defensive calls, watch speeds (normal, fast, skip), automatic replay of scoring plays and turnovers that were
  fast-forwarded, score bug, synthesized sound, final summary.
- Tools: `npm run sim` (headless balance report), `tools/browser-check.mjs` (drives the built client in Chrome).
- Tests: determinism, seed-plus-decisions replay, scoring invariants, headless speed, banned randomness and
  package dependency rules.

### Not in this milestone
- Penalties, overtime, fatigue, substitutions, injuries, a play clock for the human coach, full box scores.
- Final art, school names and audio. Team names and colours are placeholders pending decision D11.

### Tuning baseline (200 AI-versus-AI games, equal teams)
- 19.2 points and 54.5 offensive plays per team; 62.7% completions; 1.9 sacks and 1.0 turnovers per team.
