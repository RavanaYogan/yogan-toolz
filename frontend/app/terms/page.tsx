import Link from "next/link";

import LegalPage from "@/components/LegalPage";
import { pageMetadata } from "@/lib/seo";
import { AUTHOR, CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Terms of Service",
  description:
    `The rules for using ${SITE_NAME}: what you may process, what is not allowed and what the free service does not promise.`,
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="4 December 2026">
      <p>
        By using {SITE_NAME} you agree to these terms. If you do not agree, please do not use
        the service.
      </p>

      <h2>The service</h2>
      <p>
        {SITE_NAME} is free. It is open source under the MIT License; the code is on{" "}
        <a href="https://github.com/RavanaYogan/yogan-toolz">GitHub</a>. Features may change,
        and the service may be paused or discontinued at any time.
      </p>

      <h2>Credits</h2>
      <p>
        {SITE_NAME} is built on{" "}
        <a href="https://github.com/RavanaYogan/yogan-toolz">YOGAN-Toolz</a>, the open-source PDF,
        image and video toolkit by{" "}
        <a href={AUTHOR.url}>
          {AUTHOR.name} ({AUTHOR.alias})
        </a>
        , released under the MIT License.
      </p>
      <p>
        The 3D models on the homepage are used under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, with changes:{" "}
        <a href="https://sketchfab.com/3d-models/scarlet-macaw-in-flight-rigged-bird-ef6095c4e529416a996d3985fb212499">
          Scarlet Macaw in Flight
        </a>{" "}
        by Pigcraft,{" "}
        <a href="https://sketchfab.com/3d-models/3-color-ballpoint-pen-8760a14500c7487d82790f18fe5c5540">
          3-Color Ballpoint Pen
        </a>{" "}
        by marchal0298 and{" "}
        <a href="https://sketchfab.com/3d-models/realistic-magnifying-glass-c601cb15bf794fcc920ddd3b24342dfb">
          Realistic Magnifying Glass
        </a>{" "}
        by rikugo.studio.
      </p>
      <p>
        The scissors are drawn from{" "}
        <a href="https://sketchfab.com/3d-models/scissors-kanchi-142cbb93ca744c93b0de7e080e86b8e9">
          Scissors kanchi
        </a>{" "}
        by Rana 3D Lab, under the{" "}
        <a href="https://sketchfab.com/licenses">Sketchfab Standard licence</a>. That model is not part
        of the MIT License, and you may not take it from this site to republish or share on its own.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You are responsible for keeping your sign-in details safe.</li>
        <li>One person per account. Do not share or sell accounts.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>Do not use {SITE_NAME} to:</p>
      <ul>
        <li>process files you do not have the right to use, or content that is illegal;</li>
        <li>remove protection from documents you are not entitled to open;</li>
        <li>attack, overload, scrape or bypass the limits of the service;</li>
        <li>run automated bulk jobs that degrade the service for others.</li>
      </ul>
      <p>
        Usage limits keep the service free and fair. Accounts that break these rules may be
        suspended.
      </p>

      <h2>Your content</h2>
      <p>
        You keep all rights to your files. We use them only to run the tool you selected and
        delete them automatically, as described in the <Link href="/privacy">Privacy Policy</Link>.
        Keep your own copies of anything important.
      </p>

      <h2>No warranty</h2>
      <p>
        The service is provided &quot;as is&quot;, without warranty of any kind. Results are checked
        automatically, but always review the output before relying on it. To the extent
        permitted by law, we are not liable for any loss arising from using the service.
      </p>

      <h2>Contact</h2>
      <p>
        Questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
