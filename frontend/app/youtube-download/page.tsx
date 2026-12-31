import SocialDownload from "@/components/SocialDownload";

export default function YouTubeDownloadPage() {
  return (
    <SocialDownload
      slug="youtube-download"
      title="YouTube download"
      description="Paste a YouTube link, pick 1080p, 720p, 480p or 360p, and save it as an MP4 with its sound."
      platform="YouTube"
      placeholder="https://www.youtube.com/watch?v=..."
    />
  );
}
