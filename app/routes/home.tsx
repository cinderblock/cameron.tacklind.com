import { useEffect, useRef, useState } from "react";
import type { MetaFunction } from "react-router";
import {
  Github,
  Linkedin,
  Mail,
  Facebook,
  Trophy,
  Instagram,
  ChevronDown,
  ArrowUpRight,
  X,
} from "lucide-react";
import { ActivityHeatmap } from "../components/ActivityHeatmap";

export const meta: MetaFunction = () => {
  const description =
    "Complete AI Stack Roboticist in the San Francisco Bay Area. From BLDC to LLMs, from robots to reason.";
  return [
    { title: "Cameron Tacklind - Complete AI Stack Roboticist" },
    { name: "description", content: description },
    { name: "author", content: "Cameron Tacklind" },
    { property: "og:type", content: "website" },
    { property: "og:title", content: "Cameron Tacklind - Complete AI Stack Roboticist" },
    { property: "og:description", content: description },
    { property: "og:url", content: "https://cameron.tacklind.com" },
    { name: "twitter:card", content: "summary" },
    { name: "twitter:title", content: "Cameron Tacklind - Complete AI Stack Roboticist" },
    { name: "twitter:description", content: description },
  ];
};

const SPOTS = [
  { baseX: 25, baseY: 0 },
  { baseX: 75, baseY: 15 },
  { baseX: 50, baseY: 85 },
];

const ALPHA = 0.002;
const BETA = 0.0004;
const DAMPING = 0.96;

function useGradientMouse() {
  useEffect(() => {
    let mouseX = 50;
    let mouseY = 50;
    const state = SPOTS.map((s) => ({
      x: s.baseX,
      y: s.baseY,
      vx: 0,
      vy: 0,
    }));
    let frameId: number;

    const onMouseMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth) * 100;
      mouseY = (e.clientY / window.innerHeight) * 100;
    };

    const animate = () => {
      const style = document.documentElement.style;

      for (let i = 0; i < SPOTS.length; i++) {
        const { baseX, baseY } = SPOTS[i];
        const s = state[i];

        const dx = baseX - mouseX;
        const dy = baseY - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const force = 600 / (dist + 8);
        const targetX = baseX + (dx / (dist + 1)) * force;
        const targetY = baseY + (dy / (dist + 1)) * force;

        s.vx *= DAMPING;
        s.vy *= DAMPING;

        const predX = s.x + s.vx;
        const predY = s.y + s.vy;

        const resX = targetX - predX;
        const resY = targetY - predY;
        s.x = predX + ALPHA * resX;
        s.y = predY + ALPHA * resY;
        s.vx += BETA * resX;
        s.vy += BETA * resY;

        style.setProperty(`--gx${i + 1}`, `${s.x}%`);
        style.setProperty(`--gy${i + 1}`, `${s.y}%`);
      }

      frameId = requestAnimationFrame(animate);
    };

    window.addEventListener("mousemove", onMouseMove);
    frameId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      cancelAnimationFrame(frameId);
    };
  }, []);
}

type TaglineKey = "complete" | "ai" | "stack" | "roboticist";

const TAGLINE_WORDS: { key: TaglineKey; label: string }[] = [
  { key: "complete", label: "Complete" },
  { key: "ai", label: "AI" },
  { key: "stack", label: "Stack" },
  { key: "roboticist", label: "Roboticist" },
];

function TaglineDetailContent({ word }: { word: TaglineKey }) {
  switch (word) {
    case "complete":
      return (
        <dl className="tagline-grid">
          <div className="tagline-row">
            <dt className="tagline-label">Artist</dt>
            <dd className="tagline-value">
              <a href="https://www.foldhaus.com/radialumia" target="_blank" rel="noopener noreferrer">RadiaLumia</a>,{" "}
              <a href="https://www.indiegogo.com/projects/opus-burning-man-2019" target="_blank" rel="noopener noreferrer">OPUS</a>,{" "}
              <a href="https://www.indiegogo.com/projects/incenter-burning-man-2022" target="_blank" rel="noopener noreferrer">INCENTER</a>,{" "}
              <a href="https://www.entheosrising.org/empyrean-gate-art-installation" target="_blank" rel="noopener noreferrer" style={{ whiteSpace: "nowrap" }}>The Empyrean Gate</a>,{" "}
              <a href="https://www.instagram.com/p/DIAP3VMyT63/" target="_blank" rel="noopener noreferrer" style={{ whiteSpace: "nowrap" }}>Out The Other</a>
            </dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Maker</dt>
            <dd className="tagline-value">3D, PCBs, Metal, Fabric, Wood</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Languages</dt>
            <dd className="tagline-value">
              Français y{" "}
              <a href="https://www.duolingo.com/profile/cinderblock63" target="_blank" rel="noopener noreferrer" style={{ whiteSpace: "nowrap" }}>
                aprendiendo Español
              </a>
            </dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Design</dt>
            <dd className="tagline-value">SolidWorks, Altium, Mathematica</dd>
          </div>
        </dl>
      );
    case "ai":
      return (
        <dl className="tagline-grid">
          <div className="tagline-row">
            <dt className="tagline-label">Tools</dt>
            <dd className="tagline-value">Claude Code, MCP, Codex</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Models</dt>
            <dd className="tagline-value">Claude, GPT, Local</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Agents</dt>
            <dd className="tagline-value">Autonomous, Multi-Agent, Workflows</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Physical</dt>
            <dd className="tagline-value">Robot control, Vision, Embodied</dd>
          </div>
        </dl>
      );
    case "stack":
      return (
        <dl className="tagline-grid">
          <div className="tagline-row">
            <dt className="tagline-label">Hardware</dt>
            <dd className="tagline-value">ARM, ESP, AVR, Buck/Boost, Clocks</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Firmware</dt>
            <dd className="tagline-value">C/C++, Assembly, GCC, Linkers</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Software</dt>
            <dd className="tagline-value">Linux, Cloud, Node.js, TypeScript</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Interfaces</dt>
            <dd className="tagline-value">
              React,{" "}
              <a href="https://www.npmjs.com/package/react-smoothie" target="_blank" rel="noopener noreferrer">
                Realtime Charts
              </a>
              , Electron
            </dd>
          </div>
        </dl>
      );
    case "roboticist":
      return (
        <dl className="tagline-grid">
          <div className="tagline-row">
            <dt className="tagline-label">Control</dt>
            <dd className="tagline-value">BLDC, Kalman, Kane, Full State</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label">Domains</dt>
            <dd className="tagline-value">Medical, Wearable, Personal, Commercial, Home, Whimsy, Art</dd>
          </div>
          <div className="tagline-row">
            <dt className="tagline-label first-logo-label">
              <a href="https://www.firstinspires.org/" target="_blank" rel="noopener noreferrer" aria-label="FIRST Robotics">
                <img src="/first-logo.png" alt="FIRST" className="first-logo first-logo-light" loading="lazy" />
                <img src="/first-logo-dark.png" alt="FIRST" className="first-logo first-logo-dark" loading="lazy" />
              </a>
            </dt>
            <dd className="tagline-value">
              <ul className="first-roles">
                <li>
                  <strong>Alum</strong> — Team 8 ·{" "}
                  <a href="https://www.thebluealliance.com/team/8/2006" target="_blank" rel="noopener noreferrer" className="award-link">
                    <Trophy size={13} aria-hidden="true" />
                    2006 Regional Winner
                  </a>
                </li>
                <li>
                  <strong>Mentor</strong> — Bloomhouse teams
                </li>
                <li>
                  <strong>Volunteer</strong> — Since 2015 ·{" "}
                  <a href="https://www.thebluealliance.com/event/2023casj#awards" target="_blank" rel="noopener noreferrer" className="award-link">
                    <Trophy size={13} aria-hidden="true" />
                    2023 Volunteer of the Year
                  </a>
                </li>
              </ul>
            </dd>
          </div>
        </dl>
      );
  }
}

function TaglineExplorer() {
  const [pinnedWord, setPinnedWord] = useState<TaglineKey | null>(null);
  const [hoveredWord, setHoveredWord] = useState<TaglineKey | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<TaglineKey, HTMLButtonElement | null>>({
    complete: null,
    ai: null,
    stack: null,
    roboticist: null,
  });
  const closeTimerRef = useRef<number | null>(null);
  const switchTimerRef = useRef<number | null>(null);

  const activeWord = pinnedWord ?? hoveredWord;

  const clearTimers = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
      switchTimerRef.current = null;
    }
  };

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        clearTimers();
        setPinnedWord(null);
        setHoveredWord(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearTimers();
        setPinnedWord(null);
        setHoveredWord(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimers();
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handleWordPointerEnter = (word: TaglineKey, e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || pinnedWord !== null) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
      switchTimerRef.current = null;
    }
    if (hoveredWord === null) {
      setHoveredWord(word);
    } else if (hoveredWord !== word) {
      switchTimerRef.current = window.setTimeout(() => {
        setHoveredWord(word);
        switchTimerRef.current = null;
      }, 100);
    }
  };

  const handleWordPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
      switchTimerRef.current = null;
    }
  };

  const handleContainerPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleContainerPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || pinnedWord !== null) return;
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredWord(null);
      closeTimerRef.current = null;
    }, 220);
  };

  const handleWordClick = (word: TaglineKey) => {
    clearTimers();
    setPinnedWord((prev) => (prev === word ? null : word));
    setHoveredWord(null);
  };

  const handleWordKeyDown = (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const nextIndex = (index + (e.key === "ArrowRight" ? 1 : -1) + TAGLINE_WORDS.length) % TAGLINE_WORDS.length;
      const nextWord = TAGLINE_WORDS[nextIndex].key;
      buttonRefs.current[nextWord]?.focus();
      setPinnedWord(nextWord);
      setHoveredWord(null);
    }
  };

  return (
    <div
      ref={containerRef}
      className="tagline-explorer"
      onPointerEnter={handleContainerPointerEnter}
      onPointerLeave={handleContainerPointerLeave}
    >
      <div className="tagline" role="group" aria-label="Complete AI Stack Roboticist">
        {TAGLINE_WORDS.map(({ key, label }, index) => {
          const isActive = activeWord === key;
          return (
            <button
              key={key}
              ref={(el) => {
                buttonRefs.current[key] = el;
              }}
              type="button"
              className={`tagline-word${isActive ? " is-active" : ""}`}
              aria-expanded={isActive}
              aria-controls="tagline-detail-panel"
              onClick={() => handleWordClick(key)}
              onPointerEnter={(e) => handleWordPointerEnter(key, e)}
              onPointerLeave={handleWordPointerLeave}
              onKeyDown={(e) => handleWordKeyDown(index, e)}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="tagline-stage">
        {activeWord ? (
          <div
            id="tagline-detail-panel"
            className="tagline-card"
            role="region"
            aria-label={`${TAGLINE_WORDS.find((w) => w.key === activeWord)?.label} details`}
          >
            <TaglineDetailContent word={activeWord} />
            {pinnedWord !== null && (
              <button
                type="button"
                className="tagline-close"
                aria-label="Close details"
                onClick={() => {
                  clearTimers();
                  setPinnedWord(null);
                  setHoveredWord(null);
                }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <p className="tagline-hint">Hover or tap a word to unpack</p>
        )}
      </div>
    </div>
  );
}

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function Home() {
  useGradientMouse();

  return (
    <main className="page">
      <section id="hero" className="snap hero">
        <div className="hero-inner">
          <h1>Cameron Tacklind</h1>
          <p className="intro">from Robots to Reason</p>
          <TaglineExplorer />
        </div>
        <button
          type="button"
          className="scroll-cue"
          aria-label="Scroll to next section"
          onClick={() => scrollToId("ai")}
        >
          <ChevronDown size={28} aria-hidden="true" />
        </button>
      </section>

      <section id="ai" className="snap section section-ai">
        <div className="section-inner ai-inner">
          <header className="section-copy ai-copy">
            <h2>AI</h2>
            <p className="section-lede">
              Physical AI, before it had a name.
            </p>
            <p className="section-body">
              Robots that think. Agents that build. Below, every Claude prompt I've logged.
            </p>
          </header>
          <ActivityHeatmap />
        </div>
      </section>

      <section id="roboticist" className="snap section section-photo-left">
        <div className="section-inner">
          <figure className="section-figure">
            <img
              src="/placeholders/roboticist.svg"
              alt="Placeholder for robotics work — swap in a photo of a robot, motor, or control system."
              loading="lazy"
            />
          </figure>
          <div className="section-copy">
            <h2>Roboticist</h2>
            <p className="section-lede">
              From BLDC motor control to Kalman filters and full-state estimators.
            </p>
            <p className="section-body">
              Medical, wearable, commercial, home, whimsy, and art.
              Real-time control across every domain that moves.
            </p>
            <a
              className="cta"
              href="https://www.npmjs.com/package/react-smoothie"
              target="_blank"
              rel="noopener noreferrer"
            >
              Realtime charts on npm <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section id="artist" className="snap section section-photo-right">
        <div className="section-inner">
          <figure className="section-figure">
            <img
              src="/photos/artist.jpg"
              alt="Large-scale circular LED canopy art installation glowing cyan and blue at night."
              loading="lazy"
            />
          </figure>
          <div className="section-copy">
            <h2>Artist</h2>
            <p className="section-lede">
              Art that lights up the desert.
            </p>
            <p className="section-body">
              RadiaLumia. OPUS. INCENTER. The Empyrean Gate. Out The Other.
              Large-scale interactive sculpture, built with the Foldhaus collective and friends.
            </p>
            <a
              className="cta"
              href="https://www.foldhaus.com/radialumia"
              target="_blank"
              rel="noopener noreferrer"
            >
              RadiaLumia on Foldhaus <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section id="maker" className="snap section section-photo-left">
        <div className="section-inner">
          <figure className="section-figure">
            <img
              src="/photos/maker.jpg"
              alt="Macro photo of a custom ATmega32u4 PCB stacked on a green carrier board with hand-soldered yellow jumper wires."
              loading="lazy"
            />
          </figure>
          <div className="section-copy">
            <h2>Maker</h2>
            <p className="section-lede">
              Built with 3D prints, PCBs, metal, fabric, and wood.
            </p>
            <p className="section-body">
              Hardware on ARM, ESP, and AVR. Firmware in C/C++ and assembly.
              Software in TypeScript, Node, and the cloud. Interfaces in React and Electron.
            </p>
            <a
              className="cta"
              href="https://www.indiegogo.com/projects/opus-burning-man-2019"
              target="_blank"
              rel="noopener noreferrer"
            >
              OPUS on Indiegogo <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section id="first" className="snap section section-photo-right">
        <div className="section-inner">
          <figure className="section-figure portrait">
            <img
              src="/photos/first.jpg"
              alt="Cameron holding the 2023 FIRST Silicon Valley Regional Outstanding Volunteer of the Year trophy, wearing a FIRST Judge shirt and lanyard."
              loading="lazy"
            />
          </figure>
          <div className="section-copy">
            <h2>FIRST</h2>
            <p className="section-lede">
              Team 8 alum. Bloomhouse mentor. 2023 Volunteer of the Year.
            </p>
            <p className="section-body">
              Inspiration and Recognition of Science and Technology —
              ten years of giving back to the community that got me started.
            </p>
            <a
              className="cta"
              href="https://www.thebluealliance.com/event/2023casj#awards"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Trophy size={16} aria-hidden="true" />
              {" "}2023 Volunteer of the Year <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section id="connect" className="snap section section-connect">
        <div className="section-inner connect-inner">
          <figure className="section-figure portrait">
            <img
              src="/photos/portrait.jpg"
              alt="Cameron smiling in a sandstone slot canyon, somewhere in Montana."
              loading="lazy"
            />
          </figure>
          <div className="section-copy">
            <h2>Say hi</h2>
            <p className="section-lede">
              Building something fun? Let's talk.
            </p>
            <p className="section-body">Based in the San Francisco Bay Area.</p>
            <nav className="social-links" aria-label="Social links">
              <a
                href="https://github.com/cinderblock"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub Profile"
              >
                <Github size={24} aria-hidden="true" />
              </a>
              <a
                href="https://linkedin.com/in/camerontacklind"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn Profile"
              >
                <Linkedin size={24} aria-hidden="true" />
              </a>
              <a
                href="https://www.facebook.com/cameron.tacklind/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook Profile"
              >
                <Facebook size={24} aria-hidden="true" />
              </a>
              <a href="mailto:cameron@tacklind.com" aria-label="Email me">
                <Mail size={24} aria-hidden="true" />
              </a>
              <a
                href="https://www.instagram.com/cinderblock63"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Profile"
              >
                <Instagram size={24} aria-hidden="true" />
              </a>
              <a
                href="https://paypal.me/CameronTacklind"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="PayPal"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106zm14.146-14.42a3.35 3.35 0 0 0-.607-.541c-.013.076-.026.175-.041.254-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h-.506l-.24 1.516a.56.56 0 0 0 .554.647h3.882c.46 0 .85-.334.922-.788.06-.26.76-4.852.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471z" />
                </svg>
              </a>
              <a
                href="https://venmo.com/cinderblock"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Venmo"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M3.94 9.04c.18.2.36.36.56.48.28.18.6.28.92.28.52 0 1.04-.22 1.48-.62.36-.32.64-.76.84-1.2.2-.48.32-.96.36-1.44.04-.52-.04-1-.24-1.36a1.52 1.52 0 0 0-1.24-.68c-.48 0-.96.2-1.36.56-.36.32-.64.74-.84 1.2-.2.46-.32.94-.36 1.44-.04.48.02.92.2 1.28zm16.54-7.68C21.44 2.64 22 4.24 22 6.2c0 2.64-1 6.08-2.84 9.24C17.12 18.92 14.56 22 11.92 24H4.6L2 5.12l6.52-.6 1.36 11c1.4-2.44 3.12-6.36 3.12-9.08 0-1.84-.32-3.08-.76-4.04l8.24-1.04z" />
                </svg>
              </a>
            </nav>
          </div>
        </div>
        <footer dangerouslySetInnerHTML={{ __html: "<!-- FDT -->" }} />
      </section>
    </main>
  );
}
