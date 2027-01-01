# Demo script and brief

Target 2:20. The rules ask for 2 to 3 minutes. Use desktop Chrome at 1440 x 900 or larger. Viewers need to hear the app, so record the tab's sound along with your mic. In the Loom Chrome extension, choose "Current Tab" and turn your mic on. Allow the site's mic once before you record. Reload the page right before you start.

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Page open, nothing playing. | High School division. I'm Anish, and this is what a teacher sounds like from the back row. |
| 0:07 | Press "Listen". Let the line play once, without talking. Press "Stop". | (Say nothing for 6 seconds.) |
| 0:15 | Point at the board, then the desk map. | Twelve words, and three came through clearly. Look at the map: almost every desk gets three or four. Sitting closer barely helps. |
| 0:27 | Press "Watch the echo". Wait for the freeze. | Here's why. This is the same sound, sixteen times slower. White is the word "quiz". Orange is "moved". When "moved" starts, seventeen percent of "quiz" is still bouncing around, so they pile up. |
| 0:45 | Press "Find the fewest panels". Let the slow motion play again. | This finds the fewest sound panels that get every desk to a good rating: thirty-nine. Now it's seven percent. |
| 1:00 | Press "Listen". After one line press "Before". After another press it again, then "Stop". | This is after. This is before. |
| 1:18 | Press "Measure a real room with a clap", then "Use a sample recording". | For a real room, you clap once and it times the echo. This one was recorded in a real classroom. It takes two thirds of a second to die away, just over the US limit. |
| 1:33 | Press "Sit in this room". Wait two seconds, then press "Start over". | And now I'm sitting in it. |
| 1:39 | Press "Use your own voice", then "Start reading". Read the line. Press "Done reading". Let it play once, then press "Stop". | (Read the line on screen.) And that's me, from the back. |
| 1:58 | Press "How it works". | I built this with Claude Code. It wrote the code from my goals and rules. The app itself runs no AI. It calculates how sound bounces, and it was checked against recordings from a real classroom. |
| 2:12 | Close the panel. Press "Copy a link to this room". | Then you send the link to someone who can hang panels. That's Back Row. |

## One-page brief

**What it does.** Plays a teacher's line through the echo and noise at any desk, shows which words survive, shows why in slow motion, and finds the fewest sound panels that fix it.

**How it works.** Sound reaches you three ways: straight from the teacher, as early bounces, and as a long fading tail. Early bounces within 50 ms add to the word. The tail covers the next word. The app calculates all three in seven frequency bands. Soft surfaces shorten the tail and also lower the noise. In the slow-motion view, each word is 1,500 dots moving at the speed of sound until something soaks them up.

**Hardest part.** Scoring single words. The standard index rates a whole seat. The app follows the loudness of the line in 10 ms steps, works out how far each word stands above the tail and the noise, and centers those scores on the seat's rating.

**Likely questions**

1. *How do you know it's right?* It was compared with echoes recorded at 21 spots in a real classroom. Given the room size and one recording, the average error was 0.04 on a 0 to 1 scale. That's one room with no background noise, so it's an estimate and not a survey.
2. *How did you use AI?* Claude Code proposed the idea and wrote the code and tests. I set the goal and the rules. A text-to-speech model made the sample voice. The running app has no AI model.
3. *Why doesn't sitting closer fix it?* Past a meter or so, more sound reaches you from the walls than from the teacher. That echo is about equally loud everywhere, so moving up a few rows changes little.
