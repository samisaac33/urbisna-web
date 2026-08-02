import imageCompression from "browser-image-compression";

const MAX_FILE_SIZE_MB = 15;
const COMPRESSION_OPTIONS = {
  maxSizeMB: 1.2,
  maxWidthOrHeight: 1920,
  useWebWorker: true,
  fileType: "image/webp" as const,
  initialQuality: 0.85,
};

export function createCompressedImageFileName(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(7)}.webp`;
}

export async function compressImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("El archivo seleccionado no es una imagen válida.");
  }

  const sizeMb = file.size / (1024 * 1024);
  if (sizeMb > MAX_FILE_SIZE_MB) {
    throw new Error(
      `La imagen es demasiado grande (${sizeMb.toFixed(1)} MB). El máximo permitido es ${MAX_FILE_SIZE_MB} MB.`,
    );
  }

  const compressed = await imageCompression(file, COMPRESSION_OPTIONS);
  const fileName = createCompressedImageFileName();

  return new File([compressed], fileName, {
    type: COMPRESSION_OPTIONS.fileType,
    lastModified: Date.now(),
  });
}
