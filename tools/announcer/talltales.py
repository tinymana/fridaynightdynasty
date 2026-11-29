"""The third filler script: tall tales. Over-the-top stories the announcer tells when the coach takes his time.
One take of each. Writes announcer-talltales-script.md and manifest-talltales.json. Run: python3 talltales.py"""
import json

TALES = [
"The biggest lineman this school ever had was a boy named Tiny Dawson. Six foot nine, three hundred and forty pounds. He once blocked a punt, the punter, and the punter's father, who was in the fourth row. Sweetest kid you ever met.",
"We had a kicker in ninety one who kicked a ball so high it came down with frost on it. The return man caught it, looked at it, and handed it straight to the official. He wanted no part of that football.",
"One year the visiting team's bus broke down eleven miles out of town. They ran the rest of the way, in full pads, and still beat us by thirty. Coach had us running those eleven miles every Monday until Christmas. We never did find out why.",
"There was a referee who worked games here for forty years and never once took his whistle out of his mouth. Not for meals. Not at his own wedding. When he said I do, three people lined up offside.",
"The fog rolled in so thick during the homecoming game of two thousand and two that both teams scored on the same play. The officials counted both. Final score was twenty one to twenty one to seven. Nobody knows who the seven belonged to.",
"Our mascot costume was stolen in nineteen ninety eight. It turned up three weeks later, two counties over, having been elected to a school board. He served a full term. Balanced the budget, too.",
"I once watched a running back here get tackled so hard his shoes stayed where they were. He ran for a touchdown on the next play in his socks. The shoes are still out there, around the thirty yard line. We mow around them.",
"The longest game ever played on this field went nine overtimes. It ended when both coaches agreed to settle it with a pie eating contest. We lost. Their coach had a gift. You cannot teach that.",
"A goat got loose on this field during the playoffs one year. It took eleven boys and the whole chain crew to catch him. The goat had forty yards rushing before they brought him down. Led both teams.",
"We had a quarterback named Lightning Larry Okafor. They called him Lightning because he never threw to the same place twice. Usually because the first place was the parking lot.",
"The marching band once got lost during the halftime show and marched clean out of the stadium. They came back in the third quarter from the other side. Played the whole time. Never missed a note. The tuba player had picked up a sandwich.",
"The year the lights went out, we finished the game by the headlights of forty pickup trucks. The home team won on a last second field goal. At least that is what the kicker says. Nobody saw it. It was dark.",
"Coach Brandt once gave a halftime speech so moving that the other team came over to listen. They played the second half for us. We still lost. But what a speech.",
"There was a storm here one October so bad it picked up the visiting team's water cooler and set it down in the next town. Still full. A family there used it for years. They send a card every Christmas.",
"I knew a center who could snap the ball forty yards. Problem was, the quarterback was only standing five yards back. We lost a lot of footballs that year. Found most of them in the creek.",
"Our concession stand once ran out of hot dogs during a rivalry game. The crowd got so quiet you could hear the other team's coach whisper the play. We intercepted it. Biggest win in school history. All because of hot dogs.",
"The fastest boy who ever played here ran a kickoff back so quick he was in the end zone before the kicker's foot came down. The officials threw a flag for it. They did not know what the penalty was. They just felt something ought to be said.",
"We had twins on the team one year, the Nakai brothers. Nobody could tell them apart. Not the coaches, not their mother. One of them played the whole season at both tackle spots. We never did figure out which one.",
"There is a legend that this field is built on an old onion farm. I do not know if that is true. I do know that every time it rains, three thousand people start crying. And we have not even kicked off yet.",
"The year we went to state, the bus driver took a wrong turn and we showed up at a wedding. Forty boys in full pads. We stayed for the cake. The bride's family still comes to every home game. They sit in section C.",
"I once saw an official drop his flag, and a bird picked it up and flew off with it. He chased that bird for two plays. The bird called holding on the visitors. And you know what? The bird was right.",
"Our old coach was so superstitious he wore the same socks for an entire winning streak. Nineteen games. When they finally lost, the socks walked off the field by themselves. Have not been seen since. Good riddance.",
"A scout came to watch our best player one night, and the boy scored six touchdowns. The scout signed the water boy. Said he had never seen a kid move with that kind of purpose. The water boy plays professionally now. In Canada.",
"The press box up here was hit by lightning in two thousand and nine. I was in it. I did not stop talking. People say I got louder. I do not remember any of it, but I have not needed a flashlight since.",
]

if __name__ == '__main__':
    all_takes = [(f"tale_{i + 1}", t) for i, t in enumerate(TALES)]
    body = "\n\n".join(t for _, t in all_takes)
    json.dump([{"clip": n, "text": t} for n, t in all_takes], open('manifest-talltales.json', 'w'), indent=1)
    md = f"""# Friday Night Dynasty: tall tales

The third filler script: {len(all_takes)} over-the-top stories the announcer tells when you take your time over a
call. About {len(body):,} characters.

## What to do

Same voice and model as before (Rich C, Sports Radio, v4). Copy everything inside the box and generate it. If the
generator makes you split it, cut at any blank line and upload the pieces in any order. Do not add, remove or reorder
lines inside a piece.

## How they will be used

A tale comes up when you have been thinking about a call for a while and he has run out of other things to say: about
one or two a game, never the same one twice in a night. If a play starts while he is telling one, it cuts him off and
he says "Anyway" or "Where was I?" afterwards.

If a tale is not to your taste, tell me which and I will leave that clip out. There is no need to regenerate.

## The script

```text
{body}
```
"""
    open('announcer-talltales-script.md', 'w').write(md)
    print(len(all_takes), 'tales', len(body), 'characters')
