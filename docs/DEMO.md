# Demo script and brief

Target 2:25. The rules ask for 2 to 3 minutes. Use desktop Chrome at 1440 x 900 or larger. Viewers need to hear the app, so record the tab's sound along with your mic. In the Loom Chrome extension, choose "Current Tab" and turn your mic on. Allow the site's mic once before you record. Reload the page right before you start.

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Page open, nothing playing. | High School division. I'm Anish, and this is what a teacher sounds like from the back row. |
| 0:07 | Press "Listen". Let the line play once, without talking. Press "Stop". | (Say nothing for 6 seconds.) |
| 0:15 | Point at the board, then the desk map. | Twelve words, and only three came through clearly. The smudged ones you have to work for. Look at the map: apart from the desk right by the teacher, everyone gets three or four. Front or back barely matters. |
| 0:26 | Press "Watch the echo" and start talking right away. It freezes at 6 seconds. | Here's why. This is sound, sixteen times slower. White is the word "quiz", bouncing off every wall. (Freeze.) Now the teacher starts the next word, and about a sixth of "quiz" is still in the air, covering it up. |
| 0:42 | Press "Find the fewest panels". The slow motion plays again. | This finds the fewest sound panels that meet the US echo limit and get every desk to a good rating. Here it's sixty-one. Now only five percent is left when the next word starts. |
| 0:57 | Press "Listen". After one line press "Before". After another press it again, then "Stop". | This is after. This is before. |
| 1:15 | Press "Start over", then "Measure a real room with a clap", then "Use a sample recording". | For a real room, you clap once and it times the echo. This one was recorded in a real classroom. It takes two thirds of a second to die away, just over the US limit. |
| 1:30 | Press "Sit in this room", then "Listen". Let the line play once, then "Stop". Press "Find the fewest panels". | (After the line.) This room is nearly fine already. Five panels bring it under the limit, and the words barely change. |
| 1:45 | Press "Start over", "Use your own voice", then "Start reading". Read the line. Press "Done reading". Let it play once, then press "Stop". | (Read the line on screen.) And that's me, from the back. |
| 2:04 | Press "How it works". | For AI, I used Claude. It proposed the idea and wrote the code. Kokoro made the sample voice. The app itself runs no AI. It calculates how sound bounces, and it was checked against recordings from a real classroom. |
| 2:17 | Close the panel. Press "Copy a link to this room". | Then you send the link to someone who can hang panels. That's Back Row. |

## One-page brief

**What it does.** Plays a teacher's line through the echo and noise at any desk, shows which words come through clearly, shows why in slow motion, and finds the fewest sound panels that fix it and meet the US echo limit.

**How it works.** Sound reaches you three ways: straight from the teacher, as early bounces, and as a long fading tail. Early bounces within 50 ms add to the word. The tail covers the next word. The app calculates all three in seven frequency bands. Soft surfaces shorten the tail and also lower the noise. In the slow-motion view, each word is 1,500 dots moving at the speed of sound until something soaks them up.

**Hardest part.** Scoring single words. The standard index rates a whole seat. The app follows the loudness of the line in 10 ms steps, works out how far each word stands above the tail and the noise, and centers those scores on the seat's rating.

**Likely questions**

1. *How do you know it's right?* The formulas are standard ones, and the result was compared with echoes recorded at 21 spots in a real classroom. It was off by 0.04 on average, on a 0 to 1 scale. It gets the room's overall level right, but not the small differences between seats. And it's one room with no background noise, so it's an estimate and not a survey.
2. *How did you use AI?* Claude proposed the idea and wrote the code and tests. Kokoro made the sample voice. I set the goal and the rules, and turned down the first version. The running app has no AI model.
3. *Why doesn't sitting closer fix it?* Past a meter or so, more sound reaches you from the walls than from the teacher. That echo is about equally loud everywhere, so moving up a few rows changes little.
4. *Sixty-one panels is a lot. Is that realistic?* They're 2 by 4 feet, so that's about half the area of the ceiling. About 40 already get every desk to "good". The rest is what it takes to meet the US echo limit. The sample room is all hard surfaces. The real classroom in the sample recording only needs five.
