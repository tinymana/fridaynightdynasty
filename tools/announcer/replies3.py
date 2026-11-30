"""Rachel's answers to the brand-new tall tales, stories, jokes and advertisements. Writes
announcer-replies3-rachel.md and manifest-replies3.json."""
import json

REPLIES = {
"re_tale_25": "He still has the passport.", "re_tale_26": "I crowned her myself.",
"re_tale_27": "It is still out there, Rich.", "re_tale_28": "Smarter than most of our kickers.",
"re_tale_29": "The chili was not that good.", "re_tale_30": "You lost twenty dollars on that bet.",
"re_tale_31": "I left. I was right.", "re_tale_32": "The hawk had better instincts than our defense.",
"re_tale_33": "His knee still works. He does not.", "re_tale_34": "It was a good cake, Rich.",
"re_tale_35": "I know exactly who. It was you.", "re_tale_36": "It took four hours. I drove separately.",
"re_story_17": "The heater is still too loud.", "re_story_18": "You take credit for everything.",
"re_story_19": "I do not test it either.", "re_story_20": "You have gotten it wrong twice tonight.",
"re_story_21": "There is a root. It has ended two ankles.", "re_story_22": "She talked for forty minutes. I timed it.",
"re_story_23": "It was a good rule, Rich.", "re_story_24": "Get the man his statue.",
"re_joke_31": "Next door is quieter.", "re_joke_34": "There is a band. Barely.",
"re_joke_37": "It was you, Rich.", "re_joke_39": "You are never on speaking terms with it.",
"re_ad_32": "Nothing rotates your luck.", "re_ad_34": "Mostly pipes.", "re_ad_38": "They are responsible for plenty.",
"re_ad_40": "Yours has been on for a year.",
}

if __name__ == '__main__':
    out = [{"clip": k, "text": v, "answers": k[3:]} for k, v in REPLIES.items()]
    json.dump(out, open("manifest-replies3.json", "w"), indent=1)
    body = "\n\n".join(t["text"] for t in out)
    open("announcer-replies3-rachel.md", "w").write(f"""# Friday Night Dynasty: Rachel answers the new material

{len(out)} lines, {len(body):,} characters, in Rachel's voice. One paste; do not reorder. Her answer to most of the
new tall tales, stories, jokes and advertisements, playing straight after the line it answers.

```text
{body}
```
""")
    print(len(out), 'lines', len(body), 'characters')
