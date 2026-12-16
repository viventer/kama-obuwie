import { expect, it } from "vitest";
import {
  correctColors,
  findSubject,
  maskToAlpha,
  PHOTO_MARGIN,
  placeOnCanvas,
} from "@/lib/photoFormat";

it("corrects colours like the owner's script and keeps alpha", () => {
  // [input, output of `correct_colors` in obrobka.py with brightness 10, contrast 10, saturation 5]
  const colours = [
    [0, 0, 0, 0, 0, 0],
    [255, 255, 255, 255, 255, 255],
    [128, 128, 128, 138, 138, 138],
    [139, 90, 43, 153, 94, 37],
    [200, 30, 40, 228, 23, 35],
    [25, 60, 120, 18, 60, 132],
  ];
  const rgb = Uint8Array.from(colours.flatMap((row) => row.slice(0, 3)));
  correctColors(rgb, 3);
  expect([...rgb]).toEqual(colours.flatMap((row) => row.slice(3)));

  const rgba = Uint8ClampedArray.from(
    colours.flatMap((row, i) => [...row.slice(0, 3), i * 50]),
  );
  correctColors(rgba, 4);
  expect([...rgba]).toEqual(
    colours.flatMap((row, i) => [...row.slice(3), i * 50]),
  );
});

it("clears weak remains of the mask before it looks for the shoe", () => {
  const mask = Uint8Array.from([0, 16, 17, 128, 239, 240, 255]);
  maskToAlpha(mask);
  expect([...mask]).toEqual([0, 0, 1, 128, 254, 255, 255]);
});

it("finds the rectangle of everything that is not transparent", () => {
  const width = 7;
  const height = 5;
  // [pixels with alpha, the rectangle]
  const cases = [
    { at: [], rect: null },
    { at: [[3, 2]], rect: { left: 3, top: 2, width: 1, height: 1 } },
    {
      at: [
        [4, 1],
        [1, 2],
        [5, 2],
        [2, 3],
      ],
      rect: { left: 1, top: 1, width: 5, height: 3 },
    },
    {
      at: [
        [6, 0],
        [0, 4],
      ],
      rect: { left: 0, top: 0, width: 7, height: 5 },
    },
  ];
  for (const { at, rect } of cases) {
    const alpha = new Uint8Array(width * height);
    // Opaque colours under full transparency must not count.
    const rgba = new Uint8ClampedArray(width * height * 4).fill(200);
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 0;
    for (const [x, y] of at) {
      alpha[y * width + x] = 1;
      rgba[(y * width + x) * 4 + 3] = 1;
    }
    expect(findSubject(alpha, width, height, 1)).toEqual(rect);
    expect(findSubject(rgba, width, height, 4)).toEqual(rect);
  }
});

it("centres a cutout within the margin and a whole photo without one", () => {
  expect(placeOnCanvas(3000, 1501, PHOTO_MARGIN)).toEqual({
    left: 50,
    top: 345,
    width: 1180,
    height: 590,
  });
  expect(placeOnCanvas(600, 800, 0)).toEqual({
    left: 160,
    top: 0,
    width: 960,
    height: 1280,
  });
  expect(placeOnCanvas(5000, 1, PHOTO_MARGIN).height).toBe(1);
});
