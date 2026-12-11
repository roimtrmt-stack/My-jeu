import './style.css';
import * as THREE from 'three';
import { Game } from './core/Game.js';

const canvas = document.getElementById('scene');
const game = new Game(canvas);

window.__game = game;
window.__THREE = THREE;

boot(game).catch((err) => {
  console.error(err);
  const box = document.getElementById('boot-error');
  box.textContent = `Odyssée Stellaire n'a pas pu démarrer.\n\n${err?.stack || err}`;
  box.classList.remove('hidden');
});

async function boot(g) {
  await g.boot();
}
