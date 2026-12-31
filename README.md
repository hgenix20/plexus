# Plexus

Plexus is a living network of blood vessels that you can play with in a web browser. Drop food and the vessels branch and grow toward it. Cut a vessel and everything past the cut withers, then the network heals. A heartbeat sends a pulse out through every branch.

**[Play it in your browser](https://hgenix20.github.io/plexus/)**

![A network of red blood vessels spreading from a small heart across pink tissue](plexus.png)

I built this with Blood, Sweat, and Tears, from [one prompt](PROMPT.md). It's written in
[Blood](https://blood-lang.org), [Sweat](https://github.com/hgenix20/sweat) ran the AI agent, and
[Tears](https://github.com/hgenix20/tears) sealed the result. [REPORT.md](REPORT.md) covers how
that went and how the three compare with a mainstream setup.

## Play

| | Mouse | Touch | Keyboard |
|---|---|---|---|
| Move | | | Arrow keys, with Shift for bigger steps |
| Feed | Click or drag | Tap or drag | Enter |
| Cut | Drag with the right button | Choose Cut, then drag across a vessel or tap it | X |

F and C switch between feeding and cutting. The heart button changes the heart rate and turns the pulse off. With reduced motion turned on, the network starts almost grown and the pulse starts off.

The address holds the seed and the size of the dish. Anyone who opens it gets the same network, until they feed it or cut it.

## Build

You need Blood and Bash.

    ./build.sh

This tests the Blood code and writes `docs/plexus.wasm`. The site is the plain files in `docs/`. To try it, serve that folder with any web server, for example `python3 -m http.server -d docs`.

`./check/check.sh` also runs the linter and opens the page in a real browser. It needs Node and Playwright.

## Code

All growth, cutting, healing, flow and vessel width is Blood code in `src/`. JavaScript draws and passes input along.

| File | What it does |
|---|---|
| `src/dish.blood` | The dish, its vessels and food, and one tick of time |
| `src/growth.blood` | Hungry tissue, eating, and growing toward food |
| `src/cut.blood` | Cutting, withering and removing vessels |
| `src/flow.blood` | Vessel width by Murray's law, the heart and its pulse |
| `src/page.blood` | The functions the page calls |
| `src/plexus_tests.blood` | The tests named in `tears.oath.json` |
| `docs/plexus.js` | Input, links, controls and the clock |
| `docs/paint.js` | Drawing with WebGL 2, or a plain canvas without it |
| `docs/svg.js` | The saved picture |

## License

MIT. See `LICENSE`.
