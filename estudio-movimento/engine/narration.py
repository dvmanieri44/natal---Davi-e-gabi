import json
import os
from pathlib import Path
import subprocess
import sys
import wave

import numpy as np
from faster_whisper import WhisperModel


RATE = 16000
HOP = RATE // 50
MIN_GAP = 1.8


def decode(source):
    result = subprocess.run(
        [os.getenv("STUDIO_FFMPEG", "ffmpeg"), "-hide_banner", "-v", "error", "-i",
         str(source), "-vn", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"],
        capture_output=True, check=True,
    )
    return np.frombuffer(result.stdout, dtype="<f4")


def find_intervals(audio):
    windows = audio[:len(audio) // HOP * HOP].reshape(-1, HOP)
    if not len(windows):
        raise ValueError("O áudio de narração está vazio.")
    energy = np.sqrt(np.mean(windows ** 2, axis=1))
    voice_level = float(np.quantile(energy, 0.82))
    noise_floor = float(np.quantile(energy, 0.18))
    quiet = energy < max(0.001, min(voice_level * 0.16, max(noise_floor * 2.75, voice_level * 0.027)))
    spoken = np.flatnonzero(~quiet)
    if not len(spoken):
        raise ValueError("Nenhuma fala audível foi encontrada.")
    gaps = []
    for left, right in zip(spoken[:-1], spoken[1:]):
        start = (int(left) + 1) * HOP
        end = int(right) * HOP
        if (end - start) / RATE > MIN_GAP:
            gaps.append((start, end))
    if len(gaps) < 6:
        raise ValueError(f"Encontrei {len(gaps)} pausas internas acima de 1,8 s. Grave sete trechos com seis pausas acima de 1,8 s entre eles.")
    chosen = sorted(sorted(gaps, key=lambda gap: gap[1] - gap[0], reverse=True)[:6])
    padding = round(RATE * 0.095)
    starts = [max(0, int(spoken[0]) * HOP - padding), *(end - padding for _, end in chosen)]
    ends = [*(start + padding for start, _ in chosen), min(len(audio), (int(spoken[-1]) + 1) * HOP + padding)]
    return list(zip(starts, ends)), chosen, len(gaps)


def output_segment(clip, target):
    rms = np.sqrt(np.mean(clip ** 2))
    peak = np.max(np.abs(clip))
    gain = min(3.2, 0.123 / max(0.01, rms), 0.87 / max(0.01, peak))
    samples = (clip * gain * 32767).astype("<i2")
    with wave.open(str(target), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(samples.tobytes())


def main(source, directory, name):
    audio = decode(source)
    intervals, gaps, found = find_intervals(audio)
    model = WhisperModel(os.getenv("STUDIO_WHISPER_MODEL", "small"), device="cpu", compute_type="int8",
                         cpu_threads=min(os.cpu_count() or 4, 6))
    segments = []
    for index, (start, end) in enumerate(intervals, 1):
        clip = audio[start:end].copy()
        duration = len(clip) / RATE
        output_segment(clip, directory / f"voz-{index}.wav")
        results, _ = model.transcribe(clip, language="pt", task="transcribe", word_timestamps=True,
                                      beam_size=4, condition_on_previous_text=False)
        words = []
        for result in results:
            for word in result.words or []:
                word_start = max(0, min(duration, word.start))
                word_end = min(duration, word.end)
                if word.word.strip() and word_end > word_start:
                    words.append({"start": word_start, "end": word_end, "text": word.word.strip()})
        if not words:
            raise ValueError(f"Não consegui transcrever a Voz {index}. Confira se há fala clara nesse trecho.")
        segments.append({"duration": duration, "sourceStart": start / RATE, "sourceEnd": end / RATE, "words": words})
        print(f"Voz {index}/7", flush=True)
    payload = {"name": name, "segments": segments, "pauseCount": found,
               "pauses": [{"start": a / RATE, "end": b / RATE} for a, b in gaps]}
    (directory / "narracao.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
