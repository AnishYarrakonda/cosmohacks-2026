/** Text of the "How it works" panel. */
export const HOW = `
<p>A word can be loud enough at your seat and still be hard to make out. Echo from the words before it, plus the vent, covers it up. Back Row works out how much of each word gets covered, then plays you the result.</p>
<h3>The sound</h3>
<p>The app traces the direct sound and the first bounces off every surface, then adds the slow fade of the echo. The teacher's voice and the room noise are played through that, separately for each ear. Headphones work best.</p>
<h3>The board</h3>
<p>Each word is smudged by how far it stands above the echo and the noise. Seats are rated with the Speech Transmission Index, a standard 0 to 1 scale (IEC 60268-16). "Good" starts at 0.60, and "great", which the standard calls excellent, starts at 0.75. Spreading a seat's score across single words is this app's own estimate.</p>
<h3>Is it right?</h3>
<p>I checked it against echoes recorded in a real classroom. Given the room's size and one recording, it predicted the index at CHECK_N other spots to within CHECK_ERR on average. That was one room with no background noise. Treat the results as a good estimate, not an engineering survey.</p>
<h3>Limits</h3>
<p>The opening room is made up, with typical materials and noise. The noise slider is your own guess for a real room, because phone mics aren't calibrated. Measured rooms keep their real echo, but the app spreads the materials evenly over the walls.</p>
<h3>Sources</h3>
<p>Echo limits are from ANSI/ASA S12.60 for empty, furnished classrooms. <a href="https://zenodo.org/records/11195833" target="_blank" rel="noopener">Recorded classroom echoes</a> are by Wang et al. 2024 (CC BY 4.0). The sample voice is computer-made with Kokoro.</p>
`
