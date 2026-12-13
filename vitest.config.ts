import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Avant une publication, une course entre deux programmes sur une machine chargée ne doit pas tout annuler : un essai
    // tombé est rejoué (HUMALIS_REPRISES=1). Un vrai défaut tombe à chaque fois, et bloque.
    retry: Number(process.env.HUMALIS_REPRISES ?? 0),
    // Les tests du compilateur, du catalogue des erreurs et des guides.
    include: ['tests/**/*.test.ts'],
    exclude: ['node_modules/**'],
  },
});
