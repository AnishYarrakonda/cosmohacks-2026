# Demo script and brief

Target 2:25. The rules ask for 2 to 3 minutes. Use desktop Chrome at 1440 x 900 or larger. Viewers need to hear the app, so record the tab's sound along with your mic. In the Loom Chrome extension, choose "Current Tab" and turn your mic on. Allow the site's mic once before you record. Reload the page right before you start.

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Page open, nothing playing. | High School division. I'm Anish, and this is Back Row. It lets you hear your classroom from any seat. |
| 0:09 | Press "Hear the teacher". Let the line play once, without talking. | (Say nothing for 5 seconds.) |
| 0:17 | Press "Stop". Point at the board. | That's the teacher from the back row. The board shows what got through. Three words out of twelve are clear. The rest got buried under echo and the vent. |
| 0:29 | Press "Next to the teacher", then "Hear the teacher". Let it play once, then press "Stop". | Here's the same line from one meter away. |
| 0:42 | Press "Seat F4". Click A3, then C3, then F4. | You can sit anywhere. Moving up a few rows barely helps, because the echo fills the whole room. So you have to fix the room. |
| 0:55 | Press "Find the fewest panels". | This finds the fewest sound panels that get every seat to a good rating. Here, it's thirty-nine. |
| 1:03 | Press "Hear the teacher". After one line, press "Before the fix". After another, press it again, then "Stop". | This is after. This is before. |
| 1:20 | Press "Measure a real room", then "Use a sample recording". | For a real room, you clap once and it times the echo. This sample was recorded in a real classroom. It takes about two thirds of a second to die away, just over the US limit. |
| 1:35 | Press "Sit in this room". Wait two seconds, then press "Start over". | And now I'm sitting in it. Back to the first room. |
| 1:42 | Press "Use your own voice", then "Start reading". Read the line. Press "Done reading". Let it play once, then press "Stop". | (Read the line on screen.) And that's me, from the back. |
| 2:02 | Press "How it works". | I built this with Claude Code. It wrote the code from my goals and rules. The app itself runs no AI. It calculates how sound bounces, and it was checked against real classroom recordings. |
| 2:16 | Close the panel. Press "Copy a link to this room". | Then you send a link to someone who can hang panels. That's Back Row. |

## One-page brief

**What it does.** Plays a teacher's line through the echo and noise at any seat, shows which words survive, and finds the fewest sound panels that fix it.

**How it works.** Sound reaches you three ways: straight from the teacher, as early bounces, and as a long fading tail. Early bounces within 50 ms add to the word. The tail covers the next word. The app calculates all three in seven frequency bands. Soft surfaces shorten the tail and also lower the noise.

**Hardest part.** Scoring single words. The standard index rates a whole seat. The app follows the loudness of the line in 10 ms steps, works out how far each word stands above the tail and the noise, and centers those scores on the seat's rating.

**Likely questions**

1. *How do you know it's right?* It was compared with echoes recorded at 21 spots in a real classroom. Given the room size and one recording, the average error was 0.04 on a 0 to 1 scale. That's one room with no background noise, so it's an estimate and not a survey.
2. *How did you use AI?* Claude Code proposed the idea and wrote the code and tests. I set the goal and the rules. A text-to-speech model made the sample voice. The running app has no AI model.
3. *Why doesn't sitting in front fix it?* Past a meter or so, more sound reaches you from the walls than from the teacher. That echo is about equally loud everywhere, so moving up a few rows changes little.
