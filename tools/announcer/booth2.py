"""More booth: extra Rachel play reactions (rach_run/pass/stop/bad/td), more banter pairs (bantr/bantd 19..38), and
dry Rachel lines on the score and the season (rach_season_*). Writes announcer-booth2-rich.md,
announcer-booth2-rachel.md and manifest-booth2.json."""
import json

RACH_MORE = {
"rach_run_4": "That held up.", "rach_run_5": "He found a crease.", "rach_run_6": "Somebody missed him.",
"rach_run_7": "That is a lane you could drive a truck through.",
"rach_pass_4": "He was open the whole time.", "rach_pass_5": "That is a tight window.", "rach_pass_6": "Clean pocket. Good throw.",
"rach_pass_7": "He threw that one on time, for once.",
"rach_stop_4": "Good gap discipline.", "rach_stop_5": "That is a tackle for loss.", "rach_stop_6": "He never had a chance.",
"rach_stop_7": "Somebody did their job.",
"rach_bad_4": "That is on him.", "rach_bad_5": "I would like to un-see that.", "rach_bad_6": "Rich, close your mouth.",
"rach_bad_7": "The flag was generous.",
"rach_td_4": "They earned that one.", "rach_td_5": "Well. There it is.", "rach_td_6": "Somebody is happy tonight.",
"rach_td_7": "That is a long way to run, and he ran it.",
}

BANTER = [
 ("Rachel, I think that was holding.", "It was. The flag is yellow, Rich, not decoration."),
 ("Folks, Rachel has been with me eleven years, and not once has she asked for a raise.", "I have asked every year. You pretend not to hear me."),
 ("I had a dream last night I called a perfect game.", "You talked in your sleep about a Hall Pass. I do not want to know."),
 ("Rachel, do you ever miss the booth in the old stadium?", "I miss the one with a working door, Rich."),
 ("That was a beautiful spiral, folks. Just a thing of beauty.", "It was incomplete, Rich."),
 ("I tell you, this crowd tonight. Electric.", "It is the stadium lights, Rich. They are new."),
 ("Rachel, what do you think our record is tonight?", "I think it is the same as it was five minutes ago."),
 ("I have called a thousand of these games, Rachel. A thousand.", "You have called four hundred and twelve. I keep the number."),
 ("Folks, I want you to know, Rachel and I never fight.", "We are fighting right now, Rich."),
 ("That young man has a bright future, Rachel.", "You said that about the equipment manager's son."),
 ("Rachel, remind me, what quarter is it?", "The third, Rich. It has been the third for a while."),
 ("I love this game. I love this booth. I love this town.", "Rich, the thermos is empty. Pace yourself."),
 ("Rachel, you used to play, didn't you? Defense, I believe.", "Safety. We are not discussing it tonight."),
 ("Folks, if you are just joining us, welcome to the program.", "If you are just joining us, I am sorry."),
 ("That hit shook the booth, Rachel. Did you feel that?", "I felt it in my coffee, Rich. It is still shaking."),
 ("I used to coach, you know. Junior varsity. Briefly.", "For one season, Rich. They asked you to stop."),
 ("Rachel, say something nice about the home team.", "They are wearing their colors correctly."),
 ("This is the best seat in the house, folks.", "It is the only seat, Rich. There is one chair."),
 ("I think the officials are doing a marvelous job tonight.", "You said the opposite forty minutes ago, Rich."),
 ("Rachel, do you want to call the next play?", "No."),
]

SEASON = {
"rach_season_blowout": "Somebody should call this one.", "rach_season_comeback": "Do not get used to it.",
"rach_season_streak_win": "Three in a row. I am almost nervous.", "rach_season_streak_lose": "We have seen worse. Barely.",
"rach_season_title": "This is the one that matters, Rich.", "rach_season_close": "My coffee is cold. I have not moved.",
}

if __name__ == '__main__':
    out = {"rich": [], "rachel": []}
    def put(voice, clip, text): out[voice].append({"clip": clip, "text": text})
    for k, v in RACH_MORE.items(): put("rachel", k, v)
    for i, (r, d) in enumerate(BANTER, start=19):
        put("rich", f"bantr_{i}", r); put("rachel", f"bantd_{i}", d)
    for k, v in SEASON.items(): put("rachel", k, v)
    json.dump(out, open("manifest-booth2.json", "w"), indent=1)

    rich_body = "\n\n".join(t["text"] for t in out["rich"])
    rach_body = "\n\n".join(t["text"] for t in out["rachel"])
    open("announcer-booth2-rich.md", "w").write(f"""# Friday Night Dynasty: more booth, Rich

{len(out['rich'])} lines, {len(rich_body):,} characters, in Rich's voice. One paste; do not reorder.
These are 20 new banter set-ups (`bantr_19..38`); Rachel's answers to each are in the other file, in the same order.

```text
{rich_body}
```
""")
    open("announcer-booth2-rachel.md", "w").write(f"""# Friday Night Dynasty: more booth, Rachel

{len(out['rachel'])} lines, {len(rach_body):,} characters, in Rachel's voice. One paste; do not reorder.

Three groups: more reactions to plays (good runs, good passes, good tackles, bad ones, touchdowns — one each per
category, extending what is already recorded); 20 answers to Rich's new banter (same order as his file); and six dry
lines for a blowout, a comeback, a win or lose streak, a title game, and a close one.

```text
{rach_body}
```
""")
    print(len(out['rich']), 'rich lines', len(rich_body), 'chars |', len(out['rachel']), 'rachel lines', len(rach_body), 'chars')
