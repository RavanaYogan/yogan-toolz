import Link from "next/link";
import { ArrowRight, ArrowUpRight, BadgeCheck, Cpu, Gift, ShieldCheck, Zap } from "lucide-react";

import { DOMAIN_ICONS } from "@/components/HubHeader";
import Wordmark from "@/components/Wordmark";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { HOSTED, INVITE_ONLY, RETENTION_MINUTES, SITE_NAME } from "@/lib/site";
import { DOMAIN_META, LIVE_DOMAINS, PUBLIC_TOOLS, toolsInDomain } from "@/lib/tools";
import type { Domain } from "@/lib/tools";
import type { Tool } from "@/lib/tools";

const POPULAR_SLUGS = [
  "compress-pdf",
  "merge-pdf",
  "split-pdf",
  "pdf-to-jpg",
  "jpg-to-pdf",
  "protect-pdf",
  "remove-background",
  "compress-image",
];

/** What it takes to use a tool here. A self-hosted copy has no accounts. */
const ACCOUNT_NOTE = !HOSTED
  ? "No account needed."
  : INVITE_ONLY
    ? "You need a free account to use the tools, and accounts are by invite for now."
    : "You need a free account to use the tools.";

const PROMISES = [
  { icon: Gift, label: HOSTED ? "Free account, no watermark" : "100% free, no watermark" },
  { icon: ShieldCheck, label: HOSTED ? "Private to your account" : "Your files never leave" },
  { icon: Cpu, label: "Real libraries, not a wrapper" },
  { icon: Zap, label: "Output checked before you get it" },
];

const FAQ = [
  {
    question: `Is ${SITE_NAME} really free?`,
    answer:
      `Yes. Every tool is free, with no watermark, no ads, no trial and no paid plan. ${ACCOUNT_NOTE} The project is open source under the MIT License.`,
  },
  {
    question: "How do I compress a PDF?",
    answer:
      "Open Compress PDF, upload your file, pick a compression level (low, balanced or maximum) and download the smaller PDF. Text stays sharp and the result is checked before you get it.",
  },
  {
    question: "Can I edit a PDF online for free?",
    answer:
      "Yes. You can rotate pages, add page numbers, add a watermark, crop margins, reorder, delete or extract pages, and protect or unlock a PDF, all free.",
  },
  {
    question: `Is ${SITE_NAME} a free alternative to iLovePDF and Smallpdf?`,
    answer: `Yes. ${SITE_NAME} covers the everyday PDF jobs those services offer (compress, merge, split, convert, protect, unlock) plus image, video and audio tools, without a paid tier.`,
  },
  {
    question: "Are my files safe?",
    answer: HOSTED
      ? `Yes. Every file is tied to your account, no one else can open it, and it is deleted automatically after ${RETENTION_MINUTES} minutes. Files are never shared, sold or analysed.`
      : "Yes. Everything runs on your own computer, so your files never leave it.",
  },
  {
    question: "Does it work on my phone?",
    answer: "Yes. It works in any modern browser on Windows, macOS, Linux, Android and iPhone. Nothing to install.",
  },
];

function pick(slugs: string[]): Tool[] {
  return slugs
    .map((slug) => PUBLIC_TOOLS.find((tool) => tool.slug === slug))
    .filter((tool): tool is Tool => Boolean(tool?.available));
}

function ToolLink({ tool }: { tool: Tool }) {
  const Icon = tool.icon;
  return (
    <Link href={`/${tool.slug}`} className="glass card-lift group flex h-full items-start gap-3.5 p-5">
      <span className="tile h-14 w-14 shrink-0">
        <Icon size={46} aria-hidden />
      </span>
      <span>
        <span className="flex items-center gap-1 font-semibold">
          {tool.title}
          <ArrowUpRight size={14} aria-hidden className="opacity-0 transition-opacity group-hover:opacity-70" />
        </span>
        <span className="mt-1 block text-sm leading-snug text-muted">{tool.description}</span>
      </span>
    </Link>
  );
}

/** One pane per hub. The whole catalog is two clicks from here. */
function HubCard({ domain }: { domain: Domain }) {
  const { href, title, blurb } = DOMAIN_META[domain];
  const Icon = DOMAIN_ICONS[domain];
  const count = toolsInDomain(domain).length;

  return (
    <Link
      href={href}
      className="glass card-lift group relative flex h-full flex-col overflow-hidden p-6"
    >
      <span className="tile relative z-10 h-14 w-14">
        <Icon size={40} aria-hidden />
      </span>

      <h3 className="relative z-10 mt-6 flex items-center gap-1.5 text-lg font-semibold tracking-tight">
        {title}
        <ArrowUpRight
          size={16}
          aria-hidden
          className="-translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-70"
        />
      </h3>
      <p className="relative z-10 mt-1.5 text-sm leading-relaxed text-foreground/72">
        {blurb}
      </p>
      <p className="relative z-10 mt-4 text-xs font-medium uppercase tracking-[0.14em] text-faint">
        {count} {count === 1 ? "tool" : "tools"}
      </p>
    </Link>
  );
}

export default function Home() {
  const available = PUBLIC_TOOLS.filter((tool) => tool.available);
  const popular = pick(POPULAR_SLUGS);

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      alternateName: ["Yogan Toolz", "Yogan Tools", "YOGAN Toolz PDF Tools"],
      url: absoluteUrl("/"),
      sameAs: ["https://github.com/RavanaYogan/yogan-toolz"],
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: absoluteUrl("/"),
      logo: absoluteUrl("/brand/yogan-toolz-mark.png"),
      sameAs: ["https://github.com/RavanaYogan/yogan-toolz"],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: SITE_NAME,
      url: absoluteUrl("/"),
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: available.map((tool) => tool.title),
      author: { "@type": "Person", name: "Ravana Yogan", url: "https://github.com/RavanaYogan" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((entry) => ({
        "@type": "Question",
        name: entry.question,
        acceptedAnswer: { "@type": "Answer", text: entry.answer },
      })),
    },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl px-6 pb-20 pt-16 sm:pt-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />

      <section className="rise text-center">
        <div className="mb-8 flex justify-center" role="img" aria-label={`${SITE_NAME} logo`}>
          <Wordmark size="hero" />
        </div>
        <span className="glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          {available.length} free tools, all working end-to-end
        </span>

        <h1 className="mt-7 text-5xl font-bold leading-[1.05] tracking-tight sm:text-7xl">
          Free PDF tools online
          <br />
          <span className="hand scribble mt-2 inline-block text-6xl text-accent sm:text-8xl">
            compress, merge, edit
          </span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-balance text-lg leading-relaxed text-muted">
          Every tool you need to work with PDFs in one place. Compress, merge, split, edit,
          convert, protect and unlock PDF files in a few clicks, plus image, video and audio
          tools. Free, no watermark, no ads.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/compress-pdf" className="btn-liquid inline-flex w-full max-w-xs items-center justify-center gap-2 px-7 py-3.5 font-semibold sm:w-auto">
            Compress PDF
            <ArrowRight size={16} aria-hidden />
          </Link>
          <Link href="/merge-pdf" className="btn-ghost w-full max-w-xs px-6 py-3.5 text-center font-medium sm:w-auto">
            Merge PDF
          </Link>
          <Link href="/pdf" className="btn-ghost w-full max-w-xs px-6 py-3.5 text-center font-medium sm:w-auto">
            All PDF tools
          </Link>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
          {PROMISES.map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="glass flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium text-muted"
            >
              <Icon size={14} className="text-accent-3" aria-hidden />
              {label}
            </span>
          ))}
        </div>
      </section>

      <section className="mt-20" aria-labelledby="popular">
        <h2 id="popular" className="text-center text-3xl font-bold tracking-tight">
          Most <span className="scribble">popular</span> tools
        </h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {popular.map((tool) => (
            <ToolLink key={tool.slug} tool={tool} />
          ))}
        </div>
      </section>

      <section className="mt-20" aria-labelledby="hubs">
        <h2 id="hubs" className="text-center text-3xl font-bold tracking-tight">
          Browse by <span className="scribble">category</span>
        </h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {LIVE_DOMAINS.map((domain, index) => (
            <div
              key={domain}
              className="rise h-full"
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <HubCard domain={domain} />
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20" aria-labelledby="edit-pdf">
        <h2 id="edit-pdf" className="text-center text-3xl font-bold tracking-tight">
          Edit PDF online, <span className="scribble">free</span>
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center leading-relaxed text-muted">
          <Link href="/rotate-pdf" className="text-accent hover:underline">Rotate pages</Link>,{" "}
          <Link href="/page-numbers" className="text-accent hover:underline">number them</Link>,{" "}
          <Link href="/watermark-pdf" className="text-accent hover:underline">stamp a watermark</Link>,{" "}
          <Link href="/crop-pdf" className="text-accent hover:underline">crop margins</Link>,{" "}
          <Link href="/organize-pdf" className="text-accent hover:underline">reorder</Link> or{" "}
          <Link href="/remove-pages" className="text-accent hover:underline">delete pages</Link>. No
          sign-up fee, no watermark on your output.
        </p>
        <div className="mt-6 text-center">
          <Link href="/pdf" className="btn-ghost inline-flex items-center gap-1.5 px-5 py-2.5 font-medium">
            All PDF tools
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </section>

      <section className="mt-20 grid gap-5 md:grid-cols-3" aria-label="Why choose us">
        {[
          {
            icon: Gift,
            title: "Free, for real",
            text: `No trial, no paid tier, no watermark. ${ACCOUNT_NOTE} Open source under the MIT License.`,
          },
          {
            icon: ShieldCheck,
            title: "Private by design",
            text: HOSTED
              ? `Files are tied to your account and deleted after ${RETENTION_MINUTES} minutes. Never shared or analysed.`
              : "Everything runs on your machine. Files never leave it.",
          },
          {
            icon: BadgeCheck,
            title: "Quality checked",
            text: "Every output is reopened and validated before you can download it, so you never get a broken file.",
          },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="glass p-6">
            <Icon size={22} className="text-accent" aria-hidden />
            <h3 className="mt-4 text-lg font-semibold">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto mt-20 max-w-3xl" aria-labelledby="faq">
        <h2 id="faq" className="text-center text-3xl font-bold tracking-tight">
          Frequently asked <span className="scribble">questions</span>
        </h2>
        <div className="mt-8 space-y-3">
          {FAQ.map((entry) => (
            <details key={entry.question} className="glass p-5">
              <summary className="cursor-pointer list-none font-medium">{entry.question}</summary>
              <p className="mt-2 text-sm leading-relaxed text-muted">{entry.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
