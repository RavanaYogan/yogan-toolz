import SocialDownload from "@/components/SocialDownload";

export default function InstagramStoryDownloadPage() {
  return (
    <SocialDownload
      slug="instagram-story-download"
      title="Instagram Story download"
      description="Paste a Story or Highlight link and save its videos as MP4, one file or a ZIP for several."
      platform="Instagram"
      placeholder="https://www.instagram.com/stories/username/..."
    />
  );
}
