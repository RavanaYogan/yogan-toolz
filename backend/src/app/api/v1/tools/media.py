"""Endpoints for the media tools."""

import base64

from fastapi import APIRouter, HTTPException

from app.config import settings
from app.processors.social_video_download import (
    instagram_post_download_processor,
    social_video_download_processor,
    threads_download_processor,
)
from app.processors.video_compress import video_compress_processor
from app.processors.video_convert import video_convert_processor
from app.processors.video_crop import video_crop_processor
from app.processors.video_extract_audio import video_extract_audio_processor
from app.processors.video_merge import video_merge_processor
from app.processors.video_reverse import video_reverse_processor
from app.processors.video_rotate import video_rotate_processor
from app.processors.video_speed import video_speed_processor
from app.processors.video_to_gif import video_to_gif_processor
from app.processors.video_trim import video_trim_processor
from app.processors.youtube_download import youtube_download_processor, youtube_mp3_processor
from app.schemas.common import ProcessResponse
from app.schemas.media import (
    CompressVideoRequest,
    ConvertVideoRequest,
    CropVideoRequest,
    ExtractAudioRequest,
    InstagramPostInfoResponse,
    InstagramPostItem,
    MergeVideoRequest,
    ReverseVideoRequest,
    RotateVideoRequest,
    SocialVideoDownloadRequest,
    SocialVideoInfoRequest,
    SocialVideoInfoResponse,
    SpeedVideoRequest,
    TrimVideoRequest,
    VideoFramesRequest,
    VideoFramesResponse,
    VideoToGifRequest,
    YouTubeDownloadRequest,
    YouTubeInfoResponse,
    YouTubeMp3Request,
    YouTubeQuality,
)
from app.services import ffmpeg_service, social_video_service, threads_service, youtube_service
from app.services.auth_service import require_admin
from app.services.file_service import file_service
from app.services.large_upload_service import require_within_limit
from app.services.tool_service import resolve_inputs, run_tool
from app.services.validation_service import ValidationError, validation_service

#: How far before the end the last frame is read, since a seek to the very end finds none.
END_OF_VIDEO_MARGIN_SECONDS = 0.1

router = APIRouter(prefix="/tools", tags=["tools"])


def _require_downloads() -> None:
    """Hosted deployments switch the networked download tools off entirely."""
    if not settings.enable_downloads:
        raise HTTPException(status_code=404, detail="Not found")


def _get_video(file_id: str, tool: str | None = None):
    stored = file_service.get_upload(file_id)
    if stored.kind != "video":
        raise ValidationError(f"'{stored.filename}' was not uploaded as a video.")
    if tool is not None:
        require_within_limit(stored, tool)
    return stored


@router.post("/video-to-gif", response_model=ProcessResponse)
def video_to_gif(request: VideoToGifRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "video-to-gif")

    return run_tool(
        video_to_gif_processor,
        f"{stored.path.stem}.gif",
        input_path=stored.path,
        start=request.start,
        duration=request.duration,
        fps=request.fps,
        width=request.width,
        max_colors=request.max_colors,
        dither=request.dither,
        loop=request.loop,
        reverse=request.reverse,
        boomerang=request.boomerang,
    )


@router.post("/trim-video", response_model=ProcessResponse)
def trim_video(request: TrimVideoRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "trim-video")

    return run_tool(
        video_trim_processor,
        f"{stored.path.stem}_trimmed.mp4",
        input_path=stored.path,
        start=request.start,
        duration=request.duration,
    )


@router.post("/compress-video", response_model=ProcessResponse)
def compress_video(request: CompressVideoRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "compress-video")

    return run_tool(
        video_compress_processor,
        f"{stored.path.stem}_compressed.mp4",
        input_path=stored.path,
        crf=request.crf,
        max_width=request.max_width,
    )


@router.post("/convert-video", response_model=ProcessResponse)
def convert_video(request: ConvertVideoRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "convert-video")

    return run_tool(
        video_convert_processor,
        f"{stored.path.stem}.{request.format}",
        input_path=stored.path,
        format=request.format,
    )


@router.post("/extract-audio", response_model=ProcessResponse)
def extract_audio(request: ExtractAudioRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "extract-audio")

    return run_tool(
        video_extract_audio_processor,
        f"{stored.path.stem}.{request.format}",
        input_path=stored.path,
        format=request.format,
    )


@router.post("/merge-video", response_model=ProcessResponse)
def merge_video(request: MergeVideoRequest) -> ProcessResponse:
    inputs = resolve_inputs(request.file_ids, kind="video")
    for file_id in request.file_ids:
        require_within_limit(file_service.get_upload(file_id), "merge-video")
    suffix = video_merge_processor.output_suffix(inputs)

    return run_tool(video_merge_processor, f"merged{suffix}", input_paths=inputs)


@router.post("/video-frames", response_model=VideoFramesResponse)
def video_frames(request: VideoFramesRequest) -> VideoFramesResponse:
    """Stills of an uploaded video, so any format can be previewed, not only what a browser plays."""
    stored = _get_video(request.file_id)
    duration = validation_service.inspect_video(stored.path).duration
    last = max(duration - END_OF_VIDEO_MARGIN_SECONDS, 0.0) if duration else None

    frames = []
    for seconds in request.times:
        at = min(seconds, last) if last is not None else seconds
        jpeg = ffmpeg_service.grab_frame(stored.path, at, request.width)
        frames.append(
            f"data:image/jpeg;base64,{base64.b64encode(jpeg).decode('ascii')}" if jpeg else None
        )
    return VideoFramesResponse(frames=frames)


@router.post("/rotate-video", response_model=ProcessResponse)
def rotate_video(request: RotateVideoRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "rotate-video")

    return run_tool(
        video_rotate_processor,
        f"{stored.path.stem}_rotated.mp4",
        input_path=stored.path,
        angle=request.angle,
    )


@router.post("/crop-video", response_model=ProcessResponse)
def crop_video(request: CropVideoRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "crop-video")

    return run_tool(
        video_crop_processor,
        f"{stored.path.stem}_cropped.mp4",
        input_path=stored.path,
        x=request.x,
        y=request.y,
        width=request.width,
        height=request.height,
    )


@router.post("/reverse-video", response_model=ProcessResponse)
def reverse_video(request: ReverseVideoRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "reverse-video")

    return run_tool(
        video_reverse_processor,
        f"{stored.path.stem}_reversed.mp4",
        input_path=stored.path,
    )


@router.post("/speed-video", response_model=ProcessResponse)
def speed_video(request: SpeedVideoRequest) -> ProcessResponse:
    stored = _get_video(request.file_id, "speed-video")

    return run_tool(
        video_speed_processor,
        f"{stored.path.stem}_speed.mp4",
        input_path=stored.path,
        factor=request.factor,
    )


def _social_filename(platform: social_video_service.Platform, info: social_video_service.MediaInfo) -> str:
    suffix = ".jpg" if info.kind == "image" else ".mp4"
    return f"{social_video_service.safe_title(platform, info.title)}{suffix}"


def _social_info(platform_key: str, url: str) -> SocialVideoInfoResponse:
    _require_downloads()
    platform = social_video_service.PLATFORMS[platform_key]
    info = social_video_service.probe(platform, url)
    return SocialVideoInfoResponse(
        title=info.title,
        uploader=info.uploader,
        duration=info.duration,
        thumbnail=info.thumbnail,
        height=info.height,
        kind=info.kind,
        width=info.width,
        direct_urls=info.direct_urls,
        filename=_social_filename(platform, info),
        size_bytes=info.size_bytes,
    )


def _social_download(platform_key: str, url: str) -> ProcessResponse:
    _require_downloads()
    platform = social_video_service.PLATFORMS[platform_key]
    info = social_video_service.probe(platform, url, for_preview=False)
    return run_tool(
        social_video_download_processor,
        _social_filename(platform, info),
        platform=platform_key,
        url=url,
    )


@router.post("/pinterest-info", response_model=SocialVideoInfoResponse)
def pinterest_info(request: SocialVideoInfoRequest) -> SocialVideoInfoResponse:
    return _social_info("pinterest", request.url)


@router.post("/pinterest-download", response_model=ProcessResponse)
def pinterest_download(request: SocialVideoDownloadRequest) -> ProcessResponse:
    return _social_download("pinterest", request.url)


@router.post("/instagram-reels-info", response_model=SocialVideoInfoResponse)
def instagram_reels_info(request: SocialVideoInfoRequest) -> SocialVideoInfoResponse:
    return _social_info("instagram", request.url)


@router.post("/instagram-reels-download", response_model=ProcessResponse)
def instagram_reels_download(request: SocialVideoDownloadRequest) -> ProcessResponse:
    return _social_download("instagram", request.url)


def _post_filename(info: social_video_service.PostInfo) -> str:
    stem = social_video_service.safe_title(social_video_service.INSTAGRAM, info.title)
    if len(info.items) > 1:
        return f"{stem}.zip"
    return f"{stem}.mp4" if info.items[0].kind == "video" else f"{stem}.jpg"


def _post_info(info: social_video_service.PostInfo, filename: str) -> InstagramPostInfoResponse:
    return InstagramPostInfoResponse(
        title=info.title,
        uploader=info.uploader,
        thumbnail=info.thumbnail,
        items=[
            InstagramPostItem(kind=item.kind, width=item.width, height=item.height)
            for item in info.items
        ],
        direct_urls=info.direct_urls,
        filename=filename,
        size_bytes=info.size_bytes,
        duration=info.duration,
    )


@router.post("/instagram-post-info", response_model=InstagramPostInfoResponse)
def instagram_post_info(request: SocialVideoInfoRequest) -> InstagramPostInfoResponse:
    """List the photos and videos in a post before anything is saved."""
    _require_downloads()
    info = social_video_service.probe_post(request.url)
    return _post_info(info, _post_filename(info))


@router.post("/instagram-post-download", response_model=ProcessResponse)
def instagram_post_download(request: SocialVideoDownloadRequest) -> ProcessResponse:
    _require_downloads()
    info = social_video_service.probe_post(request.url, for_preview=False)
    return run_tool(instagram_post_download_processor, _post_filename(info), url=request.url)


@router.post("/instagram-story-info", response_model=InstagramPostInfoResponse)
def instagram_story_info(request: SocialVideoInfoRequest) -> InstagramPostInfoResponse:
    """List the videos in a Story or Highlight. Admins only: it signs in to Instagram."""
    _require_downloads()
    require_admin()
    info = social_video_service.probe_post(request.url, story=True)
    return _post_info(info, _post_filename(info))


@router.post("/instagram-story-download", response_model=ProcessResponse)
def instagram_story_download(request: SocialVideoDownloadRequest) -> ProcessResponse:
    _require_downloads()
    require_admin()
    info = social_video_service.probe_post(request.url, for_preview=False, story=True)
    return run_tool(
        instagram_post_download_processor, _post_filename(info), url=request.url, story=True
    )


def _threads_filename(info: social_video_service.PostInfo) -> str:
    suffix = "zip" if len(info.items) > 1 else "mp4"
    return f"{threads_service.safe_title(info.title)}.{suffix}"


@router.post("/threads-info", response_model=InstagramPostInfoResponse)
def threads_info(request: SocialVideoInfoRequest) -> InstagramPostInfoResponse:
    """List the videos in a Threads post before anything is saved."""
    _require_downloads()
    info = threads_service.probe(request.url)
    return _post_info(info, _threads_filename(info))


@router.post("/threads-download", response_model=ProcessResponse)
def threads_download(request: SocialVideoDownloadRequest) -> ProcessResponse:
    _require_downloads()
    info = threads_service.probe(request.url, for_preview=False)
    return run_tool(threads_download_processor, _threads_filename(info), url=request.url)


@router.post("/youtube-info", response_model=YouTubeInfoResponse)
def youtube_info(request: SocialVideoInfoRequest) -> YouTubeInfoResponse:
    """A video's details and the qualities it really has, for both YouTube tools.

    Separate from the download so the page can show a preview and the choices
    without committing anyone to fetching gigabytes.
    """
    _require_downloads()
    info = youtube_service.probe(request.url)
    best = info.qualities[0] if info.qualities else None
    return YouTubeInfoResponse(
        title=info.title,
        uploader=info.uploader,
        duration=info.duration,
        thumbnail=info.thumbnail,
        filename=f"{youtube_service.safe_title(info.title)}.mp4",
        size_bytes=(best.estimated_bytes or None) if best else None,
        qualities=[
            YouTubeQuality(
                height=option.height,
                label=option.label,
                width=option.width,
                fps=option.fps,
                hdr=option.hdr,
                estimated_bytes=option.estimated_bytes,
            )
            for option in info.qualities
        ],
        audio_kbps=info.audio_kbps,
    )


@router.post("/youtube-download", response_model=ProcessResponse)
def youtube_download(request: YouTubeDownloadRequest) -> ProcessResponse:
    """Admins only. The lookup is shared with YouTube to MP3, which every signed-in user has."""
    _require_downloads()
    require_admin()
    info = youtube_service.probe(request.url, for_preview=False)
    label = youtube_service.QUALITY_LABELS[request.height]
    return run_tool(
        youtube_download_processor,
        f"{youtube_service.safe_title(info.title)}-{label}.mp4",
        url=request.url,
        height=request.height,
    )


@router.post("/youtube-mp3", response_model=ProcessResponse)
def youtube_mp3(request: YouTubeMp3Request) -> ProcessResponse:
    _require_downloads()
    info = youtube_service.probe(request.url, for_preview=False)
    return run_tool(
        youtube_mp3_processor,
        f"{youtube_service.safe_title(info.title)}.mp3",
        url=request.url,
        kbps=request.kbps,
    )
