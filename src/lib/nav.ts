export type NavLink = {
  href: string;
  label: string;
};

export type NavGroup = {
  title: string;
  items: NavLink[];
};

export const APP_NAV_GROUPS: NavGroup[] = [
  {
    title: "Principal",
    items: [
      { href: "/", label: "Hoy" },
      { href: "/dashboard", label: "Panel" },
    ],
  },
  {
    title: "Operación",
    items: [
      { href: "/historial", label: "Libro" },
      { href: "/horario", label: "Horario" },
      { href: "/visitas", label: "Visitas" },
    ],
  },
  {
    title: "Administración",
    items: [
      { href: "/configuracion", label: "Configuración" },
      { href: "/planes", label: "Planes" },
      { href: "/suscripcion", label: "Cuenta" },
    ],
  },
];

export const APP_NAV: NavLink[] = APP_NAV_GROUPS.flatMap((g) => g.items);

/** Links shown in the mobile bottom bar. */
export const MOBILE_NAV: NavLink[] = [
  { href: "/", label: "Hoy" },
  { href: "/historial", label: "Libro" },
  { href: "/horario", label: "Horario" },
];
