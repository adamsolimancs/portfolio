"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import EmailReveal from "@/components/EmailReveal";
import MusicPanel from "@/components/home/MusicPanel";
import { musicQuery } from "@/components/home/music-query";
import { preloadSpotify } from "@/components/home/SpotifyPlayer";
import { PointCloud } from "@/components/home/PointCloud";
import type { ShapeName } from "@/components/home/point-shapes";
import { preloadGame } from "@/game/download";
import { EXPERIENCE, PROFILE, PROJECTS, SKILLS } from "@/lib/profile";
import { cn } from "@/lib/utils";

const CAPTIONS: Record<Exclude<ShapeName, "music">, string> = {
  nyu: "I graduated from NYU in December 2026 with a B.A. in Computer Science with a Math minor. I graduated with honors, completed 2 semesters of research, and studied abroad in Abu Dhabi in 2025.",
  ai: "Most recently, I’ve been building Relay at NYU’s Agentic Learning AI Lab so researchers can share context.",
  work: "View the projects below:",
  ball: "I love playing and watching basketball. I’ve been a Knicks fan all my life and watch nearly every game. Play this basketball game I made:",
  lang: "I think languages are pretty cool and I’m learning Spanish and Arabic (Egyptian dialect) right now.",
};

const LINK = "underline-offset-4 hover:underline";
const FOCUS =
  "rounded-md focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-home-accent";

const Portfolio = () => {
  const router = useRouter();
  const [shape, setShape] = useState<ShapeName>("nyu");
  const [highlight, setHighlight] = useState<number | null>(null);
  const [emailShown, setEmailShown] = useState(false);

  // Look the song up once the page has loaded, so the music panel opens without a wait.
  const queryClient = useQueryClient();
  useEffect(() => {
    const prefetch = () => void queryClient.prefetchQuery(musicQuery);
    if (document.readyState === "complete") {
      prefetch();
      return;
    }
    window.addEventListener("load", prefetch, { once: true });
    return () => window.removeEventListener("load", prefetch);
  }, [queryClient]);

  // Whoever opens this tab is likely to play, and the arena is a big download.
  useEffect(() => {
    if (shape === "ball") preloadGame();
  }, [shape]);

  const showEmail = () => {
    setEmailShown(true);
    document.getElementById("say-hi")?.scrollIntoView({ block: "end" });
  };

  // Punctuation stays inside the nowrap span so it never starts a new line.
  const word = (name: ShapeName, label: string, punctuation = "") => (
    <span className="whitespace-nowrap">
      <button
        type="button"
        aria-pressed={shape === name}
        onClick={() => setShape(name)}
        onPointerEnter={name === "music" ? preloadSpotify : undefined}
        onFocus={name === "music" ? preloadSpotify : undefined}
        className={cn(
          "inline underline decoration-[2px] underline-offset-[5px] transition-colors lg:decoration-[3px] lg:underline-offset-[7px]",
          FOCUS,
          shape === name
            ? "text-home-accent decoration-current"
            : "decoration-home-ink/35 hover:decoration-current",
        )}
      >
        {label}
      </button>
      {punctuation}
    </span>
  );

  const showProject = (index: number) => {
    setShape("work");
    setHighlight(index);
  };

  return (
    <div className="min-h-screen bg-home-sky font-home text-home-ink">
      <div className="relative mx-auto flex min-h-dvh max-w-[1440px] flex-col px-5 pb-7 pt-3.5 lg:px-12 lg:pb-8 lg:pt-6">
        <PointCloud
          shape={shape}
          blocks={PROJECTS.length}
          highlight={highlight}
          onBallClick={() => router.push("/basketball")}
          className="absolute inset-x-0 top-0 h-[390px] w-full cursor-grab touch-pan-y active:cursor-grabbing sm:h-[480px] lg:h-full"
        />

        <header className="pointer-events-none relative flex items-center gap-3 text-[15px] sm:gap-4 lg:gap-7 lg:text-[17px] [&>*]:pointer-events-auto">
          <div className="mr-auto flex items-center gap-2 sm:gap-3">
            <img
              src="/headshot-small.jpg"
              alt=""
              width={46}
              height={46}
              className="h-[34px] w-[34px] shrink-0 rounded-full object-cover object-[50%_34%] max-[379px]:hidden sm:h-[38px] sm:w-[38px] lg:h-[46px] lg:w-[46px]"
            />
            <span className="whitespace-nowrap font-semibold lg:text-[19px]">Adam Soliman</span>
          </div>
          <a href={PROFILE.github} target="_blank" rel="noopener noreferrer" className={cn("hidden sm:block", LINK, FOCUS)}>
            GitHub
          </a>
          <button type="button" onClick={showEmail} className={cn("hidden sm:block", LINK, FOCUS)}>
            Email
          </button>
          <a href={PROFILE.resume} target="_blank" rel="noopener noreferrer" className={cn("max-[339px]:hidden", LINK, FOCUS)}>
            Resume
          </a>
          <Link
            href="/services"
            className={cn(
              "whitespace-nowrap rounded-full bg-white px-3 py-2 sm:px-3.5 font-medium transition-colors hover:bg-home-ink hover:text-white lg:px-[18px] lg:py-[9px]",
              FOCUS,
              "rounded-full",
            )}
          >
            Web services
          </Link>
        </header>

        <main className="pointer-events-none relative flex flex-col justify-center pb-6 pt-[318px] sm:pt-[400px] lg:flex-1 lg:py-8 [&>*]:pointer-events-auto">
          <h1 className="text-[27px] font-medium leading-[1.32] tracking-[-0.025em] sm:text-[34px] lg:max-w-[50%] lg:text-[clamp(30px,2.95vw,42px)] lg:leading-[1.24]">
            Hi, I’m Adam. I&nbsp;recently graduated from {word("nyu", "NYU", ",")} and I’m joining
            JPMorganChase as a software engineer. I&nbsp;work on {word("ai", "AI agents", ",")} build{" "}
            {word("work", "my own projects", ",")} and like {word("ball", "basketball", ",")}{" "}
            {word("music", "music")} and {word("lang", "languages", ".")}
          </h1>
          <div
            aria-live="polite"
            className="mt-4 max-w-[34em] text-[17px] leading-normal lg:mt-6 lg:min-h-[15rem] lg:max-w-[min(32em,46%)] lg:text-[18px]"
          >
            {shape === "music" ? <MusicPanel /> : <p>{CAPTIONS[shape]}</p>}
            {shape === "ball" && (
              <div className="mt-7 flex justify-center">
                <Link
                  href="/basketball"
                  className={cn(
                    "play-dribble relative inline-flex min-h-16 items-center gap-3.5 bg-garden-orange px-12 text-[23px] font-semibold text-home-ink transition-colors hover:bg-home-ink hover:text-white",
                    FOCUS,
                    "rounded-full",
                  )}
                >
                  <Play aria-hidden="true" className="h-6 w-6 fill-current" />
                  Play
                </Link>
              </div>
            )}
          </div>
        </main>

        <section aria-labelledby="projects" className="pointer-events-none relative">
          <h2 id="projects" className="sr-only">
            Projects
          </h2>
          <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-6">
            {PROJECTS.map((project, index) => {
              const content = (
                <>
                  <span
                    className={cn(
                      "block font-semibold",
                      project.url &&
                        "underline decoration-2 underline-offset-4 group-hover:text-home-accent",
                    )}
                  >
                    {project.title}
                  </span>
                  <span className="mt-1 block text-[15.5px] leading-[1.35]">{project.summary}</span>
                </>
              );

              return (
                <li
                  key={project.title}
                  className="pointer-events-auto"
                  onPointerEnter={(event) => event.pointerType === "mouse" && showProject(index)}
                  onPointerLeave={() => setHighlight(null)}
                  onFocus={() => showProject(index)}
                  onBlur={() => setHighlight(null)}
                >
                  {project.url ? (
                    <a href={project.url} target="_blank" rel="noopener noreferrer" className={cn("group block", FOCUS)}>
                      {content}
                    </a>
                  ) : (
                    content
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section aria-labelledby="experience" className="bg-white">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-16 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:px-12 lg:py-24">
          <div>
            <h2 id="experience" className="text-[32px] font-semibold leading-tight tracking-[-0.025em] lg:text-[40px]">
              Experience
            </h2>
            <a
              href={PROFILE.resume}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "mt-5 inline-block bg-home-ink px-5 py-2.5 font-medium text-white transition-colors hover:bg-home-accent-strong",
                FOCUS,
                "rounded-full",
              )}
            >
              View my resume
            </a>
            <dl className="mt-10 space-y-5">
              {SKILLS.map((skill) => (
                <div key={skill.label}>
                  <dt className="font-semibold">{skill.label}</dt>
                  <dd className="max-w-[26em] leading-normal">{skill.items}</dd>
                </div>
              ))}
            </dl>
          </div>

          <ol className="space-y-8">
            {EXPERIENCE.map((job) => (
              <li key={job.org} className="sm:grid sm:grid-cols-[1fr_9.5rem] sm:gap-x-8">
                <div>
                  <h3 className="text-[19px] font-semibold leading-snug">{job.org}</h3>
                  <p className="leading-snug">{job.role}</p>
                </div>
                <p className="text-[15.5px] sm:mt-0.5 sm:text-right">{job.dates}</p>
                {job.summary && <p className="mt-2 max-w-[36em] leading-normal">{job.summary}</p>}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer id="say-hi" className="mx-auto max-w-[1440px] px-5 py-14 lg:px-12 lg:py-20">
        <h2 className="text-[32px] font-semibold leading-tight tracking-[-0.025em] lg:text-[40px]">Say hi</h2>
        <EmailReveal
          revealed={emailShown}
          onReveal={() => setEmailShown(true)}
          className={cn(
            "mt-3 inline-block text-[21px] font-medium underline decoration-2 underline-offset-[6px] hover:decoration-home-accent lg:text-[28px]",
            FOCUS,
          )}
        />
        <ul className="mt-6 flex flex-wrap gap-x-7 gap-y-2">
          <li><a href={PROFILE.github} target="_blank" rel="noopener noreferrer" className={cn("underline underline-offset-4", FOCUS)}>GitHub</a></li>
          <li><a href={PROFILE.linkedin} target="_blank" rel="noopener noreferrer" className={cn("underline underline-offset-4", FOCUS)}>LinkedIn</a></li>
          <li><a href={PROFILE.resume} target="_blank" rel="noopener noreferrer" className={cn("underline underline-offset-4", FOCUS)}>Resume</a></li>
        </ul>
      </footer>
    </div>
  );
};

export default Portfolio;
