import { Link } from "react-router-dom";
import { Heart, Mail } from "lucide-react";

// Brand icons (lucide no longer ships them)
const Github = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
  </svg>
);
const Linkedin = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
  </svg>
);
import Logo from "../ui/Logo";

const groups = [
  {
    title: "Explore",
    links: [
      { to: "/exams", label: "All exams" },
      { to: "/pyq", label: "PYQ Papers" },
      { to: "/practice", label: "Topic-wise practice" },
      { to: "/daily-quiz", label: "Daily Quiz" },
    ],
  },
  {
    title: "OdiPrep",
    links: [
      { to: "/about", label: "About us" },
      { to: "/contact", label: "Contact" },
      { to: "/privacy", label: "Privacy & terms" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-7 px-5 py-8 md:px-16">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="flex max-w-[400px] flex-col gap-3">
            <Logo />
            <p className="text-[13px] text-muted">Built for Odisha’s aspirants. Free by choice.</p>
            <p className="text-[11px] text-muted">
              Independent practice platform. Not affiliated with any government recruitment board.
            </p>
          </div>
          <div className="flex gap-14 text-xs">
            {groups.map((g) => (
              <div key={g.title} className="flex flex-col gap-3">
                <p className="font-extrabold text-ink">{g.title}</p>
                {g.links.map((l) => (
                  <Link key={l.to} to={l.to} className="text-muted hover:text-brand">
                    {l.label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="h-px bg-line" />
        <div className="flex flex-col gap-3 text-[11px] text-muted md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} OdiPrep. Made for your next opportunity.</p>
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-1">
              Built with <Heart className="size-3 fill-danger text-danger" aria-label="love" /> in Odisha by{" "}
              <a href="https://github.com/ankit7847" target="_blank" rel="noreferrer" className="font-bold text-ink hover:text-brand">
                Ankit Rathore
              </a>
            </p>
            <span className="flex items-center gap-2">
              <a href="https://github.com/ankit7847" target="_blank" rel="noreferrer" aria-label="Ankit Rathore on GitHub" className="rounded-md p-1 hover:bg-canvas hover:text-brand">
                <Github className="size-4" />
              </a>
              <a href="https://www.linkedin.com/in/ankit-rathore-/" target="_blank" rel="noreferrer" aria-label="Ankit Rathore on LinkedIn" className="rounded-md p-1 hover:bg-canvas hover:text-brand">
                <Linkedin className="size-4" />
              </a>
              <a href="mailto:ankitrathore7847@gmail.com" aria-label="Email Ankit Rathore" className="rounded-md p-1 hover:bg-canvas hover:text-brand">
                <Mail className="size-4" />
              </a>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
