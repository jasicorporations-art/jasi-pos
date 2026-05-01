export type Customer = {
  id: string;
  nombre_completo_o_razon_social: string;
  identificacion_fiscal: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
};
