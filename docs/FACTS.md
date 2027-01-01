# Facts to write the project story from

Short notes, not a draft. Answer each question in your own words.

**Why this?** Have you sat somewhere in school where you couldn't make out the teacher? What did you miss?
- US standard: an empty classroom under 10,000 cubic feet should ring for 0.6 s at most, with background noise of 35 dBA or less.
- A study measured 32 elementary classrooms in Ohio. Most failed the US limits for echo and for noise (Knecht et al. 2002, doi.org/10.1044/1059-0889(2002/009)).
- Students who are hard of hearing or still learning English need a clearer signal than everyone else.

**What does it do?** Which part would you show a friend first?
- Desk F4 in the sample room: 3 of 12 words clear, 6 blurred, 3 lost.
- Watch the echo: 17% of "quiz" is still bouncing around when "moved" starts. With 61 panels it's 5%.
- After 61 panels: 9 clear, 2 blurred, 1 lost. Every desk rates "good" and the room meets the US echo limit (1.8 s before, 0.6 s after).
- The sample clap is from a real classroom that just misses the limit. It needs 5 panels.
- Next to the teacher you get 10 of 12. But most desks get 3 or 4, front or back, because the echo fills the whole room. The room is the problem, not the seat.
- You can clap to measure a real room, or read the line in your own voice.

**How does it work?** Explain it like you would to a classmate.
- The first 50 ms of bounces are traced by mirroring the teacher in each wall. They help you.
- Everything after that is a fading tail. It covers up the next word.
- In the slow-motion view, each word is 1,500 dots moving at the speed of sound. Walls, people and panels soak them up.
- Each word gets a score for how far it stands above the tail and the noise.

**What was hard?**
- Scoring single words. The standard rates a whole seat, so the seat's score is spread over the words.
- Knowing if it's right. It was checked against echoes recorded in a real classroom: average error 0.04 at 21 spots, on a 0 to 1 scale. It gets the room's overall level right, not the small differences between seats.

**What can't it do?**
- The check covers one room with no background noise.
- Phone mics aren't calibrated, so you set the noise by hand.
- The sample room is made up.
- Scores count panels, not where they hang.

**How was AI used?** Be direct, since judges look for this.
- Claude Code proposed the idea and wrote the code and tests from your goals and rules.
- Kokoro made the sample voice. The app itself runs no AI.

**What did you decide?** Only you can answer this one.
- You turned down the first version, which had too many options, and wrote the rules the rework follows.
- What did you change your mind about after hearing it?

**What would you do next?** Clapping in one of your own classrooms, or having one classmate try it, would give you a real answer here.
