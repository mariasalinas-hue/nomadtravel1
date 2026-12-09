-- Opciones de servicio: ligar un barco (cruise_ship) a su línea de crucero.
-- parent guarda el value de la línea (p.ej. 'royal_caribbean') para filtrar barcos
-- por naviera en el cotizador y agruparlos en la pantalla de Opciones de Servicio.
ALTER TABLE public.service_dropdown_options
  ADD COLUMN IF NOT EXISTS parent text;
