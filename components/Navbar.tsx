"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Menu, X } from "lucide-react";

export default function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <>
      <nav className="border-b border-slate-200 bg-white shadow-sm">
        <div className="container mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="flex items-center gap-3 shrink-0 min-w-0 rounded-md -m-1 p-1 hover:bg-slate-50/80 transition-colors"
            >
              <Image
                src="/logo.png"
                alt=""
                width={160}
                height={48}
                className="h-9 w-auto object-contain object-left shrink-0"
                priority
              />
              <span className="text-xl font-bold tracking-tight text-slate-900 truncate">
                Urbisna
              </span>
            </Link>
            <div className="hidden md:flex items-center gap-6">
              <Link href="/" className="text-slate-700 hover:text-cyan-600 transition-colors font-medium">
                Inicio
              </Link>
              <Link href="/propiedades" className="text-slate-700 hover:text-cyan-600 transition-colors font-medium">
                Propiedades
              </Link>
              <Link href="/contacto" className="text-slate-700 hover:text-cyan-600 transition-colors font-medium">
                Contacto
              </Link>
            </div>
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="md:hidden text-slate-800 hover:text-cyan-600 transition-colors p-1"
              aria-label="Toggle menu"
            >
              {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div className="md:hidden bg-slate-50 border-b border-slate-200 w-full">
          <div className="container mx-auto px-4 py-4 space-y-1">
            <Link
              href="/"
              className="block text-slate-800 hover:text-cyan-600 font-medium transition-colors py-2"
              onClick={() => setIsMenuOpen(false)}
            >
              Inicio
            </Link>
            <Link
              href="/propiedades"
              className="block text-slate-800 hover:text-cyan-600 font-medium transition-colors py-2"
              onClick={() => setIsMenuOpen(false)}
            >
              Propiedades
            </Link>
            <Link
              href="/contacto"
              className="block text-slate-800 hover:text-cyan-600 font-medium transition-colors py-2"
              onClick={() => setIsMenuOpen(false)}
            >
              Contacto
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
