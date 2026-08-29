"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

type Categoria =
  | "Botas Cajas"
  | "Botas Chinas"
  | "Sneakers"
  | "Botas Afuera";
type Cantidades = Record<number, number>;
type CantidadesEntrada = Record<string, string>;

type Producto = {
  id: number;
  nombre: string;
  categoria: Categoria;
  imagen: string;
  cantidades: Cantidades;
};

const categorias: Categoria[] = [
  "Botas Cajas",
  "Botas Chinas",
  "Sneakers",
  "Botas Afuera",
];

const iconosCategoria: Record<Categoria, string> = {
  "Botas Cajas": "📦",
  "Botas Chinas": "🥾",
  Sneakers: "👟",
  "Botas Afuera": "🚚",
};

const tallas = [
  5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9,
  9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13,
];

function crearCantidadesVacias(): Cantidades {
  return tallas.reduce<Cantidades>((resultado, talla) => {
    resultado[talla] = 0;
    return resultado;
  }, {});
}

function adaptarProducto(producto: {
  id: number;
  nombre: string;
  categoria: string;
  imagen: string;
  tallas?: Cantidades | null;
}): Producto {
  return {
    id: producto.id,
    nombre: producto.nombre,
    categoria: producto.categoria as Categoria,
    imagen: producto.imagen,
    cantidades: producto.tallas ?? crearCantidadesVacias(),
  };
}

function sonCantidadesIguales(
  cantidadesA: Cantidades,
  cantidadesB: Cantidades
) {
  const tallasComparadas = new Set([
    ...Object.keys(cantidadesA),
    ...Object.keys(cantidadesB),
  ]);

  return Array.from(tallasComparadas).every(
    (talla) =>
      Number(cantidadesA[Number(talla)] ?? 0) ===
      Number(cantidadesB[Number(talla)] ?? 0)
  );
}

export default function Home() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [productoSeleccionado, setProductoSeleccionado] =
    useState<Producto | null>(null);
  const [editandoProducto, setEditandoProducto] = useState(false);
  const [productoMercancia, setProductoMercancia] =
    useState<Producto | null>(null);
  const [cantidadesEntrada, setCantidadesEntrada] =
    useState<CantidadesEntrada>({});
  const [guardandoMercancia, setGuardandoMercancia] = useState(false);
  const guardadoMercanciaEnCurso = useRef(false);
  const [categoriasAbiertas, setCategoriasAbiertas] = useState<
    Record<Categoria, boolean>
  >({
    "Botas Cajas": true,
    "Botas Chinas": true,
    Sneakers: true,
    "Botas Afuera": true,
  });

  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] =
    useState<Categoria>("Botas Cajas");
  const [imagen, setImagen] = useState("");
  const [archivoImagen, setArchivoImagen] = useState<File | null>(null);
  const [cantidades, setCantidades] = useState<Cantidades>(
    crearCantidadesVacias()
  );

  useEffect(() => {
    async function cargarProductos() {
      const { data, error } = await supabase
        .from("productos")
        .select("*")
        .eq("activo", true)
        .order("created_at", { ascending: true });

      if (error) {
        console.error(error);
        alert("No se pudieron cargar los productos.");
        return;
      }

      setProductos((data ?? []).map(adaptarProducto));
    }

    cargarProductos();
  }, []);

  function cambiarCantidad(talla: number, cambio: number) {
    setCantidades((actuales) => ({
      ...actuales,
      [talla]: Math.max(0, (actuales[talla] ?? 0) + cambio),
    }));
  }

  function alternarCategoria(categoriaActual: Categoria) {
    setCategoriasAbiertas((actuales) => ({
      ...actuales,
      [categoriaActual]: !actuales[categoriaActual],
    }));
  }

  function seleccionarImagen(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];

    if (!archivo) return;

    if (!archivo.type.startsWith("image/")) {
      alert("Selecciona una imagen válida.");
      return;
    }

    if (archivo.size > 5 * 1024 * 1024) {
      alert("La imagen es demasiado grande. Usa una foto de menos de 5 MB.");
      return;
    }

    setArchivoImagen(archivo);

    // Esta vista previa es temporal. La imagen real se sube a Supabase
    // únicamente cuando presionas Guardar.
    const lector = new FileReader();
    lector.onload = () => setImagen(String(lector.result));
    lector.readAsDataURL(archivo);
  }

  async function subirImagen(archivo: File): Promise<string | null> {
    const extension = archivo.name.split(".").pop()?.toLowerCase() || "jpg";
    const nombreSeguro = archivo.name
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "-")
      .slice(0, 50);

    const ruta = `${Date.now()}-${crypto.randomUUID()}-${nombreSeguro}.${extension}`;

    const { error } = await supabase.storage
      .from("productos")
      .upload(ruta, archivo, {
        cacheControl: "3600",
        upsert: false,
        contentType: archivo.type,
      });

    if (error) {
      console.error(error);
      alert("No se pudo subir la foto.");
      return null;
    }

    const { data } = supabase.storage
      .from("productos")
      .getPublicUrl(ruta);

    return data.publicUrl;
  }

  function limpiarFormulario() {
    setNombre("");
    setCategoria("Botas Cajas");
    setImagen("");
    setArchivoImagen(null);
    setCantidades(crearCantidadesVacias());
  }

  function abrirEdicion(producto: Producto) {
    setProductoSeleccionado(producto);
    setNombre(producto.nombre);
    setCategoria(producto.categoria);
    setImagen(producto.imagen);
    setArchivoImagen(null);
    setCantidades({ ...producto.cantidades });
    setEditandoProducto(true);
  }

  function hayCambiosEdicion() {
    if (!productoSeleccionado) return false;

    return (
      nombre !== productoSeleccionado.nombre ||
      categoria !== productoSeleccionado.categoria ||
      archivoImagen !== null ||
      !sonCantidadesIguales(cantidades, productoSeleccionado.cantidades)
    );
  }

  function navegarProductoEdicion(direccion: -1 | 1) {
    if (!productoSeleccionado) return;

    if (
      hayCambiosEdicion() &&
      !window.confirm(
        "Hay cambios sin guardar. ¿Deseas salir sin guardar los cambios?"
      )
    ) {
      return;
    }

    const productosCategoria = productos.filter(
      (producto) => producto.categoria === productoSeleccionado.categoria
    );
    const indiceActual = productosCategoria.findIndex(
      (producto) => producto.id === productoSeleccionado.id
    );
    const productoDestino = productosCategoria[indiceActual + direccion];

    if (productoDestino) abrirEdicion(productoDestino);
  }

  function cancelarEdicion() {
    setEditandoProducto(false);
    limpiarFormulario();
  }

  function abrirAgregarMercancia(producto: Producto) {
    const entradas = Object.keys(producto.cantidades).reduce<CantidadesEntrada>(
      (resultado, talla) => {
        resultado[talla] = "";
        return resultado;
      },
      {}
    );

    setCantidadesEntrada(entradas);
    setProductoMercancia(producto);
  }

  function cancelarAgregarMercancia() {
    if (guardadoMercanciaEnCurso.current) return;
    setProductoMercancia(null);
    setCantidadesEntrada({});
  }

  async function agregarMercancia() {
    if (!productoMercancia || guardadoMercanciaEnCurso.current) return;

    const valoresCapturados = Object.entries(cantidadesEntrada).filter(
      ([, valor]) => valor.trim() !== ""
    );

    if (
      valoresCapturados.some(([, valor]) => {
        const cantidad = Number(valor);
        return !Number.isInteger(cantidad) || cantidad < 0;
      })
    ) {
      alert("Las cantidades deben ser números enteros iguales o mayores que 0.");
      return;
    }

    const entradas = valoresCapturados
      .map(([talla, valor]) => ({ talla, cantidad: Number(valor) }))
      .filter(({ cantidad }) => cantidad > 0);

    if (entradas.length === 0) {
      alert("Escribe por lo menos una cantidad mayor que 0.");
      return;
    }

    guardadoMercanciaEnCurso.current = true;
    setGuardandoMercancia(true);

    try {
      // Se vuelve a leer el inventario para sumar las entradas sobre los valores
      // más recientes disponibles, no sobre una copia antigua de la interfaz.
      const { data: productoActual, error: errorLectura } = await supabase
        .from("productos")
        .select("tallas")
        .eq("id", productoMercancia.id)
        .single();

      if (errorLectura) throw errorLectura;

      const tallasAnteriores = (productoActual.tallas ?? {}) as Cantidades;
      const tallasActualizadas = { ...tallasAnteriores };

      for (const entrada of entradas) {
        tallasActualizadas[Number(entrada.talla)] =
          (Number(tallasAnteriores[Number(entrada.talla)]) || 0) +
          entrada.cantidad;
      }

      const { error: errorActualizacion } = await supabase
        .from("productos")
        .update({ tallas: tallasActualizadas })
        .eq("id", productoMercancia.id);

      if (errorActualizacion) throw errorActualizacion;

      const fechaEntrada = new Date().toISOString();
      const { error: errorMovimientos } = await supabase
        .from("movimientos_inventario")
        .insert(
          entradas.map((entrada) => ({
            producto_id: productoMercancia.id,
            talla: entrada.talla,
            cantidad: entrada.cantidad,
            tipo: "entrada",
            created_at: fechaEntrada,
          }))
        );

      if (errorMovimientos) {
        // Evita dejar el inventario aumentado si no pudo registrarse su historial.
        const { error: errorReversion } = await supabase
          .from("productos")
          .update({ tallas: tallasAnteriores })
          .eq("id", productoMercancia.id);

        if (errorReversion) {
          console.error("No se pudo revertir el inventario", errorReversion);
        }
        throw errorMovimientos;
      }

      const actualizado: Producto = {
        ...productoMercancia,
        cantidades: tallasActualizadas,
      };

      setProductos((actuales) =>
        actuales.map((producto) =>
          producto.id === actualizado.id ? actualizado : producto
        )
      );
      setProductoSeleccionado((actual) =>
        actual?.id === actualizado.id ? actualizado : actual
      );
      setProductoMercancia(null);
      setCantidadesEntrada({});
      alert("Mercancía agregada correctamente.");
    } catch (error) {
      console.error(error);
      alert("No se pudo agregar la mercancía. Inténtalo de nuevo.");
    } finally {
      guardadoMercanciaEnCurso.current = false;
      setGuardandoMercancia(false);
    }
  }

  function reiniciarCantidades() {
    const confirmado = window.confirm(
      "¿Seguro que quieres poner todas las cantidades de esta bota en 0?"
    );

    if (confirmado) {
      setCantidades(crearCantidadesVacias());
    }
  }

  async function guardarProducto() {
    if (!nombre.trim()) {
      alert("Escribe el nombre o código de la bota.");
      return;
    }

    if (!archivoImagen) {
      alert("Selecciona o toma una foto.");
      return;
    }

    const urlImagen = await subirImagen(archivoImagen);
    if (!urlImagen) return;

    const { data, error } = await supabase
      .from("productos")
      .insert({
        nombre: nombre.trim(),
        categoria,
        imagen: urlImagen,
        tallas: cantidades,
        activo: true,
      })
      .select()
      .single();

    if (error) {
      console.error(error);
      alert("La foto se subió, pero no se pudo guardar el producto.");
      return;
    }

    const nuevoProducto = adaptarProducto(data);
    setProductos((actuales) => [...actuales, nuevoProducto]);

    limpiarFormulario();
    setMostrarFormulario(false);
  }

  async function guardarCambios() {
    if (!productoSeleccionado) return;

    if (!nombre.trim()) {
      alert("Escribe el nombre o código de la bota.");
      return;
    }

    let urlImagen = productoSeleccionado.imagen;

    if (archivoImagen) {
      const nuevaUrl = await subirImagen(archivoImagen);
      if (!nuevaUrl) return;
      urlImagen = nuevaUrl;
    }

    const { error } = await supabase
      .from("productos")
      .update({
        nombre: nombre.trim(),
        categoria,
        imagen: urlImagen,
        tallas: cantidades,
      })
      .eq("id", productoSeleccionado.id);

    if (error) {
      console.error(error);
      alert("No se pudieron guardar los cambios.");
      return;
    }

    const actualizado: Producto = {
      ...productoSeleccionado,
      nombre: nombre.trim(),
      categoria,
      imagen: urlImagen,
      cantidades: { ...cantidades },
    };

    setProductos((actuales) =>
      actuales.map((producto) =>
        producto.id === actualizado.id ? actualizado : producto
      )
    );

    setProductoSeleccionado(actualizado);
    setNombre(actualizado.nombre);
    setCategoria(actualizado.categoria);
    setImagen(actualizado.imagen);
    setArchivoImagen(null);
    setCantidades({ ...actualizado.cantidades });
    alert("Producto guardado correctamente.");
  }

  async function eliminarProducto() {
    if (!productoSeleccionado) return;

    const confirmado = window.confirm(
      `¿Seguro que deseas eliminar "${productoSeleccionado.nombre}"? Esta acción no se puede deshacer.`
    );

    if (!confirmado) return;

    const { error } = await supabase
      .from("productos")
      .delete()
      .eq("id", productoSeleccionado.id);

    if (error) {
      console.error(error);
      alert("No se pudo eliminar el producto.");
      return;
    }

    setProductos((actuales) =>
      actuales.filter(
        (producto) => producto.id !== productoSeleccionado.id
      )
    );

    setProductoSeleccionado(null);
    setEditandoProducto(false);
    limpiarFormulario();
  }

  if (productoMercancia) {
    const tallasProducto = Object.keys(productoMercancia.cantidades).sort(
      (a, b) => Number(a) - Number(b)
    );

    return (
      <main style={estiloPagina}>
        <div style={{ maxWidth: "600px", margin: "0 auto" }}>
          <button
            type="button"
            onClick={cancelarAgregarMercancia}
            disabled={guardandoMercancia}
            style={botonVolver}
          >
            ← Cancelar
          </button>

          <div style={tarjeta}>
            <h1 style={{ marginTop: 0 }}>Agregar mercancía</h1>
            <p style={{ color: "#666", fontSize: "18px", fontWeight: 700 }}>
              {productoMercancia.nombre}
            </p>
            <p style={{ color: "#666" }}>
              Escribe únicamente los pares nuevos que llegaron.
            </p>

            <div style={{ display: "grid", gap: "10px" }}>
              {tallasProducto.map((talla) => (
                <label key={talla} style={filaTalla}>
                  <strong>Talla {talla}</strong>
                  <span
                    style={{ display: "flex", alignItems: "center", gap: "8px" }}
                  >
                    <strong aria-hidden="true">+</strong>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      value={cantidadesEntrada[talla] ?? ""}
                      onChange={(evento) =>
                        setCantidadesEntrada((actuales) => ({
                          ...actuales,
                          [talla]: evento.target.value,
                        }))
                      }
                      disabled={guardandoMercancia}
                      aria-label={`Pares nuevos de talla ${talla}`}
                      placeholder="0"
                      style={{
                        ...campoEntrada,
                        opacity: guardandoMercancia ? 0.65 : 1,
                      }}
                    />
                  </span>
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={agregarMercancia}
              disabled={guardandoMercancia}
              style={{
                ...botonPrincipal,
                cursor: guardandoMercancia ? "not-allowed" : "pointer",
                opacity: guardandoMercancia ? 0.65 : 1,
              }}
            >
              {guardandoMercancia ? "Agregando…" : "Agregar mercancía"}
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (productoSeleccionado && !editandoProducto) {
    return (
      <main style={estiloPagina}>
        <div style={{ maxWidth: "600px", margin: "0 auto" }}>
          <button
            onClick={() => setProductoSeleccionado(null)}
            style={botonVolver}
          >
            ← Volver
          </button>

          <div style={tarjeta}>
            <img
              src={productoSeleccionado.imagen}
              alt={productoSeleccionado.nombre}
              style={{
                width: "100%",
                maxHeight: "420px",
                objectFit: "cover",
                borderRadius: "14px",
              }}
            />

            <h1>{productoSeleccionado.nombre}</h1>
            <p style={{ color: "#666" }}>
              {productoSeleccionado.categoria}
            </p>

            <h2>Tallas disponibles</h2>

            {Object.entries(productoSeleccionado.cantidades)
              .filter(([, cantidad]) => cantidad > 0)
              .map(([talla, cantidad]) => (
                <div key={talla} style={filaTalla}>
                  <strong>Talla {talla}</strong>
                  <strong>
                    {cantidad} {cantidad === 1 ? "par" : "pares"}
                  </strong>
                </div>
              ))}

            <button
              onClick={() => abrirAgregarMercancia(productoSeleccionado)}
              style={botonAgregarMercancia}
            >
              + Agregar mercancía
            </button>

            <button
              onClick={() => abrirEdicion(productoSeleccionado)}
              style={botonPrincipal}
            >
              ✏️ Editar producto
            </button>

            <button
              onClick={eliminarProducto}
              style={botonEliminar}
            >
              🗑️ Eliminar producto
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (editandoProducto && productoSeleccionado) {
    const productosMismaCategoria = productos.filter(
      (producto) => producto.categoria === productoSeleccionado.categoria
    );
    const indiceProductoActual = productosMismaCategoria.findIndex(
      (producto) => producto.id === productoSeleccionado.id
    );
    const anteriorDesactivado = indiceProductoActual <= 0;
    const siguienteDesactivado =
      indiceProductoActual < 0 ||
      indiceProductoActual >= productosMismaCategoria.length - 1;

    const navegacionEdicion = (
      <nav
        aria-label="Navegación entre productos de la misma categoría"
        style={navegacionProductos}
      >
        <button
          type="button"
          onClick={() => navegarProductoEdicion(-1)}
          disabled={anteriorDesactivado}
          style={{
            ...botonNavegacionProducto,
            ...(anteriorDesactivado ? botonNavegacionDesactivado : {}),
          }}
        >
          ← Anterior
        </button>
        <span style={posicionProducto}>
          {indiceProductoActual + 1} de {productosMismaCategoria.length}
        </span>
        <button
          type="button"
          onClick={() => navegarProductoEdicion(1)}
          disabled={siguienteDesactivado}
          style={{
            ...botonNavegacionProducto,
            ...(siguienteDesactivado ? botonNavegacionDesactivado : {}),
          }}
        >
          Siguiente →
        </button>
      </nav>
    );

    return (
      <main style={estiloPagina}>
        <div style={{ maxWidth: "600px", margin: "0 auto" }}>
          <button onClick={cancelarEdicion} style={botonVolver}>
            ← Cancelar
          </button>

          {navegacionEdicion}

          <div style={tarjeta}>
            <h1 style={{ marginTop: 0 }}>Editar producto</h1>
            <p style={productoEditado}>{productoSeleccionado.nombre}</p>

            <label style={etiqueta}>
              Foto (elige otra solo si quieres cambiarla)
            </label>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={seleccionarImagen}
              style={{ marginBottom: "16px" }}
            />

            {imagen && (
              <img
                src={imagen}
                alt="Vista previa"
                style={{
                  width: "100%",
                  maxHeight: "320px",
                  objectFit: "cover",
                  borderRadius: "14px",
                  marginBottom: "20px",
                }}
              />
            )}

            <label style={etiqueta}>Nombre o código</label>
            <input
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              style={campo}
            />

            <label style={etiqueta}>Categoría</label>
            <select
              value={categoria}
              onChange={(evento) =>
                setCategoria(evento.target.value as Categoria)
              }
              style={{ ...campo, marginBottom: "24px" }}
            >
              {categorias.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {opcion}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={reiniciarCantidades}
              style={botonReiniciar}
            >
              Reiniciar todas las cantidades a 0
            </button>

            <h2>Tallas y cantidades</h2>
            <div style={{ display: "grid", gap: "10px" }}>
              {tallas.map((talla) => (
                <div key={talla} style={filaTalla}>
                  <strong>Talla {talla}</strong>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "14px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => cambiarCantidad(talla, -1)}
                      style={botonCantidad}
                    >
                      −
                    </button>

                    <strong
                      style={{
                        minWidth: "25px",
                        textAlign: "center",
                        fontSize: "18px",
                      }}
                    >
                      {cantidades[talla] ?? 0}
                    </strong>

                    <button
                      type="button"
                      onClick={() => cambiarCantidad(talla, 1)}
                      style={botonCantidad}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button onClick={guardarCambios} style={botonPrincipal}>
              Guardar cambios
            </button>
          </div>

          {navegacionEdicion}
        </div>
      </main>
    );
  }

  if (mostrarFormulario) {
    return (
      <main style={estiloPagina}>
        <div style={{ maxWidth: "600px", margin: "0 auto" }}>
          <button
            onClick={() => {
              limpiarFormulario();
              setMostrarFormulario(false);
            }}
            style={botonVolver}
          >
            ← Volver
          </button>

          <div style={tarjeta}>
            <h1 style={{ marginTop: 0 }}>Agregar producto</h1>

            <label style={etiqueta}>Foto</label>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={seleccionarImagen}
              style={{ marginBottom: "16px" }}
            />

            {imagen && (
              <img
                src={imagen}
                alt="Vista previa"
                style={{
                  width: "100%",
                  maxHeight: "320px",
                  objectFit: "cover",
                  borderRadius: "14px",
                  marginBottom: "20px",
                }}
              />
            )}

            <label style={etiqueta}>Nombre o código</label>
            <input
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              placeholder="Ejemplo: Bota 101"
              style={campo}
            />

            <label style={etiqueta}>Categoría</label>
            <select
              value={categoria}
              onChange={(evento) =>
                setCategoria(evento.target.value as Categoria)
              }
              style={{ ...campo, marginBottom: "24px" }}
            >
              {categorias.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {opcion}
                </option>
              ))}
            </select>

            <h2>Tallas y cantidades</h2>
            <div style={{ display: "grid", gap: "10px" }}>
              {tallas.map((talla) => (
                <div key={talla} style={filaTalla}>
                  <strong>Talla {talla}</strong>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "14px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => cambiarCantidad(talla, -1)}
                      style={botonCantidad}
                    >
                      −
                    </button>

                    <strong
                      style={{
                        minWidth: "25px",
                        textAlign: "center",
                        fontSize: "18px",
                      }}
                    >
                      {cantidades[talla] ?? 0}
                    </strong>

                    <button
                      type="button"
                      onClick={() => cambiarCantidad(talla, 1)}
                      style={botonCantidad}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button onClick={guardarProducto} style={botonPrincipal}>
              Guardar producto
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main style={estiloPagina}>
      <style>{`
        .contenido-acordeon { display: grid; transition: grid-template-rows 320ms ease, opacity 240ms ease; }
        .contenido-acordeon[data-abierto="true"] { grid-template-rows: 1fr; opacity: 1; }
        .contenido-acordeon[data-abierto="false"] { grid-template-rows: 0fr; opacity: 0; }
        .interior-acordeon { min-height: 0; overflow: hidden; }
        .encabezado-categoria:hover { background: #f8f8f8 !important; }
        .tarjeta-producto { transition: transform 180ms ease, box-shadow 180ms ease; }
        .tarjeta-producto:hover { transform: translateY(-2px); box-shadow: 0 8px 22px rgba(0,0,0,.11) !important; }
        @media (max-width: 600px) {
          .cabecera-inventario { align-items: stretch !important; flex-direction: column; }
          .titulo-inventario { font-size: 38px !important; }
          .encabezado-categoria { padding: 17px 16px !important; }
        }
        @media (prefers-reduced-motion: reduce) {
          .contenido-acordeon, .tarjeta-producto { transition: none; }
        }
      `}</style>
      <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
        <header
          className="cabecera-inventario"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: "24px",
            paddingBottom: "28px",
            marginBottom: "28px",
            borderBottom: "2px solid #dedede",
          }}
        >
          <div>
            <p style={{ margin: "0 0 8px", color: "#737373", fontSize: "13px", fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase" }}>
              Catálogo general
            </p>
            <h1 className="titulo-inventario" style={{ margin: 0, color: "#111", fontSize: "52px", fontWeight: 900, letterSpacing: "-0.045em", lineHeight: 1 }}>
              Inventario de Botas
            </h1>
          </div>

          <button
            onClick={() => {
              limpiarFormulario();
              setMostrarFormulario(true);
            }}
            style={{
              border: "none",
              borderRadius: "10px",
              padding: "12px 18px",
              fontSize: "16px",
              fontWeight: 700,
              cursor: "pointer",
              background: "#111",
              color: "white",
              whiteSpace: "nowrap",
            }}
          >
            + Agregar producto
          </button>
        </header>

        <div style={{ marginBottom: "30px" }}>
          <input
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar por nombre o código..."
            aria-label="Buscar productos"
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "14px 16px",
              borderRadius: "12px",
              border: "1px solid #ccc",
              background: "white",
              fontSize: "16px",
            }}
          />
        </div>

        {categorias.map((categoriaActual) => {
          const textoBusqueda = busqueda.trim().toLowerCase();
          const categoriaAbierta = categoriasAbiertas[categoriaActual];
          const totalProductosCategoria = productos.filter(
            (producto) => producto.categoria === categoriaActual
          ).length;

          const productosCategoria = productos.filter(
            (producto) =>
              producto.categoria === categoriaActual &&
              producto.nombre.toLowerCase().includes(textoBusqueda)
          );

          return (
            <section
              key={categoriaActual}
              style={{
                marginBottom: "18px",
                overflow: "hidden",
                background: "white",
                border: "1px solid #e0e0e0",
                borderRadius: "18px",
                boxShadow: "0 3px 14px rgba(0,0,0,0.055)",
              }}
            >
              <button
                type="button"
                className="encabezado-categoria"
                onClick={() => alternarCategoria(categoriaActual)}
                aria-expanded={categoriaAbierta}
                aria-controls={`categoria-${categoriaActual.toLowerCase().replaceAll(" ", "-")}`}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "20px",
                  padding: "20px 22px",
                  border: "none",
                  borderBottom: categoriaAbierta ? "1px solid #e8e8e8" : "1px solid transparent",
                  background: "white",
                  color: "#111",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "background 180ms ease, border-color 180ms ease",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: "11px", minWidth: 0 }}>
                  <span aria-hidden="true" style={{ width: "14px", flex: "0 0 14px", color: "#555", fontSize: "15px" }}>
                    {categoriaAbierta ? "▼" : "▶"}
                  </span>
                  <span aria-hidden="true" style={{ fontSize: "25px" }}>
                    {iconosCategoria[categoriaActual]}
                  </span>
                  <span style={{ overflow: "hidden", fontSize: "19px", fontWeight: 900, letterSpacing: "0.035em", textOverflow: "ellipsis", textTransform: "uppercase", whiteSpace: "nowrap" }}>
                    {categoriaActual}
                  </span>
                </span>
                <span style={{ flexShrink: 0, color: "#686868", fontSize: "14px", fontWeight: 700 }}>
                  {totalProductosCategoria} {totalProductosCategoria === 1 ? "producto" : "productos"}
                </span>
              </button>

              <div
                id={`categoria-${categoriaActual.toLowerCase().replaceAll(" ", "-")}`}
                className="contenido-acordeon"
                data-abierto={categoriaAbierta}
                aria-hidden={!categoriaAbierta}
              >
                <div className="interior-acordeon">
                  <div style={{ padding: "22px" }}>

              {productosCategoria.length === 0 ? (
                <p
                  style={{
                    margin: 0,
                    padding: "24px 16px",
                    border: "1px dashed #d4d4d4",
                    borderRadius: "12px",
                    color: "#777",
                    textAlign: "center",
                  }}
                >
                  No hay productos en esta categoría.
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(150px, 1fr))",
                    gap: "16px",
                  }}
                >
                  {productosCategoria.map((producto) => {
                    const totalPares = Object.values(
                      producto.cantidades ?? {}
                    ).reduce(
                      (total, cantidad) => total + cantidad,
                      0
                    );

                    return (
                      <article
                        key={producto.id}
                        className="tarjeta-producto"
                        onClick={() =>
                          setProductoSeleccionado(producto)
                        }
                        style={{
                          background: "white",
                          borderRadius: "14px",
                          overflow: "hidden",
                          boxShadow:
                            "0 2px 10px rgba(0,0,0,0.08)",
                          cursor: "pointer",
                        }}
                      >
                        <img
                          src={producto.imagen}
                          alt={producto.nombre}
                          style={{
                            width: "100%",
                            aspectRatio: "1 / 1",
                            objectFit: "cover",
                            display: "block",
                          }}
                        />

                        <div style={{ padding: "12px" }}>
                          <strong>{producto.nombre}</strong>
                          <div
                            style={{
                              color: "#666",
                              marginTop: "5px",
                            }}
                          >
                            {totalPares} pares
                          </div>
                          <button
                            type="button"
                            onClick={(evento) => {
                              evento.stopPropagation();
                              abrirAgregarMercancia(producto);
                            }}
                            style={botonMercanciaTarjeta}
                          >
                            + Agregar mercancía
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}

const estiloPagina = {
  minHeight: "100vh",
  background: "#f4f4f4",
  fontFamily: "Arial, sans-serif",
  padding: "20px",
};

const tarjeta = {
  background: "white",
  borderRadius: "18px",
  padding: "22px",
  boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
};

const botonVolver = {
  border: "none",
  background: "transparent",
  fontSize: "17px",
  cursor: "pointer",
  marginBottom: "20px",
};

const etiqueta = {
  display: "block",
  fontWeight: "bold",
  marginBottom: "8px",
};

const campo = {
  width: "100%",
  boxSizing: "border-box" as const,
  padding: "13px",
  borderRadius: "10px",
  border: "1px solid #ccc",
  fontSize: "16px",
  marginBottom: "20px",
};

const filaTalla = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  background: "#f6f6f6",
  borderRadius: "12px",
  padding: "12px",
  marginBottom: "10px",
};

const botonPrincipal = {
  width: "100%",
  marginTop: "24px",
  border: "none",
  borderRadius: "12px",
  padding: "15px",
  background: "#111",
  color: "white",
  fontSize: "17px",
  fontWeight: "bold",
  cursor: "pointer",
};

const botonReiniciar = {
  width: "100%",
  border: "1px solid #b42318",
  borderRadius: "12px",
  padding: "13px",
  background: "#fff",
  color: "#b42318",
  fontSize: "16px",
  fontWeight: "bold",
  cursor: "pointer",
  marginBottom: "20px",
};

const botonEliminar = {
  width: "100%",
  marginTop: "12px",
  border: "1px solid #b42318",
  borderRadius: "12px",
  padding: "14px",
  background: "#fff",
  color: "#b42318",
  fontSize: "16px",
  fontWeight: "bold",
  cursor: "pointer",
};

const botonCantidad = {
  width: "42px",
  height: "42px",
  border: "none",
  borderRadius: "10px",
  background: "#111",
  color: "white",
  fontSize: "24px",
  cursor: "pointer",
};

const campoEntrada = {
  width: "86px",
  boxSizing: "border-box" as const,
  padding: "10px",
  borderRadius: "9px",
  border: "1px solid #bbb",
  background: "white",
  fontSize: "16px",
  textAlign: "right" as const,
};

const botonAgregarMercancia = {
  ...botonPrincipal,
  background: "#166534",
};

const botonMercanciaTarjeta = {
  width: "100%",
  marginTop: "10px",
  border: "1px solid #166534",
  borderRadius: "9px",
  padding: "8px 6px",
  background: "white",
  color: "#166534",
  fontSize: "13px",
  fontWeight: "bold",
  cursor: "pointer",
};

const navegacionProductos = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
  alignItems: "center",
  gap: "10px",
  margin: "0 0 18px",
};

const botonNavegacionProducto = {
  minHeight: "44px",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "#bbb",
  borderRadius: "10px",
  padding: "10px 12px",
  background: "white",
  color: "#111",
  fontSize: "15px",
  fontWeight: "bold",
  cursor: "pointer",
};

const botonNavegacionDesactivado = {
  borderColor: "#ddd",
  background: "#e9e9e9",
  color: "#999",
  cursor: "not-allowed",
};

const posicionProducto = {
  color: "#666",
  fontSize: "13px",
  fontWeight: "bold",
  textAlign: "center" as const,
  whiteSpace: "nowrap" as const,
};

const productoEditado = {
  margin: "-6px 0 20px",
  color: "#666",
  fontSize: "17px",
  fontWeight: "bold",
};
