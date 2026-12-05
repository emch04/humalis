// Les essais qui lancent « npm start » ne doivent laisser aucun serveur derrière eux : npm lance le serveur comme
// un petit-enfant, et tuer npm seul le laissait tourner, orphelin (66 serveurs oubliés après une suite complète).
import { spawn } from 'node:child_process';
import { expect, it } from 'vitest';
import { arreterGroupe, lancerGroupe } from './aide.mjs';

const vivant = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Un faux « npm start » : un parent qui lance un enfant de longue durée et écrit son numéro. */
async function parentAvecEnfant(enfant: ReturnType<typeof spawn>) {
  return await new Promise<number>((fin) => {
    enfant.stdout!.once('data', (d) => fin(Number(String(d).trim())));
  });
}

it('arreterGroupe arrête aussi le serveur lancé par npm (le petit-enfant)', async () => {
  const parent = lancerGroupe('sh', ['-c', 'sleep 300 & echo $!; wait'], {});
  const petitEnfant = await parentAvecEnfant(parent);
  expect(vivant(petitEnfant)).toBe(true);
  await arreterGroupe(parent);
  for (let i = 0; i < 50 && vivant(petitEnfant); i++) await new Promise((r) => setTimeout(r, 20));
  expect(vivant(petitEnfant)).toBe(false);
  expect(parent.exitCode !== null || parent.signalCode !== null).toBe(true);
});

it('arreterGroupe ne lève rien sur un processus déjà arrêté ou absent', async () => {
  const parent = lancerGroupe('sh', ['-c', 'exit 0'], {});
  await new Promise((r) => parent.once('exit', r));
  await expect(arreterGroupe(parent)).resolves.toBeUndefined();
  await expect(arreterGroupe(undefined)).resolves.toBeUndefined();
});

it('toutArreter attend la fin des serveurs lancés en groupe', async () => {
  const { toutArreter } = await import('./aide.mjs');
  const parent = lancerGroupe('sh', ['-c', 'sleep 300 & echo $!; wait'], {});
  const petitEnfant = await parentAvecEnfant(parent);
  await toutArreter();
  for (let i = 0; i < 50 && vivant(petitEnfant); i++) await new Promise((r) => setTimeout(r, 20));
  expect(vivant(petitEnfant)).toBe(false);
});
