from typing import Literal

from pydantic import BaseModel, Field

from app.processors.video_compress import CRF_RANGE, WIDTH_RANGE
from app.processors.video_merge import MAX_FILES, MIN_FILES
from app.processors.video_speed import FACTOR_RANGE

MAX_PREVIEW_FRAMES = 12


class VideoToGifRequest(BaseModel):
    file_id: str
    #: Seconds into the video where the GIF starts.
    start: float = Field(default=0.0, ge=0)
    #: Clip length in seconds. None takes everything after `start`.
    duration: float | None = Field(default=None, gt=0, le=60)
    fps: int = Field(default=15, ge=1, le=50)
    #: Output width in pixels. Height follows the source aspect ratio.
    width: int = Field(default=480, ge=16, le=1920)
    max_colors: int = Field(default=256, ge=2, le=256)
    dither: Literal["sierra2_4a", "bayer", "none"] = "sierra2_4a"
    loop: bool = True
    reverse: bool = False
    #: Play forward then backward, for a seamless back-and-forth loop.
    boomerang: bool = False


class TrimVideoRequest(BaseModel):
    file_id: str
    start: float = Field(default=0.0, ge=0)
    #: Clip length in seconds. None keeps everything after `start`.
    duration: float | None = Field(default=None, gt=0)


class CompressVideoRequest(BaseModel):
    file_id: str
    #: Lower is higher quality and a bigger file.
    crf: int = Field(default=28, ge=CRF_RANGE[0], le=CRF_RANGE[1])
    #: Downscale to at most this width. None keeps the source resolution.
    max_width: int | None = Field(default=None, ge=WIDTH_RANGE[0], le=WIDTH_RANGE[1])


class ConvertVideoRequest(BaseModel):
    file_id: str
    format: Literal["mp4", "mov", "mkv", "webm", "avi"] = "mp4"


class ExtractAudioRequest(BaseModel):
    file_id: str
    format: Literal["mp3", "wav", "aac", "m4a"] = "mp3"


class VideoFramesRequest(BaseModel):
    """Stills for a trim preview: a filmstrip, or the frame under a handle."""

    file_id: str
    #: Seconds into the video, one frame each. Past the end means the last frame.
    times: list[float] = Field(min_length=1, max_length=MAX_PREVIEW_FRAMES)
    #: Frame width in pixels. Height follows the source aspect ratio.
    width: int = Field(default=320, ge=64, le=960)


class VideoFramesResponse(BaseModel):
    #: JPEG data URLs in the order asked for; None where no frame could be read.
    frames: list[str | None]


class MergeVideoRequest(BaseModel):
    """File order in `file_ids` is the merge order."""

    file_ids: list[str] = Field(min_length=MIN_FILES, max_length=MAX_FILES)


class RotateVideoRequest(BaseModel):
    file_id: str
    angle: Literal[90, 180, 270] = 90


class CropVideoRequest(BaseModel):
    file_id: str
    x: int = Field(ge=0)
    y: int = Field(ge=0)
    width: int = Field(gt=0)
    height: int = Field(gt=0)


class ReverseVideoRequest(BaseModel):
    file_id: str


class SpeedVideoRequest(BaseModel):
    file_id: str
    factor: float = Field(default=1.0, ge=FACTOR_RANGE[0], le=FACTOR_RANGE[1])


class SocialVideoInfoRequest(BaseModel):
    #: A Pinterest, Instagram, Threads or YouTube link. Other hosts are refused.
    url: str = Field(min_length=1, max_length=2048)


class SocialInfoResponse(BaseModel):
    title: str
    uploader: str
    #: The preview image inlined as a data URI, or its address on Instagram's
    #: servers when `direct_urls` are there too.
    thumbnail: str | None = None
    #: The finished files, in order, for the browser to fetch itself: on Instagram's
    #: own servers, or through the Pinterest relay. Empty when it has to ask this server.
    direct_urls: list[str] = []
    #: What to save it as.
    filename: str
    #: Size of everything in the post. None when the platform does not say.
    size_bytes: int | None = None
    #: Seconds, when the post is one video. 0 when it is not, or when unknown.
    duration: int = 0


class SocialVideoInfoResponse(SocialInfoResponse):
    #: Height of the best rendition on offer, or of the photo. 0 when unknown.
    height: int
    #: "video", or "image" for a Pinterest photo pin.
    kind: str = "video"
    #: Width of the best rendition or of the photo. 0 when unknown.
    width: int = 0


class SocialVideoDownloadRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


class InstagramPostItem(BaseModel):
    #: "video" or "image".
    kind: str
    width: int
    height: int


class InstagramPostInfoResponse(SocialInfoResponse):
    items: list[InstagramPostItem]


class YouTubeQuality(BaseModel):
    #: YouTube's name for the quality: 1080 is 1080p, the highest offered.
    height: int
    label: str
    width: int
    fps: int
    hdr: bool
    #: Estimated bytes for picture and sound together. 0 when unknown.
    estimated_bytes: int


class YouTubeInfoResponse(SocialInfoResponse):
    #: The qualities this video really has, highest first.
    qualities: list[YouTubeQuality]
    #: Bitrate of the best sound stream, in kbit/s. 0 when unknown.
    audio_kbps: int


class YouTubeDownloadRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    height: Literal[1080, 720, 480, 360, 240, 144]


class YouTubeMp3Request(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    kbps: Literal[320, 256, 192, 128] = 192
