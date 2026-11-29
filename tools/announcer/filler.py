"""The filler script: what a stadium announcer says when nothing is happening. One take of each line; variety comes from
how many there are. Writes announcer-filler-script.md and manifest-filler.json. Run: python3 filler.py"""
import json

GROUPS = [
("fill", "Between plays, any time", [
"Let us see what they dial up here.",
"Both teams back to the huddle.",
"The chains are set. Here we go.",
"A good crowd on hand tonight.",
"You can feel this one starting to heat up.",
"Plenty of football still to play.",
"The coaches are talking it over on the sideline.",
"Fresh legs coming in off the bench.",
"They are taking their time with this one.",
"Somebody has to make a play.",
"This is what Friday nights are for.",
"Both sidelines are into this one.",
"Hard hitting out there tonight.",
"The officials spot the ball, and we are ready to go.",
"Nobody is giving an inch.",
"That is good, clean football, folks.",
"The band is warming up behind the end zone.",
"Keep your eye on the line of scrimmage here.",
"These young men are leaving it all on the field.",
"What a night for high school football.",
"They break the huddle.",
"The quarterback looks over the defense.",
"Here they come to the line.",
"The defense is showing something different this time.",
"It is a chess match out there.",
"Every yard is earned tonight.",
"You will not find a better seat in town.",
"The play clock is running.",
"Settle in, folks. This is a good one.",
"Let us play some football.",
]),
("fill_home_ball", "The home team has the ball", [
"The home offense goes back to work.",
"Our offense is looking for a rhythm.",
"Let us see if the home team can keep this drive going.",
"The home team is moving the football.",
"Our boys are back on offense.",
"Time for the home offense to answer.",
]),
("fill_home_defense", "The home defense is on the field", [
"The home defense digs in.",
"Our defense needs a stop here.",
"Let us hear it for the defense.",
"The defense has been on the field a while. Help them out, crowd.",
"A big series coming up for the home defense.",
"Our defense is flying to the football tonight.",
]),
("fill_long_drive", "A drive of eight plays or more", [
"This drive is eating up the clock.",
"They just keep moving the chains.",
"A long, patient drive.",
"That defense has to be getting tired.",
]),
("fill_close", "Second half, one score in it", [
"This one is going down to the wire.",
"Nobody is leaving early tonight.",
"One play could decide this ball game.",
"Hold on to your seats, folks.",
"You could not ask for a closer game.",
"Every snap matters from here.",
]),
("fill_ahead", "The home team is well ahead", [
"The home team is in control of this one.",
"It has been all home team so far.",
"A fine night's work by the home team.",
"The reserves are getting some playing time. Good for them.",
]),
("fill_behind", "The home team is well behind", [
"Plenty of time left. Do not give up on them.",
"The home team has some work to do.",
"We have seen bigger comebacks than this.",
"Stay with them, crowd. They can hear you.",
]),
("fill_timeout", "During a timeout", [
"While we have a moment, stretch your legs.",
"A good time to visit the concession stand.",
"The cheerleaders will keep you company during the timeout.",
"Both teams are at the sideline getting their instructions.",
"We will be right back to the action.",
]),
("ad", "Made-up sponsors", [
"Tonight's game is brought to you by Burger Barn. Burger Barn: because the salad bar was closed.",
"Hungry after the game? Lakeview Pizza is open late. Tell them the announcer sent you. It will not get you a discount, but tell them anyway.",
"This drive is sponsored by Al's Auto Service. If it rattles, Al will find it. Eventually.",
"City Bank, a proud supporter of the team. City Bank: your money is probably fine.",
"Oakwood Hardware has everything you need for that project you have been putting off since spring.",
"The first down markers are provided by Dale's Tire and Lube. Dale's: we will get you rolling.",
"Tonight's scoreboard is sponsored by the Sunny Side Diner. Breakfast all day, pie until it runs out.",
"The game ball tonight comes courtesy of Henderson Feed and Seed. They do not sell footballs, but it was nice of them.",
"Do not forget Burger Barn's Friday special: two burgers for the price of two burgers.",
"Al's Auto Service reminds you to check your tire pressure. Al also reminds you that he is open Saturdays.",
"This timeout is brought to you by Lakeview Pizza. Extra cheese is not a crime.",
"The halftime show is presented by Oakwood Hardware. If they do not have it, you do not need it.",
"City Bank would like you to know that the drive-through lane is not a shortcut to the parking lot.",
"Sunny Side Diner: home of the bottomless cup of coffee. They mean it. People have tried.",
"A big thank you to Dale's Tire and Lube, who fixed the team bus this morning. Twice.",
"Henderson Feed and Seed: serving this town since before the scoreboard worked.",
]),
("joke", "Jokes and stadium business", [
"A reminder that the visiting bleachers are on the other side. If you are lost, follow the people who look disappointed.",
"Will the owner of a red pickup with the lights on please turn them off. We have enough lights.",
"Lost and found has one glove, two umbrellas and a casserole dish. We have questions about the casserole dish.",
"The fifty-fifty raffle is up to a number I am not allowed to say until the fourth quarter.",
"If you caught a football in the stands, please return it. We only have three.",
"The concession stand reports that the nachos are, and I quote, pretty good tonight.",
"To whoever brought the air horn: we heard you. Everyone heard you.",
"The band director asks me to remind you that the tuba section is doing their best.",
"Parents, your children are behind the bleachers. They are always behind the bleachers.",
"The weather tonight is football weather. That is the whole forecast.",
"My wife says I talk too much during games. She may have a point. Anyway.",
"A reminder that yelling at the officials has never once changed a call. Carry on.",
"I have been calling games here for thirty years, and I still do not know where the press box bathroom is.",
"Somebody left a thermos in the press box. Finders keepers. It is good coffee.",
"The mascot would like everyone to know that it is very warm inside the costume.",
"Tonight's attendance is everybody. Thank you, everybody.",
"If your phone rings during the game, the rest of us would like to know who it is.",
"Hot chocolate is one dollar. Advice from the announcer is free and worth every penny.",
]),
]

def takes():
    return [(f"{key}_{i + 1}", t) for key, _, lines in GROUPS for i, t in enumerate(lines)]

if __name__ == '__main__':
    all_takes = takes()
    body = "\n\n".join(t for _, t in all_takes)
    json.dump([{"clip": n, "text": t} for n, t in all_takes], open('manifest-filler.json', 'w'), indent=1)
    rows = "\n".join(f"| {title} | {len(lines)} |" for _, title, lines in GROUPS)
    md = f"""# Friday Night Dynasty: announcer filler script

Things the announcer says when nothing is happening, so there is no dead air between plays.
{len(all_takes)} lines, about {len(body):,} characters. One paste, one file.

## What to do

1. Use the same voice and model as last time (Rich C, Sports Radio, v4), so he sounds like the same man.
2. Copy everything inside the box under "The script" and paste it in as one piece.
3. Generate, download the MP3 and upload it here.

If the generator will not take it all at once, cut it at any blank line and send the pieces in any order.
Do not add, remove or reorder lines inside a piece: I cut by matching the audio to this text.

## What is in it

| Kind of line | How many |
|---|---|
{rows}

The sponsors are invented, and most of them are already on the boards along the field wall.
If a joke or an ad is not to your taste, tell me which and I will leave that clip out of the game; there is no need to
regenerate.

## How they will be used

- A general line or a situation line fills the gap while you are choosing a play, when he has nothing else to say.
- An ad or a joke comes up a few times a game, never twice in the same game, and never over a big play.
- A new setting, How much he talks (less, normal, more), will let you turn it down.

## The script

```text
{body}
```
"""
    open('announcer-filler-script.md', 'w').write(md)
    print(len(all_takes), 'lines', len(body), 'characters')
