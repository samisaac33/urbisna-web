"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { cityToSlug, MANABI_CITIES } from "@/lib/manabi-cities";

const FEATURED = new Set<string>(["Portoviejo", "Manta"]);

/** Imágenes cuadradas (Unsplash) solo como referencia visual por índice de ciudad. */
const CITY_IMAGES: string[] = [
  "https://images.unsplash.com/photo-1600585154526-990dced4db0d?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1600585154084-4e5fe7c39198?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1518780664697-55e3ad937233?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1605276374104-dee2a0ed3cd6?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1600585152915-d0bec9a53d02?w=400&h=400&fit=crop&q=80",
  "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=400&h=400&fit=crop&q=80",
];

const PROVINCE_WIDE_IMAGE =
  "https://images.unsplash.com/photo-1524661135-423995f22d0b?w=400&h=400&fit=crop&q=80";

type CarouselItem = {
  label: string;
  href: string;
  image: string;
  featured: boolean;
};

function buildItems(): CarouselItem[] {
  const cities = MANABI_CITIES.map((city, i) => ({
    label: city,
    href: `/propiedades/ciudad/${cityToSlug(city)}`,
    image: CITY_IMAGES[i % CITY_IMAGES.length],
    featured: FEATURED.has(city),
  }));
  return [
    ...cities,
    {
      label: "Toda la provincia",
      href: "/propiedades",
      image: PROVINCE_WIDE_IMAGE,
      featured: false,
    },
  ];
}

const CAROUSEL_ITEMS = buildItems();

export default function ManabiCitiesCarousel() {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) return;

    const stepScroll = () => {
      const container = scrollRef.current;
      if (!container) return;

      const first = container.querySelector<HTMLElement>("[data-carousel-item]");
      const gap = 24;
      const step = first ? first.offsetWidth + gap : 144;

      const maxLeft = container.scrollWidth - container.clientWidth;
      if (maxLeft <= 0) return;

      const next = container.scrollLeft + step;
      if (next >= maxLeft - 2) {
        container.scrollTo({ left: 0, behavior: "auto" });
      } else {
        container.scrollTo({ left: next, behavior: "smooth" });
      }
    };

    const id = window.setInterval(stepScroll, 3000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="relative -mx-4 md:mx-0">
      <div
        ref={scrollRef}
        className="flex gap-6 overflow-x-auto px-4 pb-2 pt-1 [scrollbar-width:none] md:px-0 [&::-webkit-scrollbar]:hidden"
        aria-label="Ciudades de Manabí, desplazamiento automático cada pocos segundos"
      >
        {CAROUSEL_ITEMS.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            data-carousel-item
            className="group flex w-[118px] shrink-0 flex-col items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            <div
              className={
                item.featured
                  ? "relative h-[118px] w-[118px] overflow-hidden rounded-full bg-slate-100 shadow-md ring-[3px] ring-cyan-500 ring-offset-[3px] ring-offset-white transition-transform duration-300 group-hover:scale-[1.02]"
                  : "relative h-[118px] w-[118px] overflow-hidden rounded-full bg-slate-100 shadow-sm ring-2 ring-slate-200 transition-transform duration-300 group-hover:scale-[1.02]"
              }
            >
              <Image
                src={item.image}
                alt=""
                fill
                sizes="118px"
                className="object-cover"
              />
            </div>
            <span
              className={
                item.featured
                  ? "max-w-[118px] text-center text-sm font-semibold leading-tight text-cyan-800"
                  : "max-w-[118px] text-center text-sm font-medium leading-tight text-slate-700"
              }
            >
              {item.label}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
