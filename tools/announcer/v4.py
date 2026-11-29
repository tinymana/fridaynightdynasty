"""The version-4 announcer script: every existing line again in one voice, more takes for the lines heard most, and new
lines. Writes announcer-v4-script.md (one paste for the voice generator) and manifest-v4.json (the order, for cutting).
Run: python3 v4.py"""
import json
from lines import GROUPS

# More takes of the lines a coach hears most often. Numbered on from the three that exist.
EXTRA = [
("first_home", "First down, home team!", "And that will move the sticks!", "Good for a first down!"),
("first_visitors", "First down.", "The visitors move the chains.", "Enough for a visitors' first down."),
("incomplete", "Incomplete pass.", "That one hits the turf.", "Nobody there. Incomplete."),
("third_down", "Third down coming.", "Here comes third down.", "Third down. On your feet."),
("punt", "The punting unit is on.", "Fourth down, and here comes the punt.", "Away it goes."),
("td_home", "Touchdown, home team! How about that!", "Score! Touchdown!", "Into the end zone! Touchdown!"),
("td_visitors", "Touchdown.", "The visitors find the end zone.", "Six for the visitors."),
]

NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
           "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"]

NEW = [
("Down and distance", [
("first_ten", "First and ten.", "First down, and ten to go.", "A fresh set of downs."),
("second_short", "Second and short.", "Second down, and not far to go.", "Second and a couple."),
("second_long", "Second and long.", "Second down, and a long way to go.", "Second and plenty."),
("third_short", "Third and short.", "Third down, and a yard or two to go.", "Third and inches."),
("third_long", "Third and long.", "Third down, and a long way to go.", "Third and forever."),
("fourth_short", "Fourth and short.", "Fourth down, and barely a yard.", "Fourth and inches."),
("fourth_long", "Fourth and long.", "Fourth down, and a long way to go.", "Fourth and a mile."),
("first_goal", "First and goal!", "First down, and goal to go!", "They are knocking on the door. First and goal!"),
]),
("How far it went", [
("gain_short", "A short gain on the play.", "A couple of yards.", "Not much there."),
("no_gain", "No gain on the play.", "Stopped at the line.", "Nothing doing."),
("loss_home", "Dropped for a loss! What a stop!", "Thrown back! A loss on the play!", "They met him in the backfield!"),
("loss_visitors", "A loss on the play.", "He is dropped for a loss.", "Thrown back behind the line."),
("complete_home", "Complete!", "Caught!", "He has got it!"),
("complete_visitors", "Complete.", "Caught by the visitors.", "The pass is complete."),
] + [(f"gain_{i + 1}", f"A gain of {n}.") for i, n in enumerate(NUMBERS)]),
("Returns", [
("return", "He brings it out.", "The return is on.", "Fielded, and brought back."),
("return_big_home", "What a return!", "He finds a seam! What a return for the home team!", "Look out! He is loose on the return!"),
("return_big_visitors", "A long return for the visitors.", "The visitors bring it a long way back.", "A big return."),
("squib", "A squib kick.", "He kicks it low and short.", "A squib kick, bouncing down the field."),
("onside_got", "They got it back! Onside kick recovered!", "The kicking team has it!", "Recovered! They kept the ball!"),
("onside_lost", "The receiving team has it.", "Covered up by the hands team.", "No luck on the onside kick."),
]),
("Drives and stops", [
("three_out_home", "Three and out! Here comes the punt team.", "Three plays and a punt. Great defense!", "Three and out!"),
("three_out_visitors", "Three and out.", "Three plays and a punt.", "The home team will have to punt."),
("fourth_got_home", "They got it! First down on fourth down!", "Converted! The drive stays alive!", "He has got the first! What a call!"),
("fourth_got_visitors", "The visitors convert on fourth down.", "Enough for the first.", "Fourth down converted."),
("stand_home", "A goal line stand! They kept them out!", "They held at the goal line!", "What a stand by the defense!"),
("red_zone_visitors", "The visitors are inside the twenty.", "The visitors are threatening.", "Inside the twenty, visitors."),
("fg_try", "The field goal unit is on.", "They will try the field goal.", "Here comes the kicker."),
("fg_long", "This is a long one.", "A long field goal try.", "He will need all of his leg for this one."),
("kneel", "He takes a knee.", "The quarterback kneels.", "They will run the clock."),
("kneel_win", "They will take a knee, and that will do it.", "Victory formation.", "One more knee, and this one is over."),
("spike", "He spikes it to stop the clock.", "Spiked. The clock is stopped.", "He throws it into the ground. Clock stopped."),
("hurry", "They are hurrying to the line.", "No huddle. They are in a hurry.", "Quickly up to the ball."),
]),
("The score", [
("lead_home", "The home team takes the lead!", "And we are in front!", "The home team is on top!"),
("lead_visitors", "The visitors take the lead.", "The visitors go in front.", "The visitors are on top."),
("tied", "And we are all tied up.", "This game is tied.", "All even."),
("one_score", "It is a one-score game.", "One score in it.", "Still anybody's ball game."),
("first_points_home", "The home team is on the board.", "First points of the night!", "We are on the scoreboard."),
("first_points_visitors", "The visitors are on the board.", "The visitors strike first.", "First points to the visitors."),
]),
("The clock, part two", [
("start_q2", "The second quarter is under way.", "Here is the second quarter.", "We start the second."),
("start_q4", "Here is the fourth quarter.", "Fourth quarter. This is where games are won.", "One quarter left. Here we go."),
("warning", "That is the two-minute warning.", "Two-minute warning.", "The clock stops for the two-minute warning."),
("last_timeout_home", "That is the final timeout for the home team.", "The home team is out of timeouts.", "Last timeout, home team."),
("last_timeout_visitors", "That is the final timeout for the visitors.", "The visitors are out of timeouts.", "Last timeout, visitors."),
("half_lead_home", "At the half, the home team leads.", "We go to the locker room in front.", "The home team is ahead at the half."),
("half_lead_visitors", "At the half, the visitors lead.", "The visitors are ahead at the half.", "The home team has some work to do."),
("half_tied", "At the half, we are tied.", "All even at the half.", "A tie game at halftime."),
]),
("The crowd and the night", [
("get_loud", "Let us hear it, home crowd!", "On your feet, everybody!", "Make some noise!"),
("star", "What a player!", "He is something else.", "Remember that name."),
("band", "Let us hear it for the marching band.", "A hand for the band, everybody.", "How about that band!"),
("wx_clear", "A perfect night for football.", "Clear skies and a full house.", "You could not ask for a better night."),
("wx_rain", "It is a wet one tonight. Hold on to the football.", "The rain is coming down.", "Thank you for braving the rain tonight."),
("wx_wind", "The wind is blowing tonight. Watch the kicks.", "A stiff wind out of the north end.", "Hold on to your hats."),
("wx_snow", "Snow is falling on the field tonight.", "Bundle up, everybody. It is snowing.", "A snowy night for football."),
("wx_heat", "It is a hot one tonight. Drink plenty of water.", "A warm night at the stadium.", "Stay cool out there, everybody."),
("stands_1", "The concession stand is open behind the home bleachers.", "Hot chocolate and popcorn are on sale at the concession stand.", "Programs are on sale at the main gate."),
("stands_2", "Please keep the track clear during the game.", "Students, please stay off the field.", "Will the owner of a blue pickup please move it from the fire lane."),
("stands_3", "Support your boosters. Raffle tickets are on sale tonight.", "Thank you to our sponsors.", "Do not forget, the team plays again next Friday."),
]),
("The end, part two", [
("final_ot_home", "The home team wins it in overtime!", "It is over! We win in overtime!", "What a finish! The home team takes it in overtime!"),
("final_ot_visitors", "The visitors win it in overtime.", "It is over. The visitors take it in overtime.", "A tough one. The visitors win in overtime."),
("comeback_home", "What a comeback! The home team wins!", "They came all the way back!", "Down, but never out! The home team wins!"),
("shutout_home", "And the defense finishes with a shutout.", "A shutout for the home defense!", "Nothing on the board for the visitors tonight."),
("rival_win", "The trophy stays home!", "They beat the rival!", "The trophy is ours for another year!"),
("rival_loss", "The trophy goes home with the visitors.", "The rival takes it tonight.", "We will get it back next year."),
]),
]

def takes():
    """Every take in recording order: (clip name, text)."""
    out = []
    for _, rows in GROUPS:
        for key, *texts in rows:
            out += [(f"{key}_{i + 1}", t) for i, t in enumerate(texts)]
    for key, *texts in EXTRA:
        out += [(f"{key}_{i + 4}", t) for i, t in enumerate(texts)]
    for _, rows in NEW:
        for key, *texts in rows:
            out += [(f"{key}_{i + 1}", t) for i, t in enumerate(texts)]
    return out

if __name__ == '__main__':
    all_takes = takes()
    assert len({n for n, _ in all_takes}) == len(all_takes)
    old = sum(len(r) - 1 for _, rows in GROUPS for r in rows)
    extra = sum(len(r) - 1 for r in EXTRA)
    new = len(all_takes) - old - extra
    body = "\n\n".join(t for _, t in all_takes)
    json.dump([{"clip": n, "text": t} for n, t in all_takes], open('manifest-v4.json', 'w'), indent=1)
    md = f"""# Friday Night Dynasty: announcer script for ElevenLabs v4

One paste, one file. {len(all_takes)} takes, about {len(body):,} characters.

## What to do

1. Pick the same voice you used for the v4 batches you liked.
2. Copy everything inside the box under "The script" and paste it in as one piece.
3. Generate, download the MP3 and upload it here.

If the generator will not take it all at once, cut it at any blank line and make as few files as it allows.
Send them in order; any file names are fine. I cut the clips by matching the audio to this text, so:

- Do not add, remove or reorder lines. If a line comes out badly, regenerate the whole piece it is in.
- Do not add pause tags or stage directions. Each take is its own paragraph, which is all the cutting needs.
- One voice for everything.

## What is in it

- {old} takes: every line in the game today, again, so the whole announcer is one voice.
- {extra} takes: three more of each of the seven lines you hear most (first downs, incompletions, third down, punts, touchdowns).
- {new} takes: new lines. Down and distance, how far the play went (including "a gain of one" to "a gain of twenty"),
  returns, three-and-outs, fourth-down conversions, goal line stands, lead changes, the two-minute warning, last
  timeouts, the score at the half, weather, stadium announcements, overtime finishes, comebacks and the rivalry trophy.

## The script

```text
{body}
```
"""
    open('announcer-v4-script.md', 'w').write(md)
    print(len(all_takes), 'takes', len(body), 'characters', old, extra, new)
