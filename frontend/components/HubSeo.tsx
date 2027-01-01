import { HUB_COPY } from "@/lib/hubCopy";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";
import { DOMAIN_META, toolsInDomain } from "@/lib/tools";
import type { Domain } from "@/lib/tools";

/** Structured data for a hub page: the page as a collection of its tools, its breadcrumb and its questions. */
export default function HubSeo({ domain }: { domain: Domain }) {
  const { href, title, blurb } = DOMAIN_META[domain];
  const tools = toolsInDomain(domain).filter((tool) => tool.available);

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `${title} - ${SITE_NAME}`,
      url: absoluteUrl(href),
      description: blurb,
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: tools.length,
        itemListElement: tools.map((tool, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: tool.title,
          url: absoluteUrl(`/${tool.slug}`),
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl("/") },
        { "@type": "ListItem", position: 2, name: title, item: absoluteUrl(href) },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: HUB_COPY[domain].questions.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];

  return <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structuredData)} />;
}
