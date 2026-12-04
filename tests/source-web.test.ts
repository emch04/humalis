import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { verifierSourcesPourLaCible } from '../src/cibles/sources.js';

const exemple = readFileSync(new URL('../exemples/sources.humalis', import.meta.url), 'utf8');
const web = (source: string) => genererProjetMoteur(compiler(source).application!, { nom: 'boutique', adresse: 'http://localhost', source: 'b.humalis' });

describe('sources — autres cibles', () => {
  it('le statique refuse clairement une source', () => {
    const application = compiler(exemple).application!;
    expect(verifierSourcesPourLaCible(application, 'statique')).toHaveLength(1);
  });

  it("le desktop permet l'origine d'une source absolue dans sa politique de contenu", () => {
    const fichiers = genererProjetDesktop(compiler(exemple).application!, { nom: 'boutique', source: 'b.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('http://127.0.0.1:4420');
  });
});
