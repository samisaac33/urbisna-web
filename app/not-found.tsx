import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Home, Search } from "lucide-react";
import Navbar from "@/components/Navbar";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-gray-100 flex flex-col">
      <Navbar />
      
      <div className="flex-1 flex items-center justify-center px-4 py-16 min-h-[70vh]">
        <div className="text-center max-w-2xl mx-auto">
          {/* Título 404 */}
          <h1 className="text-8xl md:text-9xl font-bold text-slate-300 mb-4 tracking-tight">
            404
          </h1>
          
          {/* Subtítulo temático */}
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
            ¡Ups! Nos salimos del mapa.
          </h2>
          
          {/* Texto explicativo */}
          <p className="text-lg md:text-xl text-slate-600 mb-8 leading-relaxed">
            Parece que la página que buscas se ha mudado, no existe o la dirección es incorrecta.
          </p>
          
          {/* Botones de acción */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Link href="/">
              <Button 
                size="lg"
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-8 py-6 text-base shadow-lg hover:shadow-xl transition-all"
              >
                <Home className="w-5 h-5 mr-2" />
                Volver al Inicio
              </Button>
            </Link>
            
            <Link href="/propiedades">
              <Button 
                variant="outline"
                size="lg"
                className="border-slate-300 text-slate-700 hover:bg-slate-100 font-medium px-8 py-6 text-base"
              >
                <Search className="w-5 h-5 mr-2" />
                Ver Propiedades
              </Button>
            </Link>
          </div>
          
          {/* Mensaje adicional opcional */}
          <p className="text-sm text-slate-500 mt-8">
            Si crees que esto es un error, puedes{" "}
            <Link href="/contacto" className="text-indigo-600 hover:text-indigo-700 underline font-medium">
              contactarnos
            </Link>
            {" "}y te ayudaremos a encontrar lo que buscas.
          </p>
        </div>
      </div>
    </div>
  );
}
