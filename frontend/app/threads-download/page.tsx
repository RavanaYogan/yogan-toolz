import SocialDownload from "@/components/SocialDownload";

export default function ThreadsDownloadPage() {
  return (
    <SocialDownload
      slug="threads-download"
      title="Threads video download"
      description="Paste a public Threads link and save its video as an MP4, or a ZIP when it has several."
      platform="Threads"
      placeholder="https://www.threads.com/@username/post/..."
    />
  );
}
