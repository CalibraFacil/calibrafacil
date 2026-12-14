import { readFile } from "node:fs/promises";
import path from "node:path";

import { writeJsonFileAtomically } from "./atomic-json-file";
import { z } from "zod";

const windowBoundsSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

const persistedWindowStateSchema = z.object({
  bounds: windowBoundsSchema.nullable().default(null),
  maximized: z.boolean().default(false),
  fullScreen: z.boolean().default(false),
});

type WindowBounds = z.infer<typeof windowBoundsSchema>;
export type PersistedWindowState = z.infer<typeof persistedWindowStateSchema>;

export type DisplayLike = {
  workArea: WindowBounds;
};

export type WindowSizeConstraints = {
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
};

export type ResolvedWindowState = {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized: boolean;
  fullScreen: boolean;
  minWidth: number;
  minHeight: number;
};

export function resolveWindowState({
  saved,
  displays,
  constraints,
}: {
  saved: PersistedWindowState | null;
  displays: readonly DisplayLike[];
  constraints: WindowSizeConstraints;
}): ResolvedWindowState {
  const maximized = saved?.maximized ?? false;
  const fullScreen = saved?.fullScreen ?? false;
  const centredDefault: ResolvedWindowState = {
    width: constraints.defaultWidth,
    height: constraints.defaultHeight,
    minWidth: constraints.minWidth,
    minHeight: constraints.minHeight,
    maximized,
    fullScreen,
  };

  const bounds = saved?.bounds;
  const [firstDisplay] = displays;
  if (!bounds || !firstDisplay) return centredDefault;

  const target = findDisplayFor(bounds, displays);
  if (!target) {
    const size = clampSize(bounds, firstDisplay.workArea, constraints);
    return {
      ...centredDefault,
      ...size,
      ...minimumsFor(size, constraints),
    };
  }

  const size = clampSize(bounds, target.workArea, constraints);

  return {
    ...size,
    ...minimumsFor(size, constraints),
    ...clampPosition({ ...bounds, ...size }, target.workArea),
    maximized,
    fullScreen,
  };
}

function findDisplayFor(
  bounds: WindowBounds,
  displays: readonly DisplayLike[],
): DisplayLike | null {
  let best: DisplayLike | null = null;
  let bestOverlap = 0;

  for (const display of displays) {
    const overlap = overlapArea(bounds, display.workArea);
    if (overlap > bestOverlap) {
      best = display;
      bestOverlap = overlap;
    }
  }

  return best;
}

function overlapArea(a: WindowBounds, b: WindowBounds) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);

  return width > 0 && height > 0 ? width * height : 0;
}

function minimumsFor(
  size: { width: number; height: number },
  constraints: WindowSizeConstraints,
) {
  return {
    minWidth: Math.min(size.width, constraints.minWidth),
    minHeight: Math.min(size.height, constraints.minHeight),
  };
}

function clampSize(
  bounds: WindowBounds,
  workArea: WindowBounds,
  constraints: WindowSizeConstraints,
) {
  return {
    width: clamp(
      Math.round(bounds.width),
      Math.min(constraints.minWidth, workArea.width),
      workArea.width,
    ),
    height: clamp(
      Math.round(bounds.height),
      Math.min(constraints.minHeight, workArea.height),
      workArea.height,
    ),
  };
}

function clampPosition(bounds: WindowBounds, workArea: WindowBounds) {
  return {
    x: clamp(
      Math.round(bounds.x),
      workArea.x,
      workArea.x + workArea.width - bounds.width,
    ),
    y: clamp(
      Math.round(bounds.y),
      workArea.y,
      workArea.y + workArea.height - bounds.height,
    ),
  };
}

function clamp(value: number, min: number, max: number) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

const windowStateDirectory = "settings";
const windowStateFileName = "window-state.json";

export class DesktopWindowStateStore {
  private current: PersistedWindowState | null = null;
  private loaded = false;
  private writing: Promise<void> = Promise.resolve();
  private readonly filePath: string;

  constructor(userDataPath: string) {
    this.filePath = path.join(
      userDataPath,
      windowStateDirectory,
      windowStateFileName,
    );
  }

  async load(): Promise<PersistedWindowState | null> {
    if (this.loaded) return this.current;
    this.loaded = true;

    try {
      const parsed = persistedWindowStateSchema.safeParse(
        JSON.parse(await readFile(this.filePath, "utf8")),
      );
      this.current = parsed.success ? parsed.data : null;
    } catch {
      this.current = null;
    }

    return this.current;
  }

  save(state: PersistedWindowState): Promise<void> {
    this.current = state;
    this.loaded = true;
    this.writing = this.writing
      .catch(() => undefined)
      .then(() => this.persist(state));

    return this.writing;
  }

  async flush(): Promise<void> {
    await this.writing.catch(() => undefined);
  }

  private async persist(state: PersistedWindowState) {
    await writeJsonFileAtomically(this.filePath, state);
  }
}
