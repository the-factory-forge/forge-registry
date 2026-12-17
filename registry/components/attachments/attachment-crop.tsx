"use client";

import { Dialog } from "@base-ui/react/dialog";
import { CropIcon, PencilIcon, Undo2Icon, MaximizeIcon } from "lucide-react";
import { useCallback, useRef, useState, type PointerEvent } from "react";
import ReactCrop, {
  convertToPixelCrop,
  type PercentCrop,
  type ReactCropProps,
} from "react-image-crop";

import "react-image-crop/dist/ReactCrop.css";

import { Button, IconButton } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";

const defaults = {
  title: "Edit image",
  select: "Crop",
  draw: "Red pen",
  undo: "Undo last line",
  reset: "Use full image",
  selectHint:
    "Drag to select an area. For keyboard controls, choose Crop and adjust the handles with the arrow keys.",
  drawHint: "Drag to draw a red line. Choose Crop to adjust the area.",
  close: "Close",
  cancel: "Cancel",
  confirm: "Attach selection",
  confirmFull: "Attach full image",
  saving: "Preparing…",
  error: "Could not prepare the image. Try a smaller selection.",
};

export type AttachmentCropLabels = Partial<typeof defaults> & {
  handles?: ReactCropProps["ariaLabels"];
};

export interface AttachmentCropProps {
  source: HTMLCanvasElement | ImageBitmap;
  labels?: AttachmentCropLabels;
  onCancel: () => void;
  onConfirm: (png: Blob) => void | Promise<void>;
  maxBytes?: number;
}

type Area = { x: number; y: number; width: number; height: number };

function paint(
  canvas: HTMLCanvasElement,
  source: AttachmentCropProps["source"],
  area: Area,
  lines: Path2D[],
) {
  canvas.width = area.width;
  canvas.height = area.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  context.translate(-area.x, -area.y);
  context.drawImage(source, 0, 0);
  context.strokeStyle = "red";
  context.lineWidth = 3;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const line of lines) context.stroke(line);
}

export function AttachmentCrop({
  source,
  labels,
  onCancel,
  onConfirm,
  maxBytes,
}: AttachmentCropProps) {
  const text = { ...defaults, ...labels };
  const [selection, setSelection] = useState<PercentCrop>();
  const [drawing, setDrawing] = useState(false);
  const [lines, setLines] = useState<Path2D[]>([]);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef<Path2D | null>(null);

  // Store marks in original pixels, even when the pen view magnifies the selected area.
  const full = { x: 0, y: 0, width: source.width, height: source.height };
  const pixels = selection ? convertToPixelCrop(selection, source.width, source.height) : full;
  const left = Math.round(pixels.x);
  const top = Math.round(pixels.y);
  const crop = {
    x: left,
    y: top,
    width: Math.round(pixels.x + pixels.width) - left,
    height: Math.round(pixels.y + pixels.height) - top,
  };
  const valid = crop.width > 0 && crop.height > 0;
  const { x, y, width, height } = drawing ? crop : full;
  const preview = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (canvas) paint(canvas, source, { x, y, width, height }, lines);
    },
    [source, x, y, width, height, lines],
  );

  function trace(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    if (!active.current || !canvas.hasPointerCapture(event.pointerId)) return;
    const rect = canvas.getBoundingClientRect();
    active.current.lineTo(
      x + ((event.clientX - rect.left) * width) / rect.width,
      y + ((event.clientY - rect.top) * height) / rect.height,
    );
    canvas.getContext("2d")?.stroke(active.current);
  }

  async function confirm() {
    setSaving(true);
    setFailed(false);
    try {
      const output = document.createElement("canvas");
      paint(output, source, crop, lines);
      const png = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
      if (!png || !png.size || (maxBytes && png.size > maxBytes)) throw new Error("Invalid PNG");
      await onConfirm(png);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !saving) onCancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Popup
          data-slot="attachment-crop"
          className="fixed inset-0 z-70 flex h-dvh flex-col bg-background text-foreground"
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-5">
            <Dialog.Title className="text-base font-semibold">{text.title}</Dialog.Title>
            <div className="order-last flex w-full flex-wrap items-center justify-center gap-2 sm:order-none sm:w-auto">
              <Button
                aria-pressed={!drawing}
                variant={!drawing ? "primary" : "outline"}
                disabled={saving}
                onClick={() => {
                  if (!drawing && !selection)
                    setSelection({ unit: "%", x: 10, y: 10, width: 80, height: 80 });
                  setDrawing(false);
                }}
              >
                <CropIcon aria-hidden="true" />
                {text.select}
              </Button>
              <Button
                aria-pressed={drawing}
                variant={drawing ? "primary" : "outline"}
                disabled={saving || !valid}
                onClick={() => setDrawing(true)}
              >
                <PencilIcon aria-hidden="true" />
                {text.draw}
              </Button>
              <IconButton
                label={text.undo}
                disabled={saving || !lines.length}
                onClick={() => setLines(lines.slice(0, -1))}
              >
                <Undo2Icon aria-hidden="true" />
              </IconButton>
              <IconButton
                label={text.reset}
                disabled={saving || !selection}
                onClick={() => setSelection(undefined)}
              >
                <MaximizeIcon aria-hidden="true" />
              </IconButton>
            </div>
            <div className="justify-self-end">
              <DialogCloseButton label={text.close} disabled={saving} />
            </div>
          </header>
          <div className="[container-type:size] flex min-h-0 flex-1 items-center justify-center bg-foreground/10 p-4">
            <ReactCrop
              className="shadow-md ring-1 ring-border"
              style={{ width: `min(100cqw, ${(100 * width) / height}cqh)` }}
              crop={drawing ? undefined : selection}
              disabled={drawing || saving}
              ariaLabels={labels?.handles}
              onChange={(_, percent) => setSelection(percent)}
            >
              <canvas
                ref={preview}
                aria-label={text.title}
                className={cn("block w-full touch-none", drawing && "cursor-crosshair")}
                onPointerDown={(event) => {
                  if (!drawing || saving || !event.isPrimary || event.button !== 0) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  active.current = new Path2D();
                  trace(event);
                }}
                onPointerMove={trace}
                onPointerUp={(event) => {
                  if (!active.current || !event.currentTarget.hasPointerCapture(event.pointerId))
                    return;
                  trace(event);
                  setLines([...lines, active.current]);
                  active.current = null;
                }}
                onLostPointerCapture={(event) => {
                  if (!active.current) return;
                  active.current = null;
                  preview(event.currentTarget);
                }}
              />
            </ReactCrop>
          </div>
          <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border p-4">
            <Dialog.Description className="mr-auto text-sm text-muted-foreground sm:min-w-48 sm:flex-1">
              {drawing ? text.drawHint : text.selectHint}
            </Dialog.Description>
            {failed && <ErrorBadge>{text.error}</ErrorBadge>}
            <Button disabled={saving} onClick={onCancel}>
              {text.cancel}
            </Button>
            <Button variant="primary" disabled={saving || !valid} onClick={() => void confirm()}>
              {saving ? text.saving : selection ? text.confirm : text.confirmFull}
            </Button>
          </footer>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
