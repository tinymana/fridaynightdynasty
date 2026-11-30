"""Brand new content: more tall tales, stories, jokes and advertisements, picking up the numbering where the
existing ones leave off (tale 25+, story 17+, joke 31+, ad 32+). Rich's voice. Writes
announcer-newcontent-rich.md and manifest-newcontent.json. Rachel's answers to a good share of them go in
replies3.py."""
import json

TALES = {
"tale_25": "We had a punter once who could kick it so far he needed a passport. League made him stop. Said it was unsporting. He said it was a gift.",
"tale_26": "The homecoming queen one year played left tackle in the second half when we ran out of linemen. Crowned at halftime, pancaked a defensive end by the fourth quarter.",
"tale_27": "There was a fog so thick one Friday that the quarterback threw a perfect spiral and nobody saw it land. We are still not sure where that ball is.",
"tale_28": "Coach's dog used to run onto the field at kickoff every single game. Nobody ever caught him. He retired undefeated.",
"tale_29": "A scout came through here in the eighties looking for talent. Left with a speeding ticket and a strong opinion about our concession stand chili.",
"tale_30": "We had a center who could snap it blindfolded. We know because one time, during a dare, he did. Perfect snap. Lost the bet anyway.",
"tale_31": "The year the lights went out mid-game, we just kept playing by headlights from the parking lot. Nobody left. Somebody should have.",
"tale_32": "A hawk landed on the goalpost in the third quarter one year and just stayed there. We let it. Nobody tells a hawk where to sit.",
"tale_33": "Our old equipment manager swore he could predict rain by his knee. He was right eleven times out of twelve. The twelfth time, it snowed.",
"tale_34": "There was a running back here who never fumbled, not once, not in four years. Then he dropped his own birthday cake at the team party. We have not let him forget it.",
"tale_35": "A booster once offered the team a steak dinner for every win. We went nine and one. He still owes somebody a steak. I will not say who.",
"tale_36": "The year we went to state, half the town followed the bus in their own cars. Looked like a parade. A very slow, very proud parade.",
}
STORIES = {
"story_17": "This press box used to be a lot colder before they put the heater in. I would like to thank whoever did that. From the bottom of my frostbitten heart.",
"story_18": "I once lost my voice in the third quarter of a playoff game and finished the broadcast in a whisper. The home team won. I take full credit.",
"story_19": "There is a superstition around here that if the band plays the fight song before the coin toss, it is bad luck. I do not believe it. I also do not test it.",
"story_20": "The scoreboard operator has worked every home game since before I started. He has never once gotten the score wrong. I cannot say the same for myself.",
"story_21": "Somebody told me this stadium was built on an old apple orchard. Explains why there is always a tree root coming up near the forty yard line.",
"story_22": "I interviewed a player's grandmother at halftime once. She talked longer than my whole broadcast. Best interview I ever did.",
"story_23": "There used to be a rule here that the announcer could not predict the final score. I broke that rule once. I have not been right since, so maybe it was a good rule.",
"story_24": "The field used to flood every spring until somebody fixed the drainage. Somebody should get a statue for that. A small one. By the gate.",
}
JOKES = {
"joke_31": "If you came here looking for the volleyball game, that is next door. If you came here on purpose, welcome.",
"joke_32": "The team mom would like everyone to know the post-game snacks are orange slices, not orange soda. There has been confusion before.",
"joke_33": "A reminder that the scoreboard clock and my watch do not agree. Trust the scoreboard. My watch has opinions.",
"joke_34": "If you are here to see the halftime fireworks, there are no halftime fireworks. There is the band. Manage your expectations.",
"joke_35": "Somebody asked me at the gate if this was a good game to bring kids to. I said that depends entirely on how loud you are willing to be.",
"joke_36": "The lost and found has a single shoe, a retainer, and somebody's car keys. Claim them at your own pace.",
"joke_37": "If your seat is wet, it was like that before you got here. Probably.",
"joke_38": "A friendly reminder that the visiting team's mascot is not, in fact, allowed on our sideline. We have had to say this before.",
"joke_39": "The weather forecast promised clear skies tonight. The weather forecast and I are not currently on speaking terms.",
"joke_40": "If you hear me mispronounce a name tonight, it is not personal. I mispronounce everyone's name eventually. Give it time.",
}
ADS = {
"ad_32": "This half is brought to you by Champion Tires. They will rotate anything. Except your luck.",
"ad_33": "Gridiron Pizza reminds you that a large pizza serves four, or one very hungry lineman.",
"ad_34": "Tonight's weather update is sponsored by Ace Plumbing, who remind you that they fix more than just pipes. Mostly pipes, though.",
"ad_35": "Turbo Soda would like you to know that their new flavor is, and I quote, definitely a flavor.",
"ad_36": "Main St Diner is open after the game. Ask for the booth in the back. It has heard everything.",
"ad_37": "City Bank reminds you that overtime is free to watch but not, in fact, a type of interest rate.",
"ad_38": "Oakwood Hardware would like to remind you that they are not responsible for anything you build using their advice.",
"ad_39": "Burger Barn's new sandwich is bigger than last year's. We have been told not to say bigger than what.",
"ad_40": "Al's Auto Repair reminds you that the check engine light is not decorative.",
}

if __name__ == '__main__':
    out = [{"clip": k, "text": v} for d in (TALES, STORIES, JOKES, ADS) for k, v in d.items()]
    json.dump(out, open("manifest-newcontent.json", "w"), indent=1)
    body = "\n\n".join(t["text"] for t in out)
    open("announcer-newcontent-rich.md", "w").write(f"""# Friday Night Dynasty: brand new material, Rich

{len(out)} lines, {len(body):,} characters, in Rich's voice. One paste; do not reorder.

Twelve new tall tales, eight new stories, ten new jokes and nine new advertisements — new content, not more takes
of what is already recorded, so these should feel genuinely fresh even deep into a long dynasty save.

```text
{body}
```
""")
    print(len(out), 'lines', len(body), 'characters')
