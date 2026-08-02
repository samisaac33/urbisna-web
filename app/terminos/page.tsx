import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import {
  getSiteOrigin,
  SITE_EMAIL,
  SITE_LOCATION,
  SITE_PHONE_DISPLAY,
  SITE_PHONE_E164,
} from "@/lib/site";

const canonicalUrl = `${getSiteOrigin()}/terminos`;

export const metadata: Metadata = {
  title: "Términos y Condiciones | Urbisna",
  description:
    "Términos y condiciones de uso del sitio web de Urbisna Inmobiliaria en Manabí, Ecuador.",
  alternates: { canonical: canonicalUrl },
  robots: { index: true, follow: true },
};

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      {/* Contenido Principal */}
      <div className="container mx-auto px-4 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-white mb-8">Términos y Condiciones</h1>
        
        <div className="space-y-6 text-gray-300">
          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">1. Aceptación de los Términos</h2>
            <p className="leading-relaxed">
              Al acceder y utilizar el sitio web de Urbisna, usted acepta estar sujeto a estos Términos y Condiciones 
              y a todas las leyes y regulaciones aplicables en Ecuador. Si no está de acuerdo con alguno de estos términos, 
              le solicitamos que no utilice nuestro sitio web.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">2. Naturaleza del Servicio</h2>
            <p className="leading-relaxed">
              Urbisna es una plataforma digital de intermediación y visualización de propiedades inmobiliarias en la provincia de Manabí, Ecuador. 
              Nuestro servicio consiste en facilitar el contacto entre propietarios y potenciales compradores o inquilinos, 
              así como proporcionar información sobre propiedades disponibles en el mercado inmobiliario ecuatoriano.
            </p>
            <p className="leading-relaxed mt-4">
              Urbisna actúa como intermediario en las transacciones inmobiliarias. No somos propietarios de las propiedades 
              listadas en nuestro sitio web, ni garantizamos la exactitud absoluta de toda la información proporcionada.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">3. Información de Propiedades</h2>
            <p className="leading-relaxed">
              La información sobre las propiedades que se muestra en nuestro sitio web, incluyendo pero no limitándose a 
              precios, ubicaciones, características, dimensiones y disponibilidad, es proporcionada por los propietarios 
              o terceros y puede estar sujeta a cambios sin previo aviso.
            </p>
            <p className="leading-relaxed mt-4">
              Aunque nos esforzamos por mantener la información actualizada y precisa, Urbisna no garantiza la exactitud, 
              integridad o actualidad de toda la información publicada. Los usuarios deben verificar directamente con los 
              propietarios o agentes inmobiliarios cualquier información relevante antes de tomar decisiones de compra, 
              venta o alquiler.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">4. Responsabilidad del Usuario</h2>
            <p className="leading-relaxed">
              Usted es responsable de:
            </p>
            <ul className="list-disc list-inside mt-4 space-y-2 ml-4">
              <li>El uso que haga de nuestro sitio web y de la información contenida en él</li>
              <li>Verificar la veracidad y actualidad de la información de las propiedades antes de realizar cualquier transacción</li>
              <li>Cumplir con todas las leyes y regulaciones aplicables en Ecuador relacionadas con transacciones inmobiliarias</li>
              <li>Mantener la confidencialidad de sus credenciales de acceso, en caso de que tenga una cuenta en nuestro sitio</li>
              <li>No utilizar el sitio web para fines ilegales o no autorizados</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">5. Limitación de Responsabilidad</h2>
            <p className="leading-relaxed">
              Urbisna no será responsable por:
            </p>
            <ul className="list-disc list-inside mt-4 space-y-2 ml-4">
              <li>Pérdidas o daños derivados del uso o la imposibilidad de usar nuestro sitio web</li>
              <li>Errores, inexactitudes u omisiones en la información de las propiedades</li>
              <li>Decisiones comerciales tomadas basándose en la información proporcionada en nuestro sitio web</li>
              <li>Problemas técnicos, interrupciones del servicio o fallos en el sitio web</li>
              <li>Transacciones realizadas entre usuarios fuera de nuestra plataforma</li>
            </ul>
            <p className="leading-relaxed mt-4">
              En ningún caso Urbisna será responsable de daños indirectos, incidentales, especiales o consecuentes, 
              incluyendo pérdida de beneficios o oportunidades comerciales.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">6. Propiedad Intelectual</h2>
            <p className="leading-relaxed">
              Todo el contenido del sitio web de Urbisna, incluyendo textos, gráficos, logotipos, imágenes, compilaciones 
              de datos y software, es propiedad de Urbisna o de sus proveedores de contenido y está protegido por las leyes 
              de propiedad intelectual de Ecuador y tratados internacionales.
            </p>
            <p className="leading-relaxed mt-4">
              Usted no puede reproducir, distribuir, modificar, crear obras derivadas, realizar ingeniería inversa o 
              utilizar cualquier contenido del sitio sin el consentimiento previo y por escrito de Urbisna.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">7. Enlaces a Sitios de Terceros</h2>
            <p className="leading-relaxed">
              Nuestro sitio web puede contener enlaces a sitios web de terceros. Urbisna no tiene control sobre el contenido 
              o las políticas de privacidad de estos sitios externos y no asume responsabilidad por ellos. El acceso a estos 
              sitios es bajo su propio riesgo.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">8. Modificaciones del Servicio</h2>
            <p className="leading-relaxed">
              Urbisna se reserva el derecho de modificar, suspender o discontinuar cualquier aspecto de nuestro sitio web 
              o servicio en cualquier momento, con o sin previo aviso. No seremos responsables ante usted ni ante ningún 
              tercero por cualquier modificación, suspensión o discontinuación del servicio.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">9. Ley Aplicable y Jurisdicción</h2>
            <p className="leading-relaxed">
              Estos Términos y Condiciones se rigen por las leyes de la República del Ecuador. Cualquier disputa que surja 
              de o esté relacionada con estos términos será sometida a la jurisdicción exclusiva de los tribunales competentes 
              de la provincia de Manabí, Ecuador.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">10. Modificaciones de los Términos</h2>
            <p className="leading-relaxed">
              Urbisna se reserva el derecho de modificar estos Términos y Condiciones en cualquier momento. Las modificaciones 
              entrarán en vigor inmediatamente después de su publicación en el sitio web. Es su responsabilidad revisar 
              periódicamente estos términos. El uso continuado del sitio web después de cualquier modificación constituye su 
              aceptación de los nuevos términos.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">11. Contacto</h2>
            <p className="leading-relaxed">
              Si tiene preguntas sobre estos Términos y Condiciones, puede contactarnos a través de:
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
