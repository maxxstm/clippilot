import { createContext, useContext, type ReactNode } from 'react';

import { palette, paper, type Palette } from './colors';

const PaletteContext = createContext<Palette>(palette);

/** Farben der Fläche, auf der ein Baustein liegt: schwarze Bühne oder weißes Papier. */
export const usePalette = () => useContext(PaletteContext);

/**
 * Inhalt liegt auf einer weißen Fläche (D-059): Schrift, Felder und Knöpfe darin nutzen von selbst die Farben für Weiß.
 * `on={false}` lässt die umgebende Fläche gelten, ohne den Inhalt neu aufzubauen.
 */
export function Paper({ children, on = true }: { children: ReactNode; on?: boolean }) {
  const outer = usePalette();
  return <PaletteContext.Provider value={on ? paper : outer}>{children}</PaletteContext.Provider>;
}
