"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { categoriasInventario } from "../../lib/categoriasInventario";
import { supabase } from "../../lib/supabase";

type Cantidades = Record<string, number>;

type Producto = {
  id: number;
  nombre: string;
  categoria: string;
  imagen: string;
  tallas?: Cantidades | null;
};

type ProductoGuardado = {
  producto_id: number;
  nombre: string;
  categoria: string;
  tallas: Cantidades | null;
};

type ProductoAgrupado = {
  nombre: string;
  categoria: string;
  tallas: Cantidades;
};

type ResumenVenta = {
  productoId: number | string;
  nombre: string;
  cantidad: number;
};

type ProductoPorReponer = Producto & {
  tallasFaltantes: string[];
};

const tallasOficiales = [
  "5",
  "5.5",
  "6",
  "6.5",
  "7",
  "7.5",
  "8",
  "8.5",
  "9",
  "9.5",
  "10",
  "10.5",
  "11",
  "12",
];

const categoriasReposicion = ["Botas Cajas", "Botas Chinas"];

const coloresGrafica = [
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#06B6D4",
  "#F97316",
  "#84CC16",
];

function obtenerColorGrafica(indice: number) {
  return coloresGrafica[indice % coloresGrafica.length];
}

function calcularTotalProducto(producto: Producto) {
  return Object.values(producto.tallas ?? {}).reduce(
    (total, cantidad) => total + Number(cantidad || 0),
    0
  );
}

function agruparTallasPorProducto(productos: ProductoGuardado[]) {
  const productosAgrupados = new Map<number, ProductoAgrupado>();

  productos.forEach((producto) => {
    const productoAgrupado = productosAgrupados.get(producto.producto_id) ?? {
      nombre: producto.nombre,
      categoria: producto.categoria,
      tallas: {},
    };

    Object.entries(producto.tallas ?? {}).forEach(([talla, cantidad]) => {
      productoAgrupado.tallas[talla] =
        Number(productoAgrupado.tallas[talla] || 0) + Number(cantidad || 0);
    });

    productosAgrupados.set(producto.producto_id, productoAgrupado);
  });

  return productosAgrupados;
}

function calcularVendidos(
  inventarioAnterior: ProductoGuardado[],
  inventarioActual: ProductoGuardado[]
) {
  const productosAnteriores = agruparTallasPorProducto(inventarioAnterior);
  const productosActuales = agruparTallasPorProducto(inventarioActual);
  const resumenVentas: ResumenVenta[] = [];

  productosAnteriores.forEach((productoAnterior, productoId) => {
    const productoActual = productosActuales.get(productoId);
    // Un cierre antiguo puede no haber contado Botas Afuera.
    if (!productoActual && productoAnterior.categoria === "Botas Afuera") return;
    const tallasActuales = productoActual?.tallas ?? {};
    let vendidosProducto = 0;

    Object.entries(productoAnterior.tallas).forEach(
      ([talla, cantidadAnterior]) => {
      const cantidadActual = Number(tallasActuales[talla] || 0);
      const diferencia = Number(cantidadAnterior || 0) - cantidadActual;

      if (diferencia > 0) {
          vendidosProducto += diferencia;
      }
      }
    );

    if (vendidosProducto > 0) {
      resumenVentas.push({
        productoId,
        nombre: productoActual?.nombre ?? productoAnterior.nombre,
        cantidad: vendidosProducto,
      });
    }
  });

  return resumenVentas.sort((productoA, productoB) =>
    productoB.cantidad !== productoA.cantidad
      ? productoB.cantidad - productoA.cantidad
      : productoA.nombre.localeCompare(productoB.nombre, "es")
  );
}

function prepararResumenGrafica(resumenVentas: ResumenVenta[]) {
  const productosPrincipales = resumenVentas.slice(0, 5);
  const cantidadOtros = resumenVentas
    .slice(5)
    .reduce((total, producto) => total + producto.cantidad, 0);

  if (cantidadOtros === 0) return productosPrincipales;

  return [
    ...productosPrincipales,
    {
      productoId: "otros",
      nombre: "Otros",
      cantidad: cantidadOtros,
    },
  ];
}

function crearGradienteGrafica(resumen: ResumenVenta[], total: number) {
  if (total === 0 || resumen.length === 0) return "#e5e7eb";

  let anguloInicial = 0;
  const segmentos = resumen.map((producto, indice) => {
    const anguloFinal =
      indice === resumen.length - 1
        ? 360
        : anguloInicial + (producto.cantidad / total) * 360;
    const segmento = `${obtenerColorGrafica(indice)} ${anguloInicial}deg ${anguloFinal}deg`;

    anguloInicial = anguloFinal;
    return segmento;
  });

  return `conic-gradient(${segmentos.join(", ")})`;
}

async function obtenerVentasDesdeUltimoCierre() {
  const { data: cierres, error: errorCierres } = await supabase
    .from("cierres_inventario")
    .select("id, fecha_cierre")
    .order("fecha_cierre", { ascending: false })
    .limit(2);

  if (errorCierres) throw errorCierres;
  if (!cierres || cierres.length < 2) return [];

  const [cierreActual, cierreAnterior] = cierres;
  const campos = "producto_id, nombre, categoria, tallas";

  const [resultadoActual, resultadoAnterior] = await Promise.all([
    supabase
      .from("inventarios_semanales")
      .select(campos)
      .eq("cierre_id", cierreActual.id)
      .in("categoria", categoriasInventario),
    supabase
      .from("inventarios_semanales")
      .select(campos)
      .eq("cierre_id", cierreAnterior.id)
      .in("categoria", categoriasInventario),
  ]);

  if (resultadoActual.error) throw resultadoActual.error;
  if (resultadoAnterior.error) throw resultadoAnterior.error;

  return calcularVendidos(
    (resultadoAnterior.data ?? []) as ProductoGuardado[],
    (resultadoActual.data ?? []) as ProductoGuardado[]
  );
}

function obtenerTallasFaltantes(producto: Producto) {
  const cantidades = producto.tallas ?? {};

  return tallasOficiales.filter(
    (talla) =>
      !Object.prototype.hasOwnProperty.call(cantidades, talla) ||
      Number(cantidades[talla]) === 0
  );
}

async function obtenerMercanciaRecibidaUltimos7Dias() {
  const fechaLimite = new Date();
  fechaLimite.setDate(fechaLimite.getDate() - 7);

  const { data, error } = await supabase
    .from("movimientos_inventario")
    .select("cantidad")
    .eq("tipo", "entrada")
    .gte("created_at", fechaLimite.toISOString());

  if (error) throw error;

  return (data ?? []).reduce(
    (total, movimiento) => total + Number(movimiento.cantidad || 0),
    0
  );
}

export default function DashboardPage() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [resumenVentas, setResumenVentas] = useState<ResumenVenta[]>([]);
  const [cargandoVendidos, setCargandoVendidos] = useState(true);
  const [mercanciaRecibida, setMercanciaRecibida] = useState(0);
  const [cargandoMercancia, setCargandoMercancia] = useState(true);
  const [cerrandoInventario, setCerrandoInventario] = useState(false);
  const [mostrarPorReponer, setMostrarPorReponer] = useState(false);

  useEffect(() => {
    async function cargarDatos() {
      const [resultadoProductos, resultadoVendidos] = await Promise.all([
        supabase
          .from("productos")
          .select("*")
          .eq("activo", true)
          .order("created_at", { ascending: true }),
        obtenerVentasDesdeUltimoCierre()
          .then((resumen) => ({ resumen, error: null }))
          .catch((error: unknown) => ({ resumen: [], error })),
      ]);

      if (resultadoProductos.error) {
        console.error(resultadoProductos.error);
        alert("No se pudieron cargar los productos.");
      } else {
        const productosContables = (resultadoProductos.data ?? []).filter(
          (producto) => categoriasInventario.includes(producto.categoria)
        );

        setProductos(productosContables);
      }

      if (resultadoVendidos.error) {
        console.error(resultadoVendidos.error);
        alert("No se pudieron calcular las ventas entre los últimos cierres.");
      }

      setResumenVentas(resultadoVendidos.resumen);

      setCargando(false);
      setCargandoVendidos(false);
    }

    cargarDatos();
  }, []);

  useEffect(() => {
    if (!mostrarPorReponer) return;

    function cerrarConEscape(evento: KeyboardEvent) {
      if (evento.key === "Escape") setMostrarPorReponer(false);
    }

    document.addEventListener("keydown", cerrarConEscape);
    return () => document.removeEventListener("keydown", cerrarConEscape);
  }, [mostrarPorReponer]);

  useEffect(() => {
    let efectoActivo = true;

    async function actualizarMercanciaRecibida() {
      try {
        const total = await obtenerMercanciaRecibidaUltimos7Dias();

        if (efectoActivo) setMercanciaRecibida(total);
      } catch (error) {
        console.error("No se pudo cargar la mercancía recibida.", error);

        if (efectoActivo) setMercanciaRecibida(0);
      } finally {
        if (efectoActivo) setCargandoMercancia(false);
      }
    }

    actualizarMercanciaRecibida();

    const canalMovimientos = supabase
      .channel("dashboard-mercancia-recibida")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "movimientos_inventario",
          filter: "tipo=eq.entrada",
        },
        actualizarMercanciaRecibida
      )
      .subscribe();

    function actualizarAlRegresar() {
      if (document.visibilityState === "visible") {
        actualizarMercanciaRecibida();
      }
    }

    window.addEventListener("focus", actualizarMercanciaRecibida);
    document.addEventListener("visibilitychange", actualizarAlRegresar);

    return () => {
      efectoActivo = false;
      window.removeEventListener("focus", actualizarMercanciaRecibida);
      document.removeEventListener("visibilitychange", actualizarAlRegresar);
      supabase.removeChannel(canalMovimientos);
    };
  }, []);

  const totalPares = productos.reduce(
    (total, producto) => total + calcularTotalProducto(producto),
    0
  );

  const totalVendidos = resumenVentas.reduce(
    (total, producto) => total + producto.cantidad,
    0
  );
  const resumenGrafica = prepararResumenGrafica(resumenVentas);
  const fondoGrafica = crearGradienteGrafica(resumenGrafica, totalVendidos);

  const productosPorReponer: ProductoPorReponer[] = productos
    .filter((producto) => categoriasReposicion.includes(producto.categoria))
    .map((producto) => ({
      ...producto,
      tallasFaltantes: obtenerTallasFaltantes(producto),
    }))
    .filter((producto) => producto.tallasFaltantes.length > 0);

  function obtenerSaludo() {
    const hora = new Date().getHours();

    if (hora < 12) return "Buenos días";
    if (hora < 19) return "Buenas tardes";
    return "Buenas noches";
  }

  function formatearFecha() {
    return new Intl.DateTimeFormat("es-US", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }

  async function guardarCierreInventario() {
    if (cerrandoInventario) return;

    if (productos.length === 0) {
      alert(
        "No hay productos de inventario para guardar."
      );
      return;
    }

    const confirmado = window.confirm(
      "¿Deseas guardar este cierre de inventario? Se guardarán Botas Cajas, Botas Chinas, Sneakers y Botas Afuera."
    );

    if (!confirmado) return;

    setCerrandoInventario(true);

    const fechaCierre = new Date().toISOString();

    const { data: nuevoCierre, error: errorCierre } = await supabase
      .from("cierres_inventario")
      .insert({
        fecha_cierre: fechaCierre,
        nota: "Cierre de inventario desde el Dashboard",
      })
      .select("id")
      .single();

    if (errorCierre || !nuevoCierre) {
      console.error(errorCierre);
      alert("No se pudo crear el cierre de inventario.");
      setCerrandoInventario(false);
      return;
    }

    const copiasProductos = productos.map((producto) => ({
      cierre_id: nuevoCierre.id,
      producto_id: producto.id,
      nombre: producto.nombre,
      categoria: producto.categoria,
      imagen: producto.imagen,
      tallas: producto.tallas ?? {},
      total: calcularTotalProducto(producto),
    }));

    const { error: errorCopias } = await supabase
      .from("inventarios_semanales")
      .insert(copiasProductos);

    if (errorCopias) {
      console.error(errorCopias);

      const { error: errorLimpieza } = await supabase
        .from("cierres_inventario")
        .delete()
        .eq("id", nuevoCierre.id);

      if (errorLimpieza) {
        console.error(errorLimpieza);
      }

      alert(
        "No se pudieron guardar los productos. No se completó el cierre de inventario."
      );
      setCerrandoInventario(false);
      return;
    }

    setCargandoVendidos(true);

    try {
      const ventasActualizadas = await obtenerVentasDesdeUltimoCierre();
      setResumenVentas(ventasActualizadas);
    } catch (error) {
      console.error(error);
      alert("El cierre se guardó, pero no se pudieron actualizar las ventas.");
    } finally {
      setCargandoVendidos(false);
      setCerrandoInventario(false);
    }

    alert("Cierre de inventario guardado correctamente.");
  }

  return (
    <main style={estiloPagina}>
      <div style={contenedor}>
        <header style={encabezado}>
          <div>
            <p style={marca}>🥾 Homestead Apparel</p>
            <h1 style={titulo}>
              {obtenerSaludo()}, Guillermo
            </h1>
            <p style={fecha}>{formatearFecha()}</p>
          </div>

          <Link href="/inventario" style={botonPrincipal}>
            Ver inventario
          </Link>
        </header>

        <section style={rejillaMetricas}>
          <article style={tarjetaMetrica}>
            <span style={iconoMetrica}>📦</span>
            <p style={nombreMetrica}>Inventario total</p>
            <strong style={valorMetrica}>
              {cargando ? "..." : totalPares}
            </strong>
            <span style={detalleMetrica}>
              cajas, botas chinas, sneakers y botas afuera
            </span>
          </article>

          <article style={tarjetaMetrica}>
            <span style={iconoMetrica}>🔥</span>
            <p style={nombreMetrica}>Vendidos desde el cierre anterior</p>
            <strong style={valorMetrica}>
              {cargandoVendidos ? "..." : totalVendidos}
            </strong>
            <span style={detalleMetrica}>
              aparecerá después del segundo cierre
            </span>
          </article>

          <article style={tarjetaMetrica}>
            <span style={iconoMetrica}>🆕</span>
            <p style={nombreMetrica}>Mercancía recibida</p>
            <strong style={valorMetrica}>
              {cargandoMercancia ? "..." : mercanciaRecibida}
            </strong>
            <span style={detalleMetrica}>
              pares agregados en los últimos 7 días
            </span>
          </article>

          <button
            type="button"
            style={tarjetaAlertaInteractiva}
            onClick={() => setMostrarPorReponer(true)}
            aria-label={`Ver ${productosPorReponer.length} productos por reponer`}
          >
            <span style={iconoMetrica}>🔴</span>
            <p style={nombreMetrica}>Por reponer</p>
            <strong style={valorMetrica}>
              {cargando ? "..." : productosPorReponer.length}
            </strong>
            <span style={detalleMetrica}>
              botas con una o más tallas faltantes
            </span>
            <span style={indicacionAbrir}>Ver tallas faltantes →</span>
          </button>
        </section>

        {mostrarPorReponer && (
          <div
            style={fondoModal}
            role="presentation"
            onClick={() => setMostrarPorReponer(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="titulo-por-reponer"
              style={modalReposicion}
              onClick={(evento) => evento.stopPropagation()}
            >
              <header style={encabezadoModal}>
                <div>
                  <p style={subtitulo}>Inventario de botas</p>
                  <h2 id="titulo-por-reponer" style={tituloModal}>
                    Por reponer
                  </h2>
                  <p style={descripcionModal}>
                    Tallas faltantes en Botas Cajas y Botas Chinas
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMostrarPorReponer(false)}
                  style={botonCerrarModal}
                  aria-label="Cerrar productos por reponer"
                >
                  ×
                </button>
              </header>

              {productosPorReponer.length === 0 ? (
                <p style={mensajeReposicionCompleta}>
                  Todas las botas tienen sus tallas completas.
                </p>
              ) : (
                <div style={rejillaReposicion}>
                  {productosPorReponer.map((producto) => (
                    <article key={producto.id} style={tarjetaReposicion}>
                      {/* Mantiene el mismo renderizado de imágenes del Inventario. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={producto.imagen}
                        alt={producto.nombre}
                        style={imagenReposicion}
                      />
                      <div style={contenidoReposicion}>
                        <strong style={nombreProductoReposicion}>
                          {producto.nombre}
                        </strong>
                        <span style={categoriaProductoReposicion}>
                          {producto.categoria}
                        </span>
                        <p style={etiquetaFaltantes}>Faltan:</p>
                        <div style={listaTallasFaltantes}>
                          {producto.tallasFaltantes.map((talla) => (
                            <span key={talla} style={chipTallaFaltante}>
                              {talla}
                            </span>
                          ))}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        <section style={rejillaPrincipal}>
          <article style={tarjetaGrande}>
            <div style={encabezadoTarjeta}>
              <div>
                <p style={subtitulo}>Resumen de cierres</p>
                <h2 style={tituloSeccion}>Botas más vendidas</h2>
              </div>

              <Link href="/historial" style={enlaceSecundario}>
                Ver historial
              </Link>
            </div>

            <div style={graficaVacia}>
              <div
                style={{ ...circuloExterior, background: fondoGrafica }}
                role="img"
                aria-label={`Distribución de ${totalVendidos} pares vendidos`}
              >
                <div style={circuloInterior}>
                  <strong style={{ fontSize: "28px" }}>
                    {cargandoVendidos ? "..." : totalVendidos}
                  </strong>
                  <span style={{ color: "#777" }}>ventas</span>
                </div>
              </div>

              {!cargandoVendidos && totalVendidos === 0 ? (
                <p style={mensajeGrafica}>
                  Todavía no hay ventas detectadas entre los dos últimos
                  cierres.
                </p>
              ) : (
                !cargandoVendidos && (
                  <div style={leyendaGrafica}>
                    {resumenGrafica.map((producto, indice) => {
                      const porcentaje =
                        totalVendidos > 0
                          ? (producto.cantidad / totalVendidos) * 100
                          : 0;

                      return (
                        <div key={producto.productoId} style={filaLeyenda}>
                          <span
                            style={{
                              ...colorLeyenda,
                              background: obtenerColorGrafica(indice),
                            }}
                          />
                          <span style={nombreLeyenda}>{producto.nombre}</span>
                          <strong style={cantidadLeyenda}>
                            {producto.cantidad} pares
                          </strong>
                          <span style={porcentajeLeyenda}>
                            {porcentaje.toLocaleString("es-US", {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}
                            %
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </article>

          <article style={tarjetaGrande}>
            <p style={subtitulo}>Inventario</p>
            <h2 style={tituloSeccion}>Cierre de inventario</h2>

            <div style={avisoInventario}>
              <strong>📅 Guarda el estado actual del inventario</strong>
              <p style={textoAviso}>
                Cada cierre guardará Botas Cajas, Botas Chinas, Sneakers y
                Botas Afuera para calcular qué productos se movieron entre
                inventarios.
              </p>
            </div>

            <button
              type="button"
              style={{
                ...botonCerrar,
                ...(cerrandoInventario ? botonCerrarDesactivado : {}),
              }}
              onClick={guardarCierreInventario}
              disabled={cerrandoInventario}
            >
              {cerrandoInventario
                ? "Guardando cierre..."
                : "Guardar cierre"}
            </button>
          </article>
        </section>

        <section style={rejillaNavegacion}>
          <Link href="/inventario" style={tarjetaNavegacion}>
            <span style={iconoNavegacion}>📦</span>
            <div>
              <strong style={tituloNavegacion}>Inventario</strong>
              <p style={textoNavegacion}>
                Ver, agregar y editar productos
              </p>
            </div>
          </Link>

          <Link href="/historial" style={tarjetaNavegacion}>
            <span style={iconoNavegacion}>📅</span>
            <div>
              <strong style={tituloNavegacion}>Historial de cierres</strong>
              <p style={textoNavegacion}>
                Comparar inventarios anteriores
              </p>
            </div>
          </Link>
        </section>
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
  maxWidth: "1200px",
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

const marca = {
  margin: "0 0 8px",
  fontWeight: "bold",
  color: "#555",
};

const titulo = {
  margin: 0,
  fontSize: "32px",
};

const fecha = {
  margin: "8px 0 0",
  color: "#666",
  textTransform: "capitalize" as const,
};

const botonPrincipal = {
  display: "inline-block",
  padding: "13px 18px",
  borderRadius: "12px",
  background: "#111",
  color: "#fff",
  textDecoration: "none",
  fontWeight: "bold",
};

const rejillaMetricas = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
  gap: "16px",
  marginBottom: "24px",
};

const tarjetaMetrica = {
  background: "#fff",
  borderRadius: "18px",
  padding: "20px",
  border: "1px solid #e5e7eb",
};

const tarjetaAlerta = {
  ...tarjetaMetrica,
  border: "1px solid #fecaca",
  background: "#fff7f7",
};

const tarjetaAlertaInteractiva = {
  ...tarjetaAlerta,
  width: "100%",
  color: "#171717",
  font: "inherit",
  textAlign: "left" as const,
  cursor: "pointer",
};

const indicacionAbrir = {
  display: "block",
  marginTop: "12px",
  color: "#b42318",
  fontSize: "13px",
  fontWeight: "bold",
};

const iconoMetrica = {
  fontSize: "24px",
};

const nombreMetrica = {
  margin: "12px 0 6px",
  color: "#666",
};

const valorMetrica = {
  display: "block",
  fontSize: "34px",
  marginBottom: "4px",
};

const detalleMetrica = {
  color: "#777",
  fontSize: "14px",
};

const rejillaPrincipal = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
  gap: "20px",
  marginBottom: "24px",
};

const tarjetaGrande = {
  background: "#fff",
  borderRadius: "20px",
  padding: "22px",
  border: "1px solid #e5e7eb",
};

const encabezadoTarjeta = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: "16px",
};

const subtitulo = {
  margin: 0,
  color: "#777",
  fontSize: "14px",
};

const tituloSeccion = {
  margin: "6px 0 0",
  fontSize: "23px",
};

const enlaceSecundario = {
  color: "#111",
  textDecoration: "none",
  fontWeight: "bold",
};

const graficaVacia = {
  minHeight: "300px",
  display: "flex",
  flexDirection: "column" as const,
  justifyContent: "center",
  alignItems: "center",
  gap: "22px",
  textAlign: "center" as const,
};

const circuloExterior = {
  width: "190px",
  height: "190px",
  borderRadius: "50%",
  background: "#e5e7eb",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
};

const circuloInterior = {
  width: "112px",
  height: "112px",
  borderRadius: "50%",
  background: "#fff",
  display: "flex",
  flexDirection: "column" as const,
  justifyContent: "center",
  alignItems: "center",
};

const mensajeGrafica = {
  maxWidth: "360px",
  margin: 0,
  color: "#666",
};

const leyendaGrafica = {
  width: "100%",
  maxWidth: "430px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "9px",
};

const filaLeyenda = {
  display: "grid",
  gridTemplateColumns: "12px minmax(0, 1fr) auto auto",
  alignItems: "center",
  gap: "9px",
  textAlign: "left" as const,
  fontSize: "14px",
};

const colorLeyenda = {
  width: "12px",
  height: "12px",
  borderRadius: "50%",
};

const nombreLeyenda = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap" as const,
};

const cantidadLeyenda = {
  minWidth: "28px",
  textAlign: "right" as const,
};

const porcentajeLeyenda = {
  minWidth: "52px",
  color: "#666",
  textAlign: "right" as const,
};

const avisoInventario = {
  marginTop: "24px",
  padding: "18px",
  borderRadius: "14px",
  background: "#fff8e6",
  border: "1px solid #f5d48a",
};

const textoAviso = {
  margin: "8px 0 0",
  color: "#66552c",
  lineHeight: 1.5,
};

const botonCerrar = {
  width: "100%",
  marginTop: "20px",
  padding: "15px",
  border: "none",
  borderRadius: "12px",
  background: "#111",
  color: "#fff",
  fontSize: "16px",
  fontWeight: "bold",
  cursor: "pointer",
};

const botonCerrarDesactivado = {
  background: "#9ca3af",
  cursor: "not-allowed",
};

const rejillaNavegacion = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
  gap: "16px",
};

const tarjetaNavegacion = {
  display: "flex",
  alignItems: "center",
  gap: "16px",
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: "16px",
  padding: "18px",
  textDecoration: "none",
  color: "#171717",
};

const iconoNavegacion = {
  fontSize: "30px",
};

const tituloNavegacion = {
  display: "block",
  marginBottom: "5px",
};

const textoNavegacion = {
  margin: 0,
  color: "#666",
};

const fondoModal = {
  position: "fixed" as const,
  inset: 0,
  zIndex: 1000,
  display: "flex",
  justifyContent: "center",
  alignItems: "flex-start",
  padding: "24px",
  background: "rgba(17, 17, 17, 0.58)",
  overflowY: "auto" as const,
};

const modalReposicion = {
  width: "100%",
  maxWidth: "900px",
  margin: "32px auto",
  padding: "22px",
  borderRadius: "20px",
  background: "#f3f4f6",
  boxShadow: "0 24px 70px rgba(0, 0, 0, 0.28)",
};

const encabezadoModal = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: "18px",
  marginBottom: "22px",
};

const tituloModal = {
  margin: "5px 0 0",
  fontSize: "28px",
};

const descripcionModal = {
  margin: "8px 0 0",
  color: "#666",
};

const botonCerrarModal = {
  width: "42px",
  height: "42px",
  flex: "0 0 42px",
  border: "1px solid #ddd",
  borderRadius: "50%",
  background: "#fff",
  color: "#333",
  fontSize: "26px",
  lineHeight: 1,
  cursor: "pointer",
};

const rejillaReposicion = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
  gap: "16px",
};

const tarjetaReposicion = {
  overflow: "hidden",
  border: "1px solid #e5e7eb",
  borderRadius: "16px",
  background: "#fff",
};

const imagenReposicion = {
  display: "block",
  width: "100%",
  aspectRatio: "1 / 1",
  objectFit: "cover" as const,
};

const contenidoReposicion = {
  padding: "16px",
};

const nombreProductoReposicion = {
  display: "block",
  fontSize: "18px",
};

const categoriaProductoReposicion = {
  display: "block",
  marginTop: "5px",
  color: "#666",
  fontSize: "14px",
};

const etiquetaFaltantes = {
  margin: "18px 0 9px",
  color: "#555",
  fontSize: "13px",
  fontWeight: "bold",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
};

const listaTallasFaltantes = {
  display: "flex",
  flexWrap: "wrap" as const,
  gap: "8px",
};

const chipTallaFaltante = {
  minWidth: "36px",
  padding: "7px 9px",
  border: "1px solid #fecaca",
  borderRadius: "999px",
  background: "#fff1f2",
  color: "#b42318",
  fontSize: "14px",
  fontWeight: "bold",
  textAlign: "center" as const,
};

const mensajeReposicionCompleta = {
  margin: 0,
  padding: "40px 20px",
  border: "1px dashed #cbd5e1",
  borderRadius: "14px",
  background: "#fff",
  color: "#52606d",
  textAlign: "center" as const,
  fontSize: "17px",
};
