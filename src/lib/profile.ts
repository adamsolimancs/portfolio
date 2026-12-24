// Kept in two pieces so scrapers don't find the full address in the page or its scripts.
const EMAIL_PARTS = ["adamesoliman", "gmail.com"];
export const getEmail = () => EMAIL_PARTS.join("@");

export const PROFILE = {
  github: "https://github.com/adamsolimancs",
  linkedin: "https://www.linkedin.com/in/adamesoliman/",
  resume: "/Adam_Soliman_Resume.pdf",
};

export type Project = {
  title: string;
  summary: string;
  url?: string;
};

export const PROJECTS: Project[] = [
  {
    title: "Relay",
    summary: "Shared context for teams of AI agents",
    url: "https://github.com/relayagents/relay",
  },
  {
    title: "Databricks x Altana",
    summary: "Deduplicating 35,185 addresses",
  },
  {
    title: "Forgd",
    summary: "Build in public, meet cofounders",
    url: "https://www.forgdhq.com/",
  },
  {
    title: "ShAI",
    summary: "NBA ratings and game predictions",
    url: "https://shaistats.vercel.app/",
  },
  {
    title: "PTI",
    summary: "AI physical therapy with 3D models",
    url: "https://github.com/kvilleda12/pt",
  },
  {
    title: "Inhale",
    summary: "Breathing app from HackNYU",
    url: "https://github.com/adamsolimancs/Inhale-Breathing-App",
  },
];

export type Experience = {
  role: string;
  org: string;
  dates: string;
  summary?: string;
};

export const EXPERIENCE: Experience[] = [
  {
    role: "Software Engineer",
    org: "JPMorganChase",
    dates: "Starting Feb 2027",
  },
  {
    role: "Undergraduate Research Assistant",
    org: "Agentic Learning AI Lab, NYU",
    dates: "Aug 2026 to now",
    summary:
      "Built Relay, an open-source platform that shares team context across researchers’ AI agents and channels.",
  },
  {
    role: "Project Lead",
    org: "Databricks x Altana x Tech @ NYU",
    dates: "Sep to Nov 2026",
    summary:
      "Led a team of three building an entity resolution pipeline that deduplicates addresses, catching 97.3% of duplicates.",
  },
  {
    role: "AI Engineering Intern",
    org: "PwC",
    dates: "Jun to Aug 2026",
    summary:
      "Automated client setup and feedback triage, and added tracing and cost dashboards to an AI compliance platform.",
  },
  {
    role: "Machine Learning Research Assistant",
    org: "NYU Abu Dhabi",
    dates: "Aug to Dec 2025",
    summary:
      "Built an NLP pipeline that pulls residence data from thousands of Wikipedia pages, then cut its run time by 67%.",
  },
];

export const SKILLS = [
  {
    label: "Languages",
    items: "Python, JavaScript, TypeScript, Java, C, C++, SQL",
  },
  {
    label: "AI and data",
    items: "PyTorch, FAISS, pgvector, Spark, PostgreSQL",
  },
  {
    label: "Building and running",
    items: "React, Next.js, Node.js, FastAPI, Docker, Grafana",
  },
];
