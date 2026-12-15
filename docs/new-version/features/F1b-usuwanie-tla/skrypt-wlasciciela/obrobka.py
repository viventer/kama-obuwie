import argparse
import io
import json
import os
from functools import lru_cache
from pathlib import Path
from tempfile import NamedTemporaryFile

import numpy as np
from PIL import Image, ImageCms, ImageOps

BASE = Path(__file__).resolve().parent
SLIDERS = ("temperatura", "jasnosc", "kontrast", "biele", "czernie",
           "nasycenie", "jaskrawosc")
FORMATS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}
SRGB = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB"))


def load_settings():
    settings = json.loads((BASE / "ustawienia.json").read_text(encoding="utf-8-sig"))
    keys = {"rozmiar", "margines", *SLIDERS}
    if not isinstance(settings, dict) or settings.keys() != keys:
        raise ValueError("Sprawdź nazwy parametrów w ustawienia.json.")
    size, margin = settings["rozmiar"], settings["margines"]
    if type(size) is not int or type(margin) is not int or not 0 <= 2 * margin < size:
        raise ValueError("Rozmiar i margines muszą być całkowite, a margines mniejszy niż połowa rozmiaru.")
    for key in SLIDERS:
        value = settings[key]
        if type(value) not in (int, float) or not -100 <= value <= 100:
            raise ValueError(f"{key}: wpisz liczbę od -100 do 100.")
    return settings


def correct_colors(image, settings):
    if not any(settings[key] for key in SLIDERS):
        return image
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32) / 255
    warmth, brightness, contrast, whites, blacks, saturation, vibrance = (
        settings[key] / 100 for key in SLIDERS
    )
    rgb *= np.array([1 + 0.25 * warmth, 1, 1 - 0.25 * warmth], dtype=np.float32)
    rgb *= 2 ** brightness
    luminance_weights = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    luminance = np.clip(rgb @ luminance_weights, 0, 1)
    highlights = np.clip((luminance - 0.5) * 2, 0, 1) ** 2
    shadows = np.clip((0.5 - luminance) * 2, 0, 1) ** 2
    rgb += (0.25 * (whites * highlights + blacks * shadows))[..., None]
    rgb = np.clip((rgb - 0.5) * (2 ** contrast) + 0.5, 0, 1)

    luminance = (rgb @ luminance_weights)[..., None]
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    color_strength = (1 + saturation) * (1 + vibrance * (1 - chroma))
    rgb = luminance + (rgb - luminance) * color_strength[..., None]
    result = Image.fromarray(np.rint(np.clip(rgb, 0, 1) * 255).astype(np.uint8))
    result.putalpha(image.getchannel("A"))
    return result


@lru_cache(maxsize=1)
def background_session():
    from rembg import new_session, remove

    os.environ.setdefault("U2NET_HOME", str(BASE / "modele"))
    session = new_session("birefnet-general-lite", providers=["CPUExecutionProvider"])
    return session, remove


def remove_background(image):
    try:
        session, remove = background_session()
        mask = remove(image.convert("RGB"), session=session, only_mask=True)
    except ImportError as error:
        raise ValueError("Zainstaluj zależności poleceniem: py -m pip install -r requirements.txt") from error
    except Exception as error:
        raise ValueError(f"Nie udało się uruchomić segmentacji BiRefNet: {error}") from error

    # Wycisz słabe pozostałości w tle i zachowaj miękką krawędź produktu.
    mask = mask.point([round(max(0, min(1, (value - 16) / 224)) * 255)
                       for value in range(256)])
    box = mask.getbbox()
    if box is None or mask.getextrema()[0] == 255:
        raise ValueError("Nie udało się oddzielić produktu od tła.")
    image.putalpha(mask)
    return image.crop(box)


def process_photo(source, settings):
    with Image.open(source) as original:
        if getattr(original, "n_frames", 1) != 1:
            raise ValueError("Plik zawiera więcej niż jedną klatkę.")
        image = ImageOps.exif_transpose(original)
        rgba = image.convert("RGBA")
        alpha = rgba.getchannel("A")
        box = alpha.getbbox()
        if box is None:
            raise ValueError("Cały obraz jest przezroczysty.")
        has_background = alpha.getextrema()[0] == 255
        subject = rgba.crop(box)
        if profile := image.info.get("icc_profile"):
            input_profile = ImageCms.ImageCmsProfile(io.BytesIO(profile))
            if image.mode == "CMYK":
                profile_input = image.crop(box)
            else:
                profile_input = subject.convert("L" if image.mode in {"L", "LA"} else "RGB")
            converted = ImageCms.profileToProfile(profile_input, input_profile, SRGB, outputMode="RGB")
            converted.putalpha(subject.getchannel("A"))
            subject = converted

    if has_background:
        subject = remove_background(subject)

    size, margin = settings["rozmiar"], settings["margines"]
    available = size - 2 * margin
    scale = available / max(subject.size)
    dimensions = tuple(max(1, round(side * scale)) for side in subject.size)
    subject = subject.resize(dimensions, Image.Resampling.LANCZOS)
    subject = correct_colors(subject, settings)
    canvas = Image.new("RGB", (size, size), "white")
    position = tuple((size - side) // 2 for side in dimensions)
    canvas.paste(subject, position, subject.getchannel("A"))
    return canvas


def save_png(image, destination):
    with NamedTemporaryFile(dir=destination.parent, suffix=".tmp", delete=False) as handle:
        temporary = Path(handle.name)
    try:
        image.save(temporary, format="PNG", icc_profile=SRGB.tobytes())
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description="Wsadowa obróbka zdjęć obuwia.")
    parser.add_argument("--wejscie", type=Path, default=BASE / "wejscie")
    parser.add_argument("--wyjscie", type=Path, default=BASE / "wyjscie")
    parser.add_argument("--podglad", metavar="NAZWA_PLIKU",
                        help="Przetwórz jedno zdjęcie z folderu wejściowego do podfolderu podglad.")
    args = parser.parse_args()
    try:
        settings = load_settings()
        source_dir, output_dir = args.wejscie.resolve(), args.wyjscie.resolve()
        if args.podglad:
            if Path(args.podglad).name != args.podglad:
                raise ValueError("--podglad wymaga samej nazwy pliku.")
            output_dir = (output_dir / "podglad").resolve()
        if source_dir == output_dir:
            raise ValueError("Wskaż różne foldery wejścia i wyjścia.")
        source_dir.mkdir(parents=True, exist_ok=True)
        output_dir.mkdir(parents=True, exist_ok=True)
        sources = sorted((p for p in source_dir.iterdir()
                          if p.is_file() and p.suffix.lower() in FORMATS
                          and (args.podglad is None or p.name == args.podglad)),
                         key=lambda p: p.name.casefold())
    except (ValueError, OSError) as error:
        print(f"Błąd: {error}")
        return 1

    if not sources:
        print(f"Brak pasujących zdjęć w folderze {source_dir}")
        return 1

    stem_counts = {}
    for source in sources:
        key = source.stem.casefold()
        stem_counts[key] = stem_counts.get(key, 0) + 1

    succeeded = 0
    for source in sources:
        destination = output_dir / f"{source.stem}.png"
        try:
            if stem_counts[source.stem.casefold()] > 1:
                raise ValueError("Powtarza się nazwa bazowa. Zmień nazwę jednego ze zdjęć.")
            save_png(process_photo(source, settings), destination)
            succeeded += 1
            print(f"OK: {source.name} -> {destination.name}")
        except (OSError, ValueError, ImageCms.PyCMSError, Image.DecompressionBombError) as error:
            print(f"Błąd w {source.name}: {error}")

    print(f"Zapisano {succeeded}/{len(sources)} zdjęć w {output_dir}")
    return int(succeeded != len(sources))


if __name__ == "__main__":
    raise SystemExit(main())
