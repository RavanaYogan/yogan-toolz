import Link from "next/link";

import { absoluteUrl, howTo, jsonLd, relatedTools, searchDescription } from "@/lib/seo";
import { HOSTED, RETENTION_MINUTES, SITE_NAME } from "@/lib/site";
import { DOMAIN_META, DOWNLOADER_SLUGS } from "@/lib/tools";
import type { Tool } from "@/lib/tools";

const FILE_NOUNS: Record<Tool["domain"], string> = {
  pdf: "PDF",
  image: "image",
  video: "video",
  audio: "audio file",
  files: "files",
  social: "post",
};

/** What a downloader's link points at, where it is not a post. */
const LINK_NOUNS: Record<string, string> = {
  "youtube-download": "video",
  "youtube-mp3": "video",
  "instagram-reels-download": "Reel",
  "instagram-story-download": "story",
};

/**
 * The indexable part of a tool page: how-to steps, FAQ, related tools and
 * structured data. Rendered on the server under the interactive tool.
 */
export default function ToolSeo({ tool }: { tool: Tool }) {
  const task = howTo(tool);
  const hub = DOMAIN_META[tool.domain];
  const fileNoun = FILE_NOUNS[tool.domain];
  const related = relatedTools(tool);

  const fromLink = DOWNLOADER_SLUGS.has(tool.slug);

  const steps = fromLink
    ? [
        { name: "Paste the link", text: "Copy the share link and paste it into the box." },
        {
          name: "Check the preview",
          text: `The ${LINK_NOUNS[tool.slug] ?? "post"} shows up by itself, so you can see what is in it before saving anything.`,
        },
        { name: "Download the result", text: "The file is checked automatically, then it is ready to download." },
      ]
    : [
        { name: "Upload your file", text: `Choose or drop your ${fileNoun}, or paste it with Ctrl+V.` },
        { name: "Pick your options", text: "Adjust the settings if you need to. Sensible defaults are already selected." },
        { name: "Download the result", text: "The output is checked automatically, then it is ready to download." },
      ];

  const faq = [
    {
      question: `How do I ${task} online?`,
      answer: fromLink
        ? `Open ${tool.title} on ${SITE_NAME}, paste the link, check the preview, then download the file. Only public posts work, and only save content you own or have permission to keep.`
        : `Open ${tool.title} on ${SITE_NAME}, upload your ${fileNoun}, adjust the options if you need to, then download the result. It takes a few seconds and works in any browser.`,
    },
    {
      question: `Is ${tool.title} on ${SITE_NAME} free?`,
      answer: `Yes. ${tool.title} is completely free, with no watermark, no ads and no limit on how often you use it.`,
    },
    {
      question: "Are my files safe?",
      answer: HOSTED
        ? `Yes. Files are private to your account and deleted automatically after ${RETENTION_MINUTES} minutes. They are never shared or analysed.`
        : "Yes. Everything runs on your own computer; your files never leave it.",
    },
    {
      question: "Do I need to install anything?",
      answer: "No. It works in any modern browser on Windows, macOS, Linux, Android and iPhone.",
    },
  ];

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `${tool.title} - ${SITE_NAME}`,
      url: absoluteUrl(`/${tool.slug}`),
      description: searchDescription(tool),
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl("/") },
        { "@type": "ListItem", position: 2, name: hub.title, item: absoluteUrl(hub.href) },
        { "@type": "ListItem", position: 3, name: tool.title, item: absoluteUrl(`/${tool.slug}`) },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((entry) => ({
        "@type": "Question",
        name: entry.question,
        acceptedAnswer: { "@type": "Answer", text: entry.answer },
      })),
    },
  ];

  return (
    <section className="mx-auto w-full max-w-3xl px-6 pb-16" aria-labelledby="how-to">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />

      <h2 id="how-to" className="text-2xl font-semibold tracking-tight">
        How to {task} online
      </h2>
      <ol className="mt-5 grid gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.name} className="glass p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Step {index + 1}</span>
            <p className="mt-2 font-medium">{step.name}</p>
            <p className="mt-1 text-sm text-muted">{step.text}</p>
          </li>
        ))}
      </ol>

      <h2 className="mt-12 text-2xl font-semibold tracking-tight">Frequently asked questions</h2>
      <div className="mt-5 space-y-3">
        {faq.map((entry) => (
          <details key={entry.question} className="glass group p-5">
            <summary className="cursor-pointer list-none font-medium">{entry.question}</summary>
            <p className="mt-2 text-sm leading-relaxed text-muted">{entry.answer}</p>
          </details>
        ))}
      </div>

      {related.length > 0 && (
        <>
          <h2 className="mt-12 text-2xl font-semibold tracking-tight">Related tools</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {related.map((other) => {
              const Icon = other.icon;
              return (
                <li key={other.slug}>
                  <Link href={`/${other.slug}`} className="glass card-lift flex items-center gap-3 p-4">
                    <span className="tile h-10 w-10 shrink-0">
                      <Icon size={34} aria-hidden />
                    </span>
                    <span className="text-sm font-medium">{other.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
