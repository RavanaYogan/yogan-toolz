import SocialDownload from "@/components/SocialDownload";

export default function YouTubeMp3Page() {
  return (
    <SocialDownload
      slug="youtube-mp3"
      title="YouTube to MP3"
      description="Paste a YouTube link and save its sound as an MP3, at 128 to 320 kbps."
      platform="YouTube"
      placeholder="https://www.youtube.com/watch?v=..."
    />
  );
}
