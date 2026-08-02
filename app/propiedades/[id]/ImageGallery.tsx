'use client';

import { useState } from 'react';
import Image from 'next/image';

interface ImageGalleryProps {
  images: string[];
  title: string;
}

export default function ImageGallery({ images, title }: ImageGalleryProps) {
  const [activeImage, setActiveImage] = useState(0);

  // Si solo hay una imagen, mostrar solo la principal sin miniaturas
  const hasMultipleImages = images.length > 1;

  return (
    <div className="space-y-4">
      {/* Imagen Principal */}
      <div className="relative w-full h-96 md:h-[600px] rounded-2xl overflow-hidden bg-slate-800">
        <Image
          src={images[activeImage] || images[0]}
          alt={`${title} - Imagen ${activeImage + 1}`}
          fill
          className="object-cover transition-opacity duration-300"
          priority={activeImage === 0}
        />
      </div>

      {/* Miniaturas - Solo si hay múltiples imágenes */}
      {hasMultipleImages && (
        <div className="flex gap-2 overflow-x-auto pb-2">
          {images.map((image, index) => (
            <button
              key={index}
              onClick={() => setActiveImage(index)}
              className={`relative w-24 h-24 md:w-32 md:h-32 rounded-lg overflow-hidden flex-shrink-0 transition-all duration-200 ${
                activeImage === index
                  ? 'ring-4 ring-blue-500 scale-105'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Image
                src={image}
                alt={`${title} - Miniatura ${index + 1}`}
                fill
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
