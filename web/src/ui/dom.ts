type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown>;

/** Crea un elemento con atributos, propiedades, eventos (`onclick`…) e hijos. */
export type H = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...children: Child[]) => HTMLElementTagNameMap[K];

/** Propiedades que se asignan como propiedad del elemento (y tras añadir los hijos, por `<select>`). */
const PROPERTIES = new Set(['value', 'checked', 'disabled']);

export function createH(doc: Document): H {
  return (tag, attrs = {}, ...children) => {
    const element = doc.createElement(tag);
    const properties: [string, unknown][] = [];
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on') && typeof value === 'function') {
        element.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
      } else if (PROPERTIES.has(key)) {
        properties.push([key, value]);
      } else if (key === 'class') {
        element.className = String(value);
      } else {
        element.setAttribute(key, value === true ? '' : String(value));
      }
    }
    for (const child of children) {
      if (child === null || child === undefined || child === false) continue;
      element.append(typeof child === 'number' ? String(child) : child);
    }
    for (const [key, value] of properties) Reflect.set(element, key, value);
    return element;
  };
}
