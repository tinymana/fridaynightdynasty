"""Topping up the shallow categories left: dynasty lines, formations, welcome occasions, field goals, weather,
injury/record/rivalry/crowd, kneel/spike, and Rachel's season lines. Rich's voice unless noted. Writes
announcer-booth5-rich.md, announcer-booth5-rachel.md and manifest-booth5.json."""
import json

RICH = {
# Dynasty: a second take for every situation, so the booth does not repeat its own words week to week.
"dy_opener_2": "First Friday of the year. The record book is clean and so is everybody's conscience.",
"dy_unbeaten_2": "Still perfect. I would not want to be the team walking in here tonight.",
"dy_win_streak_2": "Winners of three straight, and this crowd knows it.",
"dy_lose_streak_2": "They have had a stretch of it lately. A night like tonight is how you turn a season around.",
"dy_hot_seat_2": "The boosters have opinions about the coaching staff. Tonight is a good night to quiet them.",
"dy_playoffs_2": "Single elimination, folks. Win and keep playing. Lose and go fishing.",
"dy_defending_2": "Everybody circles the defending champion on the schedule. Tonight is somebody's circled date.",
"dy_showcase_2": "A long way from home for the visitors tonight. Let us make the trip worth remembering, for us.",
"dy_national_2": "The national championship. I have called a thousand of these games and never one like this.",
"dy_last_week_2": "Final week of the regular season. Everything that matters gets decided in the next sixty minutes.",
"dy_record_2": "There is a number in the record book that has stood a long time. Tonight it is on notice.",
"dy_boosters_2": "The men who write the checks are in the front row tonight. They like a winner.",
"dy_freshman_2": "A freshman getting real minutes tonight. That almost never happens, and here we are.",
# Formations.
"form_singleback_4": "One back, standard spacing. Nothing given away there.",
"form_iform_4": "Fullback leads the way. They are not hiding what they want to do.",
"form_shotgun_4": "Snapping from depth. The pocket will be set up behind him.",
"form_spread_4": "Four wide. They are going to make the defense cover the whole field.",
"form_heavy_4": "Two tight ends, extra blocking. They are coming downhill.",
# Field goals.
"fg_good_home_4": "Right through the uprights!", "fg_good_visitors_4": "Right through the uprights for the visitors.",
"fg_no_good_4": "Off to the side. No good.", "fg_blocked_4": "Got a hand right on it!",
"fg_try_4": "They are sending out the kicking unit.", "fg_long_4": "That is near the edge of his range.",
# Weather.
"wx_clear_4": "Not a cloud over this stadium tonight.", "wx_rain_4": "Slick ball, slick field. Somebody is going to slip tonight.",
"wx_wind_4": "That flag on the pole is standing straight out.", "wx_snow_4": "The yard lines are getting harder to see by the minute.",
"wx_heat_4": "Even the water boys are sweating tonight.",
# Crowd and occasion.
"injury_4": "Everybody take a knee for a moment, folks.", "record_4": "Write it down. That one is going in the books.",
"get_loud_4": "This place just got a lot louder.", "band_4": "They earned that ovation tonight.",
"rival_win_4": "That trophy is not going anywhere.", "rival_loss_4": "We will be thinking about this one until next fall.",
"stands_1_4": "Concessions are open through the fourth quarter.", "kneel_4": "Taking the air out of the ball, and the clock with it.",
"kneel_win_4": "Last knee of the night. Go home safe, everybody.", "spike_4": "Stopping the clock the easy way.",
"welcome_4": "Good evening, and thank you for being here.", "welcome_rivalry_4": "Good evening. Everybody in town is here tonight.",
"welcome_homecoming_4": "Good evening, and welcome back, everybody.", "welcome_senior_4": "Good evening. Tonight belongs to the seniors.",
"welcome_playoff_4": "Good evening. One of these two keeps playing next week.", "welcome_title_4": "Good evening. There will be a trophy on this field tonight.",
}
RACHEL = {
"rach_season_blowout_2": "Somebody call it. Please.", "rach_season_comeback_2": "I have seen this movie. It ends badly.",
"rach_season_streak_win_2": "Do not jinx it, Rich.", "rach_season_streak_lose_2": "We have been here before.",
"rach_season_title_2": "Thirty years in this business for one night like this.", "rach_season_close_2": "I have not touched my coffee in an hour.",
}
if __name__ == '__main__':
    def write(voice, d, extra):
        body = "\n\n".join(d.values())
        open(f"announcer-booth5-{voice}.md", "w").write(f"""# Friday Night Dynasty: deeper still, {voice.title()}

{len(d)} lines, {len(body):,} characters, in {voice.title()}'s voice. One paste; do not reorder. {extra}

```text
{body}
```
""")
        print(voice, len(d), 'lines', len(body), 'chars')
    write("rich", RICH, "A second take for every dynasty situation line, and extras for formations, field goals, weather, and the crowd/occasion calls that were down to three takes.")
    write("rachel", RACHEL, "A second take for each of her six season lines.")
    json.dump({"rich": [{"clip": k, "text": v} for k, v in RICH.items()],
               "rachel": [{"clip": k, "text": v} for k, v in RACHEL.items()]},
              open("manifest-booth5.json", "w"), indent=1)
