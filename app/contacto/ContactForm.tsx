"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function ContactForm() {
  return (
    <Card className="bg-white border-slate-200 shadow-lg">
      <CardHeader>
        <CardTitle className="text-slate-900 text-2xl">Envíanos un mensaje</CardTitle>
        <p className="text-slate-600 text-sm mt-2">
          Cuéntanos sobre tu proyecto y nos pondremos en contacto contigo lo antes posible.
        </p>
      </CardHeader>
      <CardContent>
        <form className="space-y-4">
          <div>
            <label htmlFor="nombre" className="block text-sm font-medium text-slate-700 mb-2">
              Nombre completo
            </label>
            <Input
              id="nombre"
              type="text"
              placeholder="Ej: Juan Pérez"
              className="w-full bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500"
              required
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-2">
              Correo electrónico
            </label>
            <Input
              id="email"
              type="email"
              placeholder="Ej: juan@ejemplo.com"
              className="w-full bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500"
              required
            />
          </div>

          <div>
            <label htmlFor="telefono" className="block text-sm font-medium text-slate-700 mb-2">
              Teléfono
            </label>
            <Input
              id="telefono"
              type="tel"
              placeholder="Ej: +593 99 123 4567"
              className="w-full bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500"
              required
            />
          </div>

          <div>
            <label htmlFor="asunto" className="block text-sm font-medium text-slate-700 mb-2">
              Asunto
            </label>
            <select
              id="asunto"
              className="w-full h-9 rounded-md border border-slate-300 bg-slate-50 px-3 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              required
            >
              <option value="">Selecciona un asunto</option>
              <option value="informacion-propiedad">Información de propiedad</option>
              <option value="vender-terreno">Vender mi terreno</option>
              <option value="vender-casa">Vender mi casa</option>
              <option value="vender-comercial">Vender espacio comercial</option>
              <option value="asesoria">Asesoría inmobiliaria</option>
              <option value="otro">Otro</option>
            </select>
          </div>

          <div>
            <label htmlFor="mensaje" className="block text-sm font-medium text-slate-700 mb-2">
              Mensaje
            </label>
            <textarea
              id="mensaje"
              rows={5}
              placeholder="¿Buscas vivienda, terreno, local u otro tipo de inmueble? Cuéntanos tu proyecto, ubicación, presupuesto y cualquier detalle relevante..."
              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none"
              required
            />
          </div>

          <Button
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-6 text-base"
          >
            Enviar Mensaje
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
