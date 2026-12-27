import { createContext, useContext } from 'react';

/** Höhe eines Hinweises, der über den Hauptseiten schwebt. `Screen` hält den Platz frei, damit nichts verdeckt bleibt. */
const FloatingSpace = createContext(0);

export const FloatingSpaceProvider = FloatingSpace.Provider;
export const useFloatingSpace = () => useContext(FloatingSpace);
