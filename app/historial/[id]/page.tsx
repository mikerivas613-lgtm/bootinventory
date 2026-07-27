"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { categoriasInventario } from "../../../lib/categoriasInventario";
import { supabase } from "../../../lib/supabase";

type Cantidades = Record<string, number>;

type Cierre = {
  id: number;
  fecha_cierre: string;
  nota: string | null;
};

type ProductoGuardado = {
  id: number;
  cierre_id: number;
  producto_id: number;
  nombre: string;
  categoria: string;
  imagen: string | null;
  tallas: Cantidades | null;
};

export default function DetalleHistorialPage() {
  const params = useParams();
  const cierreId = Number(params.id);

  const [cierre, setCierre] = useState<Cierre | null>(null);
  const [productos, setProductos] = useState<ProductoGuardado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensajeError, setMensajeError] = useState("");

  useEffect(() => {
    async function cargarDetalle() {
      setCargando(true);
      setMensajeError("");

      if (!cierreId || Number.isNaN(cierreId)) {
        setMensajeError("El cierre solicitado no es válido.");
        setCargando(false);
        return;
      }

      const { data: cierreGuardado, error: errorCierre } = await supabase
        .from("cierres_inventario")
        .select("id, fecha_cierre, nota")
        .eq("id", cierreId)
        .single();

      if (errorCierre || !cierreGuardado) {
        console.error(errorCierre);
        setMensajeError("No se pudo encontrar este cierre de inventario.");
        setCargando(false);
        return;
      }

      const { data: productosGuardados, error: errorProductos } =
        await supabase
          .from("inventarios_semanales")
          .select(
            "id, cierre_id, producto_id, nombre, categoria, imagen, tallas"
          )
          .eq("cierre_id", cierreId)
          .in("categoria", categoriasInventario)
          .order("categoria", { ascending: true })
          .order("nombre", { ascending: true });

      if (errorProductos) {
        console.error(errorProductos);
        setMensajeError("No se pudieron cargar los productos guardados.");
        setCargando(false);
        return;
      }

      setCierre(cierreGuardado);
      setProductos(productosGuardados ?? []);
      setCargando(false);
    }

    cargarDetalle();
  }, [cierreId]);

  function calcularTotalProducto(tallas: Cantidades | null) {
    return Object.values(tallas ?? {}).reduce(
      (total, cantidad) => total + Number(cantidad || 0),
      0
    );
  }

  function formatearFechaCierre(fecha: string) {
    return new Intl.DateTimeFormat("es-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(fecha));
  }

  const totalPares = productos.reduce(
    (total, producto) => total + calcularTotalProducto(producto.tallas),
    0
  );

  return (
    <main style={estiloPagina}>
      <div style={contenedor}>
        <header style={encabezado}>
          <div>
            <p style={subtitulo}>Historial de inventario</p>

            <h1 style={titulo}>
              {cierre
                ? `Inventario del ${formatearFechaCierre(cierre.fecha_cierre)}`
                : "Detalle del inventario"}
            </h1>

            {cierre && (
              <p style={descripcion}>
                {cierre.nota || "Cierre de inventario"}
              </p>
            )}
          </div>

          <div style={botonesNavegacion}>
            <Link href="/historial" style={botonVolver}>
              Volver al historial
            </Link>

            <Link href={`/comparar/${cierreId}`} style={botonComparar}>
              Comparar
            </Link>
          </div>
        </header>

        {cargando && (
          <section style={tarjetaMensaje}>
            <p style={textoMensaje}>Cargando inventario guardado...</p>
          </section>
        )}

        {!cargando && mensajeError && (
          <section style={tarjetaError}>
            <strong>No se pudo cargar el detalle</strong>
            <p style={textoError}>{mensajeError}</p>
          </section>
        )}

        {!cargando && !mensajeError && (
          <>
            <section style={rejillaResumen}>
              <article style={tarjetaResumen}>
                <p style={etiquetaResumen}>Productos guardados</p>
                <strong style={valorResumen}>{productos.length}</strong>
              </article>

              <article style={tarjetaResumen}>
                <p style={etiquetaResumen}>Pares guardados</p>
                <strong style={valorResumen}>{totalPares}</strong>
              </article>
            </section>

            {productos.length === 0 ? (
              <section style={tarjetaMensaje}>
                <strong>No hay productos en este cierre</strong>
                <p style={textoMensaje}>
                  Este cierre no tiene productos de Botas Cajas, Botas Chinas o
                  Sneakers.
                </p>
              </section>
            ) : (
              <section style={listaProductos}>
                {productos.map((producto) => {
                  const tallas = producto.tallas ?? {};
                  const totalProducto = calcularTotalProducto(producto.tallas);

                  return (
                    <article key={producto.id} style={tarjetaProducto}>
                      <div style={encabezadoProducto}>
                        <div style={informacionProducto}>
                          {producto.imagen ? (
                            // Se conserva el mismo tratamiento visual de las imágenes del inventario.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={producto.imagen}
                              alt={producto.nombre}
                              style={imagenProducto}
                            />
                          ) : (
                            <div style={imagenVacia}>🥾</div>
                          )}

                          <div>
                            <h2 style={nombreProducto}>{producto.nombre}</h2>
                            <p style={categoriaProducto}>
                              {producto.categoria}
                            </p>
                          </div>
                        </div>

                        <div style={totalProductoEstilo}>
                          <strong style={numeroTotal}>{totalProducto}</strong>
                          <span style={textoTotal}>pares</span>
                        </div>
                      </div>

                      <div style={listaTallas}>
                        {Object.entries(tallas).map(([talla, cantidad]) => (
                          <div key={talla} style={tarjetaTalla}>
                            <span style={numeroTalla}>Talla {talla}</span>
                            <strong style={cantidadTalla}>
                              {Number(cantidad || 0)}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
          </>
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

const botonesNavegacion = {
  display: "flex",
  gap: "10px",
  flexWrap: "wrap" as const,
};

const botonComparar = {
  ...botonVolver,
  background: "#2563eb",
};

const rejillaResumen = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "16px",
  marginBottom: "22px",
};

const tarjetaResumen = {
  padding: "20px",
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: "16px",
};

const etiquetaResumen = {
  margin: "0 0 8px",
  color: "#666",
};

const valorResumen = {
  fontSize: "32px",
};

const listaProductos = {
  display: "flex",
  flexDirection: "column" as const,
  gap: "16px",
};

const tarjetaProducto = {
  padding: "20px",
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: "16px",
};

const encabezadoProducto = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "20px",
  flexWrap: "wrap" as const,
};

const informacionProducto = {
  display: "flex",
  alignItems: "center",
  gap: "16px",
};

const imagenProducto = {
  width: "70px",
  height: "70px",
  objectFit: "cover" as const,
  borderRadius: "12px",
  border: "1px solid #e5e7eb",
};

const imagenVacia = {
  width: "70px",
  height: "70px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: "12px",
  background: "#f3f4f6",
  fontSize: "28px",
};

const nombreProducto = {
  margin: 0,
  fontSize: "20px",
};

const categoriaProducto = {
  margin: "6px 0 0",
  color: "#666",
};

const totalProductoEstilo = {
  display: "flex",
  alignItems: "baseline",
  gap: "6px",
};

const numeroTotal = {
  fontSize: "28px",
};

const textoTotal = {
  color: "#666",
};

const listaTallas = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))",
  gap: "10px",
  marginTop: "18px",
};

const tarjetaTalla = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "10px",
  padding: "10px 12px",
  borderRadius: "10px",
  background: "#f3f4f6",
};

const numeroTalla = {
  color: "#555",
  fontSize: "14px",
};

const cantidadTalla = {
  fontSize: "16px",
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
