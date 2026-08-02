import Image from "next/image";
import { HERO_IMAGE } from "@/lib/site-images";

export default function HeroBackground() {
  return (
    <Image
      src={HERO_IMAGE}
      alt="Urbisna — propiedades en Manabí"
      fill
      className="object-cover"
      priority
    />
  );
}
