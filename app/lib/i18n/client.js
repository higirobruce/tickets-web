"use client";
import { createContext, useContext } from "react";
import { translator } from "./core";

const Language = createContext("en");

export function LanguageProvider({ lang, children }) {
  return <Language.Provider value={lang}>{children}</Language.Provider>;
}

/** The translator for the language the page is shown in. The same object until the language changes. */
export const useT = () => translator(useContext(Language));
