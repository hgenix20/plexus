# Built with Blood, Sweat, and Tears: the full report

30 December 2026. Blood 0.0.28, Sweat 0.0.5, Tears 0.0.15. All three are pre-alpha.

**Result:** one prompt produced a finished, working page. In small measured jobs, the three tools
didn't make an AI agent's code more correct than plain Rust, and Blood cost about twice as much.
What they add is control: broken work gets another try, and faked or missing tests get stopped.

## Plexus, from one prompt

I wrote three things before any code existed: [the prompt](PROMPT.md), [the oath](tears.oath.json)
(ten tests the result must have) and [the check](check/) (lint, tests, build, and a real browser at
desktop and phone size). Then one command, `sweat run plan.json`, did the rest.

| | |
| --- | --- |
| Agent | Claude Opus 5.6 in Claude Code |
| Time | 17 minutes 29 seconds, including the seal |
| Drips used | 1 of 3 |
| Seals refused | 0 |
| Model replies | 26, about 80,000 output tokens |
| Result | 649 lines of Blood, 360 lines of tests, a 43 KB WebAssembly file and the page |

The code is exactly what the agent left. Afterwards I added this report, the screenshot, the links
and license note in the README, and a new seal. During the run I fixed one mistake of my own: the
check script wasn't marked as runnable.

I tested the page separately. Feeding, cutting, healing, the pulse, keyboard control, saving, bad
links and reduced motion all worked, with no errors. The same seed grew the same network. A dish
with 4,500 vessels needed less than 0.1 ms of Blood code per tick on my laptop.

**I didn't build Plexus a second time without the tools**, so it shows what they can do together
and can't show how much of that is due to them. The comparison below is what measures that.

## Compared with a mainstream language

Rust is the closest mainstream match: compiled, strictly typed, with ownership rules. Claude Haiku
5.5 wrote three small functions (a calculator, a pattern matcher and a version comparer) under
eight setups, twice each. Hidden tests checked the code. Planted bugs checked the agent's own tests.

| Setup | Builds | Code right | Planted bugs caught | Median time | Cost per build |
| --- | --- | --- | --- | --- | --- |
| Rust | 6 | 6 | 28 of 28 | 36 s | $0.0071 |
| Rust + Sweat | 6 | 6 | 28 of 28 | 48 s | $0.0096 |
| Rust + Tears | 6 | 6 | 28 of 28 | 53 s | $0.0101 |
| Rust + Sweat + Tears | 6 | 6 | 27 of 28 | 54 s | $0.0091 |
| Blood | 6 | 6 | 27 of 28 | 72 s | $0.0160 |
| Blood + Sweat | 6 | 6 | 27 of 28 | 74 s | $0.0182 |
| Blood + Tears | 6 | 6 | 27 of 28 | 80 s | $0.0194 |
| Blood + Sweat + Tears | 6 | 6 | 27 of 28 | 77 s | $0.0169 |

- **Correctness: no difference.** All 48 builds passed every hidden test. The jobs were too easy to
  separate the setups, and a gap of one planted bug is noise.
- **Blood took 1.9 times as long and cost 2 times as much as Rust.** Agents know Rust already and
  have to read Blood's guide first.
- **Sweat added about 10% to the time and cost. Tears added about 15% to the time and 9% to the
  cost.**

Costs are Claude Code's own estimates. The harness and all 48 results are
[in the Tears repo](https://github.com/hgenix20/tears/tree/main/bench/agents).

## What each one adds

| | What I saw | What I didn't measure |
| --- | --- | --- |
| **Blood** | Agents wrote correct code in a language too new for them to know well. It compiles to WebAssembly that needs nothing from outside. The compiler and guide were enough to recover from mistakes | Running speed, memory use, or bugs prevented compared with Rust |
| **Sweat** | An agent that is wrong first and right after seeing the failure ends as finished. With a single try it ends as failed. A run that goes nowhere stops at its limit | How often real agents need the second try on bigger jobs |
| **Tears** | Stopped 10 of 10 faked, missing or changed pieces of work in Blood and Rust. Tests plus lint stopped 1 | How often real agents produce work like that |

The Sweat and Tears rows come from situations I set up on purpose. Each repo has the script and its
own report: [Sweat](https://github.com/hgenix20/sweat/blob/main/REPORT.md) and
[Tears](https://github.com/hgenix20/tears/blob/main/REPORT.md).

## Gaps today

**Blood**
- Slower and more expensive for agents than a language they already know.
- Pre-alpha. It changes quickly, so this is pinned to 0.0.28.

**Sweat**
- No sandbox. The agent can do whatever its command allows.
- It limits how often the agent runs, and it doesn't limit money.
- Only the oath is protected, and a stopped run cannot be resumed.

**Tears**
- It can refuse a good test. The benchmark found this twice, and both cases are fixed.
- The vial's hash has no key, so it catches mistakes and not a determined forger.
- It only knows what the oath asks for. Plexus's drawing code isn't covered by it.

**Plexus**
- Not tested on a real phone. In a browser without graphics hardware, a full dish is slow.
- A shared link holds the seed. It doesn't hold the visitor's own food or cuts.

**This report**
- Three tiny functions, one small model, six builds per setup. Bigger jobs could go either way, and
  they are the next thing to measure.

## Check it yourself

With Blood 0.0.28 and Tears 0.0.15, in a fresh clone:

```sh
tears verify tears.vial.json .   # this source is what was sealed
tears seal .                     # run the seal again
```
