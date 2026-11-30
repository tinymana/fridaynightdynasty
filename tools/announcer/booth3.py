"""Top-up pass: three more takes for the categories heard most often in a single game — penalties, turnovers,
down-and-distance, completions, timeouts, the toss, lead changes — so they stop repeating within a game.
Rich's voice only. Writes announcer-booth3-rich.md and manifest-booth3.json."""
import json

MORE = {
"false_start_4": "False start. Back they go.", "false_start_5": "Flag down before the snap.", "false_start_6": "They jumped early.",
"offside_1b": "", # placeholder removed below
}
del MORE["offside_1b"]

MORE = {
"false_start_4": "False start. Back they go.", "false_start_5": "Flag down before the snap.", "false_start_6": "They jumped early.",
"offside_4": "They jumped offside.", "offside_5": "Flag for being early.", "offside_6": "Lined up over the ball.",
"holding_1b": "", # unused
}
del MORE["holding_1b"]

MORE = {
"false_start_4": "False start. Back they go.", "false_start_5": "Flag down before the snap.", "false_start_6": "They jumped early.",
"offside_4": "They jumped offside.", "offside_5": "Flag for being early.", "offside_6": "Lined up over the ball.",
"holding_4": "Flag for holding.", "holding_5": "A handful of jersey there.", "holding_6": "They grabbed him.",
"interference_4": "Flag for pass interference.", "interference_5": "He never turned around for the ball.", "interference_6": "That is a free first down.",
"sack_home_4": "Buried in the backfield!", "sack_home_5": "He never had a chance to throw!", "sack_home_6": "Taken down behind the line!",
"sack_visitors_4": "Dropped behind the line.", "sack_visitors_5": "The pocket collapsed on him.", "sack_visitors_6": "He is swallowed up back there.",
"fumble_home_4": "The ball is out, and we pounce on it!", "fumble_home_5": "He coughed it up! Our ball!", "fumble_home_6": "Stripped! We recover!",
"fumble_visitors_4": "The ball comes loose. Visitors pounce on it.", "fumble_visitors_5": "Stripped. Visitors come up with it.", "fumble_visitors_6": "He coughed it up. Visitors' ball.",
"int_home_4": "He stepped right in front of it!", "int_home_5": "Read it the whole way!", "int_home_6": "Our ball! What a play!",
"int_visitors_4": "He stepped in front of the throw.", "int_visitors_5": "Read it perfectly. Visitors' ball.", "int_visitors_6": "Picked off. Visitors have it.",
"downs_home_4": "They stood their ground! Our ball!", "downs_home_5": "Fourth down stop! We take over!", "downs_home_6": "Denied! Turnover on downs!",
"downs_visitors_4": "They get the stop. Visitors' ball.", "downs_visitors_5": "Fourth down, and the defense wins it.", "downs_visitors_6": "Denied on fourth down.",
"second_short_4": "Second down, not much needed.", "second_short_5": "Second and a short one.",
"second_long_4": "Second down, a ways to go yet.", "second_long_5": "Second and a mouthful.",
"third_long_4": "Third down, a long way to the sticks.", "third_long_5": "Third and a mile.",
"fourth_short_4": "Fourth down, just a yard to find.", "fourth_short_5": "Fourth and a whisker.",
"gain_short_4": "Picked up a little there.", "gain_short_5": "A yard or two, nothing more.",
"no_gain_4": "Met right at the line.", "no_gain_5": "Nowhere to go on that one.",
"complete_home_4": "He hauls it in!", "complete_home_5": "Right in his hands!",
"complete_visitors_4": "Hauled in by the visitors.", "complete_visitors_5": "Right in his hands.",
"loss_home_4": "Buried behind the line!", "loss_home_5": "Nowhere to run on that one!",
"loss_visitors_4": "Buried behind the line.", "loss_visitors_5": "Nowhere to go on that one.",
"big_home_4": "He finds the seam, and he is gone!", "big_home_5": "That one got away from the defense!",
"big_visitors_4": "He finds a crease, and he is gone.", "big_visitors_5": "That one got away from the defense.",
"red_zone_4": "Deep in scoring territory now.", "red_zone_5": "Getting into the shadow of the goal post.",
"touchback_4": "Comes out to the twenty.", "touchback_5": "Deep enough. Touchback.",
"timeout_home_4": "The home sideline wants a word.", "timeout_home_5": "Timeout called from our bench.",
"timeout_visitors_4": "The visiting sideline wants a word.", "timeout_visitors_5": "Timeout called from the visitors' bench.",
"two_minutes_game_4": "The clock is the other opponent now.", "two_minutes_half_4": "Clock is a factor here.",
"toss_home_4": "Call it right, and the home team gets the ball.", "toss_visitors_4": "Call it right, and the visitors get the ball.",
"lead_home_4": "The home team goes back in front!", "lead_visitors_4": "The visitors go back in front.",
"tied_4": "Back to even.", "one_score_4": "One score separates these two.",
"stand_home_4": "Nothing doing at the goal line!", "return_4": "He turns up field with it.",
"star_4": "That is a special player.", "punt_blocked_4": "Got a piece of that one!",
}

if __name__ == '__main__':
    out = [{"clip": k, "text": v} for k, v in MORE.items()]
    json.dump(out, open("manifest-booth3.json", "w"), indent=1)
    body = "\n\n".join(t["text"] for t in out)
    open("announcer-booth3-rich.md", "w").write(f"""# Friday Night Dynasty: more Rich, every category

{len(out)} lines, {len(body):,} characters, in Rich's voice. One paste; do not reorder. Extra takes for the calls
heard most often in a single game — penalties, turnovers, down-and-distance, completions, timeouts, the toss, lead
changes — so they stop repeating within a game.

```text
{body}
```
""")
    print(len(out), 'lines', len(body), 'characters')
