# Sudoku

A sudoku app for phone and tablet that runs in the browser: <https://keanuferreira.github.io/Sudoku/>

- Classic sudoku and eight game modes that each bend one rule: Diagonal, Windows, Jigsaw, Knight, Even, Thermo, Dots and Cages.
- Five difficulties, from Easy to Master. Every puzzle is made on the device, has one solution and needs no guessing.
- Tips that explain the next step instead of just giving a digit away, with a guide to all 27 techniques.
- Lessons for the advanced ones: find the pattern on the board, see why it works, then practice until you spot it alone.
- Quick notes: drag across cells to note them together, or fill them all in.
- Finish, if you turn it on: once 80% is filled and the cells with one note settle all the others, one tap writes the rest.
- Hold a digit to light up every one of it, and every note of it.
- Four colors to mark cells with, for following a chain. They differ in pattern too, not by color alone.
- In English and German. It follows the device, or what you choose in the settings.
- Works offline. Nothing leaves the device.

To keep it on an iPhone or iPad, open the link in Safari, tap Share and choose Add to Home Screen.

## Working on it

Needs Node 22.

```sh
npm install
npm run dev     # the app, reloading as you edit
npm test        # rules, solver, generator and game logic
npm run build
npm run e2e     # the built app in a browser, at phone and tablet size
```

| Folder | What is in it |
| --- | --- |
| `src/engine` | Rules, game modes, solving techniques, lessons and the puzzle generator |
| `src/game` | A game in progress: moves, notes, tips, saving. Also what the player has learned |
| `src/ui` | The screens |

Every push to `main` runs all tests, in Chromium and in Safari's engine, and then publishes the app.
