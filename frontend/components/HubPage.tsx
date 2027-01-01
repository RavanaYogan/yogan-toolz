import { HUB_DOODLES } from "@/components/Doodles";
import HubSeo from "@/components/HubSeo";
import Mast from "@/components/Mast";
import Questions from "@/components/Questions";
import ToolGrid from "@/components/ToolGrid";
import { HUB_COPY } from "@/lib/hubCopy";
import { HOSTED } from "@/lib/site";
import { DOMAIN_META, toolsInDomain } from "@/lib/tools";
import type { Domain } from "@/lib/tools";

/** One kind of file and every tool for it. */
export default function HubPage({ domain }: { domain: Domain }) {
  const { title, blurb } = DOMAIN_META[domain];
  const { heading, lead, questions } = HUB_COPY[domain];
  const count = toolsInDomain(domain).length;

  return (
    <main data-domain={domain} className="w-full">
      <Mast title={title} crumbs={[{ label: "Home", href: "/" }]} icon={HUB_DOODLES[domain]}>
        <p>{blurb}</p>
        <p className="mast-note">
          {count} {count === 1 ? "tool" : "tools"}, {HOSTED ? "free and private to your account" : "all running on this machine"}
        </p>
      </Mast>
      <div className="wrap pb-20">
        <ToolGrid domain={domain} />
      </div>
      <Questions title={heading} lead={lead} questions={questions} />
      <HubSeo domain={domain} />
    </main>
  );
}
