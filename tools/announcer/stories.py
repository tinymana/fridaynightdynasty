"""The second filler script: play-by-play at the snap, a word on the formation, colour after the play, stories about the
home team and nights gone by, and the announcer's running account of his divorce from Raquel. One take of each line.
Writes announcer-stories-script.md and manifest-stories.json. Run: python3 stories.py"""
import json

# (key, where the numbering starts, what it is, lines)
GROUPS = [
("snap_pass", 1, "At the snap: a pass play", [
"Back to pass.",
"He drops back.",
"The quarterback takes the snap and looks downfield.",
"He is going to throw it.",
"Play action. He is looking deep.",
"Three step drop.",
"He has time. He is looking, looking.",
"Here comes the rush.",
]),
("snap_run", 1, "At the snap: a running play", [
"Handoff.",
"They give it to the back.",
"He takes the handoff and looks for a hole.",
"They are running it.",
"Here comes the run.",
"A handoff up the middle.",
"He takes it wide.",
"They pound it inside.",
]),
("snap", 1, "At the snap: anything", [
"Here is the snap.",
"The ball is snapped.",
"And they are under way.",
"Set. Hut.",
"Here we go.",
"The center snaps it.",
]),
("form_singleback", 1, "They line up: Singleback", [
"One back behind the quarterback.",
"A single back set.",
"Balanced look. They could run or throw from this.",
]),
("form_iform", 1, "They line up: I-Form", [
"They line up in the I formation.",
"Two backs lined up behind the quarterback. That is old school football.",
"The fullback is in. Somebody is about to get blocked.",
]),
("form_shotgun", 1, "They line up: Shotgun", [
"The quarterback is back in the shotgun.",
"Shotgun formation. Look for the pass.",
"He is five yards deep. They want to throw it.",
]),
("form_spread", 1, "They line up: Spread", [
"They spread the field with four receivers.",
"Receivers everywhere. Good luck covering all of them.",
"A wide open look. The defense has to cover sideline to sideline.",
]),
("form_heavy", 1, "They line up: Heavy", [
"They bring in the big fellas.",
"A heavy set. Everybody in the stadium knows what is coming.",
"Extra linemen in the game. They are going to run it right at them.",
]),
("color_run_good", 1, "After a good run", [
"Good push up front on that one.",
"The line opened a hole you could drive a school bus through.",
"He ran through that tackle like it owed him money.",
"That is how you run the football.",
"Nice vision by the running back.",
"He kept his legs moving. Coaches love that.",
]),
("color_run_bad", 1, "After a run that went nowhere", [
"Nowhere to run on that one.",
"The defense was waiting for him.",
"They saw that coming from the parking lot.",
"He ran into a wall of jerseys.",
"That one was over before it started.",
]),
("color_pass_good", 1, "After a completion", [
"A nice throw and catch.",
"He put that one right on the numbers.",
"Soft hands on that young man.",
"The quarterback had all day back there.",
"That is a throw you can frame and hang on the wall.",
"Pitch and catch. Just like in the back yard.",
]),
("color_pass_bad", 1, "After an incompletion", [
"Just out of reach.",
"A little too much on that one.",
"He will want that one back.",
"Good coverage on the play.",
"That ball had a family. It is going home to them now.",
"Nobody within ten yards of it. I do not know who that was for.",
]),
("color_defense", 1, "After a stop by the home defense", [
"What a stick by the defense!",
"He wrapped him up and put him down.",
"That is textbook tackling, folks.",
"The defense came to play tonight.",
"Somebody is going to feel that one in the morning.",
"He met him at the line and that was that.",
]),
("back", 1, "After a story gets cut off by a play", [
"Anyway.",
"Where was I? Never mind.",
"I will finish that story later.",
"As I was saying before the football interrupted me.",
"Hold that thought.",
"Remind me to finish that one.",
"Well. That is not important right now.",
"Sorry, folks. I got carried away.",
]),
("story", 1, "Stories about the home team and nights gone by", [
"You know, I have been calling games in this stadium for thirty years. The press box has had the same chair the whole time. I am not saying it is uncomfortable. I am saying it has outlasted four head coaches.",
"Back in ninety four, the home team won a game on this very field in a snowstorm so thick the officials lost the ball twice. We found it in the spring.",
"The old timers will tell you about the team of eighty seven. Undefeated, they say. I was there. They lost two games. But do not tell the old timers.",
"This field used to be a cow pasture. Some folks say the cows were better at holding the line. I would never say that. Out loud.",
"I remember a quarterback here, years ago, who threw the ball so far it landed in the visiting team's bus. They kept it. We are still upset.",
"The home team once played a game here with eleven players. Not eleven on the field. Eleven total. They won. I do not know how. Neither do they.",
"The scoreboard was donated in nineteen seventy nine. It has been wrong ever since. Tonight it is only a little wrong, which we consider a victory.",
"There is a tradition here that the seniors touch the goalpost before every home game. Nobody remembers why. Somebody's grandfather started it, and now here we are.",
"The year the home team went to state, the whole town closed up and drove four hours to watch. Somebody left the diner unlocked. Nothing was taken. Somebody did do the dishes.",
"Coach used to tell the boys that football is ninety percent mental and the other half is physical. He taught math, too. Explains a lot about this town.",
"I once saw a kicker here make a field goal from so far out that the band stopped playing to watch. Then he missed the extra point. That is football for you.",
"The home crowd here has a reputation. Friendly before the game, friendly after the game, and in between, well. We do not talk about in between.",
"My first game in this booth, I called the wrong team the whole first half. Nobody corrected me. I think about that a lot.",
"There was a dog that used to run onto this field every home game. Never missed one. Faster than half the secondary. We retired his leash. It hangs in the trophy case.",
"The bleachers on the home side were built by the class of sixty two. You can tell, because they lean. So did the class of sixty two.",
"They say you never forget your first Friday night under these lights. I have forgotten most of mine, but I remember the smell of the popcorn, and that counts for something.",
]),
("raquel", 1, "The divorce from Raquel, in order, one or two a night", [
"Folks, I want to apologize if I seem distracted tonight. My wife Raquel and I are getting a divorce. It is fine. I am fine. Here comes the next play.",
"Raquel got the house. I got the recliner. I think we both know who won that one. It was her. She got a house.",
"You know, Raquel never missed a home game in twenty two years. She sat right there, third row. That seat is empty tonight. Well, no, there is a man in it. But it feels empty.",
"Raquel could throw a football farther than I could. I am not ashamed. She could also lift the couch by herself. A strong woman. A tall woman. I miss her.",
"The lawyer says I am not supposed to talk about the divorce on the public address system. So I will just say this. Raquel, if you are listening, I still have your casserole dish.",
"Raquel took the dog. I understand. The dog liked her better. Everybody liked her better. I liked her better.",
"I have been eating at Burger Barn every night since Raquel left. They know my order now. They have started to look worried.",
"Raquel used to say I talk too much. Twenty two years she said that. And now there is nobody to say it. So I am just going to keep talking.",
"I saw Raquel at the hardware store on Tuesday. She was buying a ladder. She does not need me to hold the ladder anymore. She never did. She let me think so.",
"A reminder that the lost and found is located behind the concession stand. If anyone has found my will to go on, it is brown, about this big. I am kidding. Mostly.",
"Raquel arm wrestled the offensive line at the booster picnic one year. Beat all five. Coach asked if she had any eligibility left.",
"People ask me, are you doing all right? And I say, I have football, I have this microphone, and I have a recliner. Two out of three of those do not talk back.",
"Raquel, if you are out there tonight, the porch light is still on. Mostly because I cannot reach the switch. You always did that.",
"Somebody told me Raquel has started bowling on Friday nights. On Friday nights. During football. I did not know her at all.",
"I am not saying I want her back. I am saying if she walked into this press box right now, I would stop the game. I do not have the authority to stop the game. But I would try.",
"Well, folks, Raquel called this morning. She wanted her casserole dish. We talked for an hour. About the dish. It was the best hour I have had since August.",
]),
("fill", 31, "More lines for any gap", [
"I will tell you what, this is a football game.",
"You hate to see anybody lose a game like this. Somebody will, though.",
"The officials are having a conversation. I am sure it is a good one.",
"There is a lot of talent on this field tonight.",
"If you just got here, you picked a good time.",
"Look at that student section. They have not sat down all night.",
"I can smell the popcorn from here. That is not a complaint.",
"The chain crew is earning their hot dogs tonight.",
"These two teams do not like each other. In a friendly way.",
"Somebody get that young man some water.",
"That is the kind of effort you cannot coach.",
"We have a ball game on our hands.",
"I have seen a lot of football, and I still do not know what is going to happen next.",
"The moths are out in force under the lights tonight.",
"Both coaches are pacing. One of them is pacing faster.",
"Football. There is nothing else like it. I checked.",
"The line judge has the best seat in the house, and he is not even sitting.",
"The cheerleaders have not stopped since kickoff. Somebody give them a hand.",
"You can hear the pads popping from up here.",
"Whatever they are paying these coaches, it is not enough. It is not much.",
"That sideline is fired up.",
"Take a look at that scoreboard. Then look again, in case it changed its mind.",
"This is the part of the game where I usually spill my coffee.",
"Stay in your seats, folks. You do not want to miss this.",
"Everybody in the stadium is standing. I am sitting. I have a chair.",
]),
("ad", 17, "More made-up sponsors", [
"Tonight's injury report is brought to you by Doctor Pruitt, family dentistry. He is not that kind of doctor, but he is here if you need him.",
"Burger Barn would like to remind you that a milkshake counts as a drink and a dessert. That is just good value.",
"Need a new roof? Call Hollis and Sons. The sons do the work. Hollis mostly points.",
"Lakeview Pizza. There is no lake, and there is no view. The pizza is real.",
"This quarter is brought to you by Greer's Bait and Tackle. Different kind of tackle. Same enthusiasm.",
"Stop by the Sunny Side Diner after the game. Ask for the coach's special. It is meatloaf. It has always been meatloaf.",
"Al's Auto Service. Al has been promising to fix the team bus heater since October. This message is for Al.",
"City Bank reminds you that it is never too early to start saving for college. Looking at some of these tackles, a few of these boys may not need to.",
"Oakwood Hardware: now with two kinds of hammers.",
"Tonight's coin toss was sponsored by City Bank, who would like their coin back.",
]),
("joke", 19, "More jokes and stadium business", [
"Attention in the parking lot. Your car is fine. I just wanted to see who would look.",
"The band will perform at halftime. They have asked me to say that they have practiced. I am passing that along.",
"Please do not feed the mascot. He has had enough.",
"We have a lost child at the concession stand. He says he is not lost. He says he is exactly where he wants to be.",
"I have been told to stop reading the scores of other games. Apparently they are not real. I was making them up.",
"If you are sitting in the wrong seat, do not worry about it. Nobody here has sat in the right seat since nineteen ninety.",
"The fire marshal would like to remind you not to stand on the bleachers. The bleachers would like to remind you of the same thing.",
"A wallet has been turned in at the press box. It is empty. It was empty when we got it. Please stop asking.",
"For those keeping score at home: why are you at home? Come to the game.",
"Tonight's officials are from out of town. Please keep that in mind before you say anything they will have to drive home thinking about.",
"I would like to thank my producer. I do not have a producer. I would like one.",
"There is a blue sedan in the lot with its windows down. It is not going to rain. I just think you should know that I noticed.",
]),
]

def takes():
    return [(f"{key}_{start + i}", t) for key, start, _, lines in GROUPS for i, t in enumerate(lines)]

if __name__ == '__main__':
    all_takes = takes()
    assert len({n for n, _ in all_takes}) == len(all_takes)
    body = "\n\n".join(t for _, t in all_takes)
    json.dump([{"clip": n, "text": t} for n, t in all_takes], open('manifest-stories.json', 'w'), indent=1)
    rows = "\n".join(f"| {title} | {len(lines)} |" for _, _, title, lines in GROUPS)
    md = f"""# Friday Night Dynasty: play-by-play, colour and stories

The second filler script. {len(all_takes)} lines, about {len(body):,} characters.

## What to do

Same voice and model as before (Rich C, Sports Radio, v4). Copy everything inside the box under "The script" and
generate it. It is longer than the last one, so the generator may make you split it: cut at any blank line, make as few
pieces as it allows, and upload them all in any order. Do not add, remove or reorder lines inside a piece.

## What is in it

| Kind of line | How many |
|---|---|
{rows}

## How they will be used

- **At the snap.** He says what is happening as the ball is snapped ("Back to pass", "Handoff"), so the play itself is
  not silent.
- **The formation.** Now and then, a word on how the offense lines up.
- **Colour.** A second sentence after the play: a good block, a bad throw, a big hit.
- **Stories.** When you take your time over a call, he tells a story about the home team or a night gone by. A play
  cuts him off mid-sentence, and afterwards he says "Anyway" or "Where was I?".
- **Raquel.** The divorce is told in order, one or two parts a night, and it carries on from game to game where it
  left off. It ends on a hopeful note. He never says a bad word about her; he just misses her.

If any line is not to your taste, tell me which and I will leave that clip out. There is no need to regenerate.

## The script

```text
{body}
```
"""
    open('announcer-stories-script.md', 'w').write(md)
    print(len(all_takes), 'lines', len(body), 'characters')
