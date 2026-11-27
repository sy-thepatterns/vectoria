VECTORIA DESIGN ASSET EXPORT
============================

This folder is a design handoff snapshot for the creator-desk visual system.

Contents
--------
color-palette.txt  Palette values, roles, and usage rules.
typography.txt     Font stacks, hierarchy, and application guidance.
svg/               Individually named reference renders.

SVG groups
----------
Blobs: player coral and enemy violet variants.
Icons: rope, ladder, jetpack, rotate, stretch, shear, and move.
Motifs: spark, cloud, two mountains, lamp arm/shade, and pencil.
Shape: default SHIFT land cut-out.
SHIFT chapter: destination flag, paper tape, FIRST STOP stamp, and theme notes.

Source of truth
---------------
The live game does not load these SVG files. It reconstructs art at runtime from
numeric point data in site/src/fourier-art.js using resampling, DFT coefficients,
harmonic truncation, and small deterministic seeded mutations.

