"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  Compass,
  MapPin,
  Sparkles,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const subscribeToYearChanges = () => () => { };
const getCurrentYear = () => new Date().getFullYear();
const getServerYear = () => null;

const steps = [
  {
    number: "01",
    title: "Tell us what moves you",
    description:
      "Share where you want to go, when you’re going, and what a great trip looks like to you.",
  },
  {
    number: "02",
    title: "Make it yours",
    description:
      "Chat through the details. Adjust the pace, places, and budget until it feels just right.",
  },
  {
    number: "03",
    title: "Go make memories",
    description:
      "Your day-by-day plan is ready to revisit whenever the next adventure calls.",
  },
];

const techStack = [
  {
    category: "Frontend",
    technologies: ["Next.js", "React", "Tailwind CSS"],
  },
  {
    category: "Backend",
    technologies: ["Python", "FastAPI", "Uvicorn"],
  },
  {
    category: "AI & research",
    technologies: ["Google ADK", "Gemini", "Tavily"],
  },
  {
    category: "Data & security",
    technologies: ["SQLAlchemy", "Alembic", "SQLite", "JWT"],
  },
];

const YOUTUBE_VIDEO_URL = "https://youtu.be/8V2TW2KkDfc?si=vuqQ_SbXP-K15rkr";

function getYouTubeEmbedUrl(videoUrl) {
  try {
    const url = new URL(videoUrl);
    const hostname = url.hostname.toLowerCase();
    const isYouTubeHost =
      hostname === "youtu.be" ||
      hostname === "youtube.com" ||
      hostname.endsWith(".youtube.com") ||
      hostname === "youtube-nocookie.com" ||
      hostname.endsWith(".youtube-nocookie.com");

    if (!isYouTubeHost) return null;

    const pathParts = url.pathname.split("/").filter(Boolean);
    const videoId =
      hostname === "youtu.be"
        ? pathParts[0]
        : url.searchParams.get("v") ||
          (["embed", "shorts", "live"].includes(pathParts[0])
            ? pathParts[1]
            : null);

    if (!videoId || !/^[\w-]{11}$/.test(videoId)) return null;

    const embedUrl = new URL(
      `https://www.youtube-nocookie.com/embed/${videoId}`,
    );
    const startTime = url.searchParams.get("start");
    if (startTime && /^\d+$/.test(startTime)) {
      embedUrl.searchParams.set("start", startTime);
    }

    return embedUrl.toString();
  } catch {
    return null;
  }
}

export default function LandingPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const youtubeEmbedUrl = getYouTubeEmbedUrl(YOUTUBE_VIDEO_URL);
  const currentYear = useSyncExternalStore(
    subscribeToYearChanges,
    getCurrentYear,
    getServerYear
  );

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("access_token");

    if (!token) return;

    async function verifyUser() {
      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!active) return;
        if (response.ok) {
          setIsAuthenticated(true);
        } else if (response.status === 401) {
          localStorage.removeItem("access_token");
          setIsAuthenticated(false);
        } else if (!response.ok) {
          throw new Error(`Authentication check failed (${response.status}).`);
        }
      } catch (error) {
        console.error("Authentication check failed:", error);
        if (active) setIsAuthenticated(true);
      }
    }

    verifyUser();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="overflow-hidden bg-[#f5f6fa] text-[#20232b]">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Triply home">
          <span className="grid size-10 place-items-center rounded-full bg-[#17191f] text-white">
            <Compass size={21} strokeWidth={1.8} />
          </span>
          <span className="text-xl font-semibold tracking-[-0.06em]">Triply</span>
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-medium text-[#666b76] md:flex">
          <a className="transition hover:text-[#292a31]" href="#how-it-works">How it works</a>
          <a className="transition hover:text-[#292a31]" href="#why-triply">Why Triply</a>
          <a className="transition hover:text-[#292a31]" href="#technology">Tech Stack</a>
          <a className="transition hover:text-[#292a31]" href="#inspiration">Inspiration</a>
        </nav>

        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <Link
              href="/planner"
              className="inline-flex items-center gap-2 rounded-full bg-[#9855e8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8544d4] sm:px-5"
            >
              My Planning <ArrowUpRight size={15} />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden rounded-full px-4 py-2.5 text-sm font-semibold text-[#454650] transition hover:bg-[#f7f7f9] sm:inline-flex"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-[#9855e8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8544d4] sm:px-5"
              >
                Start planning <ArrowUpRight size={15} />
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-10 sm:px-8 sm:pb-24 sm:pt-14 lg:grid-cols-[0.92fr_1.08fr] lg:gap-8 lg:px-12 lg:pb-28 lg:pt-16">
        <div className="relative z-10 max-w-xl">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#e9eaf0] bg-white/70 px-3.5 py-2 text-xs font-semibold tracking-wide text-[#9250df] shadow-sm">
            <Sparkles size={14} className="text-[#9855e8]" />
            A little more wonder. A lot less planning.
          </div>
          <h1 className="text-[clamp(3.4rem,7.6vw,6.6rem)] font-medium leading-[0.91] tracking-[-0.085em] text-[#20232b]">
            Go where
            <br />
            you feel <span className="font-serif font-normal italic text-[#9250df]">alive.</span>
          </h1>
          <p className="mt-7 max-w-md text-base leading-7 text-[#666b76] sm:text-lg sm:leading-8">
            The best trips feel like you. Tell Triply what you love, and let a
            thoughtful AI travel companion shape it into a journey worth
            remembering.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href={isAuthenticated ? "/planner" : "/register"}
              className="inline-flex h-13 items-center gap-3 rounded-full bg-[#9855e8] px-6 text-sm font-semibold text-white shadow-[0_12px_30px_-14px_rgba(152,85,232,0.4)] transition hover:-translate-y-0.5 hover:bg-[#8544d4]"
            >
              {isAuthenticated ? "My Planning" : "Plan your first trip"}{" "}
              <ArrowRight size={16} />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex h-12 items-center gap-2 px-2 text-sm font-semibold text-[#666b76] transition hover:text-[#9855e8]"
            >
              See how it works <ArrowDown size={15} />
            </a>
          </div>
          <div className="mt-10 flex items-center gap-3 text-xs text-[#737784]">
            <div className="flex -space-x-2">
              <span className="grid size-8 place-items-center rounded-full border-2 border-[#f5f6fa] bg-[#f4edff] text-[10px] font-bold text-[#7543bb]">A</span>
              <span className="grid size-8 place-items-center rounded-full border-2 border-[#f5f6fa] bg-[#eadcff] text-[10px] font-bold text-[#7543bb]">M</span>
              <span className="grid size-8 place-items-center rounded-full border-2 border-[#f5f6fa] bg-[#f6f0ff] text-[10px] font-bold text-[#7543bb]">S</span>
            </div>
            <span><strong className="font-semibold text-[#454650]">Made for your kind of trip</strong><br />Not another one-size-fits-all itinerary.</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[650px] lg:ml-auto">
          <div className="absolute -right-7 -top-8 size-36 rounded-full bg-[#eadcff]/60 blur-3xl sm:-right-10 sm:-top-10 sm:size-52" />
          <div className="absolute -bottom-12 -left-7 size-40 rounded-full bg-[#d8c2f4]/75 blur-3xl sm:-left-12 sm:size-56" />
          <div
            className="relative min-h-[430px] overflow-hidden rounded-[2rem] bg-[#f4edff] shadow-[0_35px_80px_-40px_rgba(23,25,31,0.35)] sm:min-h-[550px] sm:rounded-[2.5rem]"
            style={{
              backgroundImage:
                "linear-gradient(180deg, rgba(22,39,31,0.02) 34%, rgba(19,35,28,0.48) 100%), url('https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1500&q=85')",
              backgroundPosition: "center",
              backgroundSize: "cover",
            }}
            role="img"
            aria-label="Mountain lake surrounded by green alpine peaks"
          >
            <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/40 bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#292a31] shadow-lg backdrop-blur-md sm:left-7 sm:top-7">
              <span className="size-2 rounded-full bg-[#9855e8]" />
              Your next favorite place
            </div>

            <div className="absolute bottom-5 left-5 right-5 rounded-3xl border border-white/50 bg-white/90 p-5 shadow-2xl backdrop-blur-xl sm:bottom-7 sm:left-7 sm:right-7 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#737784]">A weekend, well spent</p>
                  <h2 className="mt-1 text-2xl font-semibold tracking-[-0.05em] text-[#292a31] sm:text-3xl">The Swiss Alps</h2>
                </div>
                <span className="rounded-full bg-[#f4edff] px-3 py-1.5 text-xs font-semibold text-[#9250df]">4 days</span>
              </div>
              <div className="mt-5 flex items-center gap-3 border-t border-[#e9eaf0] pt-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[#666b76]">
                  <MapPin size={14} className="text-[#9855e8]" />
                  Zurich <span className="text-[#b3b5bf]">—</span> Lauterbrunnen
                </div>
                <span className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-[#9250df]">
                  <Sparkles size={12} /> Made for you
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="technology"
        className="scroll-mt-8 border-y border-[#e9eaf0] bg-white"
      >
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9250df]">
              Our Tech Stack
            </p>
            <h2 className="mt-4 text-3xl font-medium tracking-[-0.06em] text-[#20232b] sm:text-4xl">
              The technology behind every journey.
            </h2>
            <p className="mt-4 text-sm leading-6 text-[#737784] sm:text-base">
              Triply brings modern web technology, AI, and travel research
              together to make planning feel simple.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {techStack.map((group) => (
              <article
                key={group.category}
                className="rounded-2xl border border-[#e9eaf0] bg-[#f9f8fc] p-5"
              >
                <h3 className="text-sm font-semibold text-[#292a31]">
                  {group.category}
                </h3>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {group.technologies.map((technology) => (
                    <li
                      key={technology}
                      className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#666b76] shadow-sm"
                    >
                      {technology}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="why-triply" className="border-y border-[#e9eaf0] bg-[#f5f6fa]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-3 md:gap-0 lg:px-12">
          <div className="md:border-r md:border-[#e9eaf0] md:px-8 md:first:pl-0">
            <p className="text-sm font-semibold text-[#292a31]">Your pace, your way</p>
            <p className="mt-1.5 text-sm leading-6 text-[#737784]">Slow mornings or sunrise hikes. Build a trip that feels like yours.</p>
          </div>
          <div className="md:border-r md:border-[#e9eaf0] md:px-8">
            <p className="text-sm font-semibold text-[#292a31]">One helpful conversation</p>
            <p className="mt-1.5 text-sm leading-6 text-[#737784]">Refine your plans naturally—no endless tabs or complicated forms.</p>
          </div>
          <div className="md:px-8 md:last:pr-0">
            <p className="text-sm font-semibold text-[#292a31]">Details in one place</p>
            <p className="mt-1.5 text-sm leading-6 text-[#737784]">Keep the itinerary, budget, and travel ideas together as you plan.</p>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28 lg:px-12">
        <div className="grid gap-12 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9250df]">Your trip, taking shape</p>
            <h2 className="mt-4 max-w-md text-4xl font-medium leading-tight tracking-[-0.065em] text-[#20232b] sm:text-5xl">
              From “somewhere” to <span className="font-serif italic text-[#9250df]"> unforgettable.</span>
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-7 text-[#737784]">
              A good itinerary starts with listening. Triply makes planning
              feel less like a chore and more like the beginning of the trip.
            </p>
          </div>
          <div className="divide-y divide-[#e9eaf0]">
            {steps.map((step) => (
              <article key={step.number} className="grid gap-3 py-6 sm:grid-cols-[70px_1fr] sm:gap-6">
                <span className="pt-1 font-serif text-lg italic text-[#9855e8]">{step.number}</span>
                <div>
                  <h3 className="text-lg font-semibold tracking-[-0.03em] text-[#292a31]">{step.title}</h3>
                  <p className="mt-2 max-w-lg text-sm leading-6 text-[#737784]">{step.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>



      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
        <div className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9250df]">
              A quick look
            </p>
            <h2 className="mt-4 max-w-md text-3xl font-medium leading-tight tracking-[-0.06em] text-[#20232b] sm:text-4xl">
              From a travel idea to a plan you’ll love.
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-7 text-[#737784] sm:text-base">
              Tell Triply where you want to go, what you enjoy, and what you
              want to spend. Then shape your day-by-day itinerary in a helpful
              conversation and save it for later.
            </p>
            <Link
              href={isAuthenticated ? "/planner" : "/register"}
              className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-[#9855e8] px-6 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#8544d4]"
            >
              {isAuthenticated ? "My Planning" : "Start planning"}
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="overflow-hidden rounded-[1.75rem] bg-[#17191f] shadow-[0_30px_70px_-40px_rgba(23,25,31,0.5)]">
            {youtubeEmbedUrl ? (
              <iframe
                className="aspect-video w-full"
                src={youtubeEmbedUrl}
                title="Triply video"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            ) : (
              <a
                className="flex aspect-video items-center justify-center px-6 text-center text-sm font-medium text-white underline"
                href={YOUTUBE_VIDEO_URL}
                target="_blank"
                rel="noreferrer"
              >
                Watch the Triply video on YouTube
              </a>
            )}
          </div>
        </div>
      </section>

      <section id="inspiration" className="px-5 pb-20 sm:px-8 sm:pb-28 lg:px-12">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#17191f] px-6 py-12 text-center sm:rounded-[2.5rem] sm:px-12 sm:py-16">
          <div className="absolute -left-16 -top-24 size-64 rounded-full bg-[#9855e8]/20 blur-3xl" />
          <div className="absolute -bottom-28 -right-12 size-72 rounded-full bg-[#7543bb]/25 blur-3xl" />
          <div className="relative mx-auto max-w-2xl">
            <div className="mx-auto grid size-11 place-items-center rounded-full border border-white/20 bg-white/10 text-[#eadcff]">
              <Compass size={20} />
            </div>
            <h2 className="mt-5 text-3xl font-medium tracking-[-0.06em] text-white sm:text-5xl">
              Somewhere wonderful is waiting.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-[#c7c9d2] sm:text-base">
              Bring the daydream. We’ll help with the details.
            </p>
            <Link
              href={isAuthenticated ? "/planner" : "/register"}
              className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-[#9855e8] px-6 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#8544d4]"
            >
              {isAuthenticated ? "My Planning" : "Let’s plan a trip"}{" "}
              <ArrowRight size={16} />
            </Link>
            <p className="mx-auto mt-5 flex w-fit items-center gap-1.5 text-xs text-[#c7c9d2]">
              <Check size={13} /> Free to get started
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#e9eaf0]">
        <div className="mx-auto max-w-7xl px-5 py-6 text-center text-xs text-[#737784] sm:px-8 lg:px-12">
          <p>
            © {currentYear}{" "}
            Triply. All rights reserved.
          </p>
        </div>
      </footer>
    </main>
  );
}
