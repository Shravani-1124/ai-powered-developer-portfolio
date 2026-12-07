import type { SkillGroup } from "@/lib/content/types";

export const skills: readonly SkillGroup[] = [
  {
    id: "programming",
    label: "Programming",
    items: ["Python", "C/C++", "JavaScript", "TypeScript", "HTML", "CSS", "Arduino"],
  },
  {
    id: "frameworks",
    label: "Frameworks and libraries",
    items: ["FastAPI", "React", "Firebase", "Pandas", "NumPy", "SciPy", "Scikit-learn"],
  },
  {
    id: "tools",
    label: "Tools",
    items: ["Git", "GitHub", "VS Code", "Jupyter Notebook", "Overleaf"],
  },
  {
    id: "creative",
    label: "Design and creative tools",
    items: ["Figma", "Canva", "Photoshop", "DaVinci Resolve", "Fusion 360"],
  },
];
