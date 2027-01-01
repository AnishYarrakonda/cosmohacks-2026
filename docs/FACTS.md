# Facts to write the project story from

Short notes, not a draft. Answer each question in your own words.

**Why this?** Have you sat somewhere in school where you couldn't make out the teacher? What did you miss?
- US standard: an empty classroom under 10,000 cubic feet should ring for 0.6 s at most, with background noise of 35 dBA or less.
- Measured US classrooms ranged from 40 to 58 dBA in one study.
- Students who are hard of hearing or still learning English need a clearer signal than everyone else.

**What does it do?** Which part would you show a friend first?
- Seat F4 in the opening room: 3 of 12 words clear, 6 blurred, 3 lost.
- After 39 panels: 8 clear, 2 blurred, 2 lost, and every seat rated "good".
- Moving next to the teacher gets you 10 of 12.
- You can clap to measure a real room, or read the line in your own voice.

**How does it work?** Explain it like you would to a classmate.
- The first 50 ms of bounces are traced by mirroring the teacher in each wall. They help you.
- Everything after that is a fading tail. It covers up the next word.
- Each word gets a score for how far it stands above the tail and the noise.

**What was hard?**
- Scoring single words. The standard rates a whole seat, so the seat score is spread over the words.
- Knowing if it's right. It was checked against echoes recorded in a real classroom: average error 0.04 at 21 spots, on a 0 to 1 scale.

**What can't it do?**
- The check covers one room with no background noise.
- Phone mics aren't calibrated, so you set the noise by hand.
- The opening room is made up.

**How was AI used?** Be direct, since judges look for this.
- Claude Code proposed the idea and wrote the code and tests from your goals and rules.
- Kokoro made the sample voice. The app itself runs no AI.

**What did you decide, and what would you do next?** Only you can answer this one.
