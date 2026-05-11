import { ImagesClient } from "./ImagesClient";

export default function ImagesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <p className="eyebrow">Quick tool</p>
        <h1 className="font-display text-3xl tracking-tight">Optimise images</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Drop one or many images. Each is compressed automatically with visually-lossless settings.
          Tweak format, max width, or crop per image. Download individually or grab everything as a ZIP.
        </p>
      </header>
      <ImagesClient />
    </div>
  );
}
