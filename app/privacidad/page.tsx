import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import {
  getSiteOrigin,
  SITE_EMAIL,
  SITE_LOCATION,
  SITE_PHONE_DISPLAY,
  SITE_PHONE_E164,
} from "@/lib/site";

const canonicalUrl = `${getSiteOrigin()}/privacidad`;

export const metadata: Metadata = {
  title: "Política de Privacidad | Urbisna",
  description:
    "Política de privacidad de Urbisna Inmobiliaria. Información sobre el tratamiento de datos personales en urbisna.com.",
  alternates: { canonical: canonicalUrl },
  robots: { index: true, follow: true },
};

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      {/* Contenido Principal */}
      <div className="container mx-auto px-4 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-white mb-8">Política de Privacidad</h1>
        
        <div className="space-y-6 text-gray-300">
          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">1. Información que Recopilamos</h2>
            <p className="leading-relaxed">
              Urbisna recopila información personal cuando usted utiliza nuestros servicios o se comunica con nosotros. 
              Esta información incluye, pero no se limita a:
            </p>
            <ul className="list-disc list-inside mt-4 space-y-2 ml-4">
              <li>Nombre completo</li>
              <li>Dirección de correo electrónico</li>
              <li>Número de teléfono</li>
              <li>Información sobre propiedades de su interés</li>
              <li>Datos de navegación en nuestro sitio web</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">2. Uso de la Información</h2>
            <p className="leading-relaxed">
              La información personal que recopilamos se utiliza exclusivamente para los siguientes fines:
            </p>
            <ul className="list-disc list-inside mt-4 space-y-2 ml-4">
              <li>Contacto comercial para brindar información sobre propiedades de su interés</li>
              <li>Procesamiento y gestión de consultas y solicitudes de información</li>
              <li>Mejora de nuestros servicios y experiencia del usuario</li>
              <li>Cumplimiento de obligaciones legales y regulatorias</li>
              <li>Envío de comunicaciones relacionadas con nuestros servicios (solo si usted ha dado su consentimiento)</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">3. Protección de Datos</h2>
            <p className="leading-relaxed">
              Urbisna se compromete a proteger la seguridad y confidencialidad de su información personal. 
              Implementamos medidas técnicas y organizativas apropiadas para prevenir el acceso no autorizado, 
              la pérdida, alteración o divulgación de sus datos personales.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">4. Compartir Información con Terceros</h2>
            <p className="leading-relaxed">
              Urbisna no vende, alquila ni comparte su información personal con terceros para fines comerciales. 
              Solo compartiremos su información en las siguientes circunstancias:
            </p>
            <ul className="list-disc list-inside mt-4 space-y-2 ml-4">
              <li>Cuando sea necesario para cumplir con una obligación legal o una orden judicial</li>
              <li>Con proveedores de servicios que actúan en nuestro nombre y bajo estrictos acuerdos de confidencialidad</li>
              <li>Cuando usted haya dado su consentimiento expreso para compartir dicha información</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">5. Sus Derechos</h2>
            <p className="leading-relaxed">
              Usted tiene derecho a:
            </p>
            <ul className="list-disc list-inside mt-4 space-y-2 ml-4">
              <li>Acceder a sus datos personales que tenemos en nuestros registros</li>
              <li>Solicitar la corrección de información inexacta o incompleta</li>
              <li>Solicitar la eliminación de sus datos personales</li>
              <li>Oponerse al procesamiento de sus datos personales para ciertos fines</li>
              <li>Retirar su consentimiento en cualquier momento</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">6. Cookies y Tecnologías Similares</h2>
            <p className="leading-relaxed">
              Nuestro sitio web utiliza cookies y tecnologías similares para mejorar su experiencia de navegación 
              y analizar el tráfico del sitio. Puede configurar su navegador para rechazar cookies, aunque esto 
              puede afectar algunas funcionalidades del sitio.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">7. Cambios a esta Política</h2>
            <p className="leading-relaxed">
              Urbisna se reserva el derecho de modificar esta Política de Privacidad en cualquier momento. 
              Los cambios serán publicados en esta página con la fecha de actualización correspondiente. 
              Le recomendamos revisar periódicamente esta política para estar informado sobre cómo protegemos su información.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">8. Contacto</h2>
            <p className="leading-relaxed">
              Si tiene preguntas, inquietudes o solicitudes relacionadas con esta Política de Privacidad o el 
              tratamiento de sus datos personales, puede contactarnos a través de:
            </p>
            <ul className="list-none mt-4 space-y-2 ml-4">
              <li className="flex items-start">
                <span className="font-medium text-white mr-2">Email:</span>
                <a href={`mailto:${SITE_EMAIL}`} className="text-indigo-400 hover:text-indigo-300 transition-colors">
                  {SITE_EMAIL}
                </a>
              </li>
              <li className="flex items-start">
                <span className="font-medium text-white mr-2">Teléfono:</span>
                <a href={`tel:${SITE_PHONE_E164}`} className="text-indigo-400 hover:text-indigo-300 transition-colors">
                  {SITE_PHONE_DISPLAY}
                </a>
              </li>
              <li className="flex items-start">
                <span className="font-medium text-white mr-2">Ubicación:</span>
                <span>{SITE_LOCATION}</span>
              </li>
            </ul>
          </section>

          <div className="mt-8 pt-6 border-t border-slate-700 text-sm text-gray-400">
            <p>Última actualización: Enero 2026</p>
          </div>
        </div>
      </div>
    </div>
  );
}
