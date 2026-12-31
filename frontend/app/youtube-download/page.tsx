import SocialDownload from "@/components/SocialDownload";

export default function YouTubeDownloadPage() {
  return (
    <SocialDownload
      slug="youtube-download"
      title="YouTube download"
      description="Paste a YouTube link, pick a quality from 8K and 4K down to 360p, and save it as an MP4 with its sound."
      platform="YouTube"
      placeholder="https://www.youtube.com/watch?v=..."
    />
  );
}
