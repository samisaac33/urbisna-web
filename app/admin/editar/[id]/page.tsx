'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { X } from 'lucide-react';
import { MANABI_CITIES } from '@/lib/manabi-cities';
import { SITE_PHONE_DIGITS } from '@/lib/site';
import { uploadPropertyImage } from '@/lib/upload-property-image';

type UploadStatus = 'compressing' | 'uploading' | null;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default function EditarPropiedadPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [imageUploadStatus, setImageUploadStatus] = useState<UploadStatus>(null);
  const [hasNewImage, setHasNewImage] = useState(false);
  const [galleryUploadStatus, setGalleryUploadStatus] = useState<UploadStatus>(null);
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);

  // Estados del formulario
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    price: '',
    location: '',
    type: '',
    bedrooms: '0',
    bathrooms: '0',
    area_m2: '0',
    contact_phone: SITE_PHONE_DIGITS,
    image_url: '',
  });

  useEffect(() => {
    checkUser();
  }, []);

  const checkUser = async () => {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      
      if (error || !user) {
        router.push('/login');
        return;
      }

      loadProperty();
    } catch (err) {
      router.push('/login');
    }
  };

  const loadProperty = async () => {
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        console.error('Error loading property:', error);
        alert('Error al cargar la propiedad');
        router.push('/admin');
        return;
      }

      if (data) {
        setFormData({
          title: data.title || '',
          description: data.description || '',
          price: data.price?.toString() || '0',
          location: data.location || '',
          type: data.type || '',
          bedrooms: data.bedrooms?.toString() || '0',
          bathrooms: data.bathrooms?.toString() || '0',
          area_m2: data.area_m2?.toString() || '0',
          contact_phone: data.contact_phone || SITE_PHONE_DIGITS,
          image_url: data.image_url || '',
        });

        // Cargar galería de imágenes
        let galleryArray: string[] = [];
        if (data.gallery) {
          if (typeof data.gallery === 'string') {
            try {
              galleryArray = JSON.parse(data.gallery);
            } catch {
              galleryArray = [];
            }
          } else if (Array.isArray(data.gallery)) {
            galleryArray = data.gallery;
          }
        }
        setGalleryUrls(galleryArray || []);
      }

      setLoading(false);
    } catch (err) {
      console.error('Error:', err);
      alert('Error al cargar la propiedad');
      router.push('/admin');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setHasNewImage(true);

    try {
      const publicUrl = await uploadPropertyImage(supabase, file, setImageUploadStatus);

      setFormData((prev) => ({
        ...prev,
        image_url: publicUrl,
      }));
    } catch (error: unknown) {
      console.error('Error uploading image:', error);
      const message = error instanceof Error ? error.message : 'Error al subir la imagen';
      alert(message);
      setHasNewImage(false);
    } finally {
      setImageUploadStatus(null);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const filesArray = Array.from(files);

    try {
      const uploadedUrls: string[] = [];

      for (let i = 0; i < filesArray.length; i++) {
        const file = filesArray[i];
        const publicUrl = await uploadPropertyImage(supabase, file, setGalleryUploadStatus);
        uploadedUrls.push(publicUrl);
      }

      setGalleryUrls((prev) => [...prev, ...uploadedUrls]);
    } catch (error: unknown) {
      console.error('Error uploading gallery:', error);
      const message =
        error instanceof Error ? error.message : 'Error al subir las imágenes de la galería';
      alert(message);
    } finally {
      setGalleryUploadStatus(null);
    }
  };

  const handleDeleteGalleryImage = (indexToDelete: number) => {
    setGalleryUrls((prev) => prev.filter((_, index) => index !== indexToDelete));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);

    try {
      // Convertir valores numéricos a números
      const dataToUpdate = {
        title: formData.title,
        description: formData.description || null,
        price: parseFloat(formData.price) || 0,
        location: formData.location,
        type: formData.type || null,
        bedrooms: parseInt(formData.bedrooms) || 0,
        bathrooms: parseInt(formData.bathrooms) || 0,
        area_m2: parseFloat(formData.area_m2) || 0,
        contact_phone: formData.contact_phone || SITE_PHONE_DIGITS,
        // Si no hay nueva imagen, mantener la URL antigua
        image_url: formData.image_url || null,
        gallery: galleryUrls.length > 0 ? galleryUrls : null,
      };

      const { error } = await supabase
        .from('properties')
        .update(dataToUpdate)
        .eq('id', id);

      if (error) {
        alert(error.message);
        setSaving(false);
        return;
      }

      alert('Propiedad actualizada!');
      router.push('/admin');
    } catch (err: any) {
      alert(err.message || 'Error al actualizar la propiedad');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-600">Cargando...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navbar Admin */}
      <nav className="bg-black text-white px-6 py-4">
        <div className="container mx-auto flex items-center justify-between">
          <Link href="/admin" className="text-xl font-bold hover:opacity-80">
            Urbisna Admin
          </Link>
          <Link href="/admin">
            <Button variant="outline" className="bg-gray-800 text-white border-gray-700 hover:bg-gray-700">
              Volver al Dashboard
            </Button>
          </Link>
        </div>
      </nav>

      {/* Contenedor Principal */}
      <div className="container mx-auto px-6 py-8 max-w-4xl">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Editar Propiedad</h1>

        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-8 space-y-6">
          {/* Título */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-2">
              Título *
            </label>
            <Input
              id="title"
              name="title"
              type="text"
              value={formData.title}
              onChange={handleChange}
              required
              className="w-full"
              placeholder="Ej: Casa moderna en Portoviejo"
            />
          </div>

          {/* Descripción */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
              Descripción
            </label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Describe la propiedad..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Precio */}
            <div>
              <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-2">
                Precio *
              </label>
              <Input
                id="price"
                name="price"
                type="number"
                min="0"
                step="0.01"
                value={formData.price}
                onChange={handleChange}
                required
                className="w-full"
                placeholder="0.00"
              />
            </div>

            {/* Ubicación (Ciudad) */}
            <div>
              <label htmlFor="location" className="block text-sm font-medium text-gray-700 mb-2">
                Ubicación (Ciudad) *
              </label>
              <select
                id="location"
                name="location"
                value={formData.location}
                onChange={handleChange}
                required
                className="h-9 w-full rounded-md border border-gray-300 bg-white px-3 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Selecciona una ciudad</option>
                {MANABI_CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tipo */}
          <div>
            <label htmlFor="type" className="block text-sm font-medium text-gray-700 mb-2">
              Tipo de Propiedad
            </label>
            <select
              id="type"
              name="type"
              value={formData.type}
              onChange={handleChange}
              className="h-9 w-full rounded-md border border-gray-300 bg-white px-3 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">Selecciona un tipo</option>
              <option value="Casa">Casa</option>
              <option value="Departamento">Departamento</option>
              <option value="Terreno">Terreno</option>
              <option value="Local Comercial">Local Comercial</option>
              <option value="Finca">Finca</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Habitaciones */}
            <div>
              <label htmlFor="bedrooms" className="block text-sm font-medium text-gray-700 mb-2">
                Habitaciones
              </label>
              <Input
                id="bedrooms"
                name="bedrooms"
                type="number"
                min="0"
                value={formData.bedrooms}
                onChange={handleChange}
                className="w-full"
                placeholder="0"
              />
            </div>

            {/* Baños */}
            <div>
              <label htmlFor="bathrooms" className="block text-sm font-medium text-gray-700 mb-2">
                Baños
              </label>
              <Input
                id="bathrooms"
                name="bathrooms"
                type="number"
                min="0"
                value={formData.bathrooms}
                onChange={handleChange}
                className="w-full"
                placeholder="0"
              />
            </div>

            {/* Área (m²) */}
            <div>
              <label htmlFor="area_m2" className="block text-sm font-medium text-gray-700 mb-2">
                Área (m²)
              </label>
              <Input
                id="area_m2"
                name="area_m2"
                type="number"
                min="0"
                step="0.01"
                value={formData.area_m2}
                onChange={handleChange}
                className="w-full"
                placeholder="0"
              />
            </div>
          </div>

          {/* Teléfono de Contacto */}
          <div>
            <label htmlFor="contact_phone" className="block text-sm font-medium text-gray-700 mb-2">
              Teléfono de Contacto
            </label>
            <Input
              id="contact_phone"
              name="contact_phone"
              type="text"
              value={formData.contact_phone}
              onChange={handleChange}
              className="w-full"
              placeholder={SITE_PHONE_DIGITS}
            />
          </div>

          {/* Subida de Imagen de Portada */}
          <div>
            <label htmlFor="image_file" className="block text-sm font-medium text-gray-700 mb-2">
              Foto de Portada
            </label>
            <input
              id="image_file"
              name="image_file"
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              disabled={imageUploadStatus !== null}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
            />
            {imageUploadStatus && (
              <p className="mt-2 text-sm text-blue-600">
                {imageUploadStatus === 'compressing' ? 'Comprimiendo imagen...' : 'Subiendo imagen...'}
              </p>
            )}
            {formData.image_url && !imageUploadStatus && (
              <div className="mt-4">
                <p className="text-sm text-gray-600 mb-2">
                  {hasNewImage ? 'Nueva imagen (vista previa):' : 'Imagen actual:'}
                </p>
                <div className="relative w-32 h-32 rounded-md overflow-hidden border border-gray-300">
                  <img
                    src={formData.image_url}
                    alt="Vista previa"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Galería de Imágenes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Galería de Imágenes
            </label>
            
            {/* Grid de Imágenes Actuales */}
            {galleryUrls.length > 0 && (
              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2">Imágenes actuales ({galleryUrls.length}):</p>
                <div className="grid grid-cols-4 gap-3">
                  {galleryUrls.map((url, index) => (
                    <div
                      key={index}
                      className="relative w-full aspect-square rounded-md overflow-hidden border border-gray-300 group"
                    >
                      <img
                        src={url}
                        alt={`Galería ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteGalleryImage(index)}
                        className="absolute top-1 right-1 bg-red-600 hover:bg-red-700 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Borrar imagen"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Input para Agregar Más Fotos */}
            <div>
              <input
                id="gallery_files"
                name="gallery_files"
                type="file"
                accept="image/*"
                multiple
                onChange={handleGalleryUpload}
                disabled={galleryUploadStatus !== null}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
              />
              {galleryUploadStatus && (
                <p className="mt-2 text-sm text-blue-600">
                  {galleryUploadStatus === 'compressing'
                    ? 'Comprimiendo fotos...'
                    : 'Subiendo fotos...'}
                </p>
              )}
              {galleryUrls.length === 0 && !galleryUploadStatus && (
                <p className="mt-2 text-sm text-gray-500">
                  No hay imágenes en la galería. Selecciona imágenes para agregar.
                </p>
              )}
            </div>
          </div>

          {/* Botones */}
          <div className="flex gap-4 pt-4">
            <Link href="/admin" className="flex-1">
              <Button
                type="button"
                variant="outline"
                className="w-full bg-gray-100 hover:bg-gray-200 text-gray-900"
              >
                Cancelar
              </Button>
            </Link>
            <Button
              type="submit"
              disabled={saving || imageUploadStatus !== null || galleryUploadStatus !== null}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving
                ? 'Actualizando...'
                : imageUploadStatus
                  ? imageUploadStatus === 'compressing'
                    ? 'Comprimiendo imagen...'
                    : 'Subiendo imagen...'
                  : galleryUploadStatus
                    ? galleryUploadStatus === 'compressing'
                      ? 'Comprimiendo galería...'
                      : 'Subiendo galería...'
                    : 'Actualizar Propiedad'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
