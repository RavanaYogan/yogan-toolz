import Link from "next/link";

import LegalPage from "@/components/LegalPage";
import { pageMetadata } from "@/lib/seo";
import {
  CONTACT_EMAIL,
  MAX_UPLOAD_MB,
  MAX_VIDEO_MB,
  RETENTION_MINUTES,
  SITE_NAME,
} from "@/lib/site";

const LARGE_VIDEOS = MAX_VIDEO_MB > MAX_UPLOAD_MB;

export const metadata = pageMetadata({
  title: "Privacy Policy",
  description:
    `How ${SITE_NAME} handles your account and the files you process: what is stored, for how long and who can see it.`,
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="23 December 2026">
      <p>
        {SITE_NAME} is a free set of PDF, image, video and file tools. This page explains
        what we store, why, and for how long. Short version: we keep your account so your
        files stay private to you, we delete every file automatically, and we never sell or
        share your data.
      </p>

      <h2>Your files</h2>
      <ul>
        <li>Files you upload and the results we produce are stored only to run the tool you chose.</li>
        <li>Each file is tied to your account. No other user can open, list or download it.</li>
        <li>
          Files are deleted automatically once unused for {RETENTION_MINUTES} minutes. There is
          no file history and no backup of your files.
        </li>
        {LARGE_VIDEOS && (
          <li>
            Videos over {MAX_UPLOAD_MB} MB pass through private storage at Cloudflare and are
            deleted there as soon as our server has them. If such an upload is interrupted,
            the part already sent is kept for about an hour so you can continue it.
          </li>
        )}
        <li>We never look at, analyse, sell or use your files to train anything.</li>
        <li>Download links are personal and expire after {RETENTION_MINUTES} minutes.</li>
      </ul>

      <h2>Your account</h2>
      <ul>
        <li>
          We store your email address and, if you sign in with Google or GitHub, the basic
          profile those services share (name, email, avatar).
        </li>
        <li>Passwords are handled by our authentication provider and stored only as secure hashes.</li>
        <li>Your session is kept in your browser&apos;s local storage so you stay signed in.</li>
      </ul>

      <h2>Logs</h2>
      <p>
        To keep the service secure and working, the server records technical events: which
        tool ran, when, how long it took, file sizes and page counts, and an anonymous account
        identifier. File names are recorded as a short fingerprint, not the real name.
        Passwords and file contents are never logged.
      </p>

      <h2>No tracking</h2>
      <p>
        No advertising, no analytics trackers, no third-party cookies, and no selling of data.
      </p>

      <h2>Service providers</h2>
      <ul>
        <li>Supabase: accounts and sign-in.</li>
        <li>
          Tailscale: carries the encrypted connection to the server that processes your
          files, which YOGAN-Toolz runs itself.
        </li>
        {LARGE_VIDEOS && (
          <li>Cloudflare: holds videos over {MAX_UPLOAD_MB} MB while they are being uploaded.</li>
        )}
        <li>
          Cloudflare: passes Pinterest videos on from Pinterest to your browser, so it sees your
          IP address. The videos are not kept there.
        </li>
        <li>Vercel: hosting of this website.</li>
        <li>Google and GitHub: only if you choose to sign in with them.</li>
        <li>
          Instagram: only in the Instagram tools. Your browser fetches the preview and the files
          straight from Instagram&apos;s servers, so Instagram sees your IP address, as it does
          when you open a post there. The Instagram Story tool, for the site&apos;s admins only,
          reads stories with the site owner&apos;s Instagram login, never yours.
        </li>
        <li>
          Threads: only in the Threads tool. Our server reads the post&apos;s public page, and your
          browser fetches the preview and the videos straight from the servers Threads shares with
          Instagram, which see your IP address, as they do when you open a post there.
        </li>
        <li>
          YouTube: only in the YouTube tools. Our server fetches the video, the sound and the
          preview from YouTube, so YouTube sees the server&apos;s IP address, not yours.
        </li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask to see or delete your account and its data at any time by emailing{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Deleting your account removes
        your email and profile. Files are deleted on their own, as described above.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, the date at the top changes too. Significant changes will be
        announced on this site. See also the <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
