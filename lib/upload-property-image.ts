import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImageForUpload } from "@/lib/compress-image";

const BUCKET = "property-images";

export async function uploadPropertyImage(
  supabase: SupabaseClient,
  file: File,
  onStatus?: (status: "compressing" | "uploading") => void,
): Promise<string> {
  onStatus?.("compressing");
  const compressedFile = await compressImageForUpload(file);

  onStatus?.("uploading");
  const filePath = compressedFile.name;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, compressedFile);

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}
