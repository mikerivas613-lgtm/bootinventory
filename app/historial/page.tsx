"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { categoriasInventario } from "../../lib/categoriasInventario";
import { supabase } from "../../lib/supabase";

type Cierre = {
  id: number;
  fecha_cierre: string;
  nota?: string | null;
};

type CierreConCantidad = Cierre & {
  cantidadProductos: number;
};

export default function HistorialPage() {
  const [cierres, setCierres] = useState<CierreConCantidad[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensajeError, setMensajeError] = useState("");
  const [mensajeErrorEliminacion, setMensajeErrorEliminacion] = useState("");
  const [cierreEliminandoId, setCierreEliminandoId] = useState<number | null>(
    null
  );

  useEffect(() => {
    async function cargarHistorial() {
      setCargando(true);
      setMensajeError("");

      const { data: cierresGuardados, error: errorCierres } = await supabase
        .from("cierres_inventario")
        .select("id, fecha_cierre, nota")
        .order("fecha_cierre", { ascending: false });

      if (errorCierres) {
        console.error(errorCierres);
        setMensajeError("No se pudo cargar el historial de cierres.");
        setCargando(false);
        return;
      }

      const cierresConCantidad = await Promise.all(
        (cierresGuardados ?? []).map(async (cierre) => {
          const { count, error: errorCantidad } = await supabase
            .from("inventarios_semanales")
            .select("id", {
              count: "exact",
              head: true,
            })
            .eq("cierre_id", cierre.id)
            .in("categoria", categoriasInventario);

          if (errorCantidad) {
            console.error(errorCantidad);
          }

          return {
            ...cierre,
            cantidadProductos: count ?? 0,
          };
        })
      );

      setCierres(cierresConCantidad);
      setCargando(false);
    }

    cargarHistorial();
  }, []);

  function formatearFechaCierre(fecha: string) {
    return new Intl.DateTimeFormat("es-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(fecha));
  }

  async function eliminarCierre(cierre: CierreConCantidad) {
    if (cierreEliminandoId !== null) return;

    const fechaCierre = formatearFechaCierre(cierre.fecha_cierre);
    const confirmado = window.confirm(
      `¿Deseas eliminar el cierre del ${fechaCierre}? Se eliminarán también todos los productos guardados en este cierre. Esta acción no se puede deshacer.`
    );

    if (!confirmado) return;

    setMensajeErrorEliminacion("");
    setCierreEliminandoId(cierre.id);

    const { error: errorProductos } = await supabase
      .from("inventarios_semanales")
      .delete()
      .eq("cierre_id", cierre.id);

    if (errorProductos) {
      console.error(errorProductos);
      setMensajeErrorEliminacion(
        `No se pudieron eliminar los productos del cierre del ${fechaCierre}. El cierre no fue eliminado.`
      );
      setCierreEliminandoId(null);
      return;
    }

    const { data: cierreEliminado, error: errorCierre } = await supabase
      .from("cierres_inventario")
      .delete()
      .eq("id", cierre.id)
      .select("id")
      .maybeSingle();

    if (errorCierre || !cierreEliminado) {
      console.error(errorCierre);
      setMensajeErrorEliminacion(
        `Los productos asociados se eliminaron, pero no se pudo eliminar el cierre del ${fechaCierre}.`
      );
      setCierreEliminandoId(null);
      return;
    }

    setCierres((cierresActuales) =>
      cierresActuales.filter((cierreActual) => cierreActual.id !== cierre.id)
    );
    setMensajeErrorEliminacion("");
    setCierreEliminandoId(null);
  }

  return (
    <main style={estiloPagina}>
      <div style={contenedor}>
        <header style={encabezado}>
          <div>
            <p style={subtitulo}>Inventario</p>
            <h1 style={titulo}>Historial de cierres</h1>
            <p style={descripcion}>
              Aquí aparecen todos los cierres de inventario guardados.
            </p>
          </div>

          <Link href="/dashboard" style={botonVolver}>
            Volver al Dashboard
          </Link>
        </header>

        {cargando && (
          <section style={tarjetaMensaje}>
            <p style={textoMensaje}>Cargando historial...</p>
          </section>
        )}

        {!cargando && mensajeError && (
          <section style={tarjetaError}>
            <strong>No se pudo cargar el historial</strong>
            <p style={textoError}>{mensajeError}</p>
          </section>
        )}

        {!cargando && mensajeErrorEliminacion && (
          <section style={{ ...tarjetaError, marginBottom: "16px" }}>
            <strong>No se pudo completar la eliminación</strong>
            <p style={textoError}>{mensajeErrorEliminacion}</p>
          </section>
        )}

        {!cargando && !mensajeError && cierres.length === 0 && (
          <section style={tarjetaMensaje}>
            <strong>No hay cierres guardados</strong>
            <p style={textoMensaje}>
              Cuando guardes un cierre de inventario, aparecerá aquí.
            </p>
          </section>
        )}

        {!cargando && !mensajeError && cierres.length > 0 && (
          <section style={listaCierres}>
            {cierres.map((cierre) => (
              <article key={cierre.id} style={tarjetaCierre}>
                <div style={informacionCierre}>
                  <div style={iconoCalendario}>📅</div>

                  <div>
                    <p style={etiquetaSemana}>Fecha y hora del cierre</p>

                    <h2 style={fechaSemana}>
                      {formatearFechaCierre(cierre.fecha_cierre)}
                    </h2>

                    <p style={fechaGuardado}>
                      Cierre de inventario
                    </p>
                  </div>
                </div>

                <div style={resumenCierre}>
                  <div>
                    <span style={numeroProductos}>
                      {cierre.cantidadProductos}
                    </span>

                    <span style={textoProductos}>
                      {cierre.cantidadProductos === 1
                        ? " producto guardado"
                        : " productos guardados"}
                    </span>
                  </div>

                  <div style={botonesAccion}>
                    <Link
                      href={`/historial/${cierre.id}`}
                      style={botonDetalles}
                    >
                      Ver detalle
                    </Link>

                    <Link
                      href={`/comparar/${cierre.id}`}
                      style={botonComparar}
                    >
                      Comparar
                    </Link>

                    <button
                      type="button"
                      style={{
                        ...botonEliminar,
                        ...(cierreEliminandoId !== null
                          ? botonEliminarDesactivado
                          : {}),
                      }}
                      onClick={() => eliminarCierre(cierre)}
                      disabled={cierreEliminandoId !== null}
                    >
                      {cierreEliminandoId === cierre.id
                        ? "Eliminando..."
                        : "Eliminar cierre"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

const estiloPagina = {
  minHeight: "100vh",
  background: "#f3f4f6",
  padding: "24px",
  fontFamily: "Arial, Helvetica, sans-serif",
  color: "#171717",
};

const contenedor = {
  width: "100%",
  maxWidth: "1000px",
  margin: "0 auto",
};

const encabezado = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "20px",
  marginBottom: "28px",
  flexWrap: "wrap" as const,
};

const subtitulo = {
  margin: "0 0 6px",
  color: "#777",
  fontSize: "14px",
};

const titulo = {
  margin: 0,
  fontSize: "32px",
};

const descripcion = {
  margin: "8px 0 0",
  color: "#666",
};

const botonVolver = {
  display: "inline-block",
  padding: "12px 16px",
  borderRadius: "11px",
  background: "#111",
  color: "#fff",
  textDecoration: "none",
  fontWeight: "bold",
};

const listaCierres = {
  display: "flex",
  flexDirection: "column" as const,
  gap: "16px",
};

const tarjetaCierre = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "24px",
  padding: "20px",
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: "16px",
  flexWrap: "wrap" as const,
};

const informacionCierre = {
  display: "flex",
  alignItems: "center",
  gap: "16px",
};

const iconoCalendario = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  width: "52px",
  height: "52px",
  background: "#f3f4f6",
  borderRadius: "14px",
  fontSize: "25px",
};

const etiquetaSemana = {
  margin: "0 0 5px",
  color: "#777",
  fontSize: "14px",
};

const fechaSemana = {
  margin: 0,
  fontSize: "20px",
  textTransform: "capitalize" as const,
};

const fechaGuardado = {
  margin: "7px 0 0",
  color: "#666",
  fontSize: "14px",
};

const resumenCierre = {
  display: "flex",
  alignItems: "center",
  gap: "20px",
  flexWrap: "wrap" as const,
};

const numeroProductos = {
  fontSize: "24px",
  fontWeight: "bold",
};

const textoProductos = {
  color: "#666",
};

const botonesAccion = {
  display: "flex",
  gap: "10px",
  flexWrap: "wrap" as const,
};

const botonDetalles = {
  display: "inline-block",
  padding: "11px 15px",
  borderRadius: "10px",
  background: "#111",
  color: "#fff",
  textDecoration: "none",
  fontWeight: "bold",
};

const botonComparar = {
  ...botonDetalles,
  background: "#2563eb",
};

const botonEliminar = {
  padding: "11px 15px",
  border: "none",
  borderRadius: "10px",
  background: "#dc2626",
  color: "#fff",
  fontFamily: "inherit",
  fontSize: "inherit",
  fontWeight: "bold",
  cursor: "pointer",
};

const botonEliminarDesactivado = {
  background: "#f87171",
  cursor: "not-allowed",
};

const tarjetaMensaje = {
  padding: "28px",
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: "16px",
  textAlign: "center" as const,
};

const textoMensaje = {
  margin: "8px 0 0",
  color: "#666",
};

const tarjetaError = {
  padding: "22px",
  background: "#fff7f7",
  border: "1px solid #fecaca",
  borderRadius: "16px",
};

const textoError = {
  margin: "8px 0 0",
  color: "#991b1b",
};
