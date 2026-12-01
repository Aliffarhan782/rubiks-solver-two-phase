# Rubik's Cube Solver — two-phase with exact phase-2 refinement

A self-contained Node 22 program (standard library only) that solves the
10 cubes of make.fun's `rubiks-cube-solver-01-run-20261129` bounty.

## How it works

- Cubie model with coordinate tables (twist, flip, slice, corner/edge
  permutation) and BFS pruning tables built at startup, plus an exact
  backward distance table for phase-2 states near solved.
- Phase 1 brings the cube into the G1 subgroup; candidates are enumerated
  in rounds of increasing depth, deduplicated by their phase-2
  coordinates and ranked by a lower bound on the total length.
- Phase 2 is then solved exactly for the most promising candidates, and
  only improvements on the best total length are kept — a Kociemba-style
  loop run on both the cube and its inverse.
- All budgets are deterministic node counts (never clocks), shared across
  the set, so the two grading runs produce byte-identical output.

## Running

The grader runs `node /bot/main.ts` with `MAKEFUN_INPUT_DIR` and
`MAKEFUN_OUTPUT_DIR` set. For each `<id>` it reads
`MAKEFUN_INPUT_DIR/<id>/cube.txt` (54 facelets, Kociemba order) and
writes `MAKEFUN_OUTPUT_DIR/<id>/solution.txt` (space-separated moves).

Locally:

```
mkdir -p out
MAKEFUN_INPUT_DIR=<dir-with-cubes> MAKEFUN_OUTPUT_DIR=out node main.ts
```
