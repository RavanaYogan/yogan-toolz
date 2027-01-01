import Link from "next/link";

import Questions from "@/components/Questions";
import { absoluteUrl, howTo, jsonLd, relatedTools, searchDescription } from "@/lib/seo";
import { HOSTED, RETENTION_MINUTES, SITE_NAME } from "@/lib/site";
import { TOOL_FAQ } from "@/lib/toolFaq";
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

/** Tools that do not end in a file to download tell their own steps and their own answer about files. */
const OWN_STORY: Record<string, { steps: { name: string; text: string }[]; how: string; safe: string }> = {
  "pdf-reader": {
    steps: [
      { name: "Open your PDF", text: "Choose or drop your PDF, or paste it with Ctrl+V." },
      { name: "Read and zoom", text: "Scroll through the pages, jump to a page number or make the text larger." },
      { name: "Close the tab", text: "Nothing is stored. The file stays where it was on your device." },
    ],
    how: "Open PDF Reader, choose your file and read it on the page. You can jump to a page and zoom in.",
    safe: "Yes. The PDF opens inside your browser and is never uploaded.",
  },
  "share-pdf": {
    steps: [
      { name: "Upload your file", text: "Choose or drop one PDF of up to 25 MB." },
      { name: "Create the link", text: "Press one button. The link opens the PDF without an account." },
      { name: "Send the link", text: "It works for 24 hours, then the PDF is deleted. You can switch it off earlier." },
    ],
    how: "Open Share PDF, upload your PDF, create the link and send it. It works for 24 hours.",
    safe: "Only people who have the link can open the PDF, without signing in. After 24 hours it is deleted, and you can switch the link off earlier.",
  },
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

  const own = OWN_STORY[tool.slug];

  const steps = own?.steps ?? (fromLink
    ? [
        { name: "Paste the link", text: "Copy the share link and paste it into the box." },
        {
          name: "Check the preview",
          text: `The ${LINK_NOUNS[tool.slug] ?? "post"} shows up by itself, so you can see what is in it before saving anything.`,
        },
        { name: "Download the result", text: "The file is checked automatically, then it is ready to download." },
      ]
    : [
        {
          name: fileNoun === "files" ? "Add your files" : "Upload your file",
          text: `Choose or drop your ${fileNoun}, or paste ${fileNoun === "files" ? "them" : "it"} with Ctrl+V.`,
        },
        { name: "Pick your options", text: "Adjust the settings if you need to. Sensible defaults are already selected." },
        { name: "Download the result", text: "The output is checked automatically, then it is ready to download." },
      ]);

  const faq = [
    ...(TOOL_FAQ[tool.slug] ?? []),
    {
      question: `How do I ${task} online?`,
      answer: own?.how ?? (fromLink
        ? `Open ${tool.title} on ${SITE_NAME}, paste the link, check the preview, then download the file. Only public posts work, and only save content you own or have permission to keep.`
        : `Open ${tool.title} on ${SITE_NAME}, upload your ${fileNoun}, adjust the options if you need to, then download the result. It takes a few seconds and works in any browser.`),
    },
    {
      question: `Is ${tool.title} on ${SITE_NAME} free?`,
      answer: `Yes. ${tool.title} is completely free, with no watermark, no ads and no limit on how often you use it.`,
    },
    {
      question: "Are my files safe?",
      answer: own?.safe ?? (HOSTED
        ? `Yes. Files are private to your account and deleted automatically after ${RETENTION_MINUTES} minutes. They are never shared or analysed.`
        : "Yes. Everything runs on your own computer; your files never leave it."),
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
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />

      <section className="band band-paper">
        <div className="wrap">
          <h2>How to {task} online</h2>
          <ol className="steps">
            {steps.map((step, index) => (
              <li key={step.name}>
                <b aria-hidden>{index + 1}</b>
                <h3>{step.name}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <Questions
        title="Common questions"
        lead={`About ${tool.title}, your files and what it costs.`}
        questions={faq}
        paper={false}
      />

      {related.length > 0 && (
        <section className="band band-paper">
          <div className="wrap">
            <h2>Related tools</h2>
            <ul className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((other) => {
                const Icon = other.icon;
                return (
                  <li key={other.slug}>
                    <Link href={`/${other.slug}`} className="glass card-lift flex h-full items-start gap-4 p-5">
                      <span className="tile h-12 w-12 shrink-0">
                        <Icon size={38} aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{other.title}</span>
                        <span className="mt-1 block text-sm leading-relaxed text-muted">{other.description}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
