"""Rachel's answers to particular lines Rich has already recorded: each one is played straight after the line it
answers. Written short, to the ElevenLabs credits that were left. Writes announcer-rachel-replies.md and
manifest-replies.json. Run: python3 replies.py"""
import json

# clip of Rich's that it answers -> what she says
REPLIES = {
"tale_1": "The father was fine.", "tale_2": "It was July, Rich.", "tale_3": "They took a taxi.", "tale_4": "I was at that wedding. It is true.",
"tale_5": "The seven was ours.", "tale_6": "He was a good board member.", "tale_7": "Those are your shoes, Rich.", "tale_8": "You ate two pies. We still lost.",
"tale_9": "The goat had better hands.", "tale_10": "He is my brother in law.", "tale_11": "That was my sandwich.", "tale_12": "It was wide left. I had a flashlight.",
"tale_13": "I cried. Tell no one.", "tale_14": "They never sent a card.", "tale_15": "The creek is full, Rich.", "tale_16": "We ran out because of you.",
"tale_17": "It was a false start.", "tale_18": "There were three of them.", "tale_19": "I am not crying. It is the onions.", "tale_20": "Good cake.",
"tale_21": "The bird was right.", "tale_22": "I saw them at the bus station.", "tale_23": "He sends me postcards.", "tale_24": "That explains a great deal.",
"raquel_1": "He is not fine.", "raquel_2": "It is a nice house.", "raquel_3": "That man is my husband.", "raquel_4": "She could. I have seen it.",
"raquel_5": "Give her the dish, Rich.", "raquel_6": "The dog is thriving.", "raquel_7": "I have seen the receipts.", "raquel_8": "We noticed.",
"raquel_9": "It is a tall ladder.", "raquel_10": "It is under your chair.", "raquel_11": "She beat me too.", "raquel_12": "I talk back.",
"raquel_13": "It is a pull chain, Rich.", "raquel_14": "She bowls a two ten.", "raquel_15": "Please do not stop the game.", "raquel_16": "Finally.",
"story_1": "And one announcer, nearly.", "story_2": "I found it. You are welcome.", "story_3": "They lost three.", "story_5": "It was a nice bus.",
"story_7": "It is wrong right now.", "story_13": "You did it again last week.", "story_14": "Good dog.", "story_15": "Careful. My father was class of sixty two.",
"joke_3": "That is Raquel's dish.", "joke_7": "It was me.", "joke_11": "Ex wife, Rich.", "joke_13": "It is behind you.",
"joke_14": "That is my thermos. Put it down.", "joke_16": "It is four hundred and twelve.", "joke_26": "It was my wallet.", "joke_29": "I would like a new partner.",
"joke_30": "That is my car. Leave it alone.",
"ad_1": "The salad bar has never been open.", "ad_4": "It is not fine.", "ad_14": "I have tried.", "ad_20": "There is a lake.", "ad_23": "It is still broken, Al.",
}

if __name__ == '__main__':
    takes = [(f"re_{k}", v) for k, v in REPLIES.items()]
    body = "\n\n".join(t for _, t in takes)
    json.dump([{"clip": n, "text": t, "answers": n[3:]} for n, t in takes], open('manifest-replies.json', 'w'), indent=1)
    open('announcer-rachel-replies.md', 'w').write(f"""# Friday Night Dynasty: Rachel answers Rich

{len(takes)} short lines, {len(body):,} characters, in Rachel's voice. Each one answers a particular story, joke,
advertisement or Raquel moment that Rich has already recorded, and plays straight after it. One paste; do not reorder.

Every tall tale and every part of Raquel gets an answer, with the best of the stories, jokes and advertisements.

```text
{body}
```
""")
    print(len(takes), 'lines', len(body), 'characters')
