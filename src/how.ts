/** Text of the "How it works" panel. */
export const HOW = `
<p>A word can be loud enough at your seat and still be hard to make out. Echo from the words before it, plus the vent, covers it up. Back Row works out how much of each word gets covered, then plays you the result.</p>
<h3>The sound</h3>
<p>The app traces the direct sound and the first bounces off every surface, then adds the slow fade of the echo. The teacher's voice and the room noise are played through that, separately for each ear. Headphones work best.</p>
<h3>The board</h3>
<p>Each word is smudged by how far it stands above the echo and the noise. Seats are rated with the Speech Transmission Index, a standard 0 to 1 scale (IEC 60268-16). "Good" starts at 0.60. "Excellent" starts at 0.75, and the box for students who are hard of hearing or learning English aims for that. Spreading a seat's score across single words is this app's own estimate.</p>
<h3>The echo view</h3>
<p>Each word leaves the teacher as 1,500 dots that travel at the speed of sound, slowed down 16 times. A dot disappears when a wall, a person or a panel soaks it up. The dots fade at the same pace as the echo you hear, but they are a picture. The word scores don't use them.</p>
<h3>Is it right?</h3>
<p>It was checked against echoes recorded in a real classroom. Given the room's size and one recording, it predicted the index at 21 other spots with an average error of 0.04. It gets the room's overall level about right, but not the small differences between seats. That was one room with no background noise, so this is an estimate and not an engineering survey.</p>
<h3>Limits</h3>
<p>The sample room is made up, with typical materials and noise. Scores depend on how many panels there are, not on where they hang. The noise slider is your own guess for a real room, because phone mics aren't calibrated. Measured rooms keep their real echo, but the app spreads the materials evenly over the walls.</p>
<h3>Sources</h3>
<p>Echo limits are from ANSI/ASA S12.60 for empty, furnished classrooms. <a href="https://zenodo.org/records/11195833" target="_blank" rel="noopener">Recorded classroom echoes</a> are by Wang et al. 2024 (CC BY 4.0). The sample voice is computer-made with Kokoro.</p>
`
