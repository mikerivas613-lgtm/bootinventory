"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { categoriasInventario } from "../../../lib/categoriasInventario";
import { supabase } from "../../../lib/supabase";

type Cantidades = Record<string, number>;

type Cierre = {
  id: number;
  fecha_cierre: string;
};

type ProductoGuardado = {
  producto_id: number;
  nombre: string;
  categoria: string;
  imagen: string | null;
  tallas: Cantidades | null;
};

type ProductoComparado = {
  productoId: number;
  nombre: string;
  categoria: string;
  imagen: string | null;
  semanaAnterior: number;
  semanaActual: number;
  vendidos: number;
  surtidos: number;
  sinDatosAnterior: boolean;
  sinDatosActual: boolean;
};

function sumarTallas(tallas: Cantidades | null) {
  return Object.values(tallas ?? {}).reduce(
    (total, cantidad) => total + Number(cantidad || 0),
    0
  );
}

function agruparPorProducto(productos: ProductoGuardado[]) {
  const productosAgrupados = new Map<
    number,
    ProductoGuardado & { total: number }
  >();

  productos.forEach((producto) => {
    const productoExistente = productosAgrupados.get(producto.producto_id);
    const total = sumarTallas(producto.tallas);

    if (productoExistente) {
      productoExistente.total += total;
      return;
    }

    productosAgrupados.set(producto.producto_id, {
      ...producto,
      total,
    });
  });

  return productosAgrupados;
}

function crearComparacion(
  productosAnteriores: ProductoGuardado[],
  productosActuales: ProductoGuardado[]
) {
  const anteriores = agruparPorProducto(productosAnteriores);
  const actuales = agruparPorProducto(productosActuales);
  const productosIds = new Set([...anteriores.keys(), ...actuales.keys()]);

  return Array.from(productosIds)
    .map<ProductoComparado>((productoId) => {
      const anterior = anteriores.get(productoId);
      const actual = actuales.get(productoId);
      const semanaAnterior = anterior?.total ?? 0;
      const semanaActual = actual?.total ?? 0;
      const datosProducto = actual ?? anterior!;
      // La ausencia en un cierre antiguo no significa que no hubiera existencias.
      const sinDatosAnterior = datosProducto.categoria === "Botas Afuera" && !anterior;
      const sinDatosActual = datosProducto.categoria === "Botas Afuera" && !actual;
      const sinComparacion = sinDatosAnterior || sinDatosActual;

      return {
        productoId,
        nombre: datosProducto.nombre,
        categoria: datosProducto.categoria,
        imagen: datosProducto.imagen,
        semanaAnterior,
        semanaActual,
        vendidos: sinComparacion ? 0 : Math.max(semanaAnterior - semanaActual, 0),
        surtidos: sinComparacion ? 0 : Math.max(semanaActual - semanaAnterior, 0),
        sinDatosAnterior,
        sinDatosActual,
      };
    })
    .sort(
      (productoA, productoB) =>
        productoA.categoria.localeCompare(productoB.categoria, "es") ||
        productoA.nombre.localeCompare(productoB.nombre, "es")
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

export default function CompararInventariosPage() {
  const params = useParams<{ id: string }>();
  const cierreId = Number(params.id);

  const [cierreActual, setCierreActual] = useState<Cierre | null>(null);
  const [cierreAnterior, setCierreAnterior] = useState<Cierre | null>(null);
  const [productos, setProductos] = useState<ProductoComparado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensajeError, setMensajeError] = useState("");

  useEffect(() => {
    async function cargarComparacion() {
      setCargando(true);
      setMensajeError("");
      setCierreActual(null);
      setCierreAnterior(null);
      setProductos([]);

      if (!Number.isInteger(cierreId) || cierreId <= 0) {
        setMensajeError("El cierre solicitado no es válido.");
        setCargando(false);
        return;
      }

      const { data: cierreSeleccionado, error: errorCierreActual } =
        await supabase
          .from("cierres_inventario")
          .select("id, fecha_cierre")
          .eq("id", cierreId)
          .maybeSingle();

      if (errorCierreActual || !cierreSeleccionado) {
        console.error(errorCierreActual);
        setMensajeError("No se pudo encontrar el cierre seleccionado.");
        setCargando(false);
        return;
      }

      setCierreActual(cierreSeleccionado);

      const { data: cierresAnteriores, error: errorCierreAnterior } =
        await supabase
          .from("cierres_inventario")
          .select("id, fecha_cierre")
          .lt("fecha_cierre", cierreSeleccionado.fecha_cierre)
          .order("fecha_cierre", { ascending: false })
          .limit(1);

      if (errorCierreAnterior) {
        console.error(errorCierreAnterior);
        setMensajeError("No se pudo buscar el cierre anterior.");
        setCargando(false);
        return;
      }

      const cierrePrevio = cierresAnteriores?.[0] ?? null;

      if (!cierrePrevio) {
        setMensajeError(
          "Este es el primer cierre guardado y todavía no tiene una semana anterior para comparar."
        );
        setCargando(false);
        return;
      }

      setCierreAnterior(cierrePrevio);

      const camposProducto =
        "producto_id, nombre, categoria, imagen, tallas";

      const [resultadoAnterior, resultadoActual] = await Promise.all([
        supabase
          .from("inventarios_semanales")
          .select(camposProducto)
          .eq("cierre_id", cierrePrevio.id)
          .in("categoria", categoriasInventario),
        supabase
          .from("inventarios_semanales")
          .select(camposProducto)
          .eq("cierre_id", cierreSeleccionado.id)
          .in("categoria", categoriasInventario),
      ]);

      if (resultadoAnterior.error || resultadoActual.error) {
        console.error(resultadoAnterior.error ?? resultadoActual.error);
        setMensajeError("No se pudieron cargar los inventarios semanales.");
        setCargando(false);
        return;
      }

      setProductos(
        crearComparacion(
          (resultadoAnterior.data ?? []) as ProductoGuardado[],
          (resultadoActual.data ?? []) as ProductoGuardado[]
        )
      );
      setCargando(false);
    }

    cargarComparacion();
  }, [cierreId]);

  const totales = productos.reduce(
    (resumen, producto) => ({
      semanaAnterior: resumen.semanaAnterior + producto.semanaAnterior,
      semanaActual: resumen.semanaActual + producto.semanaActual,
      vendidos: resumen.vendidos + producto.vendidos,
      surtidos: resumen.surtidos + producto.surtidos,
    }),
    { semanaAnterior: 0, semanaActual: 0, vendidos: 0, surtidos: 0 }
  );

  return (
    <main style={estiloPagina}>
      <div style={contenedor}>
        <header style={encabezado}>
          <div>
            <p style={subtitulo}>Historial semanal</p>
            <h1 style={titulo}>Comparación de inventarios</h1>

            {cierreAnterior && cierreActual && (
              <p style={descripcion}>
                {formatearFechaCierre(cierreAnterior.fecha_cierre)} frente a{" "}
                {formatearFechaCierre(cierreActual.fecha_cierre)}
              </p>
            )}
          </div>

          <Link href="/historial" style={botonVolver}>
            Volver al historial
          </Link>
        </header>

        {cargando && (
          <section style={tarjetaMensaje}>
            <p style={textoMensaje}>Comparando inventarios...</p>
          </section>
        )}

        {!cargando && mensajeError && (
          <section style={tarjetaError}>
            <strong>No se pudo realizar la comparación</strong>
            <p style={textoError}>{mensajeError}</p>
          </section>
        )}

        {!cargando && !mensajeError && (
          <>
            <section style={rejillaResumen}>
              <article style={tarjetaResumen}>
                <p style={etiquetaResumen}>Semana anterior</p>
                <strong style={valorResumen}>{totales.semanaAnterior}</strong>
                <span style={detalleResumen}>pares</span>
              </article>

              <article style={tarjetaResumen}>
                <p style={etiquetaResumen}>Semana actual</p>
                <strong style={valorResumen}>{totales.semanaActual}</strong>
                <span style={detalleResumen}>pares</span>
              </article>

              <article style={tarjetaVendidos}>
                <p style={etiquetaResumen}>Vendidos</p>
                <strong style={valorResumen}>{totales.vendidos}</strong>
                <span style={detalleResumen}>pares</span>
              </article>

              <article style={tarjetaSurtidos}>
                <p style={etiquetaResumen}>Surtidos</p>
                <strong style={valorResumen}>{totales.surtidos}</strong>
                <span style={detalleResumen}>pares</span>
              </article>
            </section>

            {productos.some((producto) => producto.sinDatosAnterior || producto.sinDatosActual) && (
              <p style={descripcion}>Botas Afuera sin registro en uno de los cierres: se muestran las existencias registradas, sin calcular ventas ni surtidos para esos productos.</p>
            )}

            {productos.length === 0 ? (
              <section style={tarjetaMensaje}>
                <strong>No hay productos para comparar</strong>
                <p style={textoMensaje}>
                  Ninguno de los dos cierres contiene productos de inventario.
                </p>
              </section>
            ) : (
              <section style={listaProductos}>
                {productos.map((producto) => (
                  <article key={producto.productoId} style={tarjetaProducto}>
                    <div style={encabezadoProducto}>
                      <div style={informacionProducto}>
                        {producto.imagen ? (
                          // Se conserva el mismo tratamiento de imágenes de la página de historial.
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
                          <p style={categoriaProducto}>{producto.categoria}</p>
                        </div>
                      </div>
                    </div>

                    <div style={rejillaProducto}>
                      <div style={datoProducto}>
                        <span style={etiquetaDato}>Semana anterior</span>
                        <strong style={valorDato}>
                          {producto.sinDatosAnterior ? "Sin dato" : producto.semanaAnterior}
                        </strong>
                      </div>

                      <div style={datoProducto}>
                        <span style={etiquetaDato}>Semana actual</span>
                        <strong style={valorDato}>{producto.sinDatosActual ? "Sin dato" : producto.semanaActual}</strong>
                      </div>

                      <div style={datoVendido}>
                        <span style={etiquetaDato}>Vendidos</span>
                        <strong style={valorDato}>{producto.sinDatosAnterior || producto.sinDatosActual ? "—" : producto.vendidos}</strong>
                      </div>

                      <div style={datoSurtido}>
                        <span style={etiquetaDato}>Surtidos</span>
                        <strong style={valorDato}>{producto.sinDatosAnterior || producto.sinDatosActual ? "—" : producto.surtidos}</strong>
                      </div>
                    </div>
                  </article>
                ))}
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
  textTransform: "capitalize" as const,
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

const rejillaResumen = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "16px",
  marginBottom: "22px",
};

const tarjetaResumen = {
  padding: "20px",
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: "16px",
};

const tarjetaVendidos = {
  ...tarjetaResumen,
  background: "#fff7f7",
  border: "1px solid #fecaca",
};

const tarjetaSurtidos = {
  ...tarjetaResumen,
  background: "#f0fdf4",
  border: "1px solid #bbf7d0",
};

const etiquetaResumen = {
  margin: "0 0 8px",
  color: "#666",
};

const valorResumen = {
  fontSize: "32px",
};

const detalleResumen = {
  marginLeft: "6px",
  color: "#666",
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

const rejillaProducto = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
  gap: "10px",
  marginTop: "18px",
};

const datoProducto = {
  display: "flex",
  flexDirection: "column" as const,
  gap: "5px",
  padding: "13px",
  borderRadius: "10px",
  background: "#f3f4f6",
};

const datoVendido = {
  ...datoProducto,
  background: "#fff1f2",
};

const datoSurtido = {
  ...datoProducto,
  background: "#f0fdf4",
};

const etiquetaDato = {
  color: "#666",
  fontSize: "13px",
};

const valorDato = {
  fontSize: "22px",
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
