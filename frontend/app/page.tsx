import type { Metadata } from "next";

import Questions from "@/components/Questions";
import McpSection from "@/components/home/McpSection";
import Story from "@/components/home/Story";
import ToolDropdowns from "@/components/home/ToolDropdowns";
import { ACCOUNT_NOTE } from "@/lib/homeModes";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { AUTHOR, HOSTED, RETENTION_MINUTES, SITE_NAME } from "@/lib/site";
import { PUBLIC_TOOLS } from "@/lib/tools";

/** The layout has the title and the description. The address is set here, so no other page claims to be the homepage. */
export const metadata: Metadata = { alternates: { canonical: "/" } };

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

export default function Home() {
  const available = PUBLIC_TOOLS.filter((tool) => tool.available);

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
      author: {
        "@type": "Person",
        "@id": AUTHOR.id,
        name: AUTHOR.name,
        alternateName: AUTHOR.alias,
        url: AUTHOR.url,
        sameAs: [AUTHOR.github],
      },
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
    <main className="w-full">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />

      <Story />
      <ToolDropdowns />
      <McpSection />
      <Questions
        title="Before you ask"
        lead="What it costs, where your files go, and what it runs on."
        questions={FAQ}
      />
    </main>
  );
}
