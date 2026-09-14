"use client";

import { useRef, useState } from "react";
import ReactCrop, { type Crop, type PixelCrop, centerCrop, makeAspectCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { Crop as CropIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type CropResultPx = { x: number; y: number; width: number; height: number };

type Props = {
  imageUrl: string;
  initialCrop?: CropResultPx;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (crop: CropResultPx) => void;
};

const ASPECTS: { label: string; value: number | undefined }[] = [
  { label: "Free", value: undefined },
  { label: "16:9", value: 16 / 9 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:2", value: 3 / 2 },
  { label: "1:1", value: 1 },
  { label: "9:16", value: 9 / 16 },
];

export function CropDialog({ imageUrl, open, onOpenChange, onApply }: Props) {
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [aspect, setAspect] = useState<number | undefined>(undefined);
  const imgRef = useRef<HTMLImageElement>(null);

  function onImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    // Default to a centered 80% crop using current aspect (or free → match natural ratio)
    const a = aspect ?? naturalWidth / naturalHeight;
    const initial = centerCrop(
      makeAspectCrop({ unit: "%", width: 80 }, a, naturalWidth, naturalHeight),
      naturalWidth,
      naturalHeight
    );
    setCrop(initial);
  }

  function apply() {
    const img = imgRef.current;
    if (!img || !completedCrop) {
      onOpenChange(false);
      return;
    }
    // react-image-crop's PixelCrop is in displayed-image pixels, so scale to natural pixels.
    const scaleX = img.naturalWidth / img.width;
    const scaleY = img.naturalHeight / img.height;
    onApply({
      x: Math.max(0, Math.round(completedCrop.x * scaleX)),
      y: Math.max(0, Math.round(completedCrop.y * scaleY)),
      width: Math.round(completedCrop.width * scaleX),
      height: Math.round(completedCrop.height * scaleY),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CropIcon className="h-4 w-4" /> Crop image
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-3">
          <Label>Aspect</Label>
          <Select
            value={aspect ? String(aspect) : "free"}
            onValueChange={(v) => setAspect(v === "free" ? undefined : Number(v))}
          >
            <SelectTrigger className="h-8 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ASPECTS.map((a) => (
                <SelectItem key={a.label} value={a.value ? String(a.value) : "free"}>
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="image-surface flex max-h-[60vh] justify-center overflow-auto rounded-md p-2">
          <ReactCrop
            crop={crop}
            onChange={(c) => setCrop(c)}
            onComplete={(c) => setCompletedCrop(c)}
            aspect={aspect}
            keepSelection
          >
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Crop preview"
              onLoad={onImageLoad}
              style={{ maxHeight: "60vh", display: "block" }}
            />
          </ReactCrop>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={apply} disabled={!completedCrop || completedCrop.width === 0}>
            Apply crop
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
