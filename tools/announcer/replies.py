"""Rachel's answers to particular lines Rich has already recorded: each one is played straight after the line it
answers. Written short, to the ElevenLabs credits that were left. Writes announcer-rachel-replies.md and
manifest-replies.json. Run: python3 replies.py"""
import json

# clip of Rich's that it answers -> what she says
REPLIES = {
"tale_1": "The father was fine.", "tale_2": "It was July, Rich.", "tale_3": "They took a taxi.", "tale_4": "I was there. It is true.",
"tale_5": "The seven was ours.", "tale_7": "Those are your shoes, Rich.", "tale_8": "You ate two pies.",
"tale_9": "The goat had better hands.", "tale_10": "He is my brother in law.", "tale_11": "That was my sandwich.", "tale_12": "It was wide left.",
"tale_13": "I cried. Tell no one.", "tale_15": "The creek is full, Rich.", "tale_16": "We ran out because of you.",
"tale_17": "It was a false start.", "tale_19": "It is the onions.", "tale_20": "Good cake.",
"tale_23": "He sends me postcards.", "tale_24": "That explains a great deal.",
"raquel_1": "He is not fine.", "raquel_2": "It is a nice house.", "raquel_3": "That man is my husband.", "raquel_4": "She could. I have seen it.",
"raquel_5": "Give her the dish, Rich.", "raquel_6": "The dog is thriving.", "raquel_7": "I have seen the receipts.", "raquel_9": "It is a tall ladder.", "raquel_10": "It is under your chair.", "raquel_11": "She beat me too.", "raquel_13": "It is a pull chain, Rich.", "raquel_15": "Do not stop the game.", "raquel_16": "Finally.",
"story_1": "And one announcer.", "story_2": "I found it.", "story_13": "You did it last week.", "story_14": "Good dog.", "story_15": "My father built those.",
"joke_3": "That is Raquel's dish.", "joke_7": "It was me.", "joke_11": "Ex wife, Rich.", "joke_13": "It is behind you.",
"joke_14": "That is my thermos.", "joke_26": "It was my wallet.", "joke_30": "That is my car.",
"ad_1": "There is no salad bar.", "ad_4": "It is not fine.", "ad_23": "It is still broken, Al.",
}

if __name__ == '__main__':
    takes = [(f"re_{k}", v) for k, v in REPLIES.items()]
    body = "\n\n".join(t for _, t in takes)
    json.dump([{"clip": n, "text": t, "answers": n[3:]} for n, t in takes], open('manifest-replies.json', 'w'), indent=1)
    open('announcer-rachel-replies.md', 'w').write(f"""# Friday Night Dynasty: Rachel answers Rich

{len(takes)} short lines, {len(body):,} characters, in Rachel's voice. Each one answers a particular story, joke,
advertisement or Raquel moment that Rich has already recorded, and plays straight after it. One paste; do not reorder.

Cut down to fit the credits that are left: most of the tall tales and the Raquel saga, and the best of the rest.

```text
{body}
```
""")
    print(len(takes), 'lines', len(body), 'characters')
