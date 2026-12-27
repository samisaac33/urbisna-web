'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import Image from 'next/image';
import Link from 'next/link';
import { Trash2, Plus, Pencil, MapPin, DollarSign } from 'lucide-react';
import { Button } from '@/components/ui/button';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface Property {
  id: number;
  title: string;
  price: number;
  location: string;
  image_url: string;
  created_at?: string;
}

export default function AdminPage() {
  const [user, setUser] = useState<any>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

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

      setUser(user);
      loadProperties();
    } catch (err) {
      router.push('/login');
    }
  };

  const loadProperties = async () => {
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('id, title, price, location, image_url, created_at')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading properties:', error);
        return;
      }

      setProperties(data || []);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Estás seguro de que deseas eliminar esta propiedad?')) {
      return;
    }

    try {
      const { error } = await supabase
        .from('properties')
        .delete()
        .eq('id', id);

      if (error) {
        console.error('Error deleting property:', error);
        alert('Error al eliminar la propiedad');
        return;
      }

      // Actualizar el estado local sin recargar
      setProperties(properties.filter((prop) => prop.id !== id));
    } catch (err) {
      console.error('Error:', err);
      alert('Error al eliminar la propiedad');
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
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold">Urbisna Admin</h1>
            <Link
              href="/admin/estudio"
              className="text-sm text-cyan-400 hover:text-cyan-300"
            >
              Estudio IA
            </Link>
            <Link
              href="/admin/catalogo/estudio"
              className="text-sm text-cyan-400 hover:text-cyan-300"
            >
              Estudio catálogo IG
            </Link>
          </div>
          <div className="flex items-center gap-4">
            {user?.email && (
              <span className="text-sm text-gray-300">{user.email}</span>
            )}
            <Button
              onClick={handleLogout}
              variant="destructive"
              className="bg-red-600 hover:bg-red-700"
            >
              Cerrar Sesión
            </Button>
          </div>
        </div>
      </nav>

      {/* Contenedor Principal */}
      <div className="container mx-auto px-6 py-8">
        {/* Encabezado */}
        <div className="flex items-center justify-between mb-8">
          <h2 className="text-3xl font-bold text-gray-900">Mis Propiedades</h2>
          <Link href="/admin/crear">
            <Button className="bg-blue-600 hover:bg-blue-700 text-white">
              <Plus className="w-4 h-4" />
              Nueva Propiedad
            </Button>
          </Link>
        </div>

        {/* Tabla de Propiedades */}
        {properties.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <p className="text-gray-600">No hay propiedades registradas.</p>
          </div>
        ) : (
          <>
            {/* Vista de Tabla - Solo para pantallas medianas y grandes */}
            <div className="bg-white rounded-lg shadow overflow-hidden hidden md:block">
              <table className="w-full">
                <thead className="bg-gray-100 border-b">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                      Imagen
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                      Título
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                      Precio
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                      Ubicación
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {properties.map((property) => (
                    <tr key={property.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="relative w-16 h-16 rounded-md overflow-hidden">
                          <Image
                            src={property.image_url || 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1920&auto=format&fit=crop'}
                            alt={property.title}
                            fill
                            className="object-cover"
                          />
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">
                          {property.title}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          ${property.price?.toLocaleString('es-EC') || 'Consultar'}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">
                          {property.location}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex items-center gap-2">
                          <Link href={`/admin/editar/${property.id}`}>
                            <button
                              className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded flex items-center gap-1"
                            >
                              <Pencil className="w-4 h-4" />
                              Editar
                            </button>
                          </Link>
                          <button
                            onClick={() => handleDelete(property.id)}
                            className="text-red-600 hover:text-red-900 flex items-center gap-2"
                          >
                            <Trash2 className="w-4 h-4" />
                            Borrar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Vista de Tarjetas - Solo para móviles */}
            <div className="block md:hidden space-y-4">
              {properties.map((property) => (
                <div
                  key={property.id}
                  className="bg-gray-900 p-4 rounded-lg mb-4 border border-gray-800"
                >
                  {/* Imagen y Título */}
                  <div className="flex gap-4 mb-4">
                    <div className="relative w-24 h-24 rounded-md overflow-hidden flex-shrink-0">
                      <Image
                        src={property.image_url || 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=1920&auto=format&fit=crop'}
                        alt={property.title}
                        fill
                        className="object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-white font-medium text-base mb-2 line-clamp-2">
                        {property.title}
                      </h3>
                    </div>
                  </div>

                  {/* Precio y Ubicación */}
                  <div className="space-y-2 mb-4">
                    <div className="flex items-center gap-2 text-white">
                      <DollarSign className="w-4 h-4 text-green-400 flex-shrink-0" />
                      <span className="text-sm font-semibold">
                        ${property.price?.toLocaleString('es-EC') || 'Consultar'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-gray-300">
                      <MapPin className="w-4 h-4 text-blue-400 flex-shrink-0" />
                      <span className="text-sm">{property.location}</span>
                    </div>
                  </div>

                  {/* Botones de Acción */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-gray-800">
                    <Link href={`/admin/editar/${property.id}`} className="w-full">
                      <button
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded flex items-center justify-center gap-2"
                      >
                        <Pencil className="w-4 h-4" />
                        Editar
                      </button>
                    </Link>
                    <button
                      onClick={() => handleDelete(property.id)}
                      className="w-full bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded flex items-center justify-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      Borrar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
