import { ImagesClient } from "./ImagesClient";
import { PageHeader } from "@/components/shared/PageHeader";

export default function ImagesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Quick Tool"
        title="Optimise Images"
        lede={
          <>
            Drop one or many images. Each is compressed automatically with visually-lossless settings. Tweak format, max width, or crop per image. Download individually or grab everything as a ZIP.
          </>
        }
      />
      <ImagesClient />
    </div>
  );
}
