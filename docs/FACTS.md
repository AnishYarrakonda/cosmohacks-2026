# Facts to write the project story from

Short notes, not a draft. Answer each question in your own words.

**Why this?** Have you sat somewhere in school where you couldn't make out the teacher? What did you miss?
- US standard: an empty classroom under 10,000 cubic feet should ring for 0.6 s at most, with background noise of 35 dBA or less.
- A study measured 32 elementary classrooms in Ohio. Most failed the US limits for echo and for noise (Knecht et al. 2002, doi.org/10.1044/1059-0889(2002/009)).
- Students who are hard of hearing or still learning English need a clearer signal than everyone else.

**What does it do?** Which part would you show a friend first?
- Desk F4 in the sample room: 3 of 12 words clear, 6 a bit smudged, 3 hard to hear. Hard to hear doesn't mean silent. You may still guess the word, but it takes effort.
- Speech scores across the desks go from 0.51 to 0.61 (mostly "fair") before, to 0.63 to 0.77 ("good") after 61 panels.
- Watch the echo: 17% of "quiz" is still bouncing around when "moved" starts. With 61 panels it's 5%.
- After 61 panels: 9 clear, 2 a bit smudged, 1 hard to hear. Every desk rates "good" and the room meets the US echo limit (1.8 s before, 0.6 s after).
- Sixty-one panels covers about half the ceiling's area. About 40 is enough for "good" at every desk. The rest is what it takes to meet the echo limit.
- The sample echo recording is from a real classroom that just misses the limit. It needs 5 panels, and the words barely change.
- Next to the teacher you get 10 of 12, and the closest desk gets 8. Every other desk gets 3 or 4, front or back, because the echo fills the whole room. The room is the problem, not the seat.
- You can clap to measure a real room, or read the line in your own voice.

**How does it work?** Explain it like you would to a classmate.
- The first 50 ms of bounces are traced by mirroring the teacher in each wall. They help you.
- Everything after that is a fading tail. It covers up the next word.
- In the slow-motion view, each word is 1,500 dots moving at the speed of sound. Walls, people and panels soak them up.
- Each word gets a score for how far it stands above the tail and the noise.

**What was hard?**
- Scoring single words. The standard rates a whole seat, so the seat's score is spread over the words.
- Knowing if it's right. It was checked against echoes recorded in a real classroom: average error 0.04 at 21 spots, on a 0 to 1 scale. It gets the room's overall level right, not the small differences between seats. Always guessing the recordings' average would be off by 0.03, so don't claim it beats a simple guess.

**What can't it do?**
- The check covers one room with no background noise.
- Phone mics aren't calibrated, so you set the noise by hand.
- The sample room is made up.
- Panels fix the echo. The sample room is still noisy: the US limit for an empty room is 35 dBA.
- Scores count panels, not where they hang.

**How was AI used?** Be direct, since judges look for this.
- The rules say: "Disclose which tools you used and how they helped."
- Claude proposed the idea and wrote the code and tests.
- Kokoro made the sample voice. The app itself runs no AI.

**What did you decide?** Only you can answer this one.
- You turned down the first version and wrote the rules the rework follows.
- What did you change your mind about after hearing it?

**What would you do next?** Clapping in one of your own classrooms, or having one classmate try it, would give you a real answer here.
