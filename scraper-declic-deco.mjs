/**
 * Pokopia Scraper — DLC 2 « Déclic déco » (sortie le 9 décembre 2026)
 * Source : Pokékalos, section « Pokédex du DLC 2 – Accessoires »
 * Crée/complète pokemon-declic-deco.json (même schéma que pokemon.json).
 * À relancer après la sortie du DLC pour remplir habitats et spécialités.
 * Usage : node scraper-declic-deco.mjs [--all]
 */

import { syncSection } from './pokekalos-lib.mjs';

// slug Pokékalos → n° Pokédex national
const POKEMON = {
  chenipan:    { dex: 10 },
  chrysacier:  { dex: 11 },
  papilusion:  { dex: 12 },
  doduo:       { dex: 84 },
  dodrio:      { dex: 85 },
  snubbull:    { dex: 209 },
  granbull:    { dex: 210 },
  skitty:      { dex: 300 },
  delcatty:    { dex: 301 },
  tortipouss:  { dex: 387 },
  boskara:     { dex: 388 },
  torterra:    { dex: 389 },
  cresselia:   { dex: 488 },
  chlorobule:  { dex: 548 },
  fragilady:   { dex: 549 },
  feunnec:     { dex: 653 },
  roussil:     { dex: 654 },
  goupelin:    { dex: 655 },
  sucroquin:   { dex: 684 },
  cupcanaille: { dex: 685 },
  cremy:       { dex: 868 },
  starmilly:   { dex: 869 }, // Charmilly passionné de mode, nouveau compagnon du DLC
};

syncSection({
  section: 'section-dlc2',
  file: 'pokemon-declic-deco.json',
  idBase: 3000,
  defaultZone: 'Toutes',
  pokemon: POKEMON,
}).catch(console.error);
