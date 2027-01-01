# Design spec

Written on January 1, 2027, after a first version was live, to hold the rework to `WINNING_BUILD_PROTOCOL.md`.

## Core mechanic

One click on **Listen** plays a teacher's line through the echo of the desk you sit at, while a chalkboard smudges each word the room covers up. One click on **Watch the echo** takes the roof off and shows two words leaving the teacher in slow motion, so you see the first still bouncing when the second starts. Panels change both.

## Tokens

```
board      #23302d   chalkboard, header, control bar
chalk      #f2f4ea   text on the board, first word in the echo view
surface    #ffffff   controls
ink        #17262b   main text, buttons on white
muted      #51656a   secondary text
line       #d3dcdb   1px dividers
accent     #f0b323   the one main action, panels, the chosen desk
error      #a8331b   invalid fields
type       Atkinson Hyperlegible Next for everything, Schoolbell for chalk only
shape      6px corners, flat surfaces, left aligned, no shadows or gradients
```

The second word in the echo view is #ff8a5c, the only color outside the list, because it has to stand apart from chalk.

## Layout

The room fills the screen. Controls sit in one column on the right, or under the room on a phone. Each zone has one main action: Listen in the room, Find the fewest panels in the controls.

## Cut from the first version

Ceiling and carpet options, three teacher lines, three voice levels, a seat readout, and the before and after table. They added choices without changing what you learn.
