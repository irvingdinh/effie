import { create } from "zustand";

export type AsideTab = "welcome" | "files" | "git" | "terminal";

interface AsideStore {
  activeTab: AsideTab;
  setActiveTab: (tab: AsideTab) => void;
}

export const useAsideStore = create<AsideStore>((set) => ({
  activeTab: "welcome",
  setActiveTab: (tab) => set({ activeTab: tab }),
}));
