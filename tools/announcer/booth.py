"""The two-voice script, written to an ElevenLabs credit budget. Rich (the announcer already in the game) and Rachel, his
partner in the booth: a professional of few words who has had enough of him, with a thermos she is very protective of.
He keeps calling her Raquel. The booth is falling apart. It is a comedy show inside a football game.
Writes announcer-booth-rich.md, announcer-booth-rachel.md and manifest-booth.json. Run: python3 booth.py"""
import json

ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
        'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
def word(n):
    return ONES[n] if n < 20 else TENS[n // 10] + ('' if n % 10 == 0 else ' ' + ONES[n % 10])

# Banter: Rich says his line, Rachel answers. Same number, one clip from each voice. She does not say much. He keeps
# calling her Raquel, which is his ex-wife's name, and the booth keeps falling apart around him.
BANTER = [
("I am joined in the booth tonight, as always, by the lovely Raquel.", "Rachel."),
("Raquel, what did you see on that play?", "Rachel. My name is Rachel. Eleven years, Rich."),
("Rachel, is that coffee in your thermos?", "Yes."),
("It smells like peppermint. And a campfire.", "It is coffee, Rich. Drop it."),
("Hold on, folks. My chair is making a noise. It has never made that noise. Oh. Oh no.", "He is on the floor. He is fine. First and ten."),
("I am back. I am back in the chair. It is a different chair.", "It is my chair."),
("Rachel, you have been awful quiet tonight.", "I know."),
("Folks, I have just spilled an entire cup of coffee on the scoreboard controls. If the score says nine hundred, that is not correct.", "It says nine hundred."),
("I think the space heater is smoking. Rachel, is the space heater smoking?", "That is your sleeve, Rich."),
("Raquel, I miss you. I mean Rachel. I mean, I do not miss you. You are right here.", "I am going to step outside for a minute."),
("There is a bird in the booth. I repeat, there is a bird in the booth. Rachel, do something.", "No."),
("The bird has my sandwich. It is leaving with my sandwich. That was a good sandwich.", "It was my sandwich."),
("I have locked us in the booth, folks. The key is on the field. Do not ask me how.", "I watched it happen. I still do not know how."),
("Rachel played college ball. She does not like to talk about it.", "No. I do not."),
("Rachel, would you say I am the best partner you have ever had?", "You are the only partner I have ever had. They will not give me another one."),
("You know what, Raquel? Rachel! Rachel. I said Rachel.", "Top me off. I mean, go ahead, Rich."),
("I am going to stand up and stretch. There. Oh. That was the microphone. I have unplugged the microphone. Can anyone hear me?", "They can hear you, Rich. Everyone can always hear you."),
("Any final thoughts tonight, Rachel?", "I would like to go home."),
]

# Rich, one take each unless it is a set.
RICH = [
("resume", "After he is cut off: these lead back into the story", [
"So, back to what I was saying.", "Now, where was I. Oh, yes.", "As I was saying.", "Anyway, to finish that thought.", "Right. So.",
]),
("score_is", "Reading the score", ["The score:", "Here is your score.", "On the scoreboard:"]),
("home_team", "", ["Home team,", "The home team,"]),
("visitors", "", ["visitors,", "the visitors,"]),
("number", "Naming the player by his jersey", ["Number", "That is number"]),
("pos_qb", "", ["the quarterback."]), ("pos_rb", "", ["the running back."]), ("pos_wr", "", ["the receiver."]), ("pos_te", "", ["the tight end."]),
("pos_ol", "", ["the lineman."]), ("pos_dl", "", ["the defensive lineman."]), ("pos_lb", "", ["the linebacker."]), ("pos_db", "", ["the defensive back."]),
("pos_k", "", ["the kicker."]),
("td_home", "More touchdowns, from routine to the biggest of the night (takes 7 to 12)", [
"Touchdown. That will help.", "Touchdown, home team. Add it to the pile.", "Touchdown! He would not be denied!",
"Touchdown! Oh, what a play! What a play!", "He scores! He scores! I do not believe it!", "Touchdown! Tell your grandchildren about that one!",
]),
("dy_opener", "Dynasty nights", ["A new season starts tonight. Everybody is undefeated, and everybody believes."]),
("dy_unbeaten", "", ["The home team has not lost a game this season. Nobody say it out loud."]),
("dy_win_streak", "", ["The home team has won three in a row, and you can feel it in this stadium."]),
("dy_lose_streak", "", ["It has been a rough few weeks for the home team. Tonight would be a fine night to end it."]),
("dy_hot_seat", "", ["There has been talk around town about the head coach. A win tonight would quiet it down."]),
("dy_playoffs", "", ["This is the playoffs, folks. Win, or turn in your pads on Monday."]),
("dy_defending", "", ["The home team is the defending state champion, and everybody they play wants a piece of them."]),
("dy_showcase", "", ["Tonight's visitors have come from out of state. A long bus ride. Let us make it a longer one home."]),
("dy_national", "", ["This is for the national championship. I never thought I would say those words in this booth."]),
("dy_last_week", "", ["It is the last week of the regular season, and the standings are tight."]),
("dy_record", "", ["Keep an eye on the record book tonight. A school record could fall."]),
("dy_boosters", "", ["The boosters are in the front row tonight, and they are counting."]),
("dy_freshman", "", ["There is a freshman starting tonight. Remember the name. I already forgot it, but remember it."]),
("dy_good_night", "", ["Thank you for coming. See you next Friday. Rachel, give me your keys."]),
("feud", "The feud with the other announcer, in order", [
"I see the visiting team brought their own announcer tonight. Gary. We do not speak. He knows why.",
"Gary once called me the second best voice in the county. On the air. There are only two of us, Gary.",
"I waved at Gary just now. He waved back. That is the most we have talked since two thousand and eleven. I feel good about it.",
]),
("bet", "The bet with the chain crew, in order", [
"I have a small wager with the chain crew on tonight's game. The loser buys the nachos. I am told that is not gambling. It is nachos.",
"The chain crew is up on me four weeks running. I am starting to think they can affect the outcome. They hold the chains.",
"I would like it noted that I have now bought the chain crew nachos five weeks in a row. They are grown men. They could bring a sandwich.",
]),
("ad", "Five more advertisements (takes 27 to 31)", [
"Turbo Soda. The official drink of staying up too late. Turbo Soda: you can sleep on Saturday.",
"Champion Tires. They are round, and they are black. What else do you want from a tire?",
"Gridiron Pizza. Every large comes with a second large you did not order. Nobody knows why. Nobody asks.",
"Ace Plumbing. If it is leaking, call Ace. If it is not leaking, wait.",
"The Main Street Diner. Open since nineteen eighty two. Same waitress. Same pie. Do not ask how old the pie is.",
]),
("letter", "The alphabet, for the crowd's chant. Say each letter like one shout", [f"{c}!" for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"]),
("num", "Every number from zero to ninety nine, for the score and the jerseys", [f"{word(n).capitalize()}." for n in range(100)]),
]

# Rachel: one take each. Dry, short, professional. Whatever is in the thermos is nobody's business.
DEB = [
("rach_run", "After a good run", ["Good blocking.", "Nice run.", "He missed a tackle. He will hear about it."]),
("rach_pass", "After a completion", ["Nice ball.", "Good throw.", "That was a real pass. I am almost impressed."]),
("rach_stop", "After a stop by the home defense", ["Good tackle.", "He read it.", "Finally."]),
("rach_bad", "After a bad play", ["I have seen better.", "Well. That happened.", "No."]),
("rach_td", "After a home touchdown", ["That is football.", "I will drink to that. Coffee. It is coffee.", "Good."]),
("rach_raquel", "When he brings up Raquel", [
"Rich. We talked about this.", "Nobody asked.", "She is happier, Rich. She looks great.", "Raquel and I had lunch. That is all I will say.",
"Call your lawyer. Not the stadium.", "I am going to need my thermos.",
]),
("rach_story", "When he finishes a story or a joke", [
"That did not happen.", "I was there. That is not how it went.", "Are you finished?", "Moving on.", "You told that one last week.", "Eleven years.",
]),
("rach_ad", "After he reads an advertisement", ["They do not pay us for those.", "I have eaten there. Do not.", "Nobody approved that."]),
("rach_open", "At the start of a game", ["Good evening. I am Rachel. He is Rich. I am sorry.", "Welcome. Let us get through this."]),
("rach_half", "At halftime", ["That is the half. I am going to refill my coffee. Do not follow me."]),
("rach_close", "When the game ends", ["That is the game. Rich, you are driving. I am serious."]),
]

def takes(groups, start={}):
    out = []
    for key, _, lines in groups:
        first = {'td_home': 7, 'ad': 27}.get(key, 1) if key in ('td_home', 'ad') else 1
        if key == 'num': first = 0
        out += [(f"{key}_{first + i}", t) for i, t in enumerate(lines)]
    return out

if __name__ == '__main__':
    rich = [(f"bantr_{i + 1}", r) for i, (r, _) in enumerate(BANTER)] + takes(RICH)
    deb = [(f"bantd_{i + 1}", d) for i, (_, d) in enumerate(BANTER)] + takes(DEB)
    json.dump({'rich': [{"clip": n, "text": t} for n, t in rich], 'rachel': [{"clip": n, "text": t} for n, t in deb]}, open('manifest-booth.json', 'w'), indent=1)
    def page(title, intro, items):
        body = "\n\n".join(t for _, t in items)
        return body, f"# {title}\n\n{intro}\n\n{len(items)} lines, {len(body):,} characters.\n\n```text\n{body}\n```\n"
    rb, rmd = page("Friday Night Dynasty: the booth, Rich's lines",
        "Voice: Rich C, Sports Radio, v4, the same as before. One paste. If it must be split, cut at a blank line anywhere "
        "before the alphabet, and keep the alphabet and the numbers together at the end. Do not reorder anything: the letters "
        "and numbers are cut by counting them.", rich)
    db, dmd = page("Friday Night Dynasty: the booth, Rachel's lines",
        "Voice: a new one, for Rachel. Pick a woman's voice that sounds dry, flat and a little tired: a news reader who has "
        "seen everything. She never raises her voice. One paste, the same model as Rich.", deb)
    open('announcer-booth-rich.md', 'w').write(rmd)
    open('announcer-booth-rachel.md', 'w').write(dmd)
    print('rich', len(rich), len(rb), 'rachel', len(deb), len(db), 'total', len(rb) + len(db))
