"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type OpcionMenu = {
  nombre: string;
  ruta: string;
  icono: string;
};

const opciones: OpcionMenu[] = [
  {
    nombre: "Dashboard",
    ruta: "/dashboard",
    icono: "🏠",
  },
  {
    nombre: "Inventario",
    ruta: "/inventario",
    icono: "📦",
  },
  {
    nombre: "Estadísticas",
    ruta: "/estadisticas",
    icono: "📊",
  },
  {
    nombre: "Historial",
    ruta: "/historial",
    icono: "📅",
  },
  {
    nombre: "Configuración",
    ruta: "/configuracion",
    icono: "⚙️",
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);

  function cerrarMenu() {
    setMenuAbierto(false);
  }

  return (
    <>
      <header className="encabezado-movil">
        <button
          type="button"
          className="boton-menu"
          onClick={() => setMenuAbierto(true)}
          aria-label="Abrir menú"
        >
          ☰
        </button>

        <Link href="/dashboard" className="marca-movil">
          <span>🥾</span>
          <strong>Homestead Apparel</strong>
        </Link>
      </header>

      {menuAbierto && (
        <button
          type="button"
          className="fondo-oscuro"
          onClick={cerrarMenu}
          aria-label="Cerrar menú"
        />
      )}

      <aside
        className={`sidebar ${menuAbierto ? "sidebar-abierto" : ""}`}
      >
        <div className="encabezado-sidebar">
          <Link
            href="/dashboard"
            className="marca"
            onClick={cerrarMenu}
          >
            <span className="logo">🥾</span>

            <div>
              <strong>Homestead Apparel</strong>
              <small>Inventory System</small>
            </div>
          </Link>

          <button
            type="button"
            className="boton-cerrar"
            onClick={cerrarMenu}
            aria-label="Cerrar menú"
          >
            ×
          </button>
        </div>

        <nav className="navegacion">
          {opciones.map((opcion) => {
            const activa =
              pathname === opcion.ruta ||
              pathname.startsWith(`${opcion.ruta}/`);

            return (
              <Link
                key={opcion.ruta}
                href={opcion.ruta}
                onClick={cerrarMenu}
                className={`opcion-menu ${
                  activa ? "opcion-activa" : ""
                }`}
              >
                <span className="icono">{opcion.icono}</span>
                <span>{opcion.nombre}</span>
              </Link>
            );
          })}
        </nav>

        <div className="pie-sidebar">
          <div className="usuario">
            <div className="avatar">G</div>

            <div>
              <strong>Guillermo</strong>
              <small>Administrador</small>
            </div>
          </div>
        </div>
      </aside>

      <style jsx>{`
        .encabezado-movil {
          display: none;
        }

        .sidebar {
          position: fixed;
          top: 0;
          left: 0;
          z-index: 50;
          width: 260px;
          height: 100vh;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          background: #111827;
          color: #ffffff;
          border-right: 1px solid #1f2937;
          transition: transform 0.25s ease;
        }

        .encabezado-sidebar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 24px 20px;
          border-bottom: 1px solid #263244;
        }

        .marca {
          display: flex;
          align-items: center;
          gap: 12px;
          color: #ffffff;
          text-decoration: none;
        }

        .marca strong {
          display: block;
          font-size: 17px;
        }

        .marca small {
          display: block;
          margin-top: 3px;
          color: #9ca3af;
          font-size: 11px;
        }

        .logo {
          display: grid;
          place-items: center;
          width: 42px;
          height: 42px;
          border-radius: 12px;
          background: #ffffff;
          font-size: 23px;
        }

        .boton-cerrar {
          display: none;
          border: none;
          background: transparent;
          color: #ffffff;
          font-size: 32px;
          line-height: 1;
          cursor: pointer;
        }

        .navegacion {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 22px 14px;
          flex: 1;
        }

        .opcion-menu {
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 13px 14px;
          border-radius: 11px;
          color: #d1d5db;
          text-decoration: none;
          font-size: 15px;
          font-weight: 600;
          transition:
            background 0.15s ease,
            color 0.15s ease;
        }

        .opcion-menu:hover {
          background: #1f2937;
          color: #ffffff;
        }

        .opcion-activa {
          background: #ffffff;
          color: #111827;
        }

        .opcion-activa:hover {
          background: #ffffff;
          color: #111827;
        }

        .icono {
          width: 25px;
          font-size: 19px;
          text-align: center;
        }

        .pie-sidebar {
          padding: 18px;
          border-top: 1px solid #263244;
        }

        .usuario {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .avatar {
          display: grid;
          place-items: center;
          width: 39px;
          height: 39px;
          border-radius: 50%;
          background: #ffffff;
          color: #111827;
          font-weight: bold;
        }

        .usuario strong {
          display: block;
          font-size: 14px;
        }

        .usuario small {
          display: block;
          margin-top: 3px;
          color: #9ca3af;
          font-size: 12px;
        }

        .fondo-oscuro {
          display: none;
        }

        @media (max-width: 800px) {
          .encabezado-movil {
            position: sticky;
            top: 0;
            z-index: 40;
            height: 64px;
            box-sizing: border-box;
            display: flex;
            align-items: center;
            gap: 15px;
            padding: 0 16px;
            background: #ffffff;
            border-bottom: 1px solid #e5e7eb;
          }

          .boton-menu {
            display: grid;
            place-items: center;
            width: 42px;
            height: 42px;
            padding: 0;
            border: 1px solid #d1d5db;
            border-radius: 10px;
            background: #ffffff;
            color: #111827;
            font-size: 23px;
            cursor: pointer;
          }

          .marca-movil {
            display: flex;
            align-items: center;
            gap: 9px;
            color: #111827;
            text-decoration: none;
            font-size: 17px;
          }

          .sidebar {
            width: min(84vw, 300px);
            transform: translateX(-105%);
            box-shadow: 8px 0 28px rgba(0, 0, 0, 0.22);
          }

          .sidebar-abierto {
            transform: translateX(0);
          }

          .boton-cerrar {
            display: block;
          }

          .fondo-oscuro {
            position: fixed;
            inset: 0;
            z-index: 45;
            display: block;
            width: 100%;
            height: 100%;
            padding: 0;
            border: none;
            background: rgba(0, 0, 0, 0.48);
            cursor: pointer;
          }
        }
      `}</style>
    </>
  );
}
