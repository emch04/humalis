/**
 * Les agents de l'appareil (IA6, P14) sur les cibles qui ne les ont pas encore : un refus clair, à la ligne de l'agent.
 * La boucle existe en JavaScript (web, bureau), en Swift (Apple) et en Kotlin (Android).
 */
import type { Application } from '../../ri/types.js';

export function refusAgentsAppareil(application: Application, cible: string): { gravite: 'erreur'; ligne: number; message: string }[] {
  return (application.agentsAppareil ?? []).map((agent) => ({
    gravite: 'erreur' as const,
    ligne: agent.ligne,
    message: `l’agent « ${agent.nom} » tourne sur l’appareil, ce qui n’est pas encore possible ${cible} : compilez pour le web, le bureau, Apple ou Android.`,
  }));
}
