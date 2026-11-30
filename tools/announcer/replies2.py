"""More Rachel: answers to the stories, jokes and advertisements she hasn't weighed in on yet, plus a few more
advertisement reactions and bookend takes. Writes announcer-booth4-rachel.md and manifest-booth4.json."""
import json

REPLIES = {
"re_story_4": "They were. I have met the cows.", "re_story_6": "I was one of the eleven.",
"re_story_8": "I touch it every week, Rich.", "re_story_9": "I did the dishes.",
"re_story_10": "You cannot do either math.", "re_story_11": "I saw it too. It was ugly.",
"re_story_12": "We do not.", "re_story_16": "You remember the popcorn and not my name for a year.",
"re_joke_1": "Rich cannot tell the sides apart either.", "re_joke_2": "It is your truck, Rich.",
"re_joke_4": "He already told me the number.", "re_joke_6": "They are not.",
"re_joke_9": "So are you, most nights.", "re_joke_10": "That is every forecast you give.",
"re_joke_15": "So does Rich. Different reason.", "re_joke_17": "It was his. He never admits it.",
"re_joke_19": "Nobody looked, Rich.", "re_joke_20": "They have not practiced.",
"re_joke_22": "He is right. He is exactly where he wants to be.", "re_joke_23": "He made all of it up.",
"re_joke_25": "I have stood on the bleachers. They complained.",
"re_ad_2": "Tell them Rachel sent you. That might work.", "re_ad_3": "He is still finding the last one.",
"re_ad_6": "It has not rolled since two thousand nine.", "re_ad_9": "Two for the price of two is not a deal, Rich.",
"re_ad_11": "Extra cheese is a crime against my blood pressure.", "re_ad_13": "It is a shortcut, Rich. Everyone knows.",
"re_ad_17": "I have his number. For emergencies.", "re_ad_22": "It is always meatloaf.",
"re_ad_24": "These boys need the scholarship more than the savings account.", "re_ad_26": "They will not get it back.",
}
AD_MORE = {"rach_ad_4": "That was not an advertisement, Rich. That was a cry for help.",
           "rach_ad_5": "Nobody paid for that one.", "rach_ad_6": "Al owes you nothing. Stop plugging him."}
BOOKEND = {"rach_open_3": "Here we are again.", "rach_half_2": "Halfway there. Barely.", "rach_close_2": "Drive safe. Don't."}

if __name__ == '__main__':
    out = {"rachel": [{"clip": k, "text": v, "answers": k[3:]} for k, v in REPLIES.items()]
                    + [{"clip": k, "text": v} for k, v in {**AD_MORE, **BOOKEND}.items()]}
    json.dump(out, open("manifest-booth4.json", "w"), indent=1)
    body = "\n\n".join(x["text"] for x in out["rachel"])
    open("announcer-booth4-rachel.md", "w").write(f"""# Friday Night Dynasty: more Rachel, every story answered

{len(out['rachel'])} lines, {len(body):,} characters, in Rachel's voice. One paste; do not reorder.

Three groups: her answer to every remaining story, joke and advertisement of Rich's that didn't have one yet (so now
every one of them does); three more things to say about his advertisements in general; and one more opener, halftime
line and sign-off so those three stop repeating as often.

```text
{body}
```
""")
    print(len(out['rachel']), 'lines', len(body), 'characters')
