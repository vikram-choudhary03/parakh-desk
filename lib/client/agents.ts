import type { AgentId, Stage } from "@/lib/types";

// Display metadata for the desk members. Mirrors agents/*.md (name, title, hue, stage).
export interface AgentMeta {
  id: AgentId;
  name: string;
  title: string;
  titleHi: string;
  hue: number;
  stage: Exclude<Stage, "done">;
  initials: string;
}

export const AGENTS: AgentMeta[] = [
  { id: "chief", name: "Chief", title: "Desk Head", titleHi: "डेस्क प्रमुख", hue: 258, stage: "gather", initials: "Ch" },
  { id: "scout", name: "Scout", title: "Research Analyst", titleHi: "रिसर्च विश्लेषक", hue: 205, stage: "gather", initials: "Sc" },
  { id: "sentinel", name: "Sentinel", title: "Manipulation Guard", titleHi: "हेरफेर रक्षक", hue: 12, stage: "guard", initials: "Se" },
  { id: "verifier", name: "Verifier", title: "Fact Checker", titleHi: "तथ्य जाँचकर्ता", hue: 38, stage: "guard", initials: "Ve" },
  { id: "quant", name: "Quant", title: "Quant Analyst", titleHi: "क्वांट विश्लेषक", hue: 190, stage: "guard", initials: "Qu" },
  { id: "bull", name: "Bull", title: "Bull Analyst", titleHi: "तेज़ी विश्लेषक", hue: 168, stage: "debate", initials: "Bu" },
  { id: "bear", name: "Bear", title: "Bear Analyst", titleHi: "मंदी विश्लेषक", hue: 22, stage: "debate", initials: "Be" },
  { id: "skeptic", name: "Skeptic", title: "Forensic Analyst", titleHi: "फ़ोरेंसिक विश्लेषक", hue: 230, stage: "debate", initials: "Sk" },
  { id: "judge", name: "Judge", title: "Chief Investment Officer", titleHi: "मुख्य निवेश अधिकारी", hue: 262, stage: "decide", initials: "Ju" },
  { id: "risk-officer", name: "Risk Officer", title: "Risk Manager", titleHi: "जोखिम प्रबंधक", hue: 350, stage: "decide", initials: "Ri" },
  { id: "compliance", name: "Compliance", title: "Compliance Officer", titleHi: "अनुपालन अधिकारी", hue: 215, stage: "decide", initials: "Co" },
  { id: "explainer", name: "Explainer", title: "Investor Educator", titleHi: "निवेशक शिक्षक", hue: 145, stage: "explain", initials: "Ex" },
  { id: "voice-host", name: "Desk Voice", title: "Voice Host", titleHi: "वॉइस होस्ट", hue: 280, stage: "explain", initials: "Vo" },
];

export const AGENT_BY_ID: Record<AgentId, AgentMeta> = Object.fromEntries(
  AGENTS.map((a) => [a.id, a]),
) as Record<AgentId, AgentMeta>;

export const STAGES: Exclude<Stage, "done">[] = ["gather", "guard", "debate", "decide", "explain"];
