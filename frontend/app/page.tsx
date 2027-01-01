import FileFinder from "@/components/home/FileFinder";
import Story from "@/components/home/Story";
import ToolDropdowns from "@/components/home/ToolDropdowns";
import { brandFont } from "@/lib/brand-font";
import { headlineFont, readingFont } from "@/lib/home-font";
import { ACCOUNT_NOTE } from "@/lib/homeModes";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { HOSTED, RETENTION_MINUTES, SITE_NAME } from "@/lib/site";
import { PUBLIC_TOOLS } from "@/lib/tools";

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
    <main
      className="w-full"
      style={
        {
          "--hs-head": headlineFont.style.fontFamily,
          "--hs-body": readingFont.style.fontFamily,
          "--hs-brand": brandFont.style.fontFamily,
        } as React.CSSProperties
      }
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />

      <Story />
      <FileFinder />
      <ToolDropdowns />

      <section className="hs-band hs-faq" aria-labelledby="faq">
        <div className="hs-wrap">
          <h2 id="faq">Before you ask</h2>
          <div>
            {FAQ.map((entry, index) => (
              <details key={entry.question} open={index === 0}>
                <summary>{entry.question}</summary>
                <p>{entry.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <div className="hs-sign" aria-hidden>
        <div className="hs-wrap">{SITE_NAME}</div>
      </div>
    </main>
  );
}
