Build Plexus: a living network of blood vessels that anyone can play with in a web browser.

What a visitor can do:
- Drop food in the dish by clicking, tapping or dragging. Vessels sense nearby food, branch and grow toward it, and use it up when they reach it.
- Cut a vessel by dragging across it with the right button, or with a cut tool that works by touch and keyboard. Everything past the cut loses its supply, withers and is gone. The network then heals by growing back toward food.
- Watch it live. A heartbeat pushes a visible pulse from the heart out through every branch, slower and dimmer as vessels get thinner. The visitor can change the heart rate.
- Start over with a new seed, share a link that grows the same network from the same seed, and save the picture as an SVG file.

How it must work:
- All growth, cutting, healing, flow and vessel width is Blood code, compiled to WebAssembly. JavaScript only draws and passes input along. `blood guide` explains the language, and `blood guide ffi` covers WebAssembly.
- Vessel width follows Murray's law: the cube of a parent's radius is the sum of the cubes of its children's radii.
- The site is plain files in docs/, and docs/index.html is the page. No libraries, no outside requests, nothing to install.
- ./build.sh tests the Blood code and writes docs/plexus.wasm.
- Growing to the vessel limit must keep the page smooth on an ordinary phone.

How it should look: like living tissue under a microscope. Soft, wet, slightly translucent, never a diagram. The network fills the screen and the controls stay small and out of the way. It should already be growing when the page opens, so nobody meets an empty screen. It must work at phone width, by keyboard, and with reduced motion turned on.

You have a headless browser: require("playwright") works in node. Use it to look at screenshots of the page at desktop and phone size, and to click, drag and cut. Fix what looks wrong before you finish.

Put package.blood in the project folder and the Blood code in src/. The tests that matter are named in tears.oath.json; write them so they would fail if the code were wrong. Write a short README.md that says what Plexus is, how to build it and how the code is laid out. Do not change anything in check/.
