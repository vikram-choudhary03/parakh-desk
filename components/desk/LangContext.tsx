"use client";

import { createContext, useContext } from "react";
import { DICT, type Dict, type Lang } from "@/lib/i18n";

const LangCtx = createContext<{ lang: Lang; t: Dict }>({ lang: "en", t: DICT.en });

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangCtx.Provider value={{ lang, t: DICT[lang] }}>{children}</LangCtx.Provider>;
}

export function useT() {
  return useContext(LangCtx);
}
