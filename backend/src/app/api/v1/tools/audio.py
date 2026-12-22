"""Endpoints for the audio tools, and for the tools that put audio into video."""

from fastapi import APIRouter

from app.processors.audio_cut import audio_cut_processor
from app.processors.audio_fade import audio_fade_processor
from app.processors.audio_merge import audio_merge_processor
from app.processors.audio_speed import audio_speed_processor
from app.processors.audio_split import audio_split_processor
from app.processors.audio_volume import audio_volume_processor
from app.processors.images_audio_to_video import images_audio_to_video_processor
from app.processors.video_add_audio import video_add_audio_processor
from app.processors.video_replace_audio import video_replace_audio_processor
from app.schemas.audio import (
    AddAudioToVideoRequest,
    AudioSpeedRequest,
    AudioVolumeRequest,
    CutAudioRequest,
    FadeAudioRequest,
    ImagesToVideoRequest,
    MergeAudioRequest,
    ReplaceVideoAudioRequest,
    SplitAudioRequest,
)
from app.schemas.common import ProcessResponse
from app.services.audio_service import resolve_format
from app.services.file_service import file_service
from app.services.large_upload_service import require_within_limit
from app.services.tool_service import resolve_inputs, run_tool
from app.services.validation_service import ValidationError

router = APIRouter(prefix="/tools", tags=["tools"])


def _get_upload(file_id: str, kind: str):
    stored = file_service.get_upload(file_id)
    if stored.kind != kind:
        raise ValidationError(f"'{stored.filename}' was not uploaded as {kind}.")
    return stored


@router.post("/cut-audio", response_model=ProcessResponse)
def cut_audio(request: CutAudioRequest) -> ProcessResponse:
    stored = _get_upload(request.file_id, "audio")
    output_format = resolve_format(request.format, stored.path)
    return run_tool(
        audio_cut_processor,
        f"{stored.path.stem}_cut.{output_format}",
        input_path=stored.path,
        output_format=output_format,
        start=request.start,
        duration=request.duration,
    )


@router.post("/split-audio", response_model=ProcessResponse)
def split_audio(request: SplitAudioRequest) -> ProcessResponse:
    stored = _get_upload(request.file_id, "audio")
    output_format = resolve_format(request.format, stored.path)
    return run_tool(
        audio_split_processor,
        f"{stored.path.stem}_parts.zip",
        input_path=stored.path,
        output_format=output_format,
        mode=request.mode,
        parts=request.parts,
        every_seconds=request.every_seconds,
    )


@router.post("/merge-audio", response_model=ProcessResponse)
def merge_audio(request: MergeAudioRequest) -> ProcessResponse:
    inputs = resolve_inputs(request.file_ids, kind="audio")
    return run_tool(
        audio_merge_processor,
        f"merged.{request.format}",
        input_paths=inputs,
        output_format=request.format,
    )


@router.post("/audio-volume", response_model=ProcessResponse)
def audio_volume(request: AudioVolumeRequest) -> ProcessResponse:
    stored = _get_upload(request.file_id, "audio")
    output_format = resolve_format(request.format, stored.path)
    return run_tool(
        audio_volume_processor,
        f"{stored.path.stem}_volume.{output_format}",
        input_path=stored.path,
        output_format=output_format,
        percent=request.percent,
    )


@router.post("/fade-audio", response_model=ProcessResponse)
def fade_audio(request: FadeAudioRequest) -> ProcessResponse:
    stored = _get_upload(request.file_id, "audio")
    output_format = resolve_format(request.format, stored.path)
    return run_tool(
        audio_fade_processor,
        f"{stored.path.stem}_faded.{output_format}",
        input_path=stored.path,
        output_format=output_format,
        fade_in=request.fade_in,
        fade_out=request.fade_out,
    )


@router.post("/audio-speed", response_model=ProcessResponse)
def audio_speed(request: AudioSpeedRequest) -> ProcessResponse:
    stored = _get_upload(request.file_id, "audio")
    output_format = resolve_format(request.format, stored.path)
    return run_tool(
        audio_speed_processor,
        f"{stored.path.stem}_{request.factor:g}x.{output_format}",
        input_path=stored.path,
        output_format=output_format,
        factor=request.factor,
    )


@router.post("/images-to-video", response_model=ProcessResponse)
def images_to_video(request: ImagesToVideoRequest) -> ProcessResponse:
    image_paths = resolve_inputs(request.image_ids, kind="image")
    audio = _get_upload(request.audio_id, "audio")
    return run_tool(
        images_audio_to_video_processor,
        "slideshow.mp4",
        image_paths=image_paths,
        audio_path=audio.path,
        start=request.start,
        duration=request.duration,
    )


@router.post("/replace-video-audio", response_model=ProcessResponse)
def replace_video_audio(request: ReplaceVideoAudioRequest) -> ProcessResponse:
    video = _get_upload(request.video_id, "video")
    require_within_limit(video, "replace-video-audio")
    audio = _get_upload(request.audio_id, "audio")
    return run_tool(
        video_replace_audio_processor,
        f"{video.path.stem}_new_audio.mp4",
        video_path=video.path,
        audio_path=audio.path,
        audio_start=request.audio_start,
    )


@router.post("/add-audio-to-video", response_model=ProcessResponse)
def add_audio_to_video(request: AddAudioToVideoRequest) -> ProcessResponse:
    video = _get_upload(request.video_id, "video")
    require_within_limit(video, "add-audio-to-video")
    audio = _get_upload(request.audio_id, "audio")
    return run_tool(
        video_add_audio_processor,
        f"{video.path.stem}_with_audio.mp4",
        video_path=video.path,
        audio_path=audio.path,
        audio_start=request.audio_start,
        original_volume=request.original_volume,
        added_volume=request.added_volume,
    )
